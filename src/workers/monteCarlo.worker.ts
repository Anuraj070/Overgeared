// BowlingLab V20 — Streaming Off-Thread Monte Carlo Worker
// Supports explicit cancellation and strict runId/inputFingerprint tagging so late messages are rejected.

import { MonteCarloRequest, runMonteCarloBatch } from '../experiments/monteCarloCore';
import { MonteCarloSummary } from '../types/domain';

export type WorkerInboundMessage =
  | { type: 'start'; request: MonteCarloRequest }
  | { type: 'cancel'; runId: number };

export interface WorkerResponseMessage {
  runId: number;
  experimentId: string;
  inputFingerprint: string;
  done: boolean;
  cancelled?: boolean;
  error?: string;
  summary?: MonteCarloSummary;
}

let activeRunId = -1;
let cancelledSet = new Set<number>();

self.onmessage = (ev: MessageEvent<WorkerInboundMessage | MonteCarloRequest>) => {
  const data = ev.data as WorkerInboundMessage | MonteCarloRequest;

  if ('type' in data && data.type === 'cancel') {
    cancelledSet.add(data.runId);
    return;
  }

  const req: MonteCarloRequest = 'type' in data && data.type === 'start' ? data.request : (data as MonteCarloRequest);
  activeRunId = req.runId;
  cancelledSet.delete(req.runId);

  try {
    const finalSummary = runMonteCarloBatch(
      req,
      (summary, done) => {
        if (cancelledSet.has(req.runId) || req.runId !== activeRunId) return;
        const msg: WorkerResponseMessage = {
          runId: req.runId,
          experimentId: req.experimentId,
          inputFingerprint: req.inputFingerprint,
          done,
          summary,
        };
        self.postMessage(msg);
      },
      () => cancelledSet.has(req.runId) || req.runId !== activeRunId
    );

    if (cancelledSet.has(req.runId)) {
      const msg: WorkerResponseMessage = {
        runId: req.runId,
        experimentId: req.experimentId,
        inputFingerprint: req.inputFingerprint,
        done: true,
        cancelled: true,
        summary: finalSummary,
      };
      self.postMessage(msg);
    }
  } catch (err) {
    const msg: WorkerResponseMessage = {
      runId: req.runId,
      experimentId: req.experimentId,
      inputFingerprint: req.inputFingerprint,
      done: true,
      error: err instanceof Error ? err.message : String(err),
    };
    self.postMessage(msg);
  }
};
