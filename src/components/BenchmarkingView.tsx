import { useState } from 'react';
import { BarChart3, CheckCircle2, Download, Play, XCircle } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useWebPulse } from '../context/WebPulseContext';
import type { BenchmarkRun } from '../types/webpulse';

function downloadText(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const TOOLTIP_STYLE = {
  backgroundColor: '#19191b',
  borderColor: 'rgba(237, 237, 237, 0.12)',
  borderRadius: '8px',
  fontSize: '12px',
  color: '#ededed',
};

export function BenchmarkingView() {
  const { benchmarkRuns, benchmarkRunning, benchmarkProgress, runBenchmarkSuite } = useWebPulse();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const activeRun: BenchmarkRun | undefined =
    benchmarkRuns.find((r) => r.id === selectedId) ?? benchmarkRuns[0];

  const handleExportJson = () => {
    if (!activeRun) return;
    downloadText(`webpulse-benchmark-${activeRun.id}.json`, JSON.stringify(activeRun, null, 2), 'application/json');
  };

  const handleExportCsv = () => {
    if (!activeRun) return;
    const header =
      'Step,Phase,Label,ReactiveMs,WebPulseMs,ReactiveSuccess,WebPulseSuccess,ReactiveBytes,WebPulseBytes,ReactiveSource,WebPulseSource';
    const rows = activeRun.steps.map(
      (s) =>
        `${s.stepIndex},${s.phase},"${s.label}",${s.baselineDurationMs},${s.adaptiveDurationMs},${s.baselineSuccess},${s.adaptiveSuccess},${s.baselineBytes},${s.adaptiveBytes},"${s.baselineSource}","${s.adaptiveSource}"`
    );
    downloadText(`webpulse-benchmark-${activeRun.id}.csv`, [header, ...rows].join('\n'), 'text/csv');
  };

  const latencyChartData =
    activeRun?.steps.map((s) => ({
      name: `#${s.stepIndex}`,
      ReactiveApp: s.baselineDurationMs,
      WebPulse: s.adaptiveDurationMs,
    })) ?? [];

  const bytesChartData =
    activeRun?.steps.map((s) => ({
      name: `#${s.stepIndex}`,
      ReactiveKB: Number((s.baselineBytes / 1024).toFixed(1)),
      WebPulseKB: Number((s.adaptiveBytes / 1024).toFixed(1)),
    })) ?? [];

  return (
    <div className="space-y-6">
      <div className="wp-card rounded-xl p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-medium text-[#ededed]">
                Reactive application vs. WebPulse benchmark
              </h2>
              <span className="rounded-md border border-white/[0.08] bg-[#232325] px-2 py-0.5 font-mono text-xs text-[#a1a1a6]">
                Simulated profile · Real execution
              </span>
            </div>
            <p className="mt-1 text-xs text-[#a1a1a6]">
              Runs both a standard reactive application and WebPulse against the same deterministic 9-step degradation
              profile (Healthy → Degrading → Outage → Recovery) measuring failed requests, data transferred, cache hit
              rate, time to usable content, and request recovery time.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => void runBenchmarkSuite()}
              disabled={benchmarkRunning}
              className="inline-flex items-center gap-2 rounded-lg bg-[#ededed] px-4 py-2 text-xs font-medium text-[#141415] transition-colors hover:bg-white disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" strokeWidth={1.5} />
              {benchmarkRunning ? 'Running benchmark...' : 'Run benchmark'}
            </button>
            {activeRun && (
              <>
                <button
                  onClick={handleExportJson}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#232325] px-3 py-2 text-xs font-medium text-[#ededed] transition-colors hover:bg-[#2a2a2d]"
                >
                  <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
                  JSON
                </button>
                <button
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#232325] px-3 py-2 text-xs font-medium text-[#ededed] transition-colors hover:bg-[#2a2a2d]"
                >
                  <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
                  CSV
                </button>
              </>
            )}
          </div>
        </div>

        {benchmarkRunning && benchmarkProgress && (
          <div className="mt-4 rounded-lg border border-white/[0.08] bg-[#141415] p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#ededed]">{benchmarkProgress.phaseLabel}</span>
              <span className="font-mono text-[#a1a1a6]">
                Step {benchmarkProgress.completedSteps} / {benchmarkProgress.totalSteps}
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded bg-[#232325]">
              <div
                className="h-full rounded bg-[#2dd4bf] transition-colors duration-200"
                style={{
                  width: `${Math.round((benchmarkProgress.completedSteps / Math.max(1, benchmarkProgress.totalSteps)) * 100)}%`,
                }}
              />
            </div>
          </div>
        )}
      </div>

      {!activeRun ? (
        <div className="wp-card rounded-xl p-10 text-center">
          <BarChart3 className="mx-auto h-8 w-8 text-[#85858b]" strokeWidth={1.5} />
          <h3 className="mt-3 text-base font-medium text-[#ededed]">No benchmark report generated</h3>
          <p className="mx-auto mt-1 max-w-lg text-xs text-[#85858b]">
            Run the benchmark above to measure actual timings, failed requests, bytes transferred, cache hit rate, time
            to usable content, and request recovery time.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="wp-card rounded-xl p-4">
              <p className="text-xs text-[#85858b]">Failed requests</p>
              <p className="mt-2 font-mono text-2xl font-medium text-[#4cc38a]">
                {activeRun.baseline.failedRequests} → {activeRun.adaptive.failedRequests}
              </p>
              <p className="mt-1 text-xs text-[#a1a1a6]">
                Success: {activeRun.baseline.successRatePct}% vs {activeRun.adaptive.successRatePct}%
              </p>
            </div>

            <div className="wp-card rounded-xl p-4">
              <p className="text-xs text-[#85858b]">Data transferred</p>
              <p className="mt-2 font-mono text-2xl font-medium text-[#2dd4bf]">
                {activeRun.improvementSummary.bandwidthSavedPct}% saved
              </p>
              <p className="mt-1 text-xs text-[#a1a1a6]">
                {(activeRun.baseline.totalBytesTransferred / 1024).toFixed(1)} KB →{' '}
                {(activeRun.adaptive.totalBytesTransferred / 1024).toFixed(1)} KB
              </p>
            </div>

            <div className="wp-card rounded-xl p-4">
              <p className="text-xs text-[#85858b]">Cache hit rate</p>
              <p className="mt-2 font-mono text-2xl font-medium text-[#ededed]">
                {activeRun.adaptive.cacheHitRatioPct}%
              </p>
              <p className="mt-1 text-xs text-[#a1a1a6]">
                Reactive: {activeRun.baseline.cacheHitRatioPct}% · {activeRun.adaptive.cacheHits} hits
              </p>
            </div>

            <div className="wp-card rounded-xl p-4">
              <p className="text-xs text-[#85858b]">Time to usable content</p>
              <p className="mt-2 font-mono text-2xl font-medium text-[#ededed]">
                {activeRun.adaptive.timeToUsableContentMs} ms
              </p>
              <p className="mt-1 text-xs text-[#a1a1a6]">
                Reactive: {activeRun.baseline.timeToUsableContentMs} ms
              </p>
            </div>

            <div className="wp-card rounded-xl p-4">
              <p className="text-xs text-[#85858b]">Request recovery time</p>
              <p className="mt-2 font-mono text-2xl font-medium text-[#4cc38a]">
                {activeRun.adaptive.requestRecoveryTimeMs} ms
              </p>
              <p className="mt-1 text-xs text-[#a1a1a6]">
                Replayed {activeRun.adaptive.queuedMutationsRecovered} queued write(s)
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <div className="wp-card rounded-xl p-5">
              <h3 className="mb-3 text-sm font-medium text-[#ededed]">
                Step latency comparison (ms, lower is better)
              </h3>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={latencyChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(237,237,237,0.06)" />
                    <XAxis dataKey="name" stroke="#85858b" fontSize={11} />
                    <YAxis stroke="#85858b" fontSize={11} unit="ms" />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="ReactiveApp" name="Reactive app" fill="#e5484d" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="WebPulse" name="WebPulse adaptive" fill="#2dd4bf" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="wp-card rounded-xl p-5">
              <h3 className="mb-3 text-sm font-medium text-[#ededed]">
                Data transferred per step (KB, lower is better)
              </h3>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={bytesChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(237,237,237,0.06)" />
                    <XAxis dataKey="name" stroke="#85858b" fontSize={11} />
                    <YAxis stroke="#85858b" fontSize={11} unit="KB" />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="ReactiveKB" name="Reactive app (KB)" fill="#85858b" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="WebPulseKB" name="WebPulse (KB)" fill="#4cc38a" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="wp-card rounded-xl p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-medium text-[#ededed]">Phase-by-phase execution breakdown</h3>
                <p className="text-xs text-[#85858b]">{activeRun.simulatedProfileLabel}</p>
              </div>
              {benchmarkRuns.length > 1 && (
                <select
                  value={activeRun.id}
                  onChange={(e) => setSelectedId(e.target.value)}
                  className="rounded-lg border border-white/[0.08] bg-[#141415] px-2.5 py-1 text-xs text-[#ededed]"
                >
                  {benchmarkRuns.map((run) => (
                    <option key={run.id} value={run.id}>
                      {new Date(run.startedAt).toLocaleTimeString()} — {run.improvementSummary.bandwidthSavedPct}% BW saved
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/[0.08] text-xs font-medium text-[#85858b]">
                    <th className="py-2 pr-3">#</th>
                    <th className="py-2 pr-3">Phase</th>
                    <th className="py-2 pr-3">Workload step</th>
                    <th className="py-2 pr-3">Reactive app</th>
                    <th className="py-2 pr-3">WebPulse</th>
                    <th className="py-2 pr-3">Reactive bytes</th>
                    <th className="py-2 pr-3">WebPulse bytes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {activeRun.steps.map((step) => (
                    <tr key={step.stepIndex} className="hover:bg-[#232325]/50">
                      <td className="py-2.5 pr-3 font-mono text-[#85858b]">{step.stepIndex}</td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`rounded border px-1.5 py-0.5 font-mono text-[11px] ${
                            step.phase === 'outage'
                              ? 'border-[#e5484d]/35 bg-[#26181a] text-[#f5a3a6]'
                              : step.phase === 'degrading'
                                ? 'border-[#e5a93c]/35 bg-[#232018] text-[#f3d18a]'
                                : step.phase === 'recovery'
                                  ? 'border-[#4cc38a]/30 bg-[#17261f] text-[#8ee0b4]'
                                  : 'border-white/[0.08] bg-[#141415] text-[#a1a1a6]'
                          }`}
                        >
                          {step.phase}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 font-medium text-[#ededed]">{step.label}</td>
                      <td className="py-2.5 pr-3 font-mono text-[#a1a1a6]">
                        <span className="inline-flex items-center gap-1.5">
                          {step.baselineSuccess ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#4cc38a]" strokeWidth={1.5} />
                          ) : (
                            <XCircle className="h-3.5 w-3.5 text-[#e5484d]" strokeWidth={1.5} />
                          )}
                          {step.baselineDurationMs} ms ({step.baselineSource})
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[#ededed]">
                        <span className="inline-flex items-center gap-1.5">
                          {step.adaptiveSuccess ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#4cc38a]" strokeWidth={1.5} />
                          ) : (
                            <XCircle className="h-3.5 w-3.5 text-[#e5484d]" strokeWidth={1.5} />
                          )}
                          {step.adaptiveDurationMs} ms ({step.adaptiveSource})
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[#a1a1a6]">
                        {(step.baselineBytes / 1024).toFixed(1)} KB
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[#4cc38a]">
                        {(step.adaptiveBytes / 1024).toFixed(1)} KB
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
