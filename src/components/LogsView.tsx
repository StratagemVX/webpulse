import { useMemo, useState } from 'react';
import { Download, Search, Trash2 } from 'lucide-react';
import { useWebPulse } from '../context/WebPulseContext';
import type { EventLogEntry } from '../types/webpulse';

const CATEGORIES: Array<'all' | EventLogEntry['category']> = [
  'all',
  'adaptation',
  'prediction',
  'telemetry',
  'simulation',
  'cache',
  'queue',
  'media',
  'compute',
  'sync',
  'benchmark',
];

export function LogsView() {
  const { logs, predictionTimeline, clearLogs } = useWebPulse();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'all' | EventLogEntry['category']>('all');
  const [level, setLevel] = useState<'all' | EventLogEntry['level']>('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((entry) => {
      if (category !== 'all' && entry.category !== category) return false;
      if (level !== 'all' && entry.level !== level) return false;
      if (
        q &&
        !entry.title.toLowerCase().includes(q) &&
        !entry.detail.toLowerCase().includes(q) &&
        !entry.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [logs, search, category, level]);

  const exportLogs = () => {
    const blob = new Blob([JSON.stringify({ predictionTimeline, logs: filtered }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `webpulse-logs-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Prediction Timeline Strip */}
      <div className="wp-card rounded-xl p-5">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-medium text-[#ededed]">
              Prediction timeline ({predictionTimeline.length} evaluations)
            </h3>
            <p className="text-xs text-[#85858b]">
              Chronological record of Network Health Score, state transitions, and confidence over rolling samples.
            </p>
          </div>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {predictionTimeline.slice(-14).map((pt) => {
            const color =
              pt.state === 'offline' || pt.state === 'critical'
                ? 'border-[#e5484d]/35 bg-[#26181a] text-[#f5a3a6]'
                : pt.state === 'degrading'
                  ? 'border-[#e5a93c]/35 bg-[#232018] text-[#f3d18a]'
                  : pt.state === 'watch'
                    ? 'border-[#2dd4bf]/30 bg-[#141415] text-[#2dd4bf]'
                    : 'border-[#4cc38a]/30 bg-[#17261f] text-[#8ee0b4]';
            return (
              <div
                key={pt.id}
                className={`min-w-[144px] shrink-0 rounded-lg border p-2.5 text-xs ${color}`}
              >
                <div className="flex items-center justify-between font-mono font-medium">
                  <span>{pt.state}</span>
                  <span>{pt.healthScore}/100</span>
                </div>
                <p className="mt-1 font-mono text-[11px] opacity-85">
                  {new Date(pt.timestamp).toLocaleTimeString([], { hour12: false })} · {pt.confidenceScore}% conf
                </p>
                <p className="mt-0.5 truncate text-[11px] opacity-80">
                  {pt.source === 'simulated-channel' ? 'Simulated' : 'Measured'} · {pt.rttMs} ms
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Filterable Audit Logs */}
      <div className="wp-card rounded-xl p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-lg font-medium text-[#ededed]">
              Decision &amp; event audit logs ({filtered.length})
            </h2>
            <p className="mt-1 text-xs text-[#85858b]">
              Live chronological trace of probes, prediction transitions, cache hits, queue replays, and benchmark runs.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={exportLogs}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#232325] px-3 py-1.5 text-xs font-medium text-[#ededed] transition-colors hover:bg-[#2a2a2d]"
            >
              <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
              Export JSON
            </button>
            <button
              onClick={clearLogs}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#e5484d]/35 bg-[#26181a] px-3 py-1.5 text-xs font-medium text-[#f5a3a6] transition-colors hover:bg-[#2e1d20]"
            >
              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
              Clear
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2.5 md:grid-cols-12">
          <div className="relative md:col-span-6">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#85858b]" strokeWidth={1.5} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search logs"
              className="w-full rounded-lg border border-white/[0.08] bg-[#141415] py-1.5 pl-9 pr-3 text-xs text-[#ededed] placeholder:text-[#85858b]"
            />
          </div>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as 'all' | EventLogEntry['category'])}
            className="rounded-lg border border-white/[0.08] bg-[#141415] px-3 py-1.5 text-xs text-[#ededed] md:col-span-3"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                Category: {c}
              </option>
            ))}
          </select>
          <select
            value={level}
            onChange={(e) => setLevel(e.target.value as 'all' | EventLogEntry['level'])}
            className="rounded-lg border border-white/[0.08] bg-[#141415] px-3 py-1.5 text-xs text-[#ededed] md:col-span-3"
          >
            <option value="all">Severity: all</option>
            <option value="info">info</option>
            <option value="success">success</option>
            <option value="warn">warn</option>
            <option value="error">error</option>
          </select>
        </div>
      </div>

      <div className="wp-card rounded-xl p-4">
        <div className="max-h-[480px] space-y-2 overflow-y-auto pr-1">
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#85858b]">No log entries match your filter.</p>
          ) : (
            filtered.map((entry) => {
              const badgeColor =
                entry.level === 'error'
                  ? 'border-[#e5484d]/35 bg-[#26181a] text-[#f5a3a6]'
                  : entry.level === 'warn'
                    ? 'border-[#e5a93c]/35 bg-[#232018] text-[#f3d18a]'
                    : entry.level === 'success'
                      ? 'border-[#4cc38a]/30 bg-[#17261f] text-[#8ee0b4]'
                      : 'border-white/[0.08] bg-[#19191b] text-[#a1a1a6]';

              return (
                <div
                  key={entry.id}
                  className="rounded-lg border border-white/[0.06] bg-[#141415] px-3.5 py-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className={`rounded border px-1.5 py-0.5 font-mono text-[11px] font-medium ${badgeColor}`}>
                        {entry.category}
                      </span>
                      <span className="font-medium text-[#ededed]">{entry.title}</span>
                      {entry.originKind && (
                        <span className="rounded border border-white/[0.06] bg-[#19191b] px-1.5 py-0.5 font-mono text-[11px] text-[#85858b]">
                          {entry.originKind}
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-xs text-[#85858b]">
                      {new Date(entry.timestamp).toLocaleTimeString([], { hour12: false })}
                    </span>
                  </div>
                  <p className="mt-1 text-[#a1a1a6]">{entry.detail}</p>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
