import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';
import { getPendingSyncCount, subscribeToDbWrites } from '../db/queries';
import { useAuth } from './auth';
import {
  computeBackoffMs,
  getLastBackupAt,
  pushBackup,
  type PushBackupResult,
} from './sync';

const PERIODIC_SYNC_INTERVAL_MS = 30000;

export interface SyncContextValue {
  pendingCount: number;
  syncing: boolean;
  lastBackupAt: number | null;
  lastError: string | null;
  backupNow: () => Promise<PushBackupResult>;
}

const SyncContext = createContext<SyncContextValue>({
  pendingCount: 0,
  syncing: false,
  lastBackupAt: null,
  lastError: null,
  backupNow: async () => ({ status: 'skipped', uploadedCount: 0, remainingCount: 0 }),
});

export function SyncProvider({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const [pendingCount, setPendingCount] = useState<number>(() => getPendingSyncCount());
  const [syncing, setSyncing] = useState(false);
  const [lastBackupAt, setLastBackupAtState] = useState<number | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);

  const failureAttemptRef = useRef(0);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  const clearRetryTimer = useCallback(() => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void getLastBackupAt().then((ts) => {
      if (mountedRef.current) {
        setLastBackupAtState(ts);
      }
    });
    return () => {
      mountedRef.current = false;
      clearRetryTimer();
    };
  }, [clearRetryTimer]);

  const runPush = useCallback(async (): Promise<PushBackupResult> => {
    clearRetryTimer();

    if (!user) {
      const remaining = getPendingSyncCount();
      if (mountedRef.current) {
        setPendingCount(remaining);
      }
      return { status: 'skipped', uploadedCount: 0, remainingCount: remaining };
    }

    if (mountedRef.current) {
      setSyncing(true);
    }

    const result = await pushBackup();

    if (!mountedRef.current) {
      return result;
    }

    setSyncing(false);
    setPendingCount(result.remainingCount);

    if (result.status === 'synced') {
      failureAttemptRef.current = 0;
      setLastError(null);
      if (result.lastBackupAt !== undefined) {
        setLastBackupAtState(result.lastBackupAt);
      }
    } else if (result.status === 'noop') {
      failureAttemptRef.current = 0;
      setLastError(null);
    } else if (result.status === 'error') {
      failureAttemptRef.current += 1;
      setLastError(result.error ?? 'Backup failed');
      const delayMs = computeBackoffMs(failureAttemptRef.current);
      retryTimerRef.current = setTimeout(() => {
        if (mountedRef.current && AppState.currentState === 'active') {
          void runPush();
        }
      }, delayMs);
    }

    return result;
  }, [clearRetryTimer, user]);

  // Trigger on app start / when user signs in.
  useEffect(() => {
    if (authLoading) {
      return;
    }
    setPendingCount(getPendingSyncCount());
    if (user) {
      void runPush();
    } else {
      failureAttemptRef.current = 0;
      clearRetryTimer();
      setLastError(null);
    }
  }, [authLoading, user, runPush, clearRetryTimer]);

  // Trigger after every local database write (create, update, payment, soft delete).
  useEffect(() => {
    return subscribeToDbWrites(() => {
      setPendingCount(getPendingSyncCount());
      if (user) {
        void runPush();
      }
    });
  }, [user, runPush]);

  // Trigger on app foreground and periodic timer while active and signed in.
  useEffect(() => {
    if (!user) {
      return;
    }

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void runPush();
      } else {
        clearRetryTimer();
      }
    });

    const intervalId = setInterval(() => {
      if (AppState.currentState === 'active') {
        void runPush();
      }
    }, PERIODIC_SYNC_INTERVAL_MS);

    return () => {
      appStateSub.remove();
      clearInterval(intervalId);
    };
  }, [user, runPush, clearRetryTimer]);

  return (
    <SyncContext.Provider
      value={{
        pendingCount,
        syncing,
        lastBackupAt,
        lastError,
        backupNow: runPush,
      }}
    >
      {children}
    </SyncContext.Provider>
  );
}

export function useSync(): SyncContextValue {
  return useContext(SyncContext);
}
