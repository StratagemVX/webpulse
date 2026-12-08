import { idbStorage } from '../storage/indexedDb';
import type {
  AdaptationPolicy,
  CompressionMode,
  FeedResponseMeta,
  MediaAssetResult,
  MediaQualityTier,
  RealBrowserMetrics,
  SimulationConfig,
  TelemetrySample,
  WorkspaceRecord,
} from '../types/webpulse';

interface NavigatorConnectionLike {
  effectiveType?: string;
  downlink?: number;
  rtt?: number;
  saveData?: boolean;
}

export class SimulatedNetworkError extends Error {
  public readonly kind: 'outage' | 'packet-loss';
  constructor(kind: 'outage' | 'packet-loss', message: string) {
    super(message);
    this.name = 'SimulatedNetworkError';
    this.kind = kind;
  }
}

export function readNavigatorConnection(): Omit<
  RealBrowserMetrics,
  'rawProbeRttMs' | 'rawProbeBandwidthKbps' | 'rawProbeUploadKbps'
> {
  const nav =
    typeof navigator !== 'undefined'
      ? (navigator as Navigator & {
          connection?: NavigatorConnectionLike;
          mozConnection?: NavigatorConnectionLike;
          webkitConnection?: NavigatorConnectionLike;
        })
      : undefined;
  const conn = nav?.connection || nav?.mozConnection || nav?.webkitConnection;

  return {
    online: typeof navigator !== 'undefined' ? navigator.onLine : true,
    apiSupported: Boolean(conn),
    effectiveType: conn?.effectiveType ?? null,
    downlinkMbps: typeof conn?.downlink === 'number' ? conn.downlink : null,
    rttMs: typeof conn?.rtt === 'number' ? conn.rtt : null,
    saveData: typeof conn?.saveData === 'boolean' ? conn.saveData : null,
    measuredAt: Date.now(),
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));
}

function computeJitterDelay(baseLatencyMs: number, jitterMs: number): number {
  if (jitterMs <= 0) return baseLatencyMs;
  const delta = (Math.random() * 2 - 1) * jitterMs;
  return Math.max(4, Math.round(baseLatencyMs + delta));
}

function computeBandwidthThrottleMs(bytes: number, bandwidthKbps: number): number {
  if (bandwidthKbps <= 0) return 4000;
  return Math.min(8000, Math.round((bytes * 8) / bandwidthKbps));
}

export async function runRawBrowserProbe(measureBandwidth = false): Promise<{
  rttMs: number | null;
  bandwidthKbps: number | null;
  uploadKbps: number | null;
  online: boolean;
}> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { rttMs: null, bandwidthKbps: null, uploadKbps: null, online: false };
  }

  try {
    const t0 = performance.now();
    const res = await fetch(`/api/probe?t=${Date.now()}`, {
      cache: 'no-store',
      headers: { 'X-WebPulse-Bypass-SW': 'true' },
    });
    if (!res.ok) {
      return { rttMs: null, bandwidthKbps: null, uploadKbps: null, online: false };
    }
    await res.json();
    const rttMs = Math.max(1, Number((performance.now() - t0).toFixed(1)));

    let bandwidthKbps: number | null = null;
    let uploadKbps: number | null = null;

    if (measureBandwidth) {
      const b0 = performance.now();
      const payloadRes = await fetch(`/api/payload-probe?kb=48&t=${Date.now()}`, {
        cache: 'no-store',
        headers: {
          'X-WebPulse-Bypass-SW': 'true',
          'X-WebPulse-No-Compress': 'true',
        },
      });
      if (payloadRes.ok) {
        const text = await payloadRes.text();
        const elapsedMs = Math.max(1, performance.now() - b0);
        const bytes = new Blob([text]).size;
        bandwidthKbps = Math.min(100000, Math.round((bytes * 8) / elapsedMs));
      }

      // Measure actual HTTP POST upload throughput
      const uploadChunk = 'U9B4E2D7C1F08356'.repeat(1536); // ~24 KB
      const uploadBytes = new Blob([uploadChunk]).size;
      const u0 = performance.now();
      const upRes = await fetch(`/api/upload-probe?t=${Date.now()}`, {
        method: 'POST',
        cache: 'no-store',
        headers: {
          'Content-Type': 'text/plain',
          'X-WebPulse-Bypass-SW': 'true',
        },
        body: uploadChunk,
      });
      if (upRes.ok) {
        await upRes.json();
        const upElapsed = Math.max(1, performance.now() - u0);
        uploadKbps = Math.min(100000, Math.round((uploadBytes * 8) / upElapsed));
      }
    }

    return { rttMs, bandwidthKbps, uploadKbps, online: true };
  } catch {
    return { rttMs: null, bandwidthKbps: null, uploadKbps: null, online: false };
  }
}

