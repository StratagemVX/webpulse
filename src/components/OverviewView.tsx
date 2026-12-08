import {
  Activity,
  AlertTriangle,
  ArrowDownUp,
  Cpu,
  Database,
  Gauge,
  HardDriveDownload,
  Image as ImageIcon,
  Layers,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  UploadCloud,
  Wifi,
  Zap,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useWebPulse } from '../context/WebPulseContext';
import { ChannelSourceBadge, MetricTile, PredictionStateBadge } from './StatusBadges';

function formatKbps(kbps: number): string {
  if (kbps >= 1000) return `${(kbps / 1000).toFixed(1)} Mbps`;
  return `${Math.round(kbps)} Kbps`;
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour12: false, minute: '2-digit', second: '2-digit' });
}

const TOOLTIP_STYLE = {
  backgroundColor: '#19191b',
  borderColor: 'rgba(237, 237, 237, 0.12)',
  borderRadius: '8px',
  fontSize: '12px',
  color: '#ededed',
};

export function OverviewView({ onNavigate }: { onNavigate: (tab: string) => void }) {
  const {
    rawBrowser,
    simConfig,
    telemetryHistory,
    prediction,
    predictionTimeline,
    policy,
    records,
    lastFeedMeta,
    queue,
    logs,
    isProbing,
    isSyncing,
    isPrefetching,
    isComputing,
    triggerManualProbe,
    triggerManualSync,
    triggerManualPrefetch,
    runComputeNow,
  } = useWebPulse();

  const latest = telemetryHistory[telemetryHistory.length - 1];
  const pendingQueueCount = queue.filter((q) => q.status !== 'synced').length;
  const isSimulated = simConfig.enabled;
  const metricOriginLabel = isSimulated ? 'Simulated' : 'Measured';

  const chartData = telemetryHistory.slice(-26).map((s) => ({
    time: formatTime(s.timestamp),
    rtt: s.effectiveOnline ? Math.min(2000, Math.round(s.rttMs)) : 2000,
    jitter: Math.round(s.jitterMs),
    downloadMbps: Number((s.bandwidthKbps / 1000).toFixed(2)),
    uploadMbps: Number((s.uploadBandwidthKbps / 1000).toFixed(2)),
    loss: Number(s.packetLossPct.toFixed(1)),
  }));

  const stabilityData = predictionTimeline.slice(-26).map((pt) => ({
    time: formatTime(pt.timestamp),
    healthScore: pt.healthScore,
    riskScore: pt.riskScore,
    confidence: pt.confidenceScore,
  }));

  const healthColor =
    prediction.healthScore >= 75
      ? 'text-[#4cc38a]'
      : prediction.healthScore >= 50
        ? 'text-[#2dd4bf]'
        : prediction.healthScore >= 28
          ? 'text-[#e5a93c]'
          : 'text-[#e5484d]';

  const healthBarColor =
    prediction.healthScore >= 75
      ? 'bg-[#4cc38a]'
      : prediction.healthScore >= 50
        ? 'bg-[#2dd4bf]'
        : prediction.healthScore >= 28
          ? 'bg-[#e5a93c]'
          : 'bg-[#e5484d]';

  return (
    <div className="space-y-6">
      {/* 15-Second Predictive Degradation Warning Banner */}
      {prediction.warningBanner && (
        <div
          role="alert"
          className={`flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
            prediction.state === 'offline' || prediction.state === 'critical'
              ? 'border-[#e5484d]/40 bg-[#26181a] text-[#f5a3a6]'
              : 'border-[#e5a93c]/40 bg-[#232018] text-[#f3d18a]'
          }`}
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium">{prediction.warningBanner}</span>
                <span className="rounded-md border border-white/[0.08] bg-black/25 px-2 py-0.5 font-mono text-xs">
                  Confidence {prediction.confidenceScore}%
                </span>
                {prediction.predictedWindowSeconds !== null && prediction.predictedWindowSeconds > 0 && (
                  <span className="rounded-md border border-white/[0.08] bg-black/25 px-2 py-0.5 font-mono text-xs">
                    Horizon ~{prediction.predictedWindowSeconds}s
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-[#ededed]/80">{prediction.explanation}</p>
            </div>
          </div>
          <span className="shrink-0 rounded-md border border-white/[0.08] bg-black/25 px-2.5 py-1 font-mono text-xs">
            {policy.adaptiveEnabled ? 'Proactive adaptation active' : 'Reactive mode'}
          </span>
        </div>
      )}

      {/* Hero Network Health Score + Ground Truth vs Simulated Channel */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="wp-card rounded-xl p-5 xl:col-span-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#85858b]">Network health score</span>
            <PredictionStateBadge state={prediction.state} />
          </div>
          <div className="mt-4 flex items-baseline gap-2">
            <span className={`font-mono text-[40px] font-medium leading-none tracking-tight ${healthColor}`}>
              {prediction.healthScore}
            </span>
            <span className="font-mono text-sm text-[#85858b]">/ 100</span>
            <span className="ml-auto rounded-md border border-white/[0.08] bg-[#232325] px-2 py-0.5 font-mono text-xs text-[#a1a1a6]">
              {prediction.confidenceScore}% conf
            </span>
          </div>
          <div className="mt-4 h-2 w-full overflow-hidden rounded bg-[#232325]">
            <div
              className={`h-full rounded ${healthBarColor} transition-colors duration-200`}
              style={{ width: `${prediction.healthScore}%` }}
            />
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[#a1a1a6]">
            <span>
              Status:{' '}
              <span className="font-medium text-[#ededed]">
                {!latest?.effectiveOnline
                  ? 'Offline'
                  : prediction.state === 'healthy'
                    ? 'Online · Stable'
                    : `Online · ${prediction.state}`}
              </span>
            </span>
            <span className="font-mono text-xs text-[#85858b]">
              {prediction.hysteresisActive ? 'Hysteresis active' : 'Direct lock'}
            </span>
          </div>
        </div>

        <div className="wp-card rounded-xl p-5 xl:col-span-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <ChannelSourceBadge simConfig={simConfig} />
                <span className="rounded-md border border-white/[0.08] bg-[#232325] px-2 py-0.5 font-mono text-xs text-[#a1a1a6]">
                  Origin: {metricOriginLabel}
                </span>
              </div>
              <p className="mt-2 text-xs text-[#a1a1a6]">
                Actual browser telemetry (<code className="font-mono text-[#ededed]">navigator.connection</code> and
                unthrottled HTTP probes) is measured continuously and shown separately from Simulation Lab conditions.
              </p>
            </div>
            <button
              onClick={() => void triggerManualProbe()}
              disabled={isProbing}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#232325] px-3 py-1.5 text-xs font-medium text-[#ededed] transition-colors duration-150 hover:bg-[#2a2a2d] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-[#2dd4bf] ${isProbing ? 'animate-spin' : ''}`} strokeWidth={1.5} />
              Probe now
            </button>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-white/[0.06] bg-[#141415] px-3 py-2.5">
              <p className="text-xs text-[#85858b]">Browser API · Measured</p>
              <p className="mt-1 font-mono text-xs font-medium text-[#ededed]">
                {rawBrowser.apiSupported
                  ? `${rawBrowser.effectiveType?.toUpperCase() || 'OK'} · ${rawBrowser.downlinkMbps ?? '—'} Mbps`
                  : rawBrowser.online
                    ? 'Online (API N/A)'
                    : 'Offline'}
              </p>
            </div>
            <div className="rounded-lg border border-white/[0.06] bg-[#141415] px-3 py-2.5">
              <p className="text-xs text-[#85858b]">Raw probe RTT · Measured</p>
              <p className="mt-1 font-mono text-xs font-medium text-[#4cc38a]">
                {rawBrowser.rawProbeRttMs !== null ? `${rawBrowser.rawProbeRttMs} ms` : 'Measuring'}
              </p>
            </div>
            <div className="rounded-lg border border-white/[0.06] bg-[#141415] px-3 py-2.5">
              <p className="text-xs text-[#85858b]">Raw down / up · Measured</p>
              <p className="mt-1 font-mono text-xs font-medium text-[#ededed]">
                {rawBrowser.rawProbeBandwidthKbps !== null ? formatKbps(rawBrowser.rawProbeBandwidthKbps) : '—'} /{' '}
                {rawBrowser.rawProbeUploadKbps !== null ? formatKbps(rawBrowser.rawProbeUploadKbps) : '—'}
              </p>
            </div>
            <div className="rounded-lg border border-white/[0.06] bg-[#141415] px-3 py-2.5">
              <p className="text-xs text-[#85858b]">Sync efficiency</p>
              <p className="mt-1 font-mono text-xs font-medium text-[#ededed]">
                {lastFeedMeta ? `${lastFeedMeta.compressionRatioPct}% saved · ${pendingQueueCount} queued` : 'Active'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricTile
          label={`Latency & jitter (${metricOriginLabel})`}
          value={latest?.effectiveOnline ? `${Math.round(latest.rttMs)} ms` : 'Offline'}
          subvalue={`Jitter ${latest ? Math.round(latest.jitterMs) : 0} ms · 15s est ${prediction.predictedRttNext15s} ms`}
          icon={<Activity className="h-4 w-4" strokeWidth={1.5} />}
        />
        <MetricTile
          label={`Download speed (${metricOriginLabel})`}
          value={latest ? formatKbps(latest.bandwidthKbps) : '—'}
          subvalue={`15s forecast: ${formatKbps(prediction.predictedBandwidthNext15s)}`}
          icon={<Wifi className="h-4 w-4" strokeWidth={1.5} />}
        />
        <MetricTile
          label={`Upload speed (${metricOriginLabel})`}
          value={latest ? formatKbps(latest.uploadBandwidthKbps) : '—'}
          subvalue={`Packet loss: ${latest ? latest.packetLossPct.toFixed(1) : 0}%`}
          icon={<UploadCloud className="h-4 w-4" strokeWidth={1.5} />}
        />
        <MetricTile
          label="Prediction window & queue"
          value={
            prediction.predictedWindowSeconds !== null
              ? prediction.predictedWindowSeconds === 0
                ? 'Active'
                : `~${prediction.predictedWindowSeconds}s`
              : 'Stable'
          }
          subvalue={`Queued writes: ${pendingQueueCount} · Records: ${records.length}`}
          icon={<Database className="h-4 w-4" strokeWidth={1.5} />}
        />
      </div>

      {/* Real-Time Charts: Network Stability & Risk History + Latency/Throughput */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="wp-card rounded-xl p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-medium text-[#ededed]">Network stability &amp; risk history</h3>
              <p className="text-xs text-[#85858b]">Health score (0–100) vs degradation risk</p>
            </div>
            <Gauge className="h-4 w-4 text-[#85858b]" strokeWidth={1.5} />
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={stabilityData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="healthGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4cc38a" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#4cc38a" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="riskGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#e5484d" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#e5484d" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(237,237,237,0.06)" />
                <XAxis dataKey="time" stroke="#85858b" fontSize={11} />
                <YAxis stroke="#85858b" fontSize={11} domain={[0, 100]} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Area type="monotone" dataKey="healthScore" name="Health (0-100)" stroke="#4cc38a" fill="url(#healthGrad)" strokeWidth={1.8} isAnimationActive={false} />
                <Area type="monotone" dataKey="riskScore" name="Risk (%)" stroke="#e5484d" fill="url(#riskGrad)" strokeWidth={1.5} isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="wp-card rounded-xl p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-medium text-[#ededed]">Latency (RTT) &amp; jitter window</h3>
              <p className="text-xs text-[#85858b]">
                15s forecast <span className="font-mono text-[#ededed]">{prediction.predictedRttNext15s} ms</span> ·
                Slope <span className="font-mono text-[#a1a1a6]">{prediction.rttSlopePerSample >= 0 ? '+' : ''}{prediction.rttSlopePerSample}</span>
              </p>
            </div>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="rttGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2dd4bf" stopOpacity={0.24} />
                    <stop offset="95%" stopColor="#2dd4bf" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="jitterGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#a1a1a6" stopOpacity={0.18} />
                    <stop offset="95%" stopColor="#a1a1a6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(237,237,237,0.06)" />
                <XAxis dataKey="time" stroke="#85858b" fontSize={11} />
                <YAxis stroke="#85858b" fontSize={11} unit="ms" />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <ReferenceLine y={450} stroke="#e5484d" strokeDasharray="4 4" />
                <Area type="monotone" dataKey="rtt" name="RTT (ms)" stroke="#2dd4bf" fill="url(#rttGrad)" strokeWidth={1.8} isAnimationActive={false} />
                <Area type="monotone" dataKey="jitter" name="Jitter (ms)" stroke="#a1a1a6" fill="url(#jitterGrad)" strokeWidth={1.5} isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="wp-card rounded-xl p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-medium text-[#ededed]">Download / upload (Mbps) &amp; loss</h3>
              <p className="text-xs text-[#85858b]">
                Trend <span className="font-mono text-[#ededed]">{prediction.trendDirection}</span> ·
                R² <span className="font-mono text-[#a1a1a6]">{prediction.rSquared}</span>
              </p>
            </div>
            <button
              onClick={() => onNavigate('simulation')}
              className="inline-flex items-center gap-1 rounded-lg border border-white/[0.1] bg-[#232325] px-2.5 py-1 text-xs font-medium text-[#ededed] transition-colors hover:bg-[#2a2a2d]"
            >
              <Zap className="h-3 w-3 text-[#2dd4bf]" strokeWidth={1.5} />
              Sim Lab
            </button>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(237,237,237,0.06)" />
                <XAxis dataKey="time" stroke="#85858b" fontSize={11} />
                <YAxis yAxisId="left" stroke="#85858b" fontSize={11} unit="M" />
                <YAxis yAxisId="right" orientation="right" stroke="#85858b" fontSize={11} unit="%" domain={[0, 100]} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Line yAxisId="left" type="monotone" dataKey="downloadMbps" name="Download (Mbps)" stroke="#2dd4bf" strokeWidth={1.8} dot={false} isAnimationActive={false} />
                <Line yAxisId="left" type="monotone" dataKey="uploadMbps" name="Upload (Mbps)" stroke="#a1a1a6" strokeWidth={1.5} dot={false} isAnimationActive={false} />
                <Line yAxisId="right" type="monotone" dataKey="loss" name="Loss (%)" stroke="#e5484d" strokeWidth={1.5} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Prediction Engine + Proactive Adaptation Matrix */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="wp-card rounded-xl p-5 xl:col-span-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-[#85858b]" strokeWidth={1.5} />
              <h3 className="text-sm font-medium text-[#ededed]">Prediction engine</h3>
            </div>
            <span className="font-mono text-xs text-[#85858b]">
              {prediction.sampleCount} samples · R² {prediction.rSquared}
            </span>
          </div>

          <p className="mt-3 rounded-lg border border-white/[0.06] bg-[#141415] p-3 text-xs leading-relaxed text-[#a1a1a6]">
            {prediction.explanation}
          </p>

          <p className="mt-2.5 font-mono text-xs text-[#85858b]">
            Hysteresis: {prediction.hysteresisNote}
          </p>

          <div className="mt-3 space-y-2">
            {prediction.signals.map((sig) => (
              <div
                key={sig.name}
                className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-[#141415] px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      sig.impact === 'critical'
                        ? 'bg-[#e5484d]'
                        : sig.impact === 'warning'
                          ? 'bg-[#e5a93c]'
                          : sig.impact === 'positive'
                            ? 'bg-[#4cc38a]'
                            : 'bg-[#85858b]'
                    }`}
                  />
                  <span className="text-[#ededed]">{sig.name}</span>
                  <span className="rounded border border-white/[0.06] bg-[#19191b] px-1.5 py-0.5 font-mono text-[11px] text-[#85858b]">
                    {sig.origin}
                  </span>
                </div>
                <span className="font-mono text-[#ededed]">{sig.value}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="wp-card rounded-xl p-5 xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#85858b]" strokeWidth={1.5} />
              <h3 className="text-sm font-medium text-[#ededed]">Proactive adaptation policy</h3>
            </div>
            <span
              className={`rounded-md border px-2.5 py-0.5 font-mono text-xs ${
                policy.adaptiveEnabled
                  ? 'border-[#4cc38a]/30 bg-[#17261f] text-[#8ee0b4]'
                  : 'border-[#e5484d]/35 bg-[#26181a] text-[#f5a3a6]'
              }`}
            >
              {policy.adaptiveEnabled ? (policy.autoMode ? 'Auto-adaptive' : 'Manual override') : 'Reactive baseline'}
            </span>
          </div>

          <p className="mt-2 text-xs text-[#a1a1a6]">{policy.activeReason}</p>

          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-lg border border-white/[0.06] bg-[#141415] p-3">
              <div className="flex items-center gap-1.5 text-xs text-[#85858b]">
                <ImageIcon className="h-3.5 w-3.5" strokeWidth={1.5} />
                Media quality
              </div>
              <p className="mt-1 font-mono text-sm font-medium text-[#ededed]">{policy.mediaQuality}</p>
            </div>

            <div className="rounded-lg border border-white/[0.06] bg-[#141415] p-3">
              <div className="flex items-center gap-1.5 text-xs text-[#85858b]">
                <ArrowDownUp className="h-3.5 w-3.5" strokeWidth={1.5} />
                Payload &amp; compression
              </div>
              <p className="mt-1 font-mono text-sm font-medium text-[#ededed]">
                {policy.compressionMode} {policy.adaptiveEnabled ? '+ gzip' : '(raw)'}
              </p>
            </div>

            <div className="rounded-lg border border-white/[0.06] bg-[#141415] p-3">
              <div className="flex items-center gap-1.5 text-xs text-[#85858b]">
                <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} />
                Sync cadence
              </div>
              <p className="mt-1 font-mono text-sm font-medium text-[#ededed]">
                {policy.syncIntervalMs === 0 ? 'Paused (offline)' : `${(policy.syncIntervalMs / 1000).toFixed(1)}s`}
              </p>
            </div>

            <div className="rounded-lg border border-white/[0.06] bg-[#141415] p-3">
              <div className="flex items-center gap-1.5 text-xs text-[#85858b]">
                <HardDriveDownload className="h-3.5 w-3.5" strokeWidth={1.5} />
                Resource prefetch
              </div>
              <p className="mt-1 font-mono text-sm font-medium text-[#ededed]">
                {policy.prefetchEnabled ? `Active (depth ${policy.prefetchDepth})` : 'Paused'}
              </p>
            </div>

            <div className="rounded-lg border border-white/[0.06] bg-[#141415] p-3">
              <div className="flex items-center gap-1.5 text-xs text-[#85858b]">
                <Layers className="h-3.5 w-3.5" strokeWidth={1.5} />
                Caching strategy
              </div>
              <p className="mt-1 font-mono text-xs font-medium text-[#ededed]">{policy.cacheStrategy}</p>
            </div>

            <div className="rounded-lg border border-white/[0.06] bg-[#141415] p-3">
              <div className="flex items-center gap-1.5 text-xs text-[#85858b]">
                <Cpu className="h-3.5 w-3.5" strokeWidth={1.5} />
                Compute location
              </div>
              <p className="mt-1 font-mono text-sm font-medium text-[#ededed]">{policy.computeLocation}</p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              onClick={() => void triggerManualSync()}
              disabled={isSyncing}
              className="rounded-lg border border-white/[0.1] bg-[#232325] px-3 py-1.5 text-xs font-medium text-[#ededed] transition-colors hover:bg-[#2a2a2d] disabled:opacity-50"
            >
              {isSyncing ? 'Syncing...' : 'Sync feed'}
            </button>
            <button
              onClick={() => void triggerManualPrefetch()}
              disabled={isPrefetching}
              className="rounded-lg border border-white/[0.1] bg-[#232325] px-3 py-1.5 text-xs font-medium text-[#ededed] transition-colors hover:bg-[#2a2a2d] disabled:opacity-50"
            >
              {isPrefetching ? 'Prefetching...' : 'Prefetch essentials'}
            </button>
            <button
              onClick={() => void runComputeNow()}
              disabled={isComputing}
              className="rounded-lg border border-white/[0.1] bg-[#232325] px-3 py-1.5 text-xs font-medium text-[#ededed] transition-colors hover:bg-[#2a2a2d] disabled:opacity-50"
            >
              {isComputing ? 'Computing...' : `Run ${policy.computeLocation} compute`}
            </button>
            <button
              onClick={() => onNavigate('adaptation')}
              className="ml-auto rounded-lg border border-white/[0.1] bg-[#232325] px-3 py-1.5 text-xs font-medium text-[#a1a1a6] transition-colors hover:text-[#ededed]"
            >
              Priority manager &amp; cache
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Row: Synchronized Workspace Nodes + Recent Adaptation Activity */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="wp-card rounded-xl p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-medium text-[#ededed]">
              Synchronized workspace nodes ({records.length})
            </h3>
            <span className="font-mono text-xs text-[#85858b]">
              {lastFeedMeta ? `${lastFeedMeta.cacheSource} · v${lastFeedMeta.version}` : 'Loading'}
            </span>
          </div>
          <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
            {records.slice(0, 8).map((rec) => (
              <div
                key={rec.id}
                className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-[#141415] px-3 py-2 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-[#ededed]">{rec.title}</span>
                    {rec.source === 'local-optimistic' && (
                      <span className="rounded border border-[#e5a93c]/35 bg-[#232018] px-1.5 py-0.5 font-mono text-[11px] text-[#f3d18a]">
                        Local optimistic
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#85858b]">
                    {rec.region} · {rec.category} · v{rec.version}
                  </p>
                </div>
                <span
                  className={`font-mono font-medium ${
                    rec.severity === 'critical'
                      ? 'text-[#e5484d]'
                      : rec.severity === 'elevated'
                        ? 'text-[#e5a93c]'
                        : 'text-[#4cc38a]'
                  }`}
                >
                  {rec.value}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="wp-card rounded-xl p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-medium text-[#ededed]">Recent adaptation activity</h3>
            <button
              onClick={() => onNavigate('logs')}
              className="text-xs font-medium text-[#2dd4bf] hover:underline"
            >
              Full decision log
            </button>
          </div>
          <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
            {logs.slice(0, 8).map((entry) => (
              <div
                key={entry.id}
                className="rounded-lg border border-white/[0.06] bg-[#141415] px-3 py-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-[#ededed]">
                    <span className="mr-1.5 font-mono text-[#85858b]">[{entry.category}]</span>
                    {entry.title}
                  </span>
                  <span className="font-mono text-xs text-[#85858b]">{formatTime(entry.timestamp)}</span>
                </div>
                <p className="mt-0.5 text-xs text-[#a1a1a6]">{entry.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
