import type { ComputeAnalysisResult, ComputeLocation, SimulationConfig, WorkspaceRecord } from '../types/webpulse';
import { simulatedNetworkFetch } from './networkTransport';

interface WorkerAnalyzeResponse {
  requestId: string;
  recordCount: number;
  meanValue: number;
  stdDev: number;
  p95Value: number;
  anomalyCount: number;
  riskIndex: number;
  computeTimeMs: number;
}

let workerInstance: Worker | null = null;

function getEdgeWorker(): Worker | null {
  if (typeof Worker === 'undefined') return null;
  if (!workerInstance) {
    workerInstance = new Worker(new URL('../workers/edgeCompute.worker.ts', import.meta.url), {
      type: 'module',
    });
  }
  return workerInstance;
}

function runSyncLocalCompute(values: number[]): Omit<WorkerAnalyzeResponse, 'requestId'> {
  const started = performance.now();
  const series = values.length > 0 ? values : [42.6, 78.4, 64.2, 31.9, 53.1, 91.8, 47.5, 69.7];
  const n = series.length;
  const sum = series.reduce((acc, v) => acc + v, 0);
  const mean = sum / n;
  const variance = series.reduce((acc, v) => acc + (v - mean) ** 2, 0) / n;
  const stdDev = Math.sqrt(variance);
  const sorted = [...series].sort((a, b) => a - b);
  const p95 = sorted[Math.min(n - 1, Math.floor(n * 0.95))] ?? mean;
  const threshold = mean + 1.5 * stdDev;
  const anomalyCount = series.filter((v) => v > threshold).length;
  const riskIndex = Math.min(100, Math.round((anomalyCount / n) * 220 + (p95 / 100) * 35));
  return {
    recordCount: n,
    meanValue: Number(mean.toFixed(2)),
    stdDev: Number(stdDev.toFixed(2)),
    p95Value: Number(p95.toFixed(2)),
    anomalyCount,
    riskIndex,
    computeTimeMs: Number((performance.now() - started).toFixed(2)),
  };
}

