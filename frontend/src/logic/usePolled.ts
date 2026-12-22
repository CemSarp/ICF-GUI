import { useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';

const MANUAL_DEBOUNCE_MS = 10_000;

/**
 * A scheduler read that polls while its screen is mounted and the window is visible (TanStack Query
 * pauses intervals for hidden documents), plus a debounced manual refresh. The backend single-flights
 * and rate-limits every request regardless.
 */
export function usePolled<T>({
  queryKey,
  fetch,
  pollMs,
  enabled = true,
}: {
  queryKey: QueryKey;
  fetch: (force: boolean) => Promise<T>;
  /** Poll interval for the latest data; false stops polling. */
  pollMs: (data: T | undefined) => number | false;
  enabled?: boolean;
}) {
  const qc = useQueryClient();
  const query = useQuery<T>({
    queryKey,
    queryFn: () => fetch(false),
    enabled,
    refetchInterval: (q) => (enabled ? pollMs(q.state.data) : false),
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
    staleTime: Infinity,
  });

  const [cooling, setCooling] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const manual = useMutation({
    mutationFn: () => fetch(true),
    onSuccess: (data) => qc.setQueryData(queryKey, data),
  });

  const refreshNow = () => {
    if (manual.isPending || cooling) return;
    setCooling(true);
    timer.current = setTimeout(() => setCooling(false), MANUAL_DEBOUNCE_MS);
    manual.mutate();
  };

  return {
    data: query.data,
    error: query.error ?? manual.error,
    loading: query.isLoading,
    refreshing: query.isFetching || manual.isPending,
    refreshNow,
    refreshDisabled: !enabled || manual.isPending || cooling,
  };
}
