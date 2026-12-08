import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
  Cpu,
  HardDrive,
  LayoutDashboard,
  Menu,
  Network,
  Play,
  Presentation,
  Radio,
  ScrollText,
  Sliders,
  Square,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import { AdaptationEngineView } from './components/AdaptationEngineView';
import { ArchitectureView } from './components/ArchitectureView';
import { BenchmarkingView } from './components/BenchmarkingView';
import { LogsView } from './components/LogsView';
import { OverviewView } from './components/OverviewView';
import { SimulationLabView } from './components/SimulationLabView';
import { ChannelSourceBadge, PredictionStateBadge } from './components/StatusBadges';
import { useWebPulse, WebPulseProvider } from './context/WebPulseContext';

type TabId = 'overview' | 'simulation' | 'adaptation' | 'benchmark' | 'architecture' | 'logs';

const NAV_ITEMS: Array<{ id: TabId; label: string; icon: React.ReactNode }> = [
  { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="h-4 w-4" strokeWidth={1.5} /> },
  { id: 'simulation', label: 'Simulation Lab', icon: <Sliders className="h-4 w-4" strokeWidth={1.5} /> },
  { id: 'adaptation', label: 'Adaptation & Priority', icon: <Cpu className="h-4 w-4" strokeWidth={1.5} /> },
  { id: 'benchmark', label: 'Benchmark Report', icon: <BarChart3 className="h-4 w-4" strokeWidth={1.5} /> },
  { id: 'architecture', label: 'Architecture', icon: <Network className="h-4 w-4" strokeWidth={1.5} /> },
  { id: 'logs', label: 'Event Logs', icon: <ScrollText className="h-4 w-4" strokeWidth={1.5} /> },
];

