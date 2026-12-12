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
import { getPendingSyncCount, hasLocalData, subscribeToDbWrites } from '../db/queries';
import { useAuth } from './auth';
import {
  computeBackoffMs,
  getLastBackupAt,
  pullRestore,
  pushBackup,
  type PullRestoreResult,
  type PushBackupResult,
  type RestoreProgress,
} from './sync';

const PERIODIC_SYNC_INTERVAL_MS = 30000;

export interface SyncContextValue {
  pendingCount: number;
  syncing: boolean;
  lastBackupAt: number | null;
  lastError: string | null;
  restoring: boolean;
  restoreProgress: RestoreProgress | null;
  restoreError: string | null;
  restoreRevision: number;
  backupNow: () => Promise<PushBackupResult>;
  retryRestore: () => Promise<PullRestoreResult>;
  dismissRestoreError: () => void;
}

const SyncContext = createContext<SyncContextValue>({
  pendingCount: 0,
  syncing: false,
  lastBackupAt: null,
  lastError: null,
  restoring: false,
  restoreProgress: null,
  restoreError: null,
  restoreRevision: 0,
  backupNow: async () => ({ status: 'skipped', uploadedCount: 0, remainingCount: 0 }),
  retryRestore: async () => ({
    status: 'skipped',
    counts: { owners: 0, visits: 0, payments: 0 },
  }),
  dismissRestoreError: () => {},
});

export function SyncProvider({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const [pendingCount, setPendingCount] = useState<number>(() => getPendingSyncCount());
  const [syncing, setSyncing] = useState(false);
  const [lastBackupAt, setLastBackupAtState] = useState<number | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);

  const [restoring, setRestoring] = useState(false);
  const [restoreProgress, setRestoreProgress] = useState<RestoreProgress | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [restoreRevision, setRestoreRevision] = useState(0);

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

  const runRestore = useCallback(async (): Promise<PullRestoreResult> => {
    if (!user) {
      return { status: 'skipped', counts: { owners: 0, visits: 0, payments: 0 } };
    }

    if (hasLocalData()) {
      return { status: 'skipped-non-empty', counts: { owners: 0, visits: 0, payments: 0 } };
    }

    if (mountedRef.current) {
      setRestoring(true);
      setRestoreError(null);
      setRestoreProgress({
        stage: 'checking',
        message: 'Checking cloud backup...',
        counts: { owners: 0, visits: 0, payments: 0 },
      });
    }

    const result = await pullRestore({
      onProgress: (progress) => {
        if (mountedRef.current) {
          setRestoreProgress(progress);
        }
      },
    });

    if (!mountedRef.current) {
      return result;
    }

    setRestoring(false);

    if (result.status === 'restored') {
      setRestoreError(null);
      setPendingCount(getPendingSyncCount());
      setRestoreRevision((rev) => rev + 1);
      if (result.lastBackupAt !== undefined) {
        setLastBackupAtState(result.lastBackupAt);
      }
    } else if (result.status === 'error') {
      setRestoreError(result.error ?? 'Could not restore backup');
    }

    return result;
  }, [user]);

  const dismissRestoreError = useCallback(() => {
    setRestoreError(null);
    setRestoreProgress(null);
  }, []);

  // Trigger on app start / when user signs in:
  // If local DB is empty, restore first; otherwise push local changes.
  useEffect(() => {
    if (authLoading) {
      return;
    }
    setPendingCount(getPendingSyncCount());
    if (user) {
      if (!hasLocalData()) {
        void runRestore().then((res) => {
          if (mountedRef.current && res.status === 'skipped-non-empty') {
            void runPush();
          }
        });
      } else {
        void runPush();
      }
    } else {
      failureAttemptRef.current = 0;
      clearRetryTimer();
      setLastError(null);
      setLastBackupAtState(null);
      setRestoring(false);
      setRestoreError(null);
      setRestoreProgress(null);
    }
  }, [authLoading, user, runPush, runRestore, clearRetryTimer]);

  // Trigger after every local database write (create, update, payment, soft delete).
  useEffect(() => {
    return subscribeToDbWrites(() => {
      setPendingCount(getPendingSyncCount());
      if (user && !restoring) {
        void runPush();
      }
    });
  }, [user, restoring, runPush]);

  // Trigger on app foreground and periodic timer while active and signed in.
  useEffect(() => {
    if (!user) {
      return;
    }

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && !restoring) {
        void runPush();
      } else if (nextState !== 'active') {
        clearRetryTimer();
      }
    });

    const intervalId = setInterval(() => {
      if (AppState.currentState === 'active' && !restoring) {
        void runPush();
      }
    }, PERIODIC_SYNC_INTERVAL_MS);

    return () => {
      appStateSub.remove();
      clearInterval(intervalId);
    };
  }, [user, restoring, runPush, clearRetryTimer]);

  return (
    <SyncContext.Provider
      value={{
        pendingCount,
        syncing,
        lastBackupAt,
        lastError,
        restoring,
        restoreProgress,
        restoreError,
        restoreRevision,
        backupNow: runPush,
        retryRestore: runRestore,
        dismissRestoreError,
      }}
    >
      {children}
    </SyncContext.Provider>
  );
}

export function useSync(): SyncContextValue {
  return useContext(SyncContext);
}
