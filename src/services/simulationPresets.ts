import type { SimulationConfig } from '../types/webpulse';

export interface SimulationPreset {
  id: string;
  scenarioCode?: 'A' | 'B' | 'C' | 'D';
  name: string;
  badge: string;
  description: string;
  config: Omit<SimulationConfig, 'rampActive' | 'rampStage' | 'rampProgressPct'>;
}

export const SIMULATION_PRESETS: SimulationPreset[] = [
  {
    id: 'scenario-a-stable',
    scenarioCode: 'A',
    name: 'A · Stable Connection',
    badge: 'SCENARIO A',
    description: 'Clean 22 Mbps broadband link (26ms latency, 5ms jitter, 0% loss). Full fidelity active.',
    config: {
      enabled: true,
      presetId: 'scenario-a-stable',
      latencyMs: 26,
      jitterMs: 5,
      bandwidthKbps: 22000,
      packetLossPct: 0,
      outage: false,
    },
  },
  {
    id: 'scenario-b-degrading',
    scenarioCode: 'B',
    name: 'B · Degrading Connection',
    badge: 'SCENARIO B',
    description: 'Rising congestion (320ms latency, 85ms jitter, 420 Kbps cap, 6% loss). Triggers 15s warning.',
    config: {
      enabled: true,
      presetId: 'scenario-b-degrading',
      latencyMs: 320,
      jitterMs: 85,
      bandwidthKbps: 420,
      packetLossPct: 6,
      outage: false,
    },
  },
  {
    id: 'scenario-c-critical',
    scenarioCode: 'C',
    name: 'C · Critical / Offline',
    badge: 'SCENARIO C',
    description: 'Total connectivity loss. Forces offline-first IndexedDB/SW reads, edge worker & mutation queue.',
    config: {
      enabled: true,
      presetId: 'scenario-c-critical',
      latencyMs: 1500,
      jitterMs: 0,
      bandwidthKbps: 32,
      packetLossPct: 100,
      outage: true,
    },
  },
  {
    id: 'scenario-d-recovery',
    scenarioCode: 'D',
    name: 'D · Recovery',
    badge: 'SCENARIO D',
    description: 'Restored 14 Mbps channel (42ms latency, 10ms jitter, 0% loss). Replays queued mutations & resyncs.',
    config: {
      enabled: true,
      presetId: 'scenario-d-recovery',
      latencyMs: 42,
      jitterMs: 10,
      bandwidthKbps: 14000,
      packetLossPct: 0,
      outage: false,
    },
  },
  {
    id: 'real-unthrottled',
    name: 'Live Browser Link (Bypass Sim)',
    badge: 'LIVE',
    description: 'Bypass simulation lab; measure genuine browser & local server latency/throughput.',
    config: {
      enabled: false,
      presetId: 'real-unthrottled',
      latencyMs: 18,
      jitterMs: 4,
      bandwidthKbps: 25000,
      packetLossPct: 0,
      outage: false,
    },
  },
  {
    id: 'satellite-jitter',
    name: 'High-Jitter Satellite',
    badge: 'STRESS',
    description: '540ms RTT with heavy 190ms jitter and 8% packet loss.',
    config: {
      enabled: true,
      presetId: 'satellite-jitter',
      latencyMs: 540,
      jitterMs: 190,
      bandwidthKbps: 1200,
      packetLossPct: 8,
      outage: false,
    },
  },
  {
    id: 'packet-storm',
    name: 'Severe Packet Storm',
    badge: 'STRESS',
    description: '750ms latency, 180 Kbps ceiling, and 28% packet loss.',
    config: {
      enabled: true,
      presetId: 'packet-storm',
      latencyMs: 750,
      jitterMs: 220,
      bandwidthKbps: 180,
      packetLossPct: 28,
      outage: false,
    },
  },
];

export const RAMP_TIMELINE_STAGES: Array<{
  atPct: number;
  label: string;
  latencyMs: number;
  jitterMs: number;
  bandwidthKbps: number;
  packetLossPct: number;
  outage: boolean;
}> = [
  { atPct: 0, label: 'A · Stable Baseline', latencyMs: 28, jitterMs: 6, bandwidthKbps: 18000, packetLossPct: 0, outage: false },
  { atPct: 18, label: 'B1 · Early Drift (Latency Rising)', latencyMs: 135, jitterMs: 32, bandwidthKbps: 4200, packetLossPct: 1, outage: false },
  { atPct: 38, label: 'B2 · Degrading (15s Forecast Trigger)', latencyMs: 290, jitterMs: 75, bandwidthKbps: 780, packetLossPct: 5, outage: false },
  { atPct: 58, label: 'C1 · Severe Congestion', latencyMs: 540, jitterMs: 150, bandwidthKbps: 280, packetLossPct: 15, outage: false },
  { atPct: 75, label: 'C2 · Critical Offline Outage', latencyMs: 1400, jitterMs: 260, bandwidthKbps: 32, packetLossPct: 100, outage: true },
  { atPct: 90, label: 'D · Link Recovery & Queue Replay', latencyMs: 42, jitterMs: 10, bandwidthKbps: 14000, packetLossPct: 0, outage: false },
];