async function runInEdgeWorker(values: number[]): Promise<Omit<WorkerAnalyzeResponse, 'requestId'>> {
  const worker = getEdgeWorker();
  if (!worker) {
    return runSyncLocalCompute(values);
  }

  return new Promise((resolve) => {
    const requestId = `cmp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const timer = setTimeout(() => {
      resolve(runSyncLocalCompute(values));
    }, 1500);

    const onMessage = (event: MessageEvent<WorkerAnalyzeResponse>) => {
      if (event.data?.requestId === requestId) {
        clearTimeout(timer);
        worker.removeEventListener('message', onMessage);
        resolve(event.data);
      }
    };

    worker.addEventListener('message', onMessage);
    worker.postMessage({ requestId, values });
  });
}

export async function runAdaptiveComputation(
  location: ComputeLocation,
  records: WorkspaceRecord[],
  sim: SimulationConfig,
  allowEdgeFallback = true
): Promise<ComputeAnalysisResult> {
  const started = performance.now();
  // Build a substantive numeric vector from current workspace records + harmonic window
  const baseValues = records.length > 0 ? records.map((r) => r.value) : [45, 62, 71, 38, 84, 52];
  const expandedValues: number[] = [];
  for (let i = 0; i < 40; i++) {
    for (const v of baseValues) {
      expandedValues.push(Number((v + Math.sin(i * 0.35) * 6.5).toFixed(2)));
    }
  }

  if (location === 'edge') {
    const edgeRes = await runInEdgeWorker(expandedValues);
    return {
      id: `cmp-${Date.now()}`,
      location: 'edge',
      recordCount: edgeRes.recordCount,
      meanValue: edgeRes.meanValue,
      stdDev: edgeRes.stdDev,
      p95Value: edgeRes.p95Value,
      anomalyCount: edgeRes.anomalyCount,
      riskIndex: edgeRes.riskIndex,
      networkWaitMs: 0,
      computeTimeMs: edgeRes.computeTimeMs,
      totalTimeMs: Math.max(1, Number((performance.now() - started).toFixed(1))),
      bytesTransferred: 0,
      fallbackUsed: false,
      executedAt: Date.now(),
    };
  }

  if (location === 'hybrid') {
    // Edge worker pre-aggregates summary, then sends compact 24-number digest instead of full 240+ vector
    const localDigest = await runInEdgeWorker(expandedValues);
    const compactPayload = JSON.stringify({
      values: [localDigest.meanValue, localDigest.p95Value, localDigest.stdDev, localDigest.riskIndex],
    });
    const bytes = new Blob([compactPayload]).size;

    try {
      const { response, elapsedMs } = await simulatedNetworkFetch(
        '/api/compute/analyze',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: compactPayload,
          expectedPayloadBytes: bytes,
        },
        sim,
        { bypassCache: true }
      );
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      await response.json();
      return {
        id: `cmp-${Date.now()}`,
        location: 'hybrid',
        recordCount: localDigest.recordCount,
        meanValue: localDigest.meanValue,
        stdDev: localDigest.stdDev,
        p95Value: localDigest.p95Value,
        anomalyCount: localDigest.anomalyCount,
        riskIndex: localDigest.riskIndex,
        networkWaitMs: elapsedMs,
        computeTimeMs: localDigest.computeTimeMs,
        totalTimeMs: Math.max(1, Number((performance.now() - started).toFixed(1))),
        bytesTransferred: bytes,
        fallbackUsed: false,
        executedAt: Date.now(),
      };
    } catch {
      if (!allowEdgeFallback) {
        throw new Error('Hybrid cloud verification failed under simulated network condition');
      }
      return {
        id: `cmp-${Date.now()}`,
        location: 'edge',
        recordCount: localDigest.recordCount,
        meanValue: localDigest.meanValue,
        stdDev: localDigest.stdDev,
        p95Value: localDigest.p95Value,
        anomalyCount: localDigest.anomalyCount,
        riskIndex: localDigest.riskIndex,
        networkWaitMs: 0,
        computeTimeMs: localDigest.computeTimeMs,
        totalTimeMs: Math.max(1, Number((performance.now() - started).toFixed(1))),
        bytesTransferred: 0,
        fallbackUsed: true,
        executedAt: Date.now(),
      };
    }
  }

  // Cloud mode: sends full numeric vector over the network to Express backend
  const fullPayload = JSON.stringify({ values: expandedValues });
  const bytes = new Blob([fullPayload]).size;
  try {
    const { response, elapsedMs } = await simulatedNetworkFetch(
      '/api/compute/analyze',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: fullPayload,
        expectedPayloadBytes: bytes,
      },
      sim,
      { bypassCache: true }
    );
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const cloudJson = (await response.json()) as WorkerAnalyzeResponse;
    const totalTimeMs = Math.max(1, Number((performance.now() - started).toFixed(1)));
    return {
      id: `cmp-${Date.now()}`,
      location: 'cloud',
      recordCount: cloudJson.recordCount,
      meanValue: cloudJson.meanValue,
      stdDev: cloudJson.stdDev,
      p95Value: cloudJson.p95Value,
      anomalyCount: cloudJson.anomalyCount,
      riskIndex: cloudJson.riskIndex,
      networkWaitMs: Math.max(1, Math.round(elapsedMs - cloudJson.computeTimeMs)),
      computeTimeMs: cloudJson.computeTimeMs,
      totalTimeMs,
      bytesTransferred: bytes,
      fallbackUsed: false,
      executedAt: Date.now(),
    };
  } catch (err) {
    if (!allowEdgeFallback) {
      throw err;
    }
    const fallbackRes = await runInEdgeWorker(expandedValues);
    return {
      id: `cmp-${Date.now()}`,
      location: 'edge',
      recordCount: fallbackRes.recordCount,
      meanValue: fallbackRes.meanValue,
      stdDev: fallbackRes.stdDev,
      p95Value: fallbackRes.p95Value,
      anomalyCount: fallbackRes.anomalyCount,
      riskIndex: fallbackRes.riskIndex,
      networkWaitMs: 0,
      computeTimeMs: fallbackRes.computeTimeMs,
      totalTimeMs: Math.max(1, Number((performance.now() - started).toFixed(1))),
      bytesTransferred: 0,
      fallbackUsed: true,
      executedAt: Date.now(),
    };
  }
}
