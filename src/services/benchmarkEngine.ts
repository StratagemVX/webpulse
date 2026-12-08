import { idbStorage } from '../storage/indexedDb';
import type {
  AdaptationPolicy,
  BenchmarkRun,
  BenchmarkSideMetrics,
  BenchmarkStepResult,
  SimulationConfig,
  TelemetrySample,
  WorkspaceRecord,
} from '../types/webpulse';
import { BASELINE_POLICY, deriveProactivePolicy, INITIAL_ADAPTIVE_POLICY } from './adaptationEngine';
import { runAdaptiveComputation } from './computeEngine';
import {
  executePrefetchBundle,
  fetchAdaptiveMediaAsset,
  fetchWorkspaceFeed,
} from './networkTransport';
import { evaluateNetworkPrediction } from './predictionEngine';
import { dispatchOrQueueMutation, flushRequestQueue } from './requestQueue';

export interface BenchmarkProgress {
  phaseLabel: string;
  completedSteps: number;
  totalSteps: number;
  mode: 'baseline' | 'adaptive';
}

interface BenchmarkStepSpec {
  label: string;
  phase: BenchmarkStepResult['phase'];
  kind: 'feed' | 'media' | 'compute' | 'mutation' | 'recovery-flush';
  simState: SimulationConfig;
}

const BENCHMARK_SCENARIO: BenchmarkStepSpec[] = [
  {
    label: 'Initial Workspace Feed Sync',
    phase: 'healthy',
    kind: 'feed',
    simState: { enabled: true, presetId: 'bench', latencyMs: 28, jitterMs: 6, bandwidthKbps: 16000, packetLossPct: 0, outage: false, rampActive: false, rampStage: '', rampProgressPct: 0 },
  },
  {
    label: 'Primary Topology Media Load',
    phase: 'healthy',
    kind: 'media',
    simState: { enabled: true, presetId: 'bench', latencyMs: 40, jitterMs: 10, bandwidthKbps: 12000, packetLossPct: 0, outage: false, rampActive: false, rampStage: '', rampProgressPct: 0 },
  },
  {
    label: 'Degrading Feed & Early Prefetch',
    phase: 'degrading',
    kind: 'feed',
    simState: { enabled: true, presetId: 'bench', latencyMs: 230, jitterMs: 55, bandwidthKbps: 850, packetLossPct: 3, outage: false, rampActive: false, rampStage: '', rampProgressPct: 0 },
  },
  {
    label: 'Congested Media Stream Load',
    phase: 'degrading',
    kind: 'media',
    simState: { enabled: true, presetId: 'bench', latencyMs: 360, jitterMs: 95, bandwidthKbps: 380, packetLossPct: 8, outage: false, rampActive: false, rampStage: '', rampProgressPct: 0 },
  },
  {
    label: 'Heavy Anomaly Analytics Compute',
    phase: 'degrading',
    kind: 'compute',
    simState: { enabled: true, presetId: 'bench', latencyMs: 440, jitterMs: 120, bandwidthKbps: 300, packetLossPct: 12, outage: false, rampActive: false, rampStage: '', rampProgressPct: 0 },
  },
  {
    label: 'Outage Feed Read',
    phase: 'outage',
    kind: 'feed',
    simState: { enabled: true, presetId: 'bench', latencyMs: 1200, jitterMs: 0, bandwidthKbps: 32, packetLossPct: 100, outage: true, rampActive: false, rampStage: '', rampProgressPct: 0 },
  },
  {
    label: 'Outage Critical State Mutation',
    phase: 'outage',
    kind: 'mutation',
    simState: { enabled: true, presetId: 'bench', latencyMs: 1200, jitterMs: 0, bandwidthKbps: 32, packetLossPct: 100, outage: true, rampActive: false, rampStage: '', rampProgressPct: 0 },
  },
  {
    label: 'Outage Analytics Computation',
    phase: 'outage',
    kind: 'compute',
    simState: { enabled: true, presetId: 'bench', latencyMs: 1200, jitterMs: 0, bandwidthKbps: 32, packetLossPct: 100, outage: true, rampActive: false, rampStage: '', rampProgressPct: 0 },
  },
  {
    label: 'Recovery Sync & Queue Replay',
    phase: 'recovery',
    kind: 'recovery-flush',
    simState: { enabled: true, presetId: 'bench', latencyMs: 38, jitterMs: 8, bandwidthKbps: 15000, packetLossPct: 0, outage: false, rampActive: false, rampStage: '', rampProgressPct: 0 },
  },
];

