export type PredictionState = 'healthy' | 'watch' | 'degrading' | 'critical' | 'offline';

export type MediaQualityTier = 'ultra' | 'high' | 'medium' | 'low' | 'placeholder';

export type CompressionMode = 'full' | 'compact' | 'delta';

export type ComputeLocation = 'cloud' | 'hybrid' | 'edge';

export type CacheStrategy = 'network-first' | 'stale-while-revalidate' | 'cache-first' | 'offline-only';

export type RequestPriority = 'critical' | 'normal' | 'background';

export type DataOriginKind = 'measured' | 'estimated' | 'simulated';

export interface RealBrowserMetrics {
  online: boolean;
  apiSupported: boolean;
  effectiveType: string | null;
  downlinkMbps: number | null;
  rttMs: number | null;
  saveData: boolean | null;
  rawProbeRttMs: number | null;
  rawProbeBandwidthKbps: number | null;
  rawProbeUploadKbps: number | null;
  measuredAt: number;
}

export interface SimulationConfig {
  enabled: boolean;
  presetId: string;
  latencyMs: number;
  jitterMs: number;
  bandwidthKbps: number;
  packetLossPct: number;
  outage: boolean;
  rampActive: boolean;
  rampStage: string;
  rampProgressPct: number;
}

export interface TelemetrySample {
  id: string;
  timestamp: number;
  source: 'real-probe' | 'simulated-channel';
  originKind: DataOriginKind;
  rttMs: number;
  jitterMs: number;
  bandwidthKbps: number;
  uploadBandwidthKbps: number;
  packetLossPct: number;
  probeSuccess: boolean;
  rawBrowserRttMs: number | null;
  rawBrowserDownlinkMbps: number | null;
  effectiveOnline: boolean;
}

export interface PredictionSignal {
  name: string;
  weight: number;
  value: string;
  origin: DataOriginKind;
  impact: 'positive' | 'neutral' | 'warning' | 'critical';
}

export interface PredictionResult {
  state: PredictionState;
  healthScore: number;
  riskScore: number;
  confidenceScore: number;
  predictedWindowSeconds: number | null;
  warningBanner: string | null;
  hysteresisActive: boolean;
  hysteresisNote: string;
  predictedRttNext15s: number;
  predictedBandwidthNext15s: number;
  rttSlopePerSample: number;
  bandwidthSlopePerSample: number;
  volatilityIndex: number;
  trendDirection: 'improving' | 'stable' | 'degrading' | 'collapsing';
  sampleCount: number;
  rSquared: number;
  signals: PredictionSignal[];
  explanation: string;
  evaluatedAt: number;
}

export interface PredictionTimelinePoint {
  id: string;
  timestamp: number;
  state: PredictionState;
  healthScore: number;
  riskScore: number;
  confidenceScore: number;
  rttMs: number;
  bandwidthKbps: number;
  source: 'real-probe' | 'simulated-channel';
  note: string;
}

export interface AdaptationPolicy {
  adaptiveEnabled: boolean;
  autoMode: boolean;
  mediaQuality: MediaQualityTier;
  compressionMode: CompressionMode;
  syncIntervalMs: number;
  prefetchEnabled: boolean;
  prefetchDepth: number;
  computeLocation: ComputeLocation;
  cacheStrategy: CacheStrategy;
  batchApiCalls: boolean;
  activeReason: string;
  lastAdaptedAt: number;
}

export interface AdaptationDecisionRecord {
  id: string;
  timestamp: number;
  trigger: string;
  decision: string;
  rationale: string;
  actions: string[];
  simulated: boolean;
}

export interface ResourcePriorityItem {
  id: string;
  name: string;
  category: 'state' | 'media' | 'analytics' | 'telemetry';
  priority: 'critical' | 'high' | 'deferred';
  estimatedKb: number;
  offlineEssential: boolean;
  status: 'cached' | 'prefetched' | 'live' | 'deferred' | 'paused';
}

export interface StorageQuotaInfo {
  supported: boolean;
  usageBytes: number;
  quotaBytes: number;
  percentUsed: number;
}

