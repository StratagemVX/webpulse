import React from 'react';
import { Activity, AlertTriangle, Radio, ShieldAlert, ShieldCheck, WifiOff } from 'lucide-react';
import type { PredictionState, SimulationConfig } from '../types/webpulse';

const STATE_STYLES: Record<
  PredictionState,
  { label: string; bg: string; text: string; dot: string; icon: React.ReactNode }
> = {
  healthy: {
    label: 'Healthy',
    bg: 'bg-[#19191b] border-white/[0.08]',
    text: 'text-[#ededed]',
    dot: 'bg-[#4cc38a]',
    icon: <ShieldCheck className="h-3.5 w-3.5 text-[#4cc38a]" strokeWidth={1.5} />,
  },
  watch: {
    label: 'Watch · Drift',
    bg: 'bg-[#19191b] border-[#2dd4bf]/30',
    text: 'text-[#ededed]',
    dot: 'bg-[#2dd4bf]',
    icon: <Activity className="h-3.5 w-3.5 text-[#2dd4bf]" strokeWidth={1.5} />,
  },
  degrading: {
    label: 'Degrading soon',
    bg: 'bg-[#232018] border-[#e5a93c]/35',
    text: 'text-[#f3d18a]',
    dot: 'bg-[#e5a93c]',
    icon: <AlertTriangle className="h-3.5 w-3.5 text-[#e5a93c]" strokeWidth={1.5} />,
  },
  critical: {
    label: 'Critical',
    bg: 'bg-[#26181a] border-[#e5484d]/40',
    text: 'text-[#f5a3a6]',
    dot: 'bg-[#e5484d]',
    icon: <ShieldAlert className="h-3.5 w-3.5 text-[#e5484d]" strokeWidth={1.5} />,
  },
  offline: {
    label: 'Offline',
    bg: 'bg-[#26181a] border-[#e5484d]/50',
    text: 'text-[#f5a3a6]',
    dot: 'bg-[#e5484d]',
    icon: <WifiOff className="h-3.5 w-3.5 text-[#e5484d]" strokeWidth={1.5} />,
  },
};

export function PredictionStateBadge({ state }: { state: PredictionState }) {
  const cfg = STATE_STYLES[state];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium ${cfg.bg} ${cfg.text}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} />
      {cfg.label}
    </span>
  );
}

export function ChannelSourceBadge({ simConfig }: { simConfig: SimulationConfig }) {
  if (simConfig.enabled && simConfig.outage) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-[#e5484d]/40 bg-[#26181a] px-2.5 py-1 text-xs font-medium text-[#f5a3a6]">
        <WifiOff className="h-3.5 w-3.5" strokeWidth={1.5} />
        Sim Lab · Outage
      </span>
    );
  }
  if (simConfig.enabled) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-[#2dd4bf]/30 bg-[#19191b] px-2.5 py-1 text-xs font-medium text-[#ededed]">
        <Radio className="h-3.5 w-3.5 text-[#2dd4bf]" strokeWidth={1.5} />
        Sim Lab active
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#19191b] px-2.5 py-1 text-xs font-medium text-[#a1a1a6]">
      <span className="h-1.5 w-1.5 rounded-full bg-[#2dd4bf]" />
      Live browser telemetry
    </span>
  );
}

export function MetricTile({
  label,
  value,
  subvalue,
  icon,
}: {
  label: string;
  value: string;
  subvalue: string;
  icon: React.ReactNode;
  accent?: 'blue' | 'cyan' | 'violet' | 'emerald' | 'amber' | 'rose';
}) {
  return (
    <div className="wp-card rounded-xl p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-normal text-[#85858b]">{label}</p>
          <p className="mt-2 font-mono text-[28px] font-medium leading-none tracking-tight text-[#ededed]">
            {value}
          </p>
          <p className="mt-2 text-xs text-[#a1a1a6]">{subvalue}</p>
        </div>
        <div className="shrink-0 text-[#85858b]">{icon}</div>
      </div>
    </div>
  );
}