function summarizeSide(
  results: Array<{
    durationMs: number;
    success: boolean;
    bytes: number;
    cacheHit: boolean;
    queuedRecovered: number;
    computeSavedMs: number;
  }>,
  timeToUsableContentMs: number,
  requestRecoveryTimeMs: number
): BenchmarkSideMetrics {
  const totalRequests = results.length;
  const successfulRequests = results.filter((r) => r.success).length;
  const failedRequests = totalRequests - successfulRequests;
  const totalDurationMs = results.reduce((acc, r) => acc + r.durationMs, 0);
  const totalBytesTransferred = results.reduce((acc, r) => acc + r.bytes, 0);
  const sortedLat = [...results].map((r) => r.durationMs).sort((a, b) => a - b);
  const avgLatencyMs = Math.round(totalDurationMs / Math.max(1, totalRequests));
  const p95LatencyMs = sortedLat[Math.min(sortedLat.length - 1, Math.floor(sortedLat.length * 0.95))] ?? avgLatencyMs;
  const cacheHits = results.filter((r) => r.cacheHit).length;
  const queuedMutationsRecovered = results.reduce((acc, r) => acc + r.queuedRecovered, 0);
  const computeTimeSavedMs = results.reduce((acc, r) => acc + r.computeSavedMs, 0);

  return {
    totalDurationMs: Math.round(totalDurationMs),
    totalRequests,
    successfulRequests,
    failedRequests,
    successRatePct: Math.round((successfulRequests / Math.max(1, totalRequests)) * 100),
    totalBytesTransferred,
    avgLatencyMs,
    p95LatencyMs,
    cacheHits,
    cacheHitRatioPct: Math.round((cacheHits / Math.max(1, totalRequests)) * 100),
    queuedMutationsRecovered,
    computeTimeSavedMs: Math.round(computeTimeSavedMs),
    timeToUsableContentMs: Math.round(timeToUsableContentMs),
    requestRecoveryTimeMs: Math.round(requestRecoveryTimeMs),
  };
}

function makeTelemetryFromSim(sim: SimulationConfig, idx: number): TelemetrySample {
  return {
    id: `bench-tel-${idx}-${Date.now()}`,
    timestamp: Date.now(),
    source: 'simulated-channel',
    originKind: 'simulated',
    rttMs: sim.outage ? 9999 : sim.latencyMs,
    jitterMs: sim.jitterMs,
    bandwidthKbps: sim.outage ? 0 : sim.bandwidthKbps,
    uploadBandwidthKbps: sim.outage ? 0 : Math.round(sim.bandwidthKbps * 0.5),
    packetLossPct: sim.packetLossPct,
    probeSuccess: !sim.outage && sim.packetLossPct < 50,
    rawBrowserRttMs: 12,
    rawBrowserDownlinkMbps: 20,
    effectiveOnline: !sim.outage,
  };
}

