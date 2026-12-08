import { Flame, Play, Presentation, Radio, RotateCcw, Sliders, Square, Wifi, WifiOff } from 'lucide-react';
import { useWebPulse } from '../context/WebPulseContext';
import { SIMULATION_PRESETS } from '../services/simulationPresets';
import { ChannelSourceBadge, PredictionStateBadge } from './StatusBadges';

export function SimulationLabView() {
  const {
    rawBrowser,
    simConfig,
    prediction,
    telemetryHistory,
    demoState,
    applySimPreset,
    updateSimConfig,
    startDegradationRamp,
    stopDegradationRamp,
    startDemoMode,
    stopDemoMode,
  } = useWebPulse();

  const latest = telemetryHistory[telemetryHistory.length - 1];
  const coreScenarios = SIMULATION_PRESETS.filter((p) => p.scenarioCode);
  const extraProfiles = SIMULATION_PRESETS.filter((p) => !p.scenarioCode);

  return (
    <div className="space-y-6">
      {/* Header Distinction */}
      <div className="wp-card rounded-xl p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-lg font-medium text-[#ededed]">Network simulation laboratory</h2>
              <ChannelSourceBadge simConfig={simConfig} />
              <PredictionStateBadge state={prediction.state} />
            </div>
            <p className="mt-1 text-xs text-[#a1a1a6]">
              Test scenarios A–D or inject custom latency, jitter, packet loss, and download bandwidth ceilings. Physical
              browser telemetry remains displayed separately so simulated conditions are always distinct.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {demoState.active ? (
              <button
                onClick={stopDemoMode}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#e5484d]/40 bg-[#26181a] px-3 py-2 text-xs font-medium text-[#f5a3a6] transition-colors hover:bg-[#2e1d20]"
              >
                <Square className="h-3.5 w-3.5" strokeWidth={1.5} />
                Stop demo mode
              </button>
            ) : (
              <button
                onClick={startDemoMode}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#ededed] px-3.5 py-2 text-xs font-medium text-[#141415] transition-colors hover:bg-white"
              >
                <Presentation className="h-3.5 w-3.5" strokeWidth={1.5} />
                Run guided demo (A → D)
              </button>
            )}

            {simConfig.rampActive ? (
              <button
                onClick={stopDegradationRamp}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#e5484d]/40 bg-[#26181a] px-3 py-2 text-xs font-medium text-[#f5a3a6] transition-colors hover:bg-[#2e1d20]"
              >
                <Square className="h-3.5 w-3.5" strokeWidth={1.5} />
                Stop ramp ({simConfig.rampProgressPct}%)
              </button>
            ) : (
              <button
                onClick={startDegradationRamp}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#232325] px-3 py-2 text-xs font-medium text-[#ededed] transition-colors hover:bg-[#2a2a2d]"
              >
                <Play className="h-3.5 w-3.5 text-[#2dd4bf]" strokeWidth={1.5} />
                24s continuous ramp
              </button>
            )}
            <button
              onClick={() => applySimPreset('real-unthrottled')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#232325] px-3 py-2 text-xs font-medium text-[#a1a1a6] transition-colors hover:text-[#ededed]"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
              Reset to live link
            </button>
          </div>
        </div>

        {simConfig.rampActive && (
          <div className="mt-4 rounded-lg border border-white/[0.08] bg-[#141415] p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#ededed]">{simConfig.rampStage}</span>
              <span className="font-mono text-[#2dd4bf]">{simConfig.rampProgressPct}%</span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded bg-[#232325]">
              <div
                className="h-full rounded bg-[#2dd4bf] transition-colors duration-200"
                style={{ width: `${simConfig.rampProgressPct}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Four Primary Scenarios A, B, C, D */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {coreScenarios.map((scenario) => {
          const active = simConfig.presetId === scenario.id;
          return (
            <button
              key={scenario.id}
              onClick={() => applySimPreset(scenario.id)}
              className={`rounded-xl border p-4 text-left transition-colors duration-150 ${
                active
                  ? 'border-[#2dd4bf]/50 bg-[#232325] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                  : 'wp-card hover:bg-[#232325]/60'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-medium text-[#2dd4bf]">{scenario.badge}</span>
                <span
                  className={`rounded border px-1.5 py-0.5 font-mono text-[11px] ${
                    scenario.scenarioCode === 'C'
                      ? 'border-[#e5484d]/35 bg-[#26181a] text-[#f5a3a6]'
                      : scenario.scenarioCode === 'B'
                        ? 'border-[#e5a93c]/35 bg-[#232018] text-[#f3d18a]'
                        : scenario.scenarioCode === 'D'
                          ? 'border-[#4cc38a]/30 bg-[#17261f] text-[#8ee0b4]'
                          : 'border-white/[0.08] bg-[#141415] text-[#a1a1a6]'
                  }`}
                >
                  {scenario.config.outage ? 'Offline' : `${scenario.config.latencyMs} ms`}
                </span>
              </div>
              <p className="mt-2 text-sm font-medium text-[#ededed]">{scenario.name}</p>
              <p className="mt-1 text-xs leading-relaxed text-[#a1a1a6]">{scenario.description}</p>
            </button>
          );
        })}
      </div>

      {/* Real Browser vs Simulated Channel Side-by-Side Comparison */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="wp-card rounded-xl p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Wifi className="h-4 w-4 text-[#85858b]" strokeWidth={1.5} />
              <h3 className="text-sm font-medium text-[#ededed]">
                Actual browser hardware / OS link
              </h3>
            </div>
            <span className="rounded-md border border-white/[0.08] bg-[#232325] px-2 py-0.5 font-mono text-xs text-[#a1a1a6]">
              Measured
            </span>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-lg border border-white/[0.06] bg-[#141415] p-3">
              <p className="text-[#85858b]">navigator.onLine</p>
              <p className="mt-1 font-mono text-sm font-medium text-[#ededed]">
                {rawBrowser.online ? 'True (online)' : 'False (offline)'}
              </p>
            </div>
            <div className="rounded-lg border border-white/[0.06] bg-[#141415] p-3">
              <p className="text-[#85858b]">Network Information API</p>
              <p className="mt-1 font-mono text-sm font-medium text-[#ededed]">
                {rawBrowser.apiSupported
                  ? `${rawBrowser.effectiveType?.toUpperCase() ?? '4G'} · ${rawBrowser.downlinkMbps ?? '—'} Mbps`
                  : 'Unsupported'}
              </p>
            </div>
            <div className="rounded-lg border border-white/[0.06] bg-[#141415] p-3">
              <p className="text-[#85858b]">Raw HTTP probe RTT</p>
              <p className="mt-1 font-mono text-sm font-medium text-[#4cc38a]">
                {rawBrowser.rawProbeRttMs !== null ? `${rawBrowser.rawProbeRttMs} ms` : '—'}
              </p>
            </div>
            <div className="rounded-lg border border-white/[0.06] bg-[#141415] p-3">
              <p className="text-[#85858b]">Raw down / upload speed</p>
              <p className="mt-1 font-mono text-xs font-medium text-[#ededed]">
                {rawBrowser.rawProbeBandwidthKbps !== null
                  ? `${(rawBrowser.rawProbeBandwidthKbps / 1000).toFixed(1)} Mbps`
                  : '—'}{' '}
                /{' '}
                {rawBrowser.rawProbeUploadKbps !== null
                  ? `${(rawBrowser.rawProbeUploadKbps / 1000).toFixed(1)} Mbps`
                  : '—'}
              </p>
            </div>
          </div>
        </div>

        <div className="wp-card rounded-xl p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Radio className="h-4 w-4 text-[#2dd4bf]" strokeWidth={1.5} />
              <h3 className="text-sm font-medium text-[#ededed]">
                Effective application channel
              </h3>
            </div>
            <span
              className={`rounded-md border px-2 py-0.5 font-mono text-xs ${
                simConfig.enabled
                  ? 'border-[#2dd4bf]/30 bg-[#141415] text-[#2dd4bf]'
                  : 'border-[#4cc38a]/30 bg-[#17261f] text-[#8ee0b4]'
              }`}
            >
              {simConfig.enabled ? 'Simulated' : 'Live pass-through'}
            </span>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-lg border border-white/[0.06] bg-[#141415] p-3">
              <p className="text-[#85858b]">Effective RTT</p>
              <p className="mt-1 font-mono text-sm font-medium text-[#ededed]">
                {latest?.effectiveOnline ? `${Math.round(latest.rttMs)} ms` : 'Offline'}
              </p>
            </div>
            <div className="rounded-lg border border-white/[0.06] bg-[#141415] p-3">
              <p className="text-[#85858b]">Download / upload cap</p>
              <p className="mt-1 font-mono text-xs font-medium text-[#ededed]">
                {latest
                  ? `${latest.bandwidthKbps >= 1000 ? `${(latest.bandwidthKbps / 1000).toFixed(1)}M` : `${Math.round(latest.bandwidthKbps)}K`} / ${latest.uploadBandwidthKbps >= 1000 ? `${(latest.uploadBandwidthKbps / 1000).toFixed(1)}M` : `${Math.round(latest.uploadBandwidthKbps)}K`}`
                  : '—'}
              </p>
            </div>
            <div className="rounded-lg border border-white/[0.06] bg-[#141415] p-3">
              <p className="text-[#85858b]">Injected jitter</p>
              <p className="mt-1 font-mono text-sm font-medium text-[#ededed]">
                {latest ? `${Math.round(latest.jitterMs)} ms` : '0 ms'}
              </p>
            </div>
            <div className="rounded-lg border border-white/[0.06] bg-[#141415] p-3">
              <p className="text-[#85858b]">Packet loss / outage</p>
              <p className="mt-1 font-mono text-sm font-medium text-[#e5484d]">
                {simConfig.enabled && simConfig.outage
                  ? '100% outage'
                  : `${latest ? latest.packetLossPct.toFixed(1) : 0}% loss`}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Extra Profiles + Custom Sliders */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="wp-card rounded-xl p-5 xl:col-span-5">
          <div className="mb-3 flex items-center gap-2">
            <Flame className="h-4 w-4 text-[#85858b]" strokeWidth={1.5} />
            <h3 className="text-sm font-medium text-[#ededed]">Additional stress &amp; live profiles</h3>
          </div>
          <div className="space-y-2.5">
            {extraProfiles.map((preset) => {
              const active = simConfig.presetId === preset.id;
              return (
                <button
                  key={preset.id}
                  onClick={() => applySimPreset(preset.id)}
                  className={`w-full rounded-lg border p-3 text-left transition-colors duration-150 ${
                    active
                      ? 'border-[#2dd4bf]/45 bg-[#232325]'
                      : 'border-white/[0.06] bg-[#141415] hover:bg-[#232325]/70'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#ededed]">{preset.name}</span>
                    <span className="rounded border border-white/[0.08] bg-[#19191b] px-1.5 py-0.5 font-mono text-[11px] text-[#a1a1a6]">
                      {preset.badge}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#85858b]">{preset.description}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="wp-card rounded-xl p-5 xl:col-span-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Sliders className="h-4 w-4 text-[#85858b]" strokeWidth={1.5} />
              <h3 className="text-sm font-medium text-[#ededed]">Custom channel fault injection</h3>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#ededed]">
              <input
                type="checkbox"
                checked={simConfig.enabled}
                onChange={(e) => updateSimConfig({ enabled: e.target.checked })}
                className="h-4 w-4 rounded border-white/20 bg-[#141415] accent-[#2dd4bf]"
              />
              Enable simulation override
            </label>
          </div>

          <div className="select-none space-y-5">
            <div>
              <div className="mb-1.5 flex justify-between text-xs">
                <span className="text-[#a1a1a6]">Latency (ms)</span>
                <span className="font-mono font-medium text-[#ededed]">{simConfig.latencyMs} ms</span>
              </div>
              <input
                type="range"
                min={0}
                max={2500}
                step={10}
                value={simConfig.latencyMs}
                onChange={(e) => updateSimConfig({ enabled: true, latencyMs: Number(e.target.value) })}
                className="w-full accent-[#2dd4bf]"
              />
            </div>

            <div>
              <div className="mb-1.5 flex justify-between text-xs">
                <span className="text-[#a1a1a6]">Download speed cap</span>
                <span className="font-mono font-medium text-[#ededed]">
                  {simConfig.bandwidthKbps >= 1000
                    ? `${(simConfig.bandwidthKbps / 1000).toFixed(1)} Mbps`
                    : `${simConfig.bandwidthKbps} Kbps`}
                </span>
              </div>
              <input
                type="range"
                min={32}
                max={30000}
                step={32}
                value={simConfig.bandwidthKbps}
                onChange={(e) => updateSimConfig({ enabled: true, bandwidthKbps: Number(e.target.value) })}
                className="w-full accent-[#2dd4bf]"
              />
            </div>

            <div>
              <div className="mb-1.5 flex justify-between text-xs">
                <span className="text-[#a1a1a6]">Jitter (± variance)</span>
                <span className="font-mono font-medium text-[#ededed]">{simConfig.jitterMs} ms</span>
              </div>
              <input
                type="range"
                min={0}
                max={600}
                step={5}
                value={simConfig.jitterMs}
                onChange={(e) => updateSimConfig({ enabled: true, jitterMs: Number(e.target.value) })}
                className="w-full accent-[#2dd4bf]"
              />
            </div>

            <div>
              <div className="mb-1.5 flex justify-between text-xs">
                <span className="text-[#a1a1a6]">Packet loss (%)</span>
                <span className="font-mono font-medium text-[#e5484d]">{simConfig.packetLossPct}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={simConfig.packetLossPct}
                onChange={(e) => updateSimConfig({ enabled: true, packetLossPct: Number(e.target.value) })}
                className="w-full accent-[#e5484d]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e5484d]/35 bg-[#26181a] p-4">
              <div>
                <p className="text-xs font-medium text-[#f5a3a6]">Hard outage kill switch (Scenario C)</p>
                <p className="text-xs text-[#f5a3a6]/80">
                  Drops live HTTP transport; validates Service Worker / IndexedDB offline-first reads and mutation queue.
                </p>
              </div>
              <button
                onClick={() => updateSimConfig({ enabled: true, outage: !simConfig.outage })}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-4 py-2 text-xs font-medium transition-colors duration-150 ${
                  simConfig.outage
                    ? 'border-[#4cc38a]/40 bg-[#17261f] text-[#8ee0b4] hover:bg-[#1d3027]'
                    : 'border-[#e5484d]/50 bg-[#e5484d]/20 text-[#f5a3a6] hover:bg-[#e5484d]/30'
                }`}
              >
                <WifiOff className="h-3.5 w-3.5" strokeWidth={1.5} />
                {simConfig.outage ? 'Restore connectivity' : 'Trigger hard outage'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
