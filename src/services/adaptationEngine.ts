import type {
  AdaptationPolicy,
  CompressionMode,
  ComputeLocation,
  MediaQualityTier,
  PredictionResult,
  TelemetrySample,
} from '../types/webpulse';

export const BASELINE_POLICY: AdaptationPolicy = {
  adaptiveEnabled: false,
  autoMode: false,
  mediaQuality: 'ultra',
  compressionMode: 'full',
  syncIntervalMs: 2500,
  prefetchEnabled: false,
  prefetchDepth: 0,
  computeLocation: 'cloud',
  cacheStrategy: 'network-first',
  batchApiCalls: false,
  activeReason: 'Baseline mode: proactive adaptation disabled (full payloads, cloud-only, no prefetch/offline fallback)',
  lastAdaptedAt: Date.now(),
};

export const INITIAL_ADAPTIVE_POLICY: AdaptationPolicy = {
  adaptiveEnabled: true,
  autoMode: true,
  mediaQuality: 'ultra',
  compressionMode: 'compact',
  syncIntervalMs: 2500,
  prefetchEnabled: true,
  prefetchDepth: 3,
  computeLocation: 'cloud',
  cacheStrategy: 'stale-while-revalidate',
  batchApiCalls: false,
  activeReason: 'Link healthy: optimal throughput with background prefetching active',
  lastAdaptedAt: Date.now(),
};

export interface PolicyTransition {
  field: string;
  from: string;
  to: string;
}

export function deriveProactivePolicy(
  current: AdaptationPolicy,
  prediction: PredictionResult,
  latestSample?: TelemetrySample
): { next: AdaptationPolicy; transitions: PolicyTransition[] } {
  if (!current.adaptiveEnabled) {
    const next: AdaptationPolicy = {
      ...BASELINE_POLICY,
      lastAdaptedAt: current.lastAdaptedAt,
    };
    return { next, transitions: diffPolicies(current, next) };
  }

  if (!current.autoMode) {
    return { next: current, transitions: [] };
  }

  const bw = latestSample?.bandwidthKbps ?? 10000;
  const rtt = latestSample?.rttMs ?? 35;

  let mediaQuality: MediaQualityTier = 'ultra';
  let compressionMode: CompressionMode = 'compact';
  let syncIntervalMs = 2500;
  let prefetchEnabled = true;
  let prefetchDepth = 3;
  let computeLocation: ComputeLocation = 'cloud';
  let cacheStrategy: AdaptationPolicy['cacheStrategy'] = 'stale-while-revalidate';
  let batchApiCalls = false;
  let activeReason = 'Healthy channel: high-fidelity media, fast sync, cloud compute, proactive prefetch ready.';

  if (prediction.state === 'offline') {
    mediaQuality = 'placeholder';
    compressionMode = 'delta';
    syncIntervalMs = 0; // Paused until online
    prefetchEnabled = false;
    prefetchDepth = 0;
    computeLocation = 'edge';
    cacheStrategy = 'offline-only';
    batchApiCalls = true;
    activeReason = 'Offline/outage active: serving IndexedDB & SW caches, offloading compute to Edge Worker, queuing mutations.';
  } else if (prediction.state === 'critical') {
    mediaQuality = 'low';
    compressionMode = 'delta';
    syncIntervalMs = 15000;
    prefetchEnabled = false;
    prefetchDepth = 0;
    computeLocation = 'edge';
    cacheStrategy = 'cache-first';
    batchApiCalls = true;
    activeReason = `Critical degradation (Risk ${prediction.riskScore}%): downgraded to low-data media, delta payloads, edge compute & cache-first.`;
  } else if (prediction.state === 'degrading') {
    mediaQuality = bw < 800 ? 'low' : 'medium';
    compressionMode = 'delta';
    syncIntervalMs = 8000;
    // Proactive emergency prefetch if we still have a few seconds before collapse
    const windowSec = prediction.predictedWindowSeconds ?? 15;
    prefetchEnabled = windowSec >= 4 && bw >= 250;
    prefetchDepth = prefetchEnabled ? 2 : 0;
    computeLocation = rtt > 220 ? 'edge' : 'hybrid';
    cacheStrategy = 'cache-first';
    batchApiCalls = true;
    activeReason = `Predicted degradation${prediction.predictedWindowSeconds ? ` (~${prediction.predictedWindowSeconds}s horizon)` : ''}: proactively warming critical cache, switching to ${computeLocation} compute & delta sync.`;
  } else if (prediction.state === 'watch') {
    mediaQuality = bw < 2500 ? 'medium' : 'high';
    compressionMode = 'compact';
    syncIntervalMs = 4500;
    prefetchEnabled = true;
    prefetchDepth = 3;
    computeLocation = 'hybrid';
    cacheStrategy = 'stale-while-revalidate';
    batchApiCalls = true;
    activeReason = `Early drift detected (${prediction.confidenceScore}% conf): pre-warming essential bundles, stepping media to ${mediaQuality}, enabling API batching.`;
  } else {
    mediaQuality = bw > 6000 ? 'ultra' : bw > 2200 ? 'high' : 'medium';
    compressionMode = bw > 8000 ? 'compact' : 'compact';
    syncIntervalMs = 2500;
    prefetchEnabled = true;
    prefetchDepth = 3;
    computeLocation = 'cloud';
    cacheStrategy = 'stale-while-revalidate';
    batchApiCalls = false;
    activeReason = `Channel optimal (${Math.round(rtt)}ms RTT, ${(bw / 1000).toFixed(1)} Mbps): ${mediaQuality} media, cloud compute, 2.5s sync.`;
  }

  const candidate: AdaptationPolicy = {
    adaptiveEnabled: true,
    autoMode: true,
    mediaQuality,
    compressionMode,
    syncIntervalMs,
    prefetchEnabled,
    prefetchDepth,
    computeLocation,
    cacheStrategy,
    batchApiCalls,
    activeReason,
    lastAdaptedAt: current.lastAdaptedAt,
  };

  const transitions = diffPolicies(current, candidate);
  if (transitions.length > 0) {
    candidate.lastAdaptedAt = Date.now();
  }

  return { next: candidate, transitions };
}

function diffPolicies(prev: AdaptationPolicy, next: AdaptationPolicy): PolicyTransition[] {
  const fields: Array<keyof AdaptationPolicy> = [
    'adaptiveEnabled',
    'mediaQuality',
    'compressionMode',
    'syncIntervalMs',
    'prefetchEnabled',
    'computeLocation',
    'cacheStrategy',
    'batchApiCalls',
  ];
  const diffs: PolicyTransition[] = [];
  for (const field of fields) {
    if (prev[field] !== next[field]) {
      diffs.push({
        field: String(field),
        from: String(prev[field]),
        to: String(next[field]),
      });
    }
  }
  return diffs;
}
