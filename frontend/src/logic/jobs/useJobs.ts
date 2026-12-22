import { api } from '../api';
import { usePolled } from '../usePolled';
import type { ConnectionStatus } from '../../types';

const JOBS_POLL_MS = 45_000;

export const jobsKey = (status: ConnectionStatus) => ['jobs', status.profileId, status.demo, status.connectedAt];

/** Own jobs, polled every 45 s only while a jobs screen is mounted. */
export const useJobs = (status: ConnectionStatus) =>
  usePolled({
    queryKey: jobsKey(status),
    fetch: (force) => api.jobsList(force, true),
    pollMs: () => JOBS_POLL_MS,
    enabled: status.state === 'connected' || status.state === 'degraded',
  });
