import { idbStorage } from '../storage/indexedDb';
import type { PredictionState, QueuedRequest, RequestPriority, SimulationConfig } from '../types/webpulse';
import { simulatedNetworkFetch } from './networkTransport';

const PRIORITY_RANK: Record<RequestPriority, number> = {
  critical: 0,
  normal: 1,
  background: 2,
};

export async function enqueueMutationRequest(input: {
  endpoint: string;
  method?: QueuedRequest['method'];
  priority: RequestPriority;
  payload: Record<string, unknown>;
}): Promise<QueuedRequest> {
  const serialized = JSON.stringify(input.payload);
  const item: QueuedRequest = {
    id: `req-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    idempotencyKey: `idem-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    endpoint: input.endpoint,
    method: input.method ?? 'POST',
    priority: input.priority,
    payload: input.payload,
    createdAt: Date.now(),
    attempts: 0,
    lastAttemptAt: null,
    lastError: null,
    status: 'queued',
    payloadBytes: new Blob([serialized]).size,
  };

  await idbStorage.upsertQueuedRequest(item);
  return item;
}

export async function dispatchOrQueueMutation(
  input: {
    endpoint: string;
    priority: RequestPriority;
    payload: Record<string, unknown>;
  },
  sim: SimulationConfig,
  adaptiveQueueEnabled: boolean,
  predictionState: PredictionState = 'healthy'
): Promise<{
  deliveredImmediately: boolean;
  proactivelyDeferred: boolean;
  queuedItem?: QueuedRequest;
  responseData?: unknown;
  elapsedMs: number;
  error?: string;
}> {
  const idempotencyKey = `idem-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  const body = { ...input.payload, idempotencyKey };
  const serialized = JSON.stringify(body);
  const bytes = new Blob([serialized]).size;

  // Proactive non-critical request queuing during predicted degradation or outage
  const shouldQueueProactively =
    adaptiveQueueEnabled &&
    ((sim.enabled && sim.outage) ||
      ((predictionState === 'degrading' || predictionState === 'critical') && input.priority !== 'critical'));

  if (shouldQueueProactively) {
    const reason =
      sim.enabled && sim.outage
        ? 'Queued proactively: outage active'
        : `Deferred proactively: ${input.priority} request queued under ${predictionState} link`;
    const queued: QueuedRequest = {
      id: `req-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      idempotencyKey,
      endpoint: input.endpoint,
      method: 'POST',
      priority: input.priority,
      payload: body,
      createdAt: Date.now(),
      attempts: 0,
      lastAttemptAt: null,
      lastError: reason,
      status: 'queued',
      payloadBytes: bytes,
    };
    await idbStorage.upsertQueuedRequest(queued);
    return {
      deliveredImmediately: false,
      proactivelyDeferred: true,
      queuedItem: queued,
      elapsedMs: 1,
    };
  }

  try {
    const { response, elapsedMs } = await simulatedNetworkFetch(
      input.endpoint,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: serialized,
        expectedPayloadBytes: bytes,
      },
      sim,
      { bypassCache: true }
    );

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const responseData = await response.json();
    return { deliveredImmediately: true, proactivelyDeferred: false, responseData, elapsedMs };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error';
    if (!adaptiveQueueEnabled) {
      return { deliveredImmediately: false, proactivelyDeferred: false, elapsedMs: 0, error: msg };
    }

    const queued: QueuedRequest = {
      id: `req-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      idempotencyKey,
      endpoint: input.endpoint,
      method: 'POST',
      priority: input.priority,
      payload: body,
      createdAt: Date.now(),
      attempts: 1,
      lastAttemptAt: Date.now(),
      lastError: msg,
      status: 'queued',
      payloadBytes: bytes,
    };
    await idbStorage.upsertQueuedRequest(queued);
    return {
      deliveredImmediately: false,
      proactivelyDeferred: false,
      queuedItem: queued,
      elapsedMs: 0,
      error: msg,
    };
  }
}

export async function flushRequestQueue(sim: SimulationConfig): Promise<{
  flushedCount: number;
  failedCount: number;
  remaining: QueuedRequest[];
}> {
  const all = await idbStorage.getQueuedRequests();
  const pending = all
    .filter((item) => item.status !== 'synced')
    .sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || a.createdAt - b.createdAt);

  let flushedCount = 0;
  let failedCount = 0;

  for (const item of pending) {
    if (item.attempts > 0 && item.lastAttemptAt) {
      const backoffMs = Math.min(8000, 400 * 2 ** Math.min(4, item.attempts - 1));
      if (Date.now() - item.lastAttemptAt < backoffMs && sim.enabled && sim.packetLossPct > 0) {
        continue;
      }
    }

    try {
      const serialized = JSON.stringify({
        ...item.payload,
        idempotencyKey: item.idempotencyKey,
      });

      const { response } = await simulatedNetworkFetch(
        item.endpoint,
        {
          method: item.method,
          headers: { 'Content-Type': 'application/json' },
          body: serialized,
          expectedPayloadBytes: item.payloadBytes,
        },
        sim,
        { bypassCache: true }
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      await idbStorage.upsertQueuedRequest({
        ...item,
        status: 'synced',
        attempts: item.attempts + 1,
        lastAttemptAt: Date.now(),
        lastError: null,
      });
      flushedCount += 1;
    } catch (err) {
      failedCount += 1;
      await idbStorage.upsertQueuedRequest({
        ...item,
        status: 'retrying',
        attempts: item.attempts + 1,
        lastAttemptAt: Date.now(),
        lastError: err instanceof Error ? err.message : 'Retry failed',
      });
      if (sim.enabled && sim.outage) {
        break;
      }
    }
  }

  const remaining = await idbStorage.getQueuedRequests();
  return { flushedCount, failedCount, remaining };
}