function WebPulseShell() {
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const {
    prediction,
    policy,
    simConfig,
    queue,
    storageQuota,
    cacheStats,
    demoState,
    toggleAdaptiveEngine,
    startDegradationRamp,
    startDemoMode,
    stopDemoMode,
    updateSimConfig,
    applySimPreset,
  } = useWebPulse();

  const pendingQueueCount = queue.filter((q) => q.status !== 'synced').length;

  const navigate = (tab: string) => {
    setActiveTab(tab as TabId);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#141415] text-[#ededed]">
      {/* Persistent Top Bar */}
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#0f0f10]">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation"
              className="rounded-lg border border-white/[0.08] bg-[#19191b] p-2 text-[#a1a1a6] transition-colors hover:text-[#ededed] lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" strokeWidth={1.5} /> : <Menu className="h-4 w-4" strokeWidth={1.5} />}
            </button>
            <div className="flex items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-[#19191b]">
                <Activity className="h-4 w-4 text-[#2dd4bf]" strokeWidth={1.5} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-base font-medium tracking-tight text-[#ededed]">WebPulse</span>
                  <span className="font-mono text-[11px] text-[#85858b]">SNH-WD-04</span>
                </div>
                <p className="text-xs text-[#85858b]">Network-aware telemetry and adaptation</p>
              </div>
            </div>
          </div>

          {/* Live Status & Quick Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <ChannelSourceBadge simConfig={simConfig} />
            <PredictionStateBadge state={prediction.state} />

            <div
              title="Service Worker & IndexedDB offline storage footprint"
              className="hidden items-center gap-2 rounded-md border border-white/[0.08] bg-[#19191b] px-2.5 py-1 text-xs xl:flex"
            >
              <HardDrive className="h-3.5 w-3.5 text-[#85858b]" strokeWidth={1.5} />
              <span className="text-[#85858b]">Store</span>
              <span className="font-mono font-medium text-[#ededed]">
                {cacheStats.swRegistered ? 'SW+IDB' : 'IDB'}
                {storageQuota.supported ? ` ${(storageQuota.usageBytes / (1024 * 1024)).toFixed(1)} MB` : ''}
              </span>
              <span className="text-white/[0.12]">|</span>
              <span className="text-[#85858b]">Queue</span>
              <span className="font-mono font-medium text-[#ededed]">{pendingQueueCount}</span>
            </div>

            <button
              onClick={() => toggleAdaptiveEngine(!policy.adaptiveEnabled)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors duration-150 ${
                policy.adaptiveEnabled
                  ? 'border-white/[0.1] bg-[#232325] text-[#ededed] hover:bg-[#2a2a2d]'
                  : 'border-[#e5484d]/40 bg-[#26181a] text-[#f5a3a6] hover:bg-[#2e1d20]'
              }`}
            >
              <Zap className={`h-3.5 w-3.5 ${policy.adaptiveEnabled ? 'text-[#4cc38a]' : 'text-[#e5484d]'}`} strokeWidth={1.5} />
              {policy.adaptiveEnabled ? 'Adaptive on' : 'Reactive off'}
            </button>

            <button
              onClick={demoState.active ? stopDemoMode : startDemoMode}
              title="Run reproducible 5-stage demo"
              className={`hidden items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors duration-150 sm:inline-flex ${
                demoState.active
                  ? 'border-[#e5a93c]/40 bg-[#232018] text-[#f3d18a]'
                  : 'border-white/[0.1] bg-[#232325] text-[#ededed] hover:bg-[#2a2a2d]'
              }`}
            >
              {demoState.active ? <Square className="h-3.5 w-3.5" strokeWidth={1.5} /> : <Presentation className="h-3.5 w-3.5 text-[#a1a1a6]" strokeWidth={1.5} />}
              {demoState.active ? 'Stop demo' : 'Demo mode'}
            </button>

            <button
              onClick={startDegradationRamp}
              title="Run 24s progressive degradation ramp"
              className="hidden items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#232325] px-3 py-1.5 text-xs font-medium text-[#ededed] transition-colors duration-150 hover:bg-[#2a2a2d] md:inline-flex"
            >
              <Play className="h-3.5 w-3.5 text-[#a1a1a6]" strokeWidth={1.5} />
              Ramp
            </button>

            <button
              onClick={() => {
                if (simConfig.enabled && simConfig.outage) {
                  applySimPreset('scenario-d-recovery');
                } else {
                  updateSimConfig({ enabled: true, outage: true, packetLossPct: 100 });
                }
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors duration-150 ${
                simConfig.enabled && simConfig.outage
                  ? 'border-[#4cc38a]/40 bg-[#17261f] text-[#8ee0b4] hover:bg-[#1d3027]'
                  : 'border-white/[0.1] bg-[#232325] text-[#ededed] hover:bg-[#2a2a2d]'
              }`}
            >
              <WifiOff className={`h-3.5 w-3.5 ${simConfig.enabled && simConfig.outage ? 'text-[#4cc38a]' : 'text-[#e5484d]'}`} strokeWidth={1.5} />
              {simConfig.enabled && simConfig.outage ? 'Recover' : 'Outage'}
            </button>
          </div>
        </div>

        {/* Desktop Navigation Strip */}
        <nav aria-label="Primary" className="mx-auto hidden max-w-[1440px] items-center gap-1 px-6 pb-2.5 lg:flex">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors duration-150 ${
                  active
                    ? 'border-white/[0.1] bg-[#232325] text-[#ededed] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                    : 'border-transparent text-[#85858b] hover:bg-[#19191b] hover:text-[#ededed]'
                }`}
              >
                <span className={active ? 'text-[#2dd4bf]' : 'text-[#85858b]'}>{item.icon}</span>
                {item.label}
              </button>
            );
          })}
          <div className="ml-auto flex items-center gap-2 text-xs text-[#85858b]">
            <Radio className="h-3.5 w-3.5 text-[#2dd4bf]" strokeWidth={1.5} />
            <span className="font-mono">
              Health <span className="text-[#ededed]">{prediction.healthScore}</span> ·{' '}
              <span className="text-[#a1a1a6]">{policy.computeLocation}</span> ·{' '}
              <span className="text-[#a1a1a6]">{policy.mediaQuality}</span> ·{' '}
              <span className="text-[#a1a1a6]">{policy.compressionMode}</span>
            </span>
          </div>
        </nav>

        {/* Mobile Drawer Nav */}
        {mobileMenuOpen && (
          <nav aria-label="Mobile" className="border-t border-white/[0.08] bg-[#0f0f10] px-4 py-3 lg:hidden">
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {NAV_ITEMS.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => navigate(item.id)}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
                      active
                        ? 'border-white/[0.1] bg-[#232325] text-[#ededed]'
                        : 'border-transparent text-[#a1a1a6] hover:bg-[#19191b]'
                    }`}
                  >
                    {item.icon}
                    {item.label}
                  </button>
                );
              })}
            </div>
          </nav>
        )}

        {/* Demo Mode Live Caption Banner */}
        {demoState.caption && (
          <div className="border-t border-white/[0.08] bg-[#19191b] px-4 py-2.5 sm:px-6">
            <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2.5">
                <span className="rounded border border-white/[0.08] bg-[#232325] px-2 py-0.5 font-mono text-[11px] font-medium text-[#2dd4bf]">
                  Demo {demoState.stepIndex}/{demoState.totalSteps} · {demoState.scenarioLabel || 'Complete'}
                </span>
                <span className="font-medium text-[#ededed]">{demoState.title}:</span>
                <span className="text-[#a1a1a6]">{demoState.caption}</span>
              </div>
              <button
                onClick={stopDemoMode}
                className="rounded-md border border-white/[0.08] bg-[#232325] px-2.5 py-1 text-xs text-[#a1a1a6] transition-colors hover:text-[#ededed]"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
        {activeTab === 'overview' && <OverviewView onNavigate={navigate} />}
        {activeTab === 'simulation' && <SimulationLabView />}
        {activeTab === 'adaptation' && <AdaptationEngineView />}
        {activeTab === 'benchmark' && <BenchmarkingView />}
        {activeTab === 'architecture' && <ArchitectureView />}
        {activeTab === 'logs' && <LogsView />}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <WebPulseProvider>
      <WebPulseShell />
    </WebPulseProvider>
  );
}