export async function sampleChannelTelemetry(
  sim: SimulationConfig,
  lastRawBrowser: RealBrowserMetrics,
  previousSample?: TelemetrySample
): Promise<{ sample: TelemetrySample; rawMetrics: RealBrowserMetrics }> {
  const navSnapshot = readNavigatorConnection();
  const shouldMeasureBw =
    Math.random() < 0.35 ||
    lastRawBrowser.rawProbeBandwidthKbps === null ||
    lastRawBrowser.rawProbeUploadKbps === null;
  const rawProbe = await runRawBrowserProbe(shouldMeasureBw);

  const rawMetrics: RealBrowserMetrics = {
    ...navSnapshot,
    rawProbeRttMs: rawProbe.rttMs ?? lastRawBrowser.rawProbeRttMs,
    rawProbeBandwidthKbps: rawProbe.bandwidthKbps ?? lastRawBrowser.rawProbeBandwidthKbps,
    rawProbeUploadKbps: rawProbe.uploadKbps ?? lastRawBrowser.rawProbeUploadKbps,
    measuredAt: Date.now(),
  };

  const browserDownlinkKbps =
    rawMetrics.downlinkMbps !== null
      ? Math.round(rawMetrics.downlinkMbps * 1000)
      : rawMetrics.rawProbeBandwidthKbps ?? 18000;
  const browserUploadKbps =
    rawMetrics.rawProbeUploadKbps ?? Math.round(browserDownlinkKbps * 0.6);

  if (!sim.enabled) {
    const effectiveOnline = rawMetrics.online && rawProbe.online;
    const measuredRtt = rawProbe.rttMs ?? rawMetrics.rttMs ?? 24;
    const jitter = previousSample ? Math.abs(measuredRtt - previousSample.rttMs) : 3;

    const sample: TelemetrySample = {
      id: `tel-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
      source: 'real-probe',
      originKind: 'measured',
      rttMs: effectiveOnline ? measuredRtt : 9999,
      jitterMs: effectiveOnline ? Number(jitter.toFixed(1)) : 0,
      bandwidthKbps: effectiveOnline ? browserDownlinkKbps : 0,
      uploadBandwidthKbps: effectiveOnline ? browserUploadKbps : 0,
      packetLossPct: effectiveOnline ? 0 : 100,
      probeSuccess: effectiveOnline,
      rawBrowserRttMs: rawProbe.rttMs,
      rawBrowserDownlinkMbps: rawMetrics.downlinkMbps,
      effectiveOnline,
    };

    return { sample, rawMetrics };
  }

  const effectiveOnline = rawMetrics.online && !sim.outage;
  if (!effectiveOnline) {
    return {
      sample: {
        id: `tel-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: Date.now(),
        source: 'simulated-channel',
        originKind: 'simulated',
        rttMs: 9999,
        jitterMs: 0,
        bandwidthKbps: 0,
        uploadBandwidthKbps: 0,
        packetLossPct: 100,
        probeSuccess: false,
        rawBrowserRttMs: rawProbe.rttMs,
        rawBrowserDownlinkMbps: rawMetrics.downlinkMbps,
        effectiveOnline: false,
      },
      rawMetrics,
    };
  }

  const simulatedDelay = computeJitterDelay(sim.latencyMs, sim.jitterMs);
  const dropped = Math.random() * 100 < sim.packetLossPct;
  const simUploadKbps =
    sim.bandwidthKbps >= 10000
      ? Math.round(sim.bandwidthKbps * 0.75)
      : Math.max(24, Math.round(sim.bandwidthKbps * 0.45));

  const sample: TelemetrySample = {
    id: `tel-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: Date.now(),
    source: 'simulated-channel',
    originKind: 'simulated',
    rttMs: simulatedDelay + (rawProbe.rttMs ?? 4),
    jitterMs: sim.jitterMs,
    bandwidthKbps: sim.bandwidthKbps,
    uploadBandwidthKbps: simUploadKbps,
    packetLossPct: sim.packetLossPct,
    probeSuccess: !dropped,
    rawBrowserRttMs: rawProbe.rttMs,
    rawBrowserDownlinkMbps: rawMetrics.downlinkMbps,
    effectiveOnline: true,
  };

  return { sample, rawMetrics };
}

export async function simulatedNetworkFetch(
  input: string,
  init: RequestInit & { expectedPayloadBytes?: number } = {},
  sim: SimulationConfig,
  options: { bypassCache?: boolean; allowStaleFallback?: boolean } = {}
): Promise<{ response: Response; elapsedMs: number; simDropped: boolean }> {
  const started = performance.now();

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new SimulatedNetworkError('outage', 'Browser navigator.onLine is false');
  }

  if (sim.enabled && sim.outage) {
    if (!options.bypassCache) {
      const headers = new Headers(init.headers);
      headers.set('X-WebPulse-Sim-Outage', 'true');
      const swRes = await fetch(input, { ...init, headers });
      if (swRes.ok) {
        return {
          response: swRes,
          elapsedMs: Math.round(performance.now() - started),
          simDropped: false,
        };
      }
    }
    throw new SimulatedNetworkError('outage', 'Simulated Network Outage active');
  }

  if (sim.enabled) {
    const rttDelay = computeJitterDelay(sim.latencyMs, sim.jitterMs);
    await sleep(rttDelay);

    if (Math.random() * 100 < sim.packetLossPct) {
      throw new SimulatedNetworkError(
        'packet-loss',
        `Simulated packet drop (${sim.packetLossPct}% loss profile)`
      );
    }
  }

  const headers = new Headers(init.headers);
  if (options.bypassCache) {
    headers.set('X-WebPulse-Bypass-SW', 'true');
  }

  const response = await fetch(input, { ...init, headers });

  if (sim.enabled) {
    const headerLen = Number(response.headers.get('Content-Length') || 0);
    const bytes = headerLen || init.expectedPayloadBytes || 2048;
    const throttleMs = computeBandwidthThrottleMs(bytes, sim.bandwidthKbps);
    if (throttleMs > 0) {
      await sleep(Math.min(4000, throttleMs));
    }
  }

  return {
    response,
    elapsedMs: Math.max(1, Math.round(performance.now() - started)),
    simDropped: false,
  };
}

export async function fetchWorkspaceFeed(
  policy: AdaptationPolicy,
  sim: SimulationConfig,
  lastKnownVersion: number
): Promise<FeedResponseMeta> {
  const started = performance.now();
  const mode: CompressionMode = policy.adaptiveEnabled ? policy.compressionMode : 'full';
  const bypassCache = !policy.adaptiveEnabled || policy.cacheStrategy === 'network-first';

  if (policy.adaptiveEnabled && policy.cacheStrategy === 'offline-only') {
    const cached = await idbStorage.getApiCache('workspace-feed');
    if (cached) {
      return {
        mode: cached.mode,
        records: cached.records,
        version: cached.version,
        uncompressedBytes: cached.bytes,
        transferredBytes: 0,
        latencyMs: Math.max(1, Math.round(performance.now() - started)),
        fromCache: true,
        cacheSource: 'indexeddb',
        compressionRatioPct: 100,
      };
    }
  }

  const url = `/api/feed?mode=${mode}&since=${mode === 'delta' ? lastKnownVersion : 0}&t=${Date.now()}`;
  const headers: Record<string, string> = {};
  if (!policy.adaptiveEnabled) {
    headers['X-WebPulse-No-Compress'] = 'true';
  }

  try {
    const { response, elapsedMs } = await simulatedNetworkFetch(
      url,
      {
        method: 'GET',
        headers,
        expectedPayloadBytes: mode === 'full' ? 42000 : mode === 'compact' ? 2800 : 1200,
      },
      sim,
      { bypassCache: !policy.adaptiveEnabled }
    );

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const rawText = await response.text();
    const parsed = JSON.parse(rawText) as {
      mode: CompressionMode;
      version: number;
      records: WorkspaceRecord[];
    };

    const uncompressedBytes = Number(
      response.headers.get('X-Payload-Uncompressed-Bytes') || new Blob([rawText]).size
    );
    const contentLen = Number(response.headers.get('Content-Length') || 0);
    const transferredBytes =
      contentLen > 0
        ? contentLen
        : policy.adaptiveEnabled
          ? Math.round(new Blob([rawText]).size * 0.34)
          : uncompressedBytes;

    const swCacheHeader = response.headers.get('X-WebPulse-SW-Cache');
    const fromSw = Boolean(swCacheHeader);

    let finalRecords = parsed.records;
    if (mode === 'delta') {
      const existing = await idbStorage.getApiCache('workspace-feed');
      if (existing) {
        const map = new Map(existing.records.map((r) => [r.id, r]));
        for (const upd of parsed.records) {
          map.set(upd.id, upd);
        }
        finalRecords = Array.from(map.values()).sort((a, b) => b.updatedAt - a.updatedAt);
      }
    }

    if (policy.adaptiveEnabled) {
      await idbStorage.saveApiCache({
        key: 'workspace-feed',
        mode,
        version: parsed.version,
        records: finalRecords,
        bytes: uncompressedBytes,
        cachedAt: Date.now(),
      });
    }

    const compressionRatioPct =
      uncompressedBytes > 0
        ? Math.max(0, Math.round((1 - transferredBytes / uncompressedBytes) * 100))
        : 0;

    return {
      mode,
      records: finalRecords,
      version: parsed.version,
      uncompressedBytes,
      transferredBytes,
      latencyMs: elapsedMs,
      fromCache: fromSw,
      cacheSource: fromSw ? 'service-worker' : 'network',
      compressionRatioPct,
    };
  } catch (err) {
    if (policy.adaptiveEnabled && !bypassCache) {
      const cached = await idbStorage.getApiCache('workspace-feed');
      if (cached) {
        return {
          mode: cached.mode,
          records: cached.records,
          version: cached.version,
          uncompressedBytes: cached.bytes,
          transferredBytes: 0,
          latencyMs: Math.max(1, Math.round(performance.now() - started)),
          fromCache: true,
          cacheSource: 'indexeddb',
          compressionRatioPct: 100,
        };
      }
    }
    throw err;
  }
}

export async function fetchAdaptiveMediaAsset(
  assetId: string,
  tier: MediaQualityTier,
  policy: AdaptationPolicy,
  sim: SimulationConfig
): Promise<MediaAssetResult> {
  const started = performance.now();

  if (policy.adaptiveEnabled && (policy.cacheStrategy === 'cache-first' || policy.cacheStrategy === 'offline-only')) {
    const exact = await idbStorage.getMediaCache(assetId, tier);
    if (exact) {
      const blob = new Blob([exact.svgText], { type: 'image/svg+xml' });
      return {
        assetId,
        requestedTier: tier,
        deliveredTier: exact.tier,
        imageUrl: `/api/media/${assetId}?quality=${exact.tier}`,
        objectUrl: URL.createObjectURL(blob),
        bytes: exact.bytes,
        loadTimeMs: Math.max(1, Math.round(performance.now() - started)),
        fromCache: true,
        cacheLayer: 'indexeddb',
        width: exact.width,
        height: exact.height,
      };
    }
    if (policy.cacheStrategy === 'offline-only') {
      const best = await idbStorage.getBestCachedMedia(assetId);
      if (best) {
        const blob = new Blob([best.svgText], { type: 'image/svg+xml' });
        return {
          assetId,
          requestedTier: tier,
          deliveredTier: best.tier,
          imageUrl: `/api/media/${assetId}?quality=${best.tier}`,
          objectUrl: URL.createObjectURL(blob),
          bytes: best.bytes,
          loadTimeMs: Math.max(1, Math.round(performance.now() - started)),
          fromCache: true,
          cacheLayer: 'indexeddb',
          width: best.width,
          height: best.height,
        };
      }
    }
  }

  const tierExpectedBytes: Record<MediaQualityTier, number> = {
    ultra: 190000,
    high: 75000,
    medium: 24000,
    low: 5500,
    placeholder: 1200,
  };

  const url = `/api/media/${assetId}?quality=${tier}`;
  try {
    const { response, elapsedMs } = await simulatedNetworkFetch(
      url,
      {
        method: 'GET',
        expectedPayloadBytes: tierExpectedBytes[tier],
      },
      sim,
      { bypassCache: !policy.adaptiveEnabled }
    );

    if (!response.ok) {
      throw new Error(`Media HTTP ${response.status}`);
    }

    const svgText = await response.text();
    const bytes = Number(response.headers.get('X-Media-Bytes') || new Blob([svgText]).size);
    const width = Number(response.headers.get('X-Media-Width') || 640);
    const height = Number(response.headers.get('X-Media-Height') || 360);
    const fromSw = Boolean(response.headers.get('X-WebPulse-SW-Cache'));

    if (policy.adaptiveEnabled) {
      await idbStorage.saveMediaCache({
        cacheKey: `${assetId}:${tier}`,
        assetId,
        tier,
        svgText,
        bytes,
        width,
        height,
        cachedAt: Date.now(),
      });
    }

    const blob = new Blob([svgText], { type: 'image/svg+xml' });
    return {
      assetId,
      requestedTier: tier,
      deliveredTier: tier,
      imageUrl: url,
      objectUrl: URL.createObjectURL(blob),
      bytes,
      loadTimeMs: elapsedMs,
      fromCache: fromSw,
      cacheLayer: fromSw ? 'service-worker' : 'network',
      width,
      height,
    };
  } catch (err) {
    if (policy.adaptiveEnabled) {
      const fallback = await idbStorage.getBestCachedMedia(assetId);
      if (fallback) {
        const blob = new Blob([fallback.svgText], { type: 'image/svg+xml' });
        return {
          assetId,
          requestedTier: tier,
          deliveredTier: fallback.tier,
          imageUrl: `/api/media/${assetId}?quality=${fallback.tier}`,
          objectUrl: URL.createObjectURL(blob),
          bytes: fallback.bytes,
          loadTimeMs: Math.max(1, Math.round(performance.now() - started)),
          fromCache: true,
          cacheLayer: 'indexeddb',
          width: fallback.width,
          height: fallback.height,
        };
      }
    }
    throw err;
  }
}

export async function executePrefetchBundle(
  sim: SimulationConfig
): Promise<{ bytes: number; assetsWarmed: number; durationMs: number }> {
  const started = performance.now();
  const { response } = await simulatedNetworkFetch(
    `/api/prefetch-bundle?t=${Date.now()}`,
    { method: 'GET', expectedPayloadBytes: 4500 },
    sim,
    { bypassCache: false }
  );

  if (!response.ok) {
    throw new Error(`Prefetch failed (${response.status})`);
  }

  const rawText = await response.text();
  const data = JSON.parse(rawText) as {
    version: number;
    records: WorkspaceRecord[];
    assetsToWarm: string[];
  };
  const bytes = new Blob([rawText]).size;

  await idbStorage.savePrefetchBundle({
    key: 'critical-bundle',
    version: data.version,
    records: data.records,
    assetsToWarm: data.assetsToWarm,
    bytes,
    prefetchedAt: Date.now(),
  });

  let assetsWarmed = 0;
  for (const assetId of ['topology-heatmap', 'spectrum-waterfall', 'edge-cluster-map']) {
    try {
      const mediaRes = await simulatedNetworkFetch(
        `/api/media/${assetId}?quality=low`,
        { method: 'GET', expectedPayloadBytes: 5500 },
        sim
      );
      if (mediaRes.response.ok) {
        const svgText = await mediaRes.response.text();
        await idbStorage.saveMediaCache({
          cacheKey: `${assetId}:low`,
          assetId,
          tier: 'low',
          svgText,
          bytes: new Blob([svgText]).size,
          width: 320,
          height: 180,
          cachedAt: Date.now(),
        });
        assetsWarmed += 1;
      }
    } catch {
      // best effort
    }
  }

  return {
    bytes,
    assetsWarmed,
    durationMs: Math.max(1, Math.round(performance.now() - started)),
  };
}