export interface QueuedRequest {
  id: string;
  idempotencyKey: string;
  endpoint: string;
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  priority: RequestPriority;
  payload: Record<string, unknown>;
  createdAt: number;
  attempts: number;
  lastAttemptAt: number | null;
  lastError: string | null;
  status: 'queued' | 'retrying' | 'synced' | 'failed';
  payloadBytes: number;
}

export interface WorkspaceRecord {
  id: string;
  title: string;
  region: string;
  category: 'telemetry-node' | 'media-stream' | 'edge-cluster' | 'sync-job';
  severity: 'nominal' | 'elevated' | 'critical';
  value: number;
  updatedAt: number;
  version: number;
  source: 'server' | 'local-optimistic';
  metadata?: Record<string, unknown>;
}

export interface FeedResponseMeta {
  mode: CompressionMode;
  records: WorkspaceRecord[];
  version: number;
  uncompressedBytes: number;
  transferredBytes: number;
  latencyMs: number;
  fromCache: boolean;
  cacheSource: 'network' | 'service-worker' | 'indexeddb';
  compressionRatioPct: number;
}

export interface MediaAssetResult {
  assetId: string;
  requestedTier: MediaQualityTier;
  deliveredTier: MediaQualityTier;
  imageUrl: string;
  objectUrl?: string;
  bytes: number;
  loadTimeMs: number;
  fromCache: boolean;
  cacheLayer: 'network' | 'service-worker' | 'indexeddb' | 'synthetic-fallback';
  width: number;
  height: number;
}

export interface ComputeAnalysisResult {
  id: string;
  location: ComputeLocation;
  recordCount: number;
  meanValue: number;
  stdDev: number;
  p95Value: number;
  anomalyCount: number;
  riskIndex: number;
  networkWaitMs: number;
  computeTimeMs: number;
  totalTimeMs: number;
  bytesTransferred: number;
  fallbackUsed: boolean;
  executedAt: number;
}

export interface EventLogEntry {
  id: string;
  timestamp: number;
  category:
    | 'telemetry'
    | 'prediction'
    | 'adaptation'
    | 'queue'
    | 'cache'
    | 'media'
    | 'compute'
    | 'simulation'
    | 'benchmark'
    | 'sync';
  level: 'info' | 'warn' | 'error' | 'success';
  title: string;
  detail: string;
  originKind?: DataOriginKind;
  meta?: Record<string, string | number | boolean>;
}

export interface BenchmarkStepResult {
  stepIndex: number;
  label: string;
  phase: 'healthy' | 'degrading' | 'outage' | 'recovery';
  baselineDurationMs: number;
  adaptiveDurationMs: number;
  baselineSuccess: boolean;
  adaptiveSuccess: boolean;
  baselineBytes: number;
  adaptiveBytes: number;
  baselineSource: string;
  adaptiveSource: string;
}

export interface BenchmarkSideMetrics {
  totalDurationMs: number;
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  successRatePct: number;
  totalBytesTransferred: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
  cacheHits: number;
  cacheHitRatioPct: number;
  queuedMutationsRecovered: number;
  computeTimeSavedMs: number;
  timeToUsableContentMs: number;
  requestRecoveryTimeMs: number;
}

export interface BenchmarkRun {
  id: string;
  startedAt: number;
  completedAt: number;
  scenarioName: string;
  simulatedProfileLabel: string;
  baseline: BenchmarkSideMetrics;
  adaptive: BenchmarkSideMetrics;
  steps: BenchmarkStepResult[];
  improvementSummary: {
    latencyReductionPct: number;
    bandwidthSavedPct: number;
    reliabilityGainPct: number;
    totalTimeSavedMs: number;
  };
}

export interface CacheStats {
  swRegistered: boolean;
  swState: string;
  swCacheEntries: number;
  swCacheBytes: number;
  idbTelemetryCount: number;
  idbQueueCount: number;
  idbApiCacheCount: number;
  idbPrefetchCount: number;
  idbMediaCount: number;
  idbBenchmarksCount: number;
}
