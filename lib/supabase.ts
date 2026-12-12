import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import Storage from 'expo-sqlite/kv-store';

export const PROVISIONED_EMAIL_DOMAIN = 'vetledger.app';
export const PROVISIONED_USERNAMES = ['satyajeet', 'dhananjay', 'sagar'] as const;

const BOUND_VET_KEY = 'vet_ledger_bound_vet_id';

function getSupabaseEnv(): { url: string; anonKey: string } | null {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() ?? '';
  const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? '';

  if (
    !url ||
    !anonKey ||
    url.includes('YOUR_PROJECT_REF') ||
    anonKey.includes('YOUR_SUPABASE') ||
    (!url.startsWith('https://') && !url.startsWith('http://'))
  ) {
    return null;
  }

  return { url, anonKey };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseEnv() !== null;
}

let cachedClient: SupabaseClient | null = null;

/**
 * Returns the lazily initialized Supabase client backed by expo-sqlite kv-store,
 * or null when Supabase env vars are not configured.
 */
export function getSupabase(): SupabaseClient | null {
  if (cachedClient) {
    return cachedClient;
  }
  const env = getSupabaseEnv();
  if (!env) {
    return null;
  }

  cachedClient = createClient(env.url, env.anonKey, {
    auth: {
      storage: Storage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });
  return cachedClient;
}

/**
 * Maps a provisioned username (e.g. "satyajeet") to "satyajeet@vetledger.app",
 * or validates and normalizes a full email address.
 */
export function resolveLoginEmail(usernameOrEmail: string): string {
  const cleaned = usernameOrEmail.trim().toLowerCase();
  if (!cleaned) {
    throw new Error('Username or email is required');
  }

  if (cleaned.includes('@')) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
      throw new Error('Enter a valid email address');
    }
    return cleaned;
  }

  if (!/^[a-z0-9._-]+$/.test(cleaned)) {
    throw new Error('Username may only contain letters, numbers, dots, underscores, or hyphens');
  }

  return `${cleaned}@${PROVISIONED_EMAIL_DOMAIN}`;
}

/**
 * Extracts a readable display name from a user's email (e.g. "satyajeet@vetledger.app" -> "Satyajeet").
 */
export function getDisplayUsername(email: string | null | undefined): string {
  if (!email) {
    return 'Signed-in Vet';
  }
  const localPart = email.split('@')[0]?.trim() ?? '';
  if (!localPart) {
    return email;
  }
  return localPart.charAt(0).toUpperCase() + localPart.slice(1);
}

export async function getBoundVetId(): Promise<string | null> {
  return Storage.getItemAsync(BOUND_VET_KEY);
}

export async function setBoundVetId(vetId: string): Promise<void> {
  await Storage.setItemAsync(BOUND_VET_KEY, vetId);
}

export async function clearBoundVetId(): Promise<void> {
  await Storage.removeItemAsync(BOUND_VET_KEY);
}
