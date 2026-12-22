import type { ReactNode } from 'react';
import { Badge, Notice } from '../components/ui';
import type { SubmitResponse } from '../../types';

/** What happened to the single submission: accepted, rejected or uncertain. Shared by both New job forms. */
export function SubmitResult({
  result,
  what,
  children,
  actions,
  uncertain,
  reconcileMsg,
  reconcile,
  onDismiss,
}: {
  result: SubmitResponse;
  what: 'request' | 'workflow';
  /** Text shown once the scheduler accepted the job, and the buttons that lead on from it. */
  children: ReactNode;
  actions: ReactNode;
  /** Advice after an uncertain submission. */
  uncertain: string;
  reconcileMsg: string | null;
  reconcile: (tag: string) => Promise<unknown>;
  onDismiss: () => void;
}) {
  return (
    <section className="card result" aria-live="polite">
      {result.outcome === 'accepted' && (
        <>
          <h2>
            <Badge tone="ok" glyph="✓">
              Accepted
            </Badge>{' '}
            Job {result.jobId}
          </h2>
          <p>{children}</p>
          <div className="actions start">
            {actions}
            <button className="btn" onClick={onDismiss}>
              New {what}
            </button>
          </div>
        </>
      )}
      {result.outcome === 'rejected' && (
        <>
          <h2>
            <Badge tone="bad" glyph="✕">
              Not submitted
            </Badge>
          </h2>
          <Notice tone="bad">{result.message}</Notice>
          <button className="btn" onClick={onDismiss}>
            Edit {what}
          </button>
        </>
      )}
      {result.outcome === 'uncertain' && (
        <>
          <h2>
            <Badge tone="warn" glyph="?">
              Submission uncertain
            </Badge>
          </h2>
          <Notice tone="warn" title="The job may or may not have been queued">
            {result.message} {uncertain}
          </Notice>
          {reconcileMsg && <Notice tone="info">{reconcileMsg}</Notice>}
          <div className="actions start">
            <button className="btn primary" onClick={() => void reconcile(result.receipt.tag)}>
              Check my jobs for this submission
            </button>
            <button className="btn" onClick={onDismiss}>
              Back to the {what}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
