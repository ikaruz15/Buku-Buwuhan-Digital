import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

export type SyncState = 'idle' | 'saving' | 'error';

interface SyncStatusContextValue {
  isOnline: boolean;
  syncState: SyncState;
  lastError: string;
  markSaving: () => void;
  markSaved: () => void;
  markSaveError: (message?: string) => void;
  clearError: () => void;
}

const SyncStatusContext = createContext<SyncStatusContextValue | null>(null);

export function SyncStatusProvider({ children }: { children: ReactNode }) {
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [syncState, setSyncState] = useState<SyncState>('idle');
  const [lastError, setLastError] = useState('');

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setSyncState((prev) => (prev === 'error' ? 'idle' : prev));
    };
    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const markSaving = useCallback(() => {
    setSyncState('saving');
    setLastError('');
  }, []);

  const markSaved = useCallback(() => {
    setSyncState('idle');
    setLastError('');
  }, []);

  const markSaveError = useCallback((message?: string) => {
    setSyncState('error');
    setLastError(message || 'Gagal menyimpan ke server. Periksa koneksi internet.');
  }, []);

  const clearError = useCallback(() => {
    setSyncState('idle');
    setLastError('');
  }, []);

  const value = useMemo<SyncStatusContextValue>(
    () => ({
      isOnline,
      syncState,
      lastError,
      markSaving,
      markSaved,
      markSaveError,
      clearError,
    }),
    [isOnline, syncState, lastError, markSaving, markSaved, markSaveError, clearError],
  );

  return (
    <SyncStatusContext.Provider value={value}>
      {children}
    </SyncStatusContext.Provider>
  );
}

export function useSyncStatus(): SyncStatusContextValue {
  const context = useContext(SyncStatusContext);
  if (!context) {
    throw new Error('useSyncStatus harus digunakan di dalam SyncStatusProvider.');
  }
  return context;
}
