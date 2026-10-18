import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { setDashboardToken } from '../api/client';
import { DEV_MERCHANTS, type DevMerchant } from '../dev/merchants';

interface MerchantContextValue {
  merchant: DevMerchant;
  merchants: readonly DevMerchant[];
  selectMerchant: (id: string) => void;
}

const STORAGE_KEY = 'flick.dev.merchant';
const MerchantContext = createContext<MerchantContextValue | null>(null);

function loadInitialMerchant(): DevMerchant {
  const fallback = DEV_MERCHANTS[0] as DevMerchant;
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return DEV_MERCHANTS.find((m) => m.id === stored) ?? fallback;
  } catch {
    return fallback;
  }
}

export function MerchantProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [merchant, setMerchant] = useState<DevMerchant>(() => {
    const initial = loadInitialMerchant();
    setDashboardToken(initial.token); // set before the first request is made
    return initial;
  });

  const selectMerchant = useCallback(
    (id: string) => {
      const next = DEV_MERCHANTS.find((m) => m.id === id);
      if (!next) return;
      setDashboardToken(next.token);
      // Never show one merchant's cached data to another.
      queryClient.clear();
      try {
        localStorage.setItem(STORAGE_KEY, next.id);
      } catch {
        /* storage unavailable: the choice just won't persist */
      }
      setMerchant(next);
    },
    [queryClient],
  );

  const value = useMemo(() => ({ merchant, merchants: DEV_MERCHANTS, selectMerchant }), [merchant, selectMerchant]);
  return <MerchantContext.Provider value={value}>{children}</MerchantContext.Provider>;
}

export function useMerchant(): MerchantContextValue {
  const value = useContext(MerchantContext);
  if (!value) throw new Error('useMerchant must be used inside <MerchantProvider>');
  return value;
}
