import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  BASELINE_POLICY,
  deriveProactivePolicy,
  INITIAL_ADAPTIVE_POLICY,
} from '../services/adaptationEngine';
import { BenchmarkProgress, runRealComparisonBenchmark } from '../services/benchmarkEngine';
import { runAdaptiveComputation } from '../services/computeEngine';
import {
  executePrefetchBundle,
  fetchAdaptiveMediaAsset,
  fetchWorkspaceFeed,
  readNavigatorConnection,
  sampleChannelTelemetry,
} from '../services/networkTransport';
import { evaluateNetworkPrediction, HysteresisTracker } from '../services/predictionEngine';
import { dispatchOrQueueMutation, flushRequestQueue } from '../services/requestQueue';
import { RAMP_TIMELINE_STAGES, SIMULATION_PRESETS } from '../services/simulationPresets';
import { swBridge } from '../services/swBridge';
import { idbStorage } from '../storage/indexedDb';
import type {
  AdaptationDecisionRecord,
  AdaptationPolicy,
  BenchmarkRun,
  CacheStats,
  ComputeAnalysisResult,
  ComputeLocation,
  EventLogEntry,
  FeedResponseMeta,
  MediaAssetResult,
  MediaQualityTier,
  PredictionResult,
  PredictionTimelinePoint,
  QueuedRequest,
  RealBrowserMetrics,
  RequestPriority,
  ResourcePriorityItem,
  SimulationConfig,
  StorageQuotaInfo,
  TelemetrySample,
  WorkspaceRecord,
} from '../types/webpulse';

export interface DemoModeState {
  active: boolean;
  stepIndex: number;
  totalSteps: number;
  title: string;
  caption: string;
  scenarioLabel: string;
}

interface WebPulseContextValue {
  rawBrowser: RealBrowserMetrics;
  simConfig: SimulationConfig;
  telemetryHistory: TelemetrySample[];
  prediction: PredictionResult;
  predictionTimeline: PredictionTimelinePoint[];
  policy: AdaptationPolicy;
  decisionLog: AdaptationDecisionRecord[];
  resourcePriorities: ResourcePriorityItem[];
  storageQuota: StorageQuotaInfo;
  records: WorkspaceRecord[];
  lastFeedMeta: FeedResponseMeta | null;
  queue: QueuedRequest[];
  cacheStats: CacheStats;
  logs: EventLogEntry[];
  mediaPreviews: Record<string, MediaAssetResult>;
  lastComputeResult: ComputeAnalysisResult | null;
  benchmarkRuns: BenchmarkRun[];
  benchmarkRunning: boolean;
  benchmarkProgress: BenchmarkProgress | null;
  demoState: DemoModeState;
  isProbing: boolean;
  isSyncing: boolean;
  isPrefetching: boolean;
  isComputing: boolean;
  triggerManualProbe: () => Promise<void>;
  triggerManualSync: () => Promise<void>;
  triggerManualPrefetch: () => Promise<void>;
  toggleAdaptiveEngine: (enabled: boolean) => void;
  toggleAutoPolicyMode: (auto: boolean) => void;
  updatePolicyManual: (patch: Partial<AdaptationPolicy>) => void;
  updateResourcePriority: (id: string, priority: ResourcePriorityItem['priority']) => void;
  applySimPreset: (presetId: string) => void;
  updateSimConfig: (patch: Partial<SimulationConfig>) => void;
  startDegradationRamp: () => void;
  stopDegradationRamp: () => void;
  startDemoMode: () => void;
  stopDemoMode: () => void;
  loadMediaPreview: (assetId: string, overrideTier?: MediaQualityTier) => Promise<void>;
  submitWorkspaceMutation: (input: {
    title: string;
    region: string;
    severity: WorkspaceRecord['severity'];
    priority: RequestPriority;
    value: number;
  }) => Promise<void>;
  flushQueueNow: () => Promise<void>;
  clearSyncedQueue: () => Promise<void>;
  clearAllQueued: () => Promise<void>;
  runComputeNow: (overrideLocation?: ComputeLocation) => Promise<void>;
  refreshCacheStats: () => Promise<void>;
  clearAllCaches: () => Promise<void>;
  runBenchmarkSuite: () => Promise<void>;
  clearLogs: () => void;
}

const WebPulseContext = createContext<WebPulseContextValue | null>(null);

const INITIAL_SIM: SimulationConfig = {
  enabled: false,
  presetId: 'real-unthrottled',
  latencyMs: 18,
  jitterMs: 4,
  bandwidthKbps: 25000,
  packetLossPct: 0,
  outage: false,
  rampActive: false,
  rampStage: 'Idle',
  rampProgressPct: 0,
};

