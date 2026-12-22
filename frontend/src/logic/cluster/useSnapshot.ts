import { api } from '../api';
import { usePolled } from '../usePolled';
import type { ConnectionStatus } from '../../types';

/** The cluster snapshot, refreshed on the user's interval while connected. */
export const useSnapshot = (status: ConnectionStatus, pollIntervalSecs: number) =>
  usePolled({
    queryKey: ['snapshot', status.profileId, status.demo, status.connectedAt],
    fetch: api.snapshot,
    pollMs: () => pollIntervalSecs * 1000,
    enabled: status.state === 'connected' || status.state === 'degraded',
  });
