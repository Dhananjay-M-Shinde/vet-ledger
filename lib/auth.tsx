import type { Session, User } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { clearLocalData, getPendingSyncCount, hasLocalData } from '../db/queries';
import {
  clearBoundVetId,
  getBoundVetId,
  getSupabase,
  isSupabaseConfigured,
  resolveLoginEmail,
  setBoundVetId,
} from './supabase';
import { clearLastBackupAt } from './sync';

export interface SignOutResult {
  ok: boolean;
  error?: string;
}

export interface AuthContextValue {
  configured: boolean;
  loading: boolean;
  session: Session | null;
  user: User | null;
  signIn: (usernameOrEmail: string, password: string) => Promise<{ error?: string }>;
  signOut: () => Promise<SignOutResult>;
}

const AuthContext = createContext<AuthContextValue>({
  configured: false,
  loading: false,
  session: null,
  user: null,
  signIn: async () => ({ error: 'AuthProvider not mounted' }),
  signOut: async () => ({ ok: false, error: 'AuthProvider not mounted' }),
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const configured = isSupabaseConfigured();
  const [loading, setLoading] = useState<boolean>(configured);
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) {
      setLoading(false);
      return;
    }

    let active = true;

    void supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) {
          return;
        }
        setSession(data.session ?? null);
        if (data.session?.user?.id) {
          void getBoundVetId().then((existing) => {
            if (!existing && data.session?.user?.id) {
              void setBoundVetId(data.session.user.id);
            }
          });
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (active) {
        setSession(nextSession);
      }
    });

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void supabase.auth.startAutoRefresh();
      } else {
        void supabase.auth.stopAutoRefresh();
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
      appStateSub.remove();
    };
  }, []);

  const signIn = useCallback(
    async (usernameOrEmail: string, password: string): Promise<{ error?: string }> => {
      const supabase = getSupabase();
      if (!supabase) {
        return {
          error:
            'Supabase is not configured. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY to .env and restart Metro.',
        };
      }

      let email: string;
      try {
        email = resolveLoginEmail(usernameOrEmail);
      } catch (err) {
        return { error: err instanceof Error ? err.message : 'Invalid username or email' };
      }

      if (!password) {
        return { error: 'Password is required' };
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error || !data.user) {
        return { error: error?.message ?? 'Sign-in failed' };
      }

      const previousBoundVetId = await getBoundVetId();
      if (previousBoundVetId && previousBoundVetId !== data.user.id && hasLocalData()) {
        await supabase.auth.signOut({ scope: 'local' });
        return {
          error:
            'This phone already contains local visits from a different vet account. Sign in with the original account to avoid mixing records.',
        };
      }

      await setBoundVetId(data.user.id);
      setSession(data.session);
      return {};
    },
    []
  );

  const signOut = useCallback(async (): Promise<SignOutResult> => {
    const pending = getPendingSyncCount();
    if (pending > 0) {
      return {
        ok: false,
        error: `Connect to the internet to back up ${pending} pending ${
          pending === 1 ? 'entry' : 'entries'
        } before signing out.`,
      };
    }

    try {
      clearLocalData();
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Could not clear local data before sign-out',
      };
    }

    await clearBoundVetId();
    await clearLastBackupAt();

    const supabase = getSupabase();
    if (supabase) {
      await supabase.auth.signOut({ scope: 'local' });
    }
    setSession(null);
    return { ok: true };
  }, []);

  return (
    <AuthContext.Provider
      value={{
        configured,
        loading,
        session,
        user: session?.user ?? null,
        signIn,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}