const INITIAL_RESOURCES: ResourcePriorityItem[] = [
  {
    id: 'res-core-state',
    name: 'Essential Workspace State & Queue Ledger',
    category: 'state',
    priority: 'critical',
    estimatedKb: 14,
    offlineEssential: true,
    status: 'cached',
  },
  {
    id: 'res-topology-low',
    name: 'Topology Heatmap (Low-Res Fallback)',
    category: 'media',
    priority: 'critical',
    estimatedKb: 5,
    offlineEssential: true,
    status: 'prefetched',
  },
  {
    id: 'res-analytics-bundle',
    name: 'Anomaly Analytics Vector Dataset',
    category: 'analytics',
    priority: 'high',
    estimatedKb: 28,
    offlineEssential: true,
    status: 'cached',
  },
  {
    id: 'res-media-ultra',
    name: '4K Ultra Topology & Waterfall Streams',
    category: 'media',
    priority: 'deferred',
    estimatedKb: 185,
    offlineEssential: false,
    status: 'live',
  },
  {
    id: 'res-bg-telemetry',
    name: 'Verbose Audit Diagnostic Logs',
    category: 'telemetry',
    priority: 'deferred',
    estimatedKb: 42,
    offlineEssential: false,
    status: 'live',
  },
];

const INITIAL_DEMO: DemoModeState = {
  active: false,
  stepIndex: 0,
  totalSteps: 5,
  title: 'Idle',
  caption: '',
  scenarioLabel: '',
};