export async function runRealComparisonBenchmark(
  records: WorkspaceRecord[],
  onProgress: (progress: BenchmarkProgress) => void
): Promise<BenchmarkRun> {
  const startedAt = Date.now();
  const totalSteps = BENCHMARK_SCENARIO.length * 2;
  let completedSteps = 0;

  const baselineDetails: Array<{
    durationMs: number;
    success: boolean;
    bytes: number;
    cacheHit: boolean;
    queuedRecovered: number;
    computeSavedMs: number;
    source: string;
  }> = [];

  const adaptiveDetails: Array<{
    durationMs: number;
    success: boolean;
    bytes: number;
    cacheHit: boolean;
    queuedRecovered: number;
    computeSavedMs: number;
    source: string;
  }> = [];

  // 1. Run REACTIVE APPLICATION (baseline, unadapted) pass
  for (let i = 0; i < BENCHMARK_SCENARIO.length; i++) {
    const spec = BENCHMARK_SCENARIO[i];
    onProgress({
      phaseLabel: `Reactive App (Baseline): ${spec.label}`,
      completedSteps,
      totalSteps,
      mode: 'baseline',
    });

    const t0 = performance.now();
    let success = false;
    let bytes = 0;
    let source = 'network-failed';

    try {
      if (spec.kind === 'feed') {
        const feed = await fetchWorkspaceFeed(BASELINE_POLICY, spec.simState, 0);
        bytes = feed.transferredBytes;
        success = true;
        source = feed.cacheSource;
      } else if (spec.kind === 'media') {
        const media = await fetchAdaptiveMediaAsset('topology-heatmap', 'ultra', BASELINE_POLICY, spec.simState);
        bytes = media.bytes;
        success = true;
        source = media.cacheLayer;
        if (media.objectUrl) URL.revokeObjectURL(media.objectUrl);
      } else if (spec.kind === 'compute') {
        const cmp = await runAdaptiveComputation('cloud', records, spec.simState, false);
        bytes = cmp.bytesTransferred;
        success = true;
        source = 'cloud';
      } else if (spec.kind === 'mutation') {
        const mut = await dispatchOrQueueMutation(
          {
            endpoint: '/api/workspace/mutate',
            priority: 'critical',
            payload: { title: `Bench-Reactive-${i}`, value: 61.5 },
          },
          spec.simState,
          false
        );
        success = mut.deliveredImmediately;
        bytes = mut.deliveredImmediately ? 180 : 0;
        source = mut.deliveredImmediately ? 'network' : 'dropped';
      } else if (spec.kind === 'recovery-flush') {
        const feed = await fetchWorkspaceFeed(BASELINE_POLICY, spec.simState, 0);
        bytes = feed.transferredBytes;
        success = true;
        source = 'network (lost prior mutation)';
      }
    } catch {
      success = false;
      source = 'failed';
    }

    const durationMs = Math.max(1, Math.round(performance.now() - t0));
    baselineDetails.push({
      durationMs,
      success,
      bytes,
      cacheHit: false,
      queuedRecovered: 0,
      computeSavedMs: 0,
      source,
    });
    completedSteps += 1;
  }

  // 2. Run WEBPULSE (predictive adaptive) pass
  let adaptivePolicy: AdaptationPolicy = { ...INITIAL_ADAPTIVE_POLICY };
  const simHistory: TelemetrySample[] = [];
  let cachedVersion = 0;

  for (let i = 0; i < BENCHMARK_SCENARIO.length; i++) {
    const spec = BENCHMARK_SCENARIO[i];
    onProgress({
      phaseLabel: `WebPulse Adaptive: ${spec.label}`,
      completedSteps,
      totalSteps,
      mode: 'adaptive',
    });

    const sample = makeTelemetryFromSim(spec.simState, i);
    simHistory.push(sample);
    const prediction = evaluateNetworkPrediction(simHistory);
    const derived = deriveProactivePolicy(adaptivePolicy, prediction, sample);
    adaptivePolicy = derived.next;

    if (spec.phase === 'degrading' && adaptivePolicy.prefetchEnabled && i === 2) {
      try {
        await executePrefetchBundle(spec.simState);
      } catch {
        // best effort prefetch
      }
    }

    const t0 = performance.now();
    let success = false;
    let bytes = 0;
    let cacheHit = false;
    let queuedRecovered = 0;
    let computeSavedMs = 0;
    let source = 'adaptive';

    try {
      if (spec.kind === 'feed') {
        const feed = await fetchWorkspaceFeed(adaptivePolicy, spec.simState, cachedVersion);
        cachedVersion = feed.version;
        bytes = feed.transferredBytes;
        cacheHit = feed.fromCache;
        success = true;
        source = feed.fromCache ? `${feed.cacheSource}-cache` : `${feed.mode}-wire`;
      } else if (spec.kind === 'media') {
        const media = await fetchAdaptiveMediaAsset(
          'topology-heatmap',
          adaptivePolicy.mediaQuality,
          adaptivePolicy,
          spec.simState
        );
        bytes = media.fromCache ? 0 : media.bytes;
        cacheHit = media.fromCache;
        success = true;
        source = `${media.deliveredTier}/${media.cacheLayer}`;
        if (media.objectUrl) URL.revokeObjectURL(media.objectUrl);
      } else if (spec.kind === 'compute') {
        const cmp = await runAdaptiveComputation(adaptivePolicy.computeLocation, records, spec.simState, true);
        bytes = cmp.bytesTransferred;
        success = true;
        const baseStepMs = baselineDetails[i]?.durationMs ?? 450;
        computeSavedMs = Math.max(0, baseStepMs - cmp.totalTimeMs);
        source = cmp.fallbackUsed ? 'edge-fallback' : cmp.location;
      } else if (spec.kind === 'mutation') {
        const mut = await dispatchOrQueueMutation(
          {
            endpoint: '/api/workspace/mutate',
            priority: 'critical',
            payload: { title: `Bench-WebPulse-${i}`, value: 73.2 },
          },
          spec.simState,
          true,
          prediction.state
        );
        success = mut.deliveredImmediately || Boolean(mut.queuedItem);
        bytes = mut.deliveredImmediately ? 180 : 0;
        cacheHit = Boolean(mut.queuedItem);
        source = mut.queuedItem ? 'idb-queued' : 'network';
      } else if (spec.kind === 'recovery-flush') {
        const flushed = await flushRequestQueue(spec.simState);
        const feed = await fetchWorkspaceFeed(adaptivePolicy, spec.simState, cachedVersion);
        queuedRecovered = flushed.flushedCount;
        bytes = feed.transferredBytes + flushed.flushedCount * 180;
        success = true;
        source = `synced(${flushed.flushedCount} replayed)`;
      }
    } catch {
      success = false;
      source = 'failed';
    }

    const durationMs = Math.max(1, Math.round(performance.now() - t0));
    adaptiveDetails.push({
      durationMs,
      success,
      bytes,
      cacheHit,
      queuedRecovered,
      computeSavedMs,
      source,
    });
    completedSteps += 1;
  }

  const steps: BenchmarkStepResult[] = BENCHMARK_SCENARIO.map((spec, idx) => ({
    stepIndex: idx + 1,
    label: spec.label,
    phase: spec.phase,
    baselineDurationMs: baselineDetails[idx].durationMs,
    adaptiveDurationMs: adaptiveDetails[idx].durationMs,
    baselineSuccess: baselineDetails[idx].success,
    adaptiveSuccess: adaptiveDetails[idx].success,
    baselineBytes: baselineDetails[idx].bytes,
    adaptiveBytes: adaptiveDetails[idx].bytes,
    baselineSource: baselineDetails[idx].source,
    adaptiveSource: adaptiveDetails[idx].source,
  }));

  // Time to usable content = initial feed + primary media render (steps 0 + 1)
  const baselineUsableMs = (baselineDetails[0]?.durationMs ?? 0) + (baselineDetails[1]?.durationMs ?? 0);
  const adaptiveUsableMs = (adaptiveDetails[0]?.durationMs ?? 0) + (adaptiveDetails[1]?.durationMs ?? 0);
  // Request recovery time = recovery step duration (step 8)
  const baselineRecoveryMs = baselineDetails[8]?.durationMs ?? 0;
  const adaptiveRecoveryMs = adaptiveDetails[8]?.durationMs ?? 0;

  const baseline = summarizeSide(baselineDetails, baselineUsableMs, baselineRecoveryMs);
  const adaptive = summarizeSide(adaptiveDetails, adaptiveUsableMs, adaptiveRecoveryMs);

  const latencyReductionPct =
    baseline.avgLatencyMs > 0
      ? Math.round(((baseline.avgLatencyMs - adaptive.avgLatencyMs) / baseline.avgLatencyMs) * 100)
      : 0;
  const bandwidthSavedPct =
    baseline.totalBytesTransferred > 0
      ? Math.round(
          ((baseline.totalBytesTransferred - adaptive.totalBytesTransferred) / baseline.totalBytesTransferred) * 100
        )
      : 0;
  const reliabilityGainPct = adaptive.successRatePct - baseline.successRatePct;
  const totalTimeSavedMs = baseline.totalDurationMs - adaptive.totalDurationMs;

  const run: BenchmarkRun = {
    id: `bench-${startedAt}`,
    startedAt,
    completedAt: Date.now(),
    scenarioName: 'Reactive Application vs. WebPulse (Deterministic Profile)',
    simulatedProfileLabel: 'SIMULATED DETERMINISTIC PROFILE · REAL HTTP & IDB/SW EXECUTION',
    baseline,
    adaptive,
    steps,
    improvementSummary: {
      latencyReductionPct,
      bandwidthSavedPct,
      reliabilityGainPct,
      totalTimeSavedMs,
    },
  };

  await idbStorage.saveBenchmarkRun(run);
  onProgress({
    phaseLabel: 'Benchmark Complete',
    completedSteps: totalSteps,
    totalSteps,
    mode: 'adaptive',
  });

  return run;
}
