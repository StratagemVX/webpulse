import React, { useState } from 'react';
import {
  ArrowUpRight,
  Cpu,
  Database,
  HardDrive,
  HardDriveDownload,
  Image as ImageIcon,
  Layers,
  ListChecks,
  Play,
  RefreshCw,
  Send,
  Shield,
  Trash2,
} from 'lucide-react';
import { useWebPulse } from '../context/WebPulseContext';
import type {
  CacheStrategy,
  CompressionMode,
  ComputeLocation,
  MediaQualityTier,
  RequestPriority,
  ResourcePriorityItem,
  WorkspaceRecord,
} from '../types/webpulse';

const MEDIA_ASSETS = [
  { id: 'topology-heatmap', label: 'Mesh Topology Heatmap' },
  { id: 'spectrum-waterfall', label: 'Throughput Waterfall' },
  { id: 'edge-cluster-map', label: 'Edge Offload Grid' },
];

export function AdaptationEngineView() {
  const {
    policy,
    lastFeedMeta,
    queue,
    cacheStats,
    storageQuota,
    resourcePriorities,
    decisionLog,
    mediaPreviews,
    lastComputeResult,
    isSyncing,
    isPrefetching,
    isComputing,
    toggleAdaptiveEngine,
    toggleAutoPolicyMode,
    updatePolicyManual,
    updateResourcePriority,
    triggerManualSync,
    triggerManualPrefetch,
    loadMediaPreview,
    submitWorkspaceMutation,
    flushQueueNow,
    clearSyncedQueue,
    clearAllQueued,
    runComputeNow,
    refreshCacheStats,
    clearAllCaches,
  } = useWebPulse();

  const [mutationTitle, setMutationTitle] = useState('Edge Sync Checkpoint');
  const [mutationRegion, setMutationRegion] = useState('blr-01');
  const [mutationSeverity, setMutationSeverity] = useState<WorkspaceRecord['severity']>('elevated');
  const [mutationPriority, setMutationPriority] = useState<RequestPriority>('critical');
  const [mutationValue, setMutationValue] = useState(74.5);

  const handleSubmitMutation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mutationTitle.trim()) return;
    await submitWorkspaceMutation({
      title: mutationTitle.trim(),
      region: mutationRegion,
      severity: mutationSeverity,
      priority: mutationPriority,
      value: mutationValue,
    });
  };

  return (
    <div className="space-y-6">
      {/* Master Policy Control Bar */}
      <div className="wp-card rounded-xl p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-lg font-medium text-[#ededed]">
              Proactive adaptation, resource priority &amp; offline storage
            </h2>
            <p className="mt-1 text-xs text-[#a1a1a6]">
              Configure or observe all adaptive levers live: media quality, payload compression, sync cadence, resource
              priority manager, edge/cloud computation, persistent priority queue, and offline-first caches.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => toggleAdaptiveEngine(!policy.adaptiveEnabled)}
              className={`rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors ${
                policy.adaptiveEnabled
                  ? 'border-[#4cc38a]/35 bg-[#17261f] text-[#8ee0b4] hover:bg-[#1d3027]'
                  : 'border-[#e5484d]/40 bg-[#26181a] text-[#f5a3a6] hover:bg-[#2e1d20]'
              }`}
            >
              {policy.adaptiveEnabled ? 'Adaptive engine: on' : 'Reactive baseline (off)'}
            </button>
            <button
              onClick={() => toggleAutoPolicyMode(!policy.autoMode)}
              disabled={!policy.adaptiveEnabled}
              className={`rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors disabled:opacity-40 ${
                policy.autoMode
                  ? 'border-[#2dd4bf]/35 bg-[#232325] text-[#ededed]'
                  : 'border-[#e5a93c]/40 bg-[#232018] text-[#f3d18a]'
              }`}
            >
              {policy.autoMode ? 'Auto-pilot: prediction driven' : 'Manual lever override'}
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-lg border border-white/[0.06] bg-[#141415] p-3">
            <label className="text-xs font-normal text-[#85858b]">Media quality</label>
            <select
              value={policy.mediaQuality}
              disabled={!policy.adaptiveEnabled}
              onChange={(e) => updatePolicyManual({ mediaQuality: e.target.value as MediaQualityTier })}
              className="mt-1.5 w-full rounded-md border border-white/[0.08] bg-[#19191b] px-2.5 py-1.5 font-mono text-xs text-[#ededed] disabled:opacity-50"
            >
              <option value="ultra">ultra (1280x720)</option>
              <option value="high">high (960x540)</option>
              <option value="medium">medium (640x360)</option>
              <option value="low">low (320x180)</option>
              <option value="placeholder">placeholder (160x90)</option>
            </select>
          </div>

          <div className="rounded-lg border border-white/[0.06] bg-[#141415] p-3">
            <label className="text-xs font-normal text-[#85858b]">Compression mode</label>
            <select
              value={policy.compressionMode}
              disabled={!policy.adaptiveEnabled}
              onChange={(e) => updatePolicyManual({ compressionMode: e.target.value as CompressionMode })}
              className="mt-1.5 w-full rounded-md border border-white/[0.08] bg-[#19191b] px-2.5 py-1.5 font-mono text-xs text-[#ededed] disabled:opacity-50"
            >
              <option value="full">full (verbose)</option>
              <option value="compact">compact (pruned + gzip)</option>
              <option value="delta">delta (diff-only)</option>
            </select>
          </div>

          <div className="rounded-lg border border-white/[0.06] bg-[#141415] p-3">
            <label className="text-xs font-normal text-[#85858b]">Sync interval</label>
            <select
              value={policy.syncIntervalMs}
              disabled={!policy.adaptiveEnabled}
              onChange={(e) => updatePolicyManual({ syncIntervalMs: Number(e.target.value) })}
              className="mt-1.5 w-full rounded-md border border-white/[0.08] bg-[#19191b] px-2.5 py-1.5 font-mono text-xs text-[#ededed] disabled:opacity-50"
            >
              <option value={2500}>2.5s (fast)</option>
              <option value={4500}>4.5s (watch)</option>
              <option value={8000}>8.0s (degrading)</option>
              <option value={15000}>15.0s (conserve)</option>
              <option value={0}>Paused (offline)</option>
            </select>
          </div>

          <div className="rounded-lg border border-white/[0.06] bg-[#141415] p-3">
            <label className="text-xs font-normal text-[#85858b]">Compute location</label>
            <select
              value={policy.computeLocation}
              disabled={!policy.adaptiveEnabled}
              onChange={(e) => updatePolicyManual({ computeLocation: e.target.value as ComputeLocation })}
              className="mt-1.5 w-full rounded-md border border-white/[0.08] bg-[#19191b] px-2.5 py-1.5 font-mono text-xs text-[#ededed] disabled:opacity-50"
            >
              <option value="cloud">cloud (Express API)</option>
              <option value="hybrid">hybrid (digest + API)</option>
              <option value="edge">edge (local Web Worker)</option>
            </select>
          </div>

          <div className="rounded-lg border border-white/[0.06] bg-[#141415] p-3">
            <label className="text-xs font-normal text-[#85858b]">Cache strategy</label>
            <select
              value={policy.cacheStrategy}
              disabled={!policy.adaptiveEnabled}
              onChange={(e) => updatePolicyManual({ cacheStrategy: e.target.value as CacheStrategy })}
              className="mt-1.5 w-full rounded-md border border-white/[0.08] bg-[#19191b] px-2.5 py-1.5 font-mono text-xs text-[#ededed] disabled:opacity-50"
            >
              <option value="network-first">network-first</option>
              <option value="stale-while-revalidate">stale-while-revalidate</option>
              <option value="cache-first">cache-first</option>
              <option value="offline-only">offline-only (IDB)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Resource Priority Manager + Adaptation Decision Log */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="wp-card rounded-xl p-5 xl:col-span-6">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ListChecks className="h-4 w-4 text-[#85858b]" strokeWidth={1.5} />
              <h3 className="text-sm font-medium text-[#ededed]">Resource priority manager</h3>
            </div>
            <span className="font-mono text-xs text-[#85858b]">Prefetch &amp; deferral</span>
          </div>
          <div className="space-y-2.5">
            {resourcePriorities.map((res) => (
              <div
                key={res.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-[#141415] px-3 py-2.5 text-xs"
              >
                <div>
                  <p className="font-medium text-[#ededed]">{res.name}</p>
                  <p className="font-mono text-xs text-[#85858b]">
                    ~{res.estimatedKb} KB · {res.offlineEssential ? 'Offline-essential' : 'Optional'} · Status:{' '}
                    <span
                      className={
                        res.status === 'prefetched' || res.status === 'cached'
                          ? 'text-[#4cc38a]'
                          : res.status === 'deferred' || res.status === 'paused'
                            ? 'text-[#e5a93c]'
                            : 'text-[#ededed]'
                      }
                    >
                      {res.status}
                    </span>
                  </p>
                </div>
                <select
                  value={res.priority}
                  onChange={(e) => updateResourcePriority(res.id, e.target.value as ResourcePriorityItem['priority'])}
                  aria-label={`Priority for ${res.name}`}
                  className="rounded-md border border-white/[0.08] bg-[#19191b] px-2 py-1 font-mono text-xs text-[#ededed]"
                >
                  <option value="critical">critical</option>
                  <option value="high">high</option>
                  <option value="deferred">deferred</option>
                </select>
              </div>
            ))}
          </div>
        </div>

        <div className="wp-card rounded-xl p-5 xl:col-span-6">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-[#85858b]" strokeWidth={1.5} />
              <h3 className="text-sm font-medium text-[#ededed]">
                Adaptation decision log ({decisionLog.length})
              </h3>
            </div>
            <span className="font-mono text-xs text-[#85858b]">Trigger → Rationale → Actions</span>
          </div>
          <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
            {decisionLog.length === 0 ? (
              <p className="rounded-lg border border-dashed border-white/[0.08] p-4 text-center text-xs text-[#85858b]">
                Policy shifts appear here whenever predicted risk or link conditions trigger an adaptation.
              </p>
            ) : (
              decisionLog.map((d) => (
                <div key={d.id} className="rounded-lg border border-white/[0.06] bg-[#141415] p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[#ededed]">{d.trigger}</span>
                    <span className="rounded border border-white/[0.08] bg-[#19191b] px-1.5 py-0.5 font-mono text-[11px] text-[#a1a1a6]">
                      {d.simulated ? 'Simulated' : 'Measured'}
                    </span>
                  </div>
                  <p className="mt-1 text-[#a1a1a6]">{d.rationale}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {d.actions.map((act) => (
                      <span
                        key={act}
                        className="rounded border border-white/[0.06] bg-[#19191b] px-1.5 py-0.5 font-mono text-[11px] text-[#2dd4bf]"
                      >
                        {act}
                      </span>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Media Adaptation + Compute Offload */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="wp-card rounded-xl p-5 xl:col-span-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ImageIcon className="h-4 w-4 text-[#85858b]" strokeWidth={1.5} />
              <h3 className="text-sm font-medium text-[#ededed]">
                Bandwidth-aware adaptive media delivery
              </h3>
            </div>
            <span className="font-mono text-xs text-[#2dd4bf]">Active tier: {policy.mediaQuality}</span>
          </div>
          <p className="mb-4 text-xs text-[#a1a1a6]">
            Assets render at 5 distinct detail and byte sizes from the Express server, cache into Service Worker +
            IndexedDB, and fall back when offline.
          </p>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {MEDIA_ASSETS.map((asset) => {
              const preview = mediaPreviews[asset.id];
              return (
                <div
                  key={asset.id}
                  className="flex flex-col justify-between rounded-xl border border-white/[0.06] bg-[#141415] p-3"
                >
                  <div>
                    <span className="text-xs font-medium text-[#ededed]">{asset.label}</span>
                    <div className="mt-2 flex aspect-video w-full items-center justify-center overflow-hidden rounded-lg border border-white/[0.06] bg-[#19191b]">
                      {preview?.objectUrl ? (
                        <img src={preview.objectUrl} alt={asset.label} className="h-full w-full object-cover" />
                      ) : (
                        <span className="text-xs text-[#85858b]">Load {policy.mediaQuality}</span>
                      )}
                    </div>
                    {preview && (
                      <div className="mt-2 space-y-0.5 font-mono text-xs text-[#a1a1a6]">
                        <p>
                          Tier: <span className="text-[#2dd4bf]">{preview.deliveredTier}</span> ({preview.width}x
                          {preview.height})
                        </p>
                        <p>
                          Size: <span className="text-[#ededed]">{(preview.bytes / 1024).toFixed(1)} KB</span> ·{' '}
                          {preview.loadTimeMs} ms
                        </p>
                        <p>
                          Source: <span className="text-[#ededed]">{preview.cacheLayer}</span>
                        </p>
                      </div>
                    )}
                  </div>
                  <div className="mt-3 flex gap-1.5">
                    <button
                      onClick={() => void loadMediaPreview(asset.id)}
                      className="flex-1 rounded-lg border border-white/[0.1] bg-[#232325] px-2.5 py-1.5 text-xs font-medium text-[#ededed] transition-colors hover:bg-[#2a2a2d]"
                    >
                      Load ({policy.mediaQuality})
                    </button>
                    <button
                      onClick={() => void loadMediaPreview(asset.id, 'ultra')}
                      className="rounded-lg border border-white/[0.08] bg-[#19191b] px-2.5 py-1.5 text-xs text-[#a1a1a6] transition-colors hover:text-[#ededed]"
                    >
                      Ultra
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="space-y-4 xl:col-span-5">
          <div className="wp-card rounded-xl p-5">
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Cpu className="h-4 w-4 text-[#85858b]" strokeWidth={1.5} />
                <h3 className="text-sm font-medium text-[#ededed]">
                  Computation offloading
                </h3>
              </div>
              <span className="font-mono text-xs text-[#2dd4bf]">{policy.computeLocation}</span>
            </div>
            <p className="text-xs text-[#a1a1a6]">
              Runs telemetry anomaly scoring on Express or inside the local browser Web Worker.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                onClick={() => void runComputeNow('cloud')}
                disabled={isComputing}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#232325] px-3 py-1.5 text-xs font-medium text-[#ededed] transition-colors hover:bg-[#2a2a2d] disabled:opacity-50"
              >
                <Play className="h-3 w-3 text-[#85858b]" strokeWidth={1.5} /> Cloud
              </button>
              <button
                onClick={() => void runComputeNow('hybrid')}
                disabled={isComputing}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#232325] px-3 py-1.5 text-xs font-medium text-[#ededed] transition-colors hover:bg-[#2a2a2d] disabled:opacity-50"
              >
                <Play className="h-3 w-3 text-[#85858b]" strokeWidth={1.5} /> Hybrid
              </button>
              <button
                onClick={() => void runComputeNow('edge')}
                disabled={isComputing}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#232325] px-3 py-1.5 text-xs font-medium text-[#ededed] transition-colors hover:bg-[#2a2a2d] disabled:opacity-50"
              >
                <Play className="h-3 w-3 text-[#2dd4bf]" strokeWidth={1.5} /> Edge worker
              </button>
            </div>
            {lastComputeResult && (
              <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg border border-white/[0.06] bg-[#141415] p-3 font-mono text-xs">
                <div>
                  <span className="text-[#85858b]">Location:</span>{' '}
                  <span className="font-medium text-[#ededed]">
                    {lastComputeResult.location}
                    {lastComputeResult.fallbackUsed ? ' (fallback)' : ''}
                  </span>
                </div>
                <div>
                  <span className="text-[#85858b]">Total:</span>{' '}
                  <span className="font-medium text-[#4cc38a]">{lastComputeResult.totalTimeMs} ms</span>
                </div>
                <div>
                  <span className="text-[#85858b]">Net wait:</span>{' '}
                  <span className="text-[#a1a1a6]">{lastComputeResult.networkWaitMs} ms</span>
                </div>
                <div>
                  <span className="text-[#85858b]">CPU:</span>{' '}
                  <span className="text-[#a1a1a6]">{lastComputeResult.computeTimeMs} ms</span>
                </div>
              </div>
            )}
          </div>

          <div className="wp-card rounded-xl p-5">
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-[#85858b]" strokeWidth={1.5} />
                <h3 className="text-sm font-medium text-[#ededed]">Compression &amp; payload diet</h3>
              </div>
              <button
                onClick={() => void triggerManualSync()}
                disabled={isSyncing}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#232325] px-2.5 py-1 text-xs font-medium text-[#ededed] transition-colors hover:bg-[#2a2a2d]"
              >
                <RefreshCw className={`h-3 w-3 ${isSyncing ? 'animate-spin' : ''}`} strokeWidth={1.5} />
                Test sync
              </button>
            </div>
            {lastFeedMeta ? (
              <div className="grid grid-cols-2 gap-2.5 rounded-lg border border-white/[0.06] bg-[#141415] p-3 font-mono text-xs">
                <div>
                  <p className="text-[#85858b]">Mode</p>
                  <p className="mt-0.5 font-medium text-[#ededed]">{lastFeedMeta.mode}</p>
                </div>
                <div>
                  <p className="text-[#85858b]">Saved</p>
                  <p className="mt-0.5 font-medium text-[#4cc38a]">{lastFeedMeta.compressionRatioPct}%</p>
                </div>
                <div>
                  <p className="text-[#85858b]">Uncompressed</p>
                  <p className="mt-0.5 text-[#a1a1a6]">{(lastFeedMeta.uncompressedBytes / 1024).toFixed(2)} KB</p>
                </div>
                <div>
                  <p className="text-[#85858b]">Wire / cache</p>
                  <p className="mt-0.5 text-[#a1a1a6]">
                    {(lastFeedMeta.transferredBytes / 1024).toFixed(2)} KB ({lastFeedMeta.cacheSource})
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#85858b]">Syncing initial payload...</p>
            )}
          </div>
        </div>
      </div>

      {/* Persistent Request Queue + Offline Storage & Cache Explorer */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="wp-card rounded-xl p-5 xl:col-span-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ArrowUpRight className="h-4 w-4 text-[#85858b]" strokeWidth={1.5} />
              <h3 className="text-sm font-medium text-[#ededed]">
                Persistent priority request queue ({queue.length})
              </h3>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => void flushQueueNow()}
                className="rounded-lg border border-white/[0.1] bg-[#232325] px-2.5 py-1 text-xs font-medium text-[#ededed] transition-colors hover:bg-[#2a2a2d]"
              >
                Flush queue
              </button>
              <button
                onClick={() => void clearSyncedQueue()}
                className="rounded-lg border border-white/[0.08] bg-[#141415] px-2.5 py-1 text-xs text-[#a1a1a6] transition-colors hover:text-[#ededed]"
              >
                Clear synced
              </button>
              <button
                onClick={() => void clearAllQueued()}
                className="rounded-lg border border-[#e5484d]/35 bg-[#26181a] px-2.5 py-1 text-xs text-[#f5a3a6] transition-colors hover:bg-[#2e1d20]"
              >
                Purge
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmitMutation} className="mb-4 grid grid-cols-1 gap-2.5 rounded-xl border border-white/[0.06] bg-[#141415] p-3 sm:grid-cols-12">
            <input
              type="text"
              value={mutationTitle}
              onChange={(e) => setMutationTitle(e.target.value)}
              placeholder="Node or mutation title"
              className="rounded-lg border border-white/[0.08] bg-[#19191b] px-3 py-1.5 text-xs text-[#ededed] sm:col-span-4"
            />
            <select
              value={mutationRegion}
              onChange={(e) => setMutationRegion(e.target.value)}
              className="rounded-lg border border-white/[0.08] bg-[#19191b] px-2.5 py-1.5 text-xs text-[#ededed] sm:col-span-2"
            >
              <option value="iad-01">iad-01</option>
              <option value="fra-02">fra-02</option>
              <option value="blr-01">blr-01</option>
              <option value="sin-01">sin-01</option>
            </select>
            <select
              value={mutationPriority}
              onChange={(e) => setMutationPriority(e.target.value as RequestPriority)}
              className="rounded-lg border border-white/[0.08] bg-[#19191b] px-2.5 py-1.5 text-xs text-[#ededed] sm:col-span-2"
            >
              <option value="critical">critical</option>
              <option value="normal">normal</option>
              <option value="background">background</option>
            </select>
            <select
              value={mutationSeverity}
              onChange={(e) => setMutationSeverity(e.target.value as WorkspaceRecord['severity'])}
              className="rounded-lg border border-white/[0.08] bg-[#19191b] px-2.5 py-1.5 text-xs text-[#ededed] sm:col-span-2"
            >
              <option value="nominal">nominal</option>
              <option value="elevated">elevated</option>
              <option value="critical">critical</option>
            </select>
            <button
              type="submit"
              onClick={() => setMutationValue(Number((40 + Math.random() * 50).toFixed(1)))}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#ededed] px-3 py-1.5 text-xs font-medium text-[#141415] transition-colors hover:bg-white sm:col-span-2"
            >
              <Send className="h-3 w-3" strokeWidth={1.5} />
              Dispatch
            </button>
          </form>

          <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
            {queue.length === 0 ? (
              <p className="rounded-lg border border-dashed border-white/[0.08] p-4 text-center text-xs text-[#85858b]">
                Queue is empty. Under degrading conditions, non-critical requests are queued automatically; under
                outage, all mutations queue in IndexedDB and auto-replay upon reconnection.
              </p>
            ) : (
              queue.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-[#141415] px-3 py-2 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded border px-1.5 py-0.5 font-mono text-[11px] font-medium ${
                          item.priority === 'critical'
                            ? 'border-[#e5484d]/35 bg-[#26181a] text-[#f5a3a6]'
                            : item.priority === 'normal'
                              ? 'border-white/[0.08] bg-[#19191b] text-[#ededed]'
                              : 'border-white/[0.06] bg-[#19191b] text-[#85858b]'
                        }`}
                      >
                        {item.priority}
                      </span>
                      <span className="font-medium text-[#ededed]">
                        {String(item.payload.title || item.endpoint)}
                      </span>
                    </div>
                    <p className="mt-0.5 font-mono text-xs text-[#85858b]">
                      Key: {item.idempotencyKey.slice(0, 14)} · Attempts: {item.attempts}
                      {item.lastError ? ` · ${item.lastError}` : ''}
                    </p>
                  </div>
                  <span
                    className={`rounded-md border px-2 py-0.5 font-mono text-xs font-medium ${
                      item.status === 'synced'
                        ? 'border-[#4cc38a]/30 bg-[#17261f] text-[#8ee0b4]'
                        : item.status === 'retrying'
                          ? 'border-[#e5a93c]/35 bg-[#232018] text-[#f3d18a]'
                          : 'border-[#2dd4bf]/30 bg-[#19191b] text-[#2dd4bf]'
                    }`}
                  >
                    {item.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Service Worker, IndexedDB & Offline Storage Indicator */}
        <div className="wp-card rounded-xl p-5 xl:col-span-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-[#85858b]" strokeWidth={1.5} />
              <h3 className="text-sm font-medium text-[#ededed]">
                Offline storage &amp; cache explorer
              </h3>
            </div>
            <div className="flex gap-1.5">
              <button
                onClick={() => void triggerManualPrefetch()}
                disabled={isPrefetching}
                className="inline-flex items-center gap-1 rounded-lg border border-white/[0.1] bg-[#232325] px-2.5 py-1 text-xs font-medium text-[#ededed] transition-colors hover:bg-[#2a2a2d]"
              >
                <HardDriveDownload className="h-3 w-3" strokeWidth={1.5} />
                Prefetch
              </button>
              <button
                onClick={() => void refreshCacheStats()}
                className="rounded-lg border border-white/[0.08] bg-[#141415] px-2.5 py-1 text-xs text-[#a1a1a6] transition-colors hover:text-[#ededed]"
              >
                Refresh
              </button>
              <button
                onClick={() => void clearAllCaches()}
                className="inline-flex items-center gap-1 rounded-lg border border-[#e5484d]/35 bg-[#26181a] px-2.5 py-1 text-xs text-[#f5a3a6] transition-colors hover:bg-[#2e1d20]"
              >
                <Trash2 className="h-3 w-3" strokeWidth={1.5} />
                Purge
              </button>
            </div>
          </div>

          <div className="space-y-3 text-xs">
            <div className="rounded-lg border border-white/[0.06] bg-[#141415] p-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[#a1a1a6]">
                  <HardDrive className="h-3.5 w-3.5 text-[#85858b]" strokeWidth={1.5} />
                  Browser storage quota
                </span>
                <span className="font-mono text-[#ededed]">
                  {storageQuota.supported
                    ? `${(storageQuota.usageBytes / (1024 * 1024)).toFixed(2)} MB used`
                    : 'Quota API N/A'}
                </span>
              </div>
              {storageQuota.supported && (
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded bg-[#232325]">
                  <div
                    className="h-full rounded bg-[#2dd4bf]"
                    style={{ width: `${Math.max(2, Math.min(100, storageQuota.percentUsed * 10))}%` }}
                  />
                </div>
              )}
              <div className="mt-2.5 flex items-center justify-between">
                <span className="text-[#85858b]">Service Worker</span>
                <span
                  className={`font-mono font-medium ${
                    cacheStats.swRegistered ? 'text-[#4cc38a]' : 'text-[#e5a93c]'
                  }`}
                >
                  {cacheStats.swRegistered ? `Active (${cacheStats.swState})` : cacheStats.swState}
                </span>
              </div>
              <div className="mt-1 flex items-center justify-between">
                <span className="text-[#85858b]">SW cache storage</span>
                <span className="font-mono text-[#ededed]">
                  {cacheStats.swCacheEntries} entries · {(cacheStats.swCacheBytes / 1024).toFixed(1)} KB
                </span>
              </div>
            </div>

            <div className="rounded-lg border border-white/[0.06] bg-[#141415] p-3">
              <div className="mb-2 flex items-center gap-1.5 font-medium text-[#ededed]">
                <Database className="h-3.5 w-3.5 text-[#85858b]" strokeWidth={1.5} />
                IndexedDB object stores (webpulse-db)
              </div>
              <div className="grid grid-cols-2 gap-2 font-mono text-xs">
                <div className="flex justify-between rounded bg-[#19191b] px-2 py-1.5">
                  <span className="text-[#85858b]">telemetry</span>
                  <span className="text-[#ededed]">{cacheStats.idbTelemetryCount}</span>
                </div>
                <div className="flex justify-between rounded bg-[#19191b] px-2 py-1.5">
                  <span className="text-[#85858b]">apiCache</span>
                  <span className="text-[#ededed]">{cacheStats.idbApiCacheCount}</span>
                </div>
                <div className="flex justify-between rounded bg-[#19191b] px-2 py-1.5">
                  <span className="text-[#85858b]">mediaCache</span>
                  <span className="text-[#ededed]">{cacheStats.idbMediaCount}</span>
                </div>
                <div className="flex justify-between rounded bg-[#19191b] px-2 py-1.5">
                  <span className="text-[#85858b]">prefetchCache</span>
                  <span className="text-[#ededed]">{cacheStats.idbPrefetchCount}</span>
                </div>
                <div className="flex justify-between rounded bg-[#19191b] px-2 py-1.5">
                  <span className="text-[#85858b]">requestQueue</span>
                  <span className="text-[#ededed]">{cacheStats.idbQueueCount}</span>
                </div>
                <div className="flex justify-between rounded bg-[#19191b] px-2 py-1.5">
                  <span className="text-[#85858b]">benchmarks</span>
                  <span className="text-[#ededed]">{cacheStats.idbBenchmarksCount}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