export function WebPulseProvider({ children }: { children: React.ReactNode }) {
  const [rawBrowser, setRawBrowser] = useState<RealBrowserMetrics>(() => ({
    ...readNavigatorConnection(),
    rawProbeRttMs: null,
    rawProbeBandwidthKbps: null,
    rawProbeUploadKbps: null,
  }));
  const [simConfig, setSimConfig] = useState<SimulationConfig>(INITIAL_SIM);
  const [telemetryHistory, setTelemetryHistory] = useState<TelemetrySample[]>([]);
  const [prediction, setPrediction] = useState<PredictionResult>(() => evaluateNetworkPrediction([]));
  const [predictionTimeline, setPredictionTimeline] = useState<PredictionTimelinePoint[]>([]);
  const [policy, setPolicy] = useState<AdaptationPolicy>(INITIAL_ADAPTIVE_POLICY);
  const [decisionLog, setDecisionLog] = useState<AdaptationDecisionRecord[]>([]);
  const [resourcePriorities, setResourcePriorities] = useState<ResourcePriorityItem[]>(INITIAL_RESOURCES);
  const [storageQuota, setStorageQuota] = useState<StorageQuotaInfo>({
    supported: false,
    usageBytes: 0,
    quotaBytes: 0,
    percentUsed: 0,
  });
  const [records, setRecords] = useState<WorkspaceRecord[]>([]);
  const [lastFeedMeta, setLastFeedMeta] = useState<FeedResponseMeta | null>(null);
  const [queue, setQueue] = useState<QueuedRequest[]>([]);
  const [logs, setLogs] = useState<EventLogEntry[]>([]);
  const [mediaPreviews, setMediaPreviews] = useState<Record<string, MediaAssetResult>>({});
  const [lastComputeResult, setLastComputeResult] = useState<ComputeAnalysisResult | null>(null);
  const [benchmarkRuns, setBenchmarkRuns] = useState<BenchmarkRun[]>([]);
  const [benchmarkRunning, setBenchmarkRunning] = useState(false);
  const [benchmarkProgress, setBenchmarkProgress] = useState<BenchmarkProgress | null>(null);
  const [demoState, setDemoState] = useState<DemoModeState>(INITIAL_DEMO);
  const [isProbing, setIsProbing] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isPrefetching, setIsPrefetching] = useState(false);
  const [isComputing, setIsComputing] = useState(false);

  const [cacheStats, setCacheStats] = useState<CacheStats>({
    swRegistered: false,
    swState: 'initializing',
    swCacheEntries: 0,
    swCacheBytes: 0,
    idbTelemetryCount: 0,
    idbQueueCount: 0,
    idbApiCacheCount: 0,
    idbPrefetchCount: 0,
    idbMediaCount: 0,
    idbBenchmarksCount: 0,
  });

  const simRef = useRef(simConfig);
  simRef.current = simConfig;
  const policyRef = useRef(policy);
  policyRef.current = policy;
  const rawBrowserRef = useRef(rawBrowser);
  rawBrowserRef.current = rawBrowser;
  const historyRef = useRef(telemetryHistory);
  historyRef.current = telemetryHistory;
  const recordsRef = useRef(records);
  recordsRef.current = records;
  const predictionRef = useRef(prediction);
  predictionRef.current = prediction;
  const hysteresisRef = useRef<HysteresisTracker>({ committedState: 'healthy', recoveryStreak: 0 });
  const feedVersionRef = useRef(0);
  const lastPrefetchTsRef = useRef(0);
  const wasOfflineRef = useRef(false);
  const rampTimerRef = useRef<number | null>(null);
  const demoTimersRef = useRef<number[]>([]);

  const addLog = useCallback(
    (
      category: EventLogEntry['category'],
      level: EventLogEntry['level'],
      title: string,
      detail: string,
      meta?: EventLogEntry['meta']
    ) => {
      const entry: EventLogEntry = {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: Date.now(),
        category,
        level,
        title,
        detail,
        originKind: simRef.current.enabled ? 'simulated' : 'measured',
        meta,
      };
      setLogs((prev) => [entry, ...prev].slice(0, 220));
    },
    []
  );

  const refreshCacheStats = useCallback(async () => {
    const swStatus = swBridge.getStatus();
    const [swStats, counts] = await Promise.all([swBridge.getCacheStats(), idbStorage.getCounts()]);
    setCacheStats({
      swRegistered: swStatus.registered,
      swState: swStatus.state,
      swCacheEntries: swStats.entries,
      swCacheBytes: swStats.bytes,
      idbTelemetryCount: counts.telemetry,
      idbQueueCount: counts.queue,
      idbApiCacheCount: counts.apiCache,
      idbPrefetchCount: counts.prefetchCache,
      idbMediaCount: counts.mediaCache,
      idbBenchmarksCount: counts.benchmarks,
    });

    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      try {
        const est = await navigator.storage.estimate();
        const usageBytes = est.usage ?? 0;
        const quotaBytes = est.quota ?? 0;
        const percentUsed = quotaBytes > 0 ? Number(((usageBytes / quotaBytes) * 100).toFixed(3)) : 0;
        setStorageQuota({ supported: true, usageBytes, quotaBytes, percentUsed });
      } catch {
        // ignore storage estimate error
      }
    }
  }, []);

  const syncResourceStatuses = useCallback((nextPrediction: PredictionResult, nextPolicy: AdaptationPolicy) => {
    setResourcePriorities((prev) =>
      prev.map((item) => {
        if (!nextPolicy.adaptiveEnabled) {
          return { ...item, status: 'live' };
        }
        if (nextPrediction.state === 'offline') {
          return {
            ...item,
            status: item.offlineEssential ? 'cached' : 'paused',
          };
        }
        if (nextPrediction.state === 'degrading' || nextPrediction.state === 'critical') {
          if (item.priority === 'critical') return { ...item, status: 'prefetched' };
          if (item.priority === 'high') return { ...item, status: 'cached' };
          return { ...item, status: 'deferred' };
        }
        return {
          ...item,
          status: item.priority === 'critical' ? 'prefetched' : 'live',
        };
      })
    );
  }, []);

  const triggerManualPrefetch = useCallback(async () => {
    if (isPrefetching) return;
    setIsPrefetching(true);
    try {
      const res = await executePrefetchBundle(simRef.current);
      lastPrefetchTsRef.current = Date.now();
      addLog(
        'cache',
        'success',
        'Speculative Prefetch Completed',
        `Warmed essential workspace pages + ${res.assetsWarmed} low-tier media fallbacks (${(res.bytes / 1024).toFixed(1)} KB in ${res.durationMs}ms).`,
        { bytes: res.bytes, assetsWarmed: res.assetsWarmed }
      );
      await refreshCacheStats();
    } catch (err) {
      addLog(
        'cache',
        'warn',
        'Prefetch Skipped / Failed',
        err instanceof Error ? err.message : 'Unable to prefetch bundle'
      );
    } finally {
      setIsPrefetching(false);
    }
  }, [addLog, isPrefetching, refreshCacheStats]);

  const triggerManualSync = useCallback(async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    try {
      const meta = await fetchWorkspaceFeed(policyRef.current, simRef.current, feedVersionRef.current);
      feedVersionRef.current = meta.version;
      setLastFeedMeta(meta);
      if (meta.records.length > 0) {
        setRecords((prev) => {
          if (meta.mode === 'delta' && prev.length > 0) {
            const map = new Map(prev.map((r) => [r.id, r]));
            for (const rec of meta.records) map.set(rec.id, rec);
            return Array.from(map.values()).sort((a, b) => b.updatedAt - a.updatedAt);
          }
          return meta.records;
        });
      }
      addLog(
        'sync',
        meta.fromCache ? 'warn' : 'info',
        `Feed Sync (${meta.mode.toUpperCase()})`,
        `Loaded ${meta.records.length} records via ${meta.cacheSource} (${(meta.transferredBytes / 1024).toFixed(1)} KB wire / ${(meta.uncompressedBytes / 1024).toFixed(1)} KB raw, ${meta.latencyMs}ms).`
      );
    } catch (err) {
      addLog(
        'sync',
        'error',
        'Feed Sync Failed',
        err instanceof Error ? err.message : 'Network failure during sync'
      );
    } finally {
      setIsSyncing(false);
      void refreshCacheStats();
    }
  }, [addLog, isSyncing, refreshCacheStats]);

  const flushQueueNow = useCallback(async () => {
    const res = await flushRequestQueue(simRef.current);
    setQueue(res.remaining);
    if (res.flushedCount > 0) {
      addLog(
        'queue',
        'success',
        'Request Queue Replayed',
        `Synchronized ${res.flushedCount} queued mutation(s) with server idempotency guarantees.`
      );
      void triggerManualSync();
    } else if (res.failedCount > 0) {
      addLog(
        'queue',
        'warn',
        'Queue Flush Deferred',
        `${res.failedCount} queued mutation(s) remain pending due to network degradation.`
      );
    }
    void refreshCacheStats();
  }, [addLog, refreshCacheStats, triggerManualSync]);

  const triggerManualProbe = useCallback(async () => {
    setIsProbing(true);
    try {
      const prevSample = historyRef.current[historyRef.current.length - 1];
      const { sample, rawMetrics } = await sampleChannelTelemetry(
        simRef.current,
        rawBrowserRef.current,
        prevSample
      );
      setRawBrowser(rawMetrics);
      await idbStorage.saveTelemetrySample(sample);

      const nextHistory = [...historyRef.current, sample].slice(-45);
      historyRef.current = nextHistory;
      setTelemetryHistory(nextHistory);

      const nextPrediction = evaluateNetworkPrediction(nextHistory, 2.5, hysteresisRef.current);
      predictionRef.current = nextPrediction;
      setPrediction(nextPrediction);

      setPredictionTimeline((prev) =>
        [
          ...prev,
          {
            id: sample.id,
            timestamp: sample.timestamp,
            state: nextPrediction.state,
            healthScore: nextPrediction.healthScore,
            riskScore: nextPrediction.riskScore,
            confidenceScore: nextPrediction.confidenceScore,
            rttMs: sample.effectiveOnline ? Math.round(sample.rttMs) : 2000,
            bandwidthKbps: Math.round(sample.bandwidthKbps),
            source: sample.source,
            note: nextPrediction.warningBanner || nextPrediction.state.toUpperCase(),
          },
        ].slice(-36)
      );

      const { next: nextPolicy, transitions } = deriveProactivePolicy(
        policyRef.current,
        nextPrediction,
        sample
      );
      syncResourceStatuses(nextPrediction, nextPolicy);

      if (transitions.length > 0) {
        policyRef.current = nextPolicy;
        setPolicy(nextPolicy);
        const summary = transitions.map((t) => `${t.field}: ${t.from} → ${t.to}`).join(' | ');
        addLog(
          'adaptation',
          nextPrediction.state === 'critical' || nextPrediction.state === 'offline' ? 'warn' : 'info',
          'Proactive Adaptation Triggered',
          summary
        );
        setDecisionLog((prev) =>
          [
            {
              id: `dec-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              timestamp: Date.now(),
              trigger: `${nextPrediction.state.toUpperCase()} (Health ${nextPrediction.healthScore}/100, Conf ${nextPrediction.confidenceScore}%)`,
              decision: `Adapted ${transitions.length} parameter(s)`,
              rationale: nextPrediction.explanation,
              actions: transitions.map((t) => `${t.field}: ${t.from} → ${t.to}`),
              simulated: simRef.current.enabled,
            },
            ...prev,
          ].slice(0, 50)
        );
      }

      if (
        nextPolicy.adaptiveEnabled &&
        nextPolicy.prefetchEnabled &&
        (nextPrediction.state === 'watch' || nextPrediction.state === 'degrading') &&
        Date.now() - lastPrefetchTsRef.current > 18000
      ) {
        void triggerManualPrefetch();
      }

      const currentlyOffline = !sample.effectiveOnline;
      if (wasOfflineRef.current && !currentlyOffline) {
        addLog('telemetry', 'success', 'Connectivity Restored', 'Link recovered — replaying queued mutations & resyncing.');
        void flushQueueNow();
      } else if (!currentlyOffline && (nextPrediction.state === 'healthy' || nextPrediction.state === 'watch')) {
        const queued = await idbStorage.getQueuedRequests();
        if (queued.some((q) => q.status === 'queued' || q.status === 'retrying')) {
          void flushQueueNow();
        }
      }
      wasOfflineRef.current = currentlyOffline;
    } finally {
      setIsProbing(false);
    }
  }, [addLog, flushQueueNow, syncResourceStatuses, triggerManualPrefetch]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const sw = await swBridge.register();
      if (!mounted) return;
      addLog(
        'cache',
        sw.registered ? 'success' : 'warn',
        'Service Worker Initialized',
        sw.registered ? `Offline-first Service Worker active (${sw.state}).` : `Service Worker status: ${sw.state}`
      );

      const [savedQueue, savedBenchmarks, cachedFeed] = await Promise.all([
        idbStorage.getQueuedRequests(),
        idbStorage.getBenchmarkRuns(),
        idbStorage.getApiCache('workspace-feed'),
      ]);
      if (!mounted) return;
      setQueue(savedQueue);
      setBenchmarkRuns(savedBenchmarks);
      if (cachedFeed && cachedFeed.records.length > 0) {
        setRecords(cachedFeed.records);
      }

      await triggerManualProbe();
      await triggerManualSync();
      await refreshCacheStats();
    })();

    const onOnline = () => {
      addLog('telemetry', 'success', 'Browser Online Event', 'navigator.onLine transitioned to true.');
      void triggerManualProbe();
      void flushQueueNow();
    };
    const onOffline = () => {
      addLog('telemetry', 'error', 'Browser Offline Event', 'navigator.onLine transitioned to false.');
      void triggerManualProbe();
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      mounted = false;
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      void triggerManualProbe();
    }, 2500);
    return () => window.clearInterval(timer);
  }, [triggerManualProbe]);

  useEffect(() => {
    if (policy.syncIntervalMs <= 0) return;
    const timer = window.setInterval(() => {
      void triggerManualSync();
    }, policy.syncIntervalMs);
    return () => window.clearInterval(timer);
  }, [policy.syncIntervalMs, triggerManualSync]);

  const toggleAdaptiveEngine = useCallback(
    (enabled: boolean) => {
      setPolicy(() => {
        const next: AdaptationPolicy = enabled
          ? { ...INITIAL_ADAPTIVE_POLICY, adaptiveEnabled: true, autoMode: true }
          : { ...BASELINE_POLICY };
        policyRef.current = next;
        syncResourceStatuses(predictionRef.current, next);
        return next;
      });
      addLog(
        'adaptation',
        enabled ? 'success' : 'warn',
        enabled ? 'WebPulse Adaptive Engine Enabled' : 'Switched to Reactive Baseline Mode',
        enabled
          ? 'Proactive prediction, compression, adaptive media, edge compute & offline queuing active.'
          : 'All proactive optimizations disabled (full uncompressed payloads, cloud-only compute, no offline fallback).'
      );
    },
    [addLog, syncResourceStatuses]
  );

  const toggleAutoPolicyMode = useCallback(
    (auto: boolean) => {
      setPolicy((prev) => {
        const next = { ...prev, autoMode: auto };
        policyRef.current = next;
        return next;
      });
      addLog('adaptation', 'info', auto ? 'Auto Policy Mode' : 'Manual Override Mode', auto ? 'Policy follows Prediction Engine automatically.' : 'Manual policy lever overrides active.');
    },
    [addLog]
  );

  const updatePolicyManual = useCallback((patch: Partial<AdaptationPolicy>) => {
    setPolicy((prev) => {
      const next = { ...prev, ...patch, autoMode: false, lastAdaptedAt: Date.now() };
      policyRef.current = next;
      return next;
    });
  }, []);

  const updateResourcePriority = useCallback(
    (id: string, priority: ResourcePriorityItem['priority']) => {
      setResourcePriorities((prev) =>
        prev.map((item) => (item.id === id ? { ...item, priority } : item))
      );
      addLog('adaptation', 'info', 'Resource Priority Updated', `Assigned ${priority.toUpperCase()} priority to resource ${id}.`);
    },
    [addLog]
  );

  const stopDegradationRamp = useCallback(() => {
    if (rampTimerRef.current !== null) {
      window.clearInterval(rampTimerRef.current);
      rampTimerRef.current = null;
    }
    setSimConfig((prev) => ({ ...prev, rampActive: false, rampStage: 'Stopped' }));
  }, []);

  const applySimPreset = useCallback(
    (presetId: string) => {
      stopDegradationRamp();
      const preset = SIMULATION_PRESETS.find((p) => p.id === presetId);
      if (!preset) return;
      const next: SimulationConfig = {
        ...preset.config,
        rampActive: false,
        rampStage: preset.name,
        rampProgressPct: 0,
      };
      simRef.current = next;
      setSimConfig(next);
      addLog(
        'simulation',
        preset.config.outage ? 'error' : preset.config.enabled ? 'warn' : 'info',
        `Simulation Scenario: ${preset.name}`,
        preset.description
      );
      void triggerManualProbe();
    },
    [addLog, stopDegradationRamp, triggerManualProbe]
  );

  const updateSimConfig = useCallback((patch: Partial<SimulationConfig>) => {
    setSimConfig((prev) => {
      const next: SimulationConfig = {
        ...prev,
        ...patch,
        presetId: patch.enabled === false ? 'real-unthrottled' : 'custom',
      };
      simRef.current = next;
      return next;
    });
  }, []);

  const startDegradationRamp = useCallback(() => {
    stopDegradationRamp();
    addLog(
      'simulation',
      'warn',
      'Dynamic Degradation Ramp Started',
      'Simulating Scenarios A → B → C → D across 24 seconds so 15s prediction warning and proactive adaptations can be observed live.'
    );

    const startedAt = Date.now();
    const totalDurationMs = 24000;

    const tickRamp = () => {
      const elapsed = Date.now() - startedAt;
      const pct = Math.min(100, Math.round((elapsed / totalDurationMs) * 100));
      let stage = RAMP_TIMELINE_STAGES[0];
      for (const s of RAMP_TIMELINE_STAGES) {
        if (pct >= s.atPct) stage = s;
      }

      const nextSim: SimulationConfig = {
        enabled: true,
        presetId: 'degradation-ramp',
        latencyMs: stage.latencyMs,
        jitterMs: stage.jitterMs,
        bandwidthKbps: stage.bandwidthKbps,
        packetLossPct: stage.packetLossPct,
        outage: stage.outage,
        rampActive: pct < 100,
        rampStage: stage.label,
        rampProgressPct: pct,
      };
      simRef.current = nextSim;
      setSimConfig(nextSim);

      if (pct >= 100) {
        stopDegradationRamp();
        addLog('simulation', 'success', 'Degradation Ramp Completed', 'Scenario returned to recovered link conditions.');
      }
    };

    tickRamp();
    rampTimerRef.current = window.setInterval(tickRamp, 1000);
  }, [addLog, stopDegradationRamp]);

  const stopDemoMode = useCallback(() => {
    for (const id of demoTimersRef.current) {
      window.clearTimeout(id);
    }
    demoTimersRef.current = [];
    setDemoState(INITIAL_DEMO);
  }, []);

  const loadMediaPreview = useCallback(
    async (assetId: string, overrideTier?: MediaQualityTier) => {
      const tier = overrideTier ?? policyRef.current.mediaQuality;
      try {
        const result = await fetchAdaptiveMediaAsset(assetId, tier, policyRef.current, simRef.current);
        setMediaPreviews((prev) => {
          const old = prev[assetId];
          if (old?.objectUrl) URL.revokeObjectURL(old.objectUrl);
          return { ...prev, [assetId]: result };
        });
        addLog(
          'media',
          result.fromCache ? 'info' : 'success',
          `Media Loaded: ${assetId}`,
          `Requested ${tier}, delivered ${result.deliveredTier} (${(result.bytes / 1024).toFixed(1)} KB in ${result.loadTimeMs}ms via ${resLayerLabel(result.cacheLayer)}).`
        );
        void refreshCacheStats();
      } catch (err) {
        addLog(
          'media',
          'error',
          `Media Load Failed: ${assetId}`,
          err instanceof Error ? err.message : 'Unable to fetch media'
        );
      }
    },
    [addLog, refreshCacheStats]
  );

  const submitWorkspaceMutation = useCallback(
    async (input: {
      title: string;
      region: string;
      severity: WorkspaceRecord['severity'];
      priority: RequestPriority;
      value: number;
    }) => {
      const optimisticId = `wp-mut-${Date.now().toString(36)}`;
      const optimisticRecord: WorkspaceRecord = {
        id: optimisticId,
        title: input.title,
        region: input.region,
        category: 'sync-job',
        severity: input.severity,
        value: input.value,
        updatedAt: Date.now(),
        version: feedVersionRef.current + 1,
        source: 'local-optimistic',
      };

      if (policyRef.current.adaptiveEnabled) {
        setRecords((prev) => [optimisticRecord, ...prev]);
      }

      const res = await dispatchOrQueueMutation(
        {
          endpoint: '/api/workspace/mutate',
          priority: input.priority,
          payload: {
            id: optimisticId,
            title: input.title,
            region: input.region,
            severity: input.severity,
            value: input.value,
          },
        },
        simRef.current,
        policyRef.current.adaptiveEnabled,
        predictionRef.current.state
      );

      if (res.deliveredImmediately) {
        addLog(
          'queue',
          'success',
          'Mutation Delivered Immediately',
          `Committed "${input.title}" (${input.priority}) in ${res.elapsedMs}ms.`
        );
        void triggerManualSync();
      } else if (res.queuedItem) {
        const updatedQueue = await idbStorage.getQueuedRequests();
        setQueue(updatedQueue);
        addLog(
          'queue',
          'warn',
          res.proactivelyDeferred ? 'Non-Critical / Outage Request Queued' : 'Mutation Queued in IndexedDB',
          `Saved "${input.title}" [${input.priority.toUpperCase()}] in IndexedDB (${res.queuedItem.lastError || 'queued'}).`
        );
      } else {
        addLog(
          'queue',
          'error',
          'Mutation Dropped (Reactive Baseline)',
          res.error || 'Failed to send mutation while offline queuing is disabled.'
        );
      }
      void refreshCacheStats();
    },
    [addLog, refreshCacheStats, triggerManualSync]
  );

  const runComputeNow = useCallback(
    async (overrideLocation?: ComputeLocation) => {
      if (isComputing) return;
      setIsComputing(true);
      const target = overrideLocation ?? policyRef.current.computeLocation;
      try {
        const res = await runAdaptiveComputation(
          target,
          recordsRef.current,
          simRef.current,
          policyRef.current.adaptiveEnabled
        );
        setLastComputeResult(res);
        addLog(
          'compute',
          res.fallbackUsed ? 'warn' : 'success',
          `Compute Executed (${res.location.toUpperCase()})`,
          `Analyzed ${res.recordCount} data points in ${res.totalTimeMs}ms (net ${res.networkWaitMs}ms + cpu ${res.computeTimeMs}ms, risk index ${res.riskIndex}).`
        );
      } catch (err) {
        addLog(
          'compute',
          'error',
          `Compute Failed (${target.toUpperCase()})`,
          err instanceof Error ? err.message : 'Cloud computation unreachable'
        );
      } finally {
        setIsComputing(false);
      }
    },
    [addLog, isComputing]
  );

  const startDemoMode = useCallback(() => {
    stopDemoMode();
    stopDegradationRamp();
    if (!policyRef.current.adaptiveEnabled) {
      toggleAdaptiveEngine(true);
    }

    const stages: Array<{
      delayMs: number;
      stepIndex: number;
      title: string;
      scenarioLabel: string;
      caption: string;
      action: () => void;
    }> = [
      {
        delayMs: 0,
        stepIndex: 1,
        title: 'Scenario A · Stable Baseline',
        scenarioLabel: 'SCENARIO A · STABLE',
        caption:
          'Measuring real-time latency, jitter, download & upload throughput. Link is healthy (26ms RTT, 22 Mbps) — full media quality and cloud compute active.',
        action: () => {
          applySimPreset('scenario-a-stable');
          void loadMediaPreview('topology-heatmap', 'high');
        },
      },
      {
        delayMs: 5500,
        stepIndex: 2,
        title: 'Scenario B · Degradation Predicted (~15s Warning)',
        scenarioLabel: 'SCENARIO B · PREDICTED DEGRADATION',
        caption:
          'Rolling linear regression & EWMA detect rising RTT (+slope) and falling bandwidth: "Connectivity degradation likely within 15 seconds." WebPulse proactively prefetches essentials, steps media down, compresses to delta, and shifts compute toward Edge.',
        action: () => {
          applySimPreset('scenario-b-degrading');
          void triggerManualPrefetch();
        },
      },
      {
        delayMs: 11500,
        stepIndex: 3,
        title: 'Proactive Non-Critical Queuing & Edge Compute',
        scenarioLabel: 'PROACTIVE ADAPTATION',
        caption:
          'Before connectivity drops, WebPulse queues non-critical background writes into IndexedDB, warms Service Worker caches, and executes analytics locally in the Web Worker (0ms network wait).',
        action: () => {
          void submitWorkspaceMutation({
            title: 'Demo Telemetry Checkpoint',
            region: 'blr-01',
            severity: 'elevated',
            priority: 'background',
            value: 68.4,
          });
          void runComputeNow('edge');
        },
      },
      {
        delayMs: 17000,
        stepIndex: 4,
        title: 'Scenario C · Total Offline Outage Survival',
        scenarioLabel: 'SCENARIO C · OFFLINE OUTAGE',
        caption:
          'Connectivity is now 100% offline. Because WebPulse prefetched essential assets and enabled offline-first reads, the app stays usable and queues critical user mutations safely in IndexedDB.',
        action: () => {
          applySimPreset('scenario-c-critical');
          void submitWorkspaceMutation({
            title: 'Critical Outage Write',
            region: 'iad-01',
            severity: 'critical',
            priority: 'critical',
            value: 92.1,
          });
        },
      },
      {
        delayMs: 23000,
        stepIndex: 5,
        title: 'Scenario D · Recovery & Auto-Synchronization',
        scenarioLabel: 'SCENARIO D · RECOVERY',
        caption:
          'Link recovered! WebPulse detects reconnection, validates stability via hysteresis, replays queued IndexedDB mutations with idempotency keys, and restores live synchronization.',
        action: () => {
          applySimPreset('scenario-d-recovery');
        },
      },
    ];

    for (const s of stages) {
      const id = window.setTimeout(() => {
        setDemoState({
          active: true,
          stepIndex: s.stepIndex,
          totalSteps: 5,
          title: s.title,
          caption: s.caption,
          scenarioLabel: s.scenarioLabel,
        });
        s.action();
      }, s.delayMs);
      demoTimersRef.current.push(id);
    }

    const endId = window.setTimeout(() => {
      setDemoState((prev) => ({
        ...prev,
        active: false,
        title: 'Demo Sequence Complete',
        caption: 'All 4 scenarios demonstrated. Open Benchmarking to run the Reactive vs. WebPulse comparison.',
      }));
    }, 30000);
    demoTimersRef.current.push(endId);
  }, [
    applySimPreset,
    loadMediaPreview,
    runComputeNow,
    stopDegradationRamp,
    stopDemoMode,
    submitWorkspaceMutation,
    toggleAdaptiveEngine,
    triggerManualPrefetch,
  ]);

  const clearSyncedQueue = useCallback(async () => {
    const all = await idbStorage.getQueuedRequests();
    for (const item of all) {
      if (item.status === 'synced') {
        await idbStorage.deleteQueuedRequest(item.id);
      }
    }
    setQueue(await idbStorage.getQueuedRequests());
    void refreshCacheStats();
  }, [refreshCacheStats]);

  const clearAllQueued = useCallback(async () => {
    await idbStorage.clearQueuedRequests();
    setQueue([]);
    void refreshCacheStats();
  }, [refreshCacheStats]);

  const clearAllCaches = useCallback(async () => {
    await Promise.all([idbStorage.clearAllCaches(), swBridge.clearCaches()]);
    addLog('cache', 'info', 'Caches Purged', 'Cleared IndexedDB API/media/prefetch stores and Service Worker caches.');
    await refreshCacheStats();
  }, [addLog, refreshCacheStats]);

  const runBenchmarkSuite = useCallback(async () => {
    if (benchmarkRunning) return;
    setBenchmarkRunning(true);
    addLog(
      'benchmark',
      'info',
      'Reactive vs. WebPulse Benchmark Started',
      'Executing deterministic 9-step workload across Healthy, Degrading, Outage, and Recovery simulated profiles.'
    );
    try {
      const run = await runRealComparisonBenchmark(recordsRef.current, (progress) => {
        setBenchmarkProgress(progress);
      });
      setBenchmarkRuns((prev) => [run, ...prev].slice(0, 15));
      setQueue(await idbStorage.getQueuedRequests());
      addLog(
        'benchmark',
        'success',
        'Benchmark Suite Complete',
        `Latency ${run.improvementSummary.latencyReductionPct}% lower, Bandwidth ${run.improvementSummary.bandwidthSavedPct}% saved, Reliability +${run.improvementSummary.reliabilityGainPct}%.`
      );
      await refreshCacheStats();
    } catch (err) {
      addLog(
        'benchmark',
        'error',
        'Benchmark Error',
        err instanceof Error ? err.message : 'Benchmark failed'
      );
    } finally {
      setBenchmarkRunning(false);
      setBenchmarkProgress(null);
    }
  }, [addLog, benchmarkRunning, refreshCacheStats]);

  const clearLogs = useCallback(() => setLogs([]), []);

  return (
    <WebPulseContext.Provider
      value={{
        rawBrowser,
        simConfig,
        telemetryHistory,
        prediction,
        predictionTimeline,
        policy,
        decisionLog,
        resourcePriorities,
        storageQuota,
        records,
        lastFeedMeta,
        queue,
        cacheStats,
        logs,
        mediaPreviews,
        lastComputeResult,
        benchmarkRuns,
        benchmarkRunning,
        benchmarkProgress,
        demoState,
        isProbing,
        isSyncing,
        isPrefetching,
        isComputing,
        triggerManualProbe,
        triggerManualSync,
        triggerManualPrefetch,
        toggleAdaptiveEngine,
        toggleAutoPolicyMode,
        updatePolicyManual,
        updateResourcePriority,
        applySimPreset,
        updateSimConfig,
        startDegradationRamp,
        stopDegradationRamp,
        startDemoMode,
        stopDemoMode,
        loadMediaPreview,
        submitWorkspaceMutation,
        flushQueueNow,
        clearSyncedQueue,
        clearAllQueued,
        runComputeNow,
        refreshCacheStats,
        clearAllCaches,
        runBenchmarkSuite,
        clearLogs,
      }}
    >
      {children}
    </WebPulseContext.Provider>
  );
}

function resLayerLabel(layer: MediaAssetResult['cacheLayer']): string {
  return layer === 'indexeddb' ? 'IndexedDB' : layer === 'service-worker' ? 'Service Worker' : 'Network';
}

export function useWebPulse() {
  const ctx = useContext(WebPulseContext);
  if (!ctx) throw new Error('useWebPulse must be used within WebPulseProvider');
  return ctx;
}
