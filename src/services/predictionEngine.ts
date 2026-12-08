import type {
  DataOriginKind,
  PredictionResult,
  PredictionSignal,
  PredictionState,
  TelemetrySample,
} from '../types/webpulse';

interface RegressionStats {
  slope: number;
  intercept: number;
  rSquared: number;
}

const STATE_SEVERITY: Record<PredictionState, number> = {
  healthy: 0,
  watch: 1,
  degrading: 2,
  critical: 3,
  offline: 4,
};

function linearRegression(values: number[]): RegressionStats {
  const n = values.length;
  if (n < 2) {
    return { slope: 0, intercept: values[0] ?? 0, rSquared: 0 };
  }

  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;

  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += values[i];
    sumXY += i * values[i];
    sumXX += i * i;
  }

  const denom = n * sumXX - sumX * sumX;
  if (denom === 0) {
    return { slope: 0, intercept: sumY / n, rSquared: 0 };
  }

  const slope = (n * sumXY - sumX * sumY) / denom;
  const intercept = (sumY - slope * sumX) / n;

  const meanY = sumY / n;
  let ssTot = 0;
  let ssRes = 0;
  for (let i = 0; i < n; i++) {
    const predicted = slope * i + intercept;
    ssTot += (values[i] - meanY) ** 2;
    ssRes += (values[i] - predicted) ** 2;
  }

  const rSquared = ssTot < 1e-6 ? 1 : Math.max(0, Math.min(1, 1 - ssRes / ssTot));
  return { slope, intercept, rSquared };
}

function ewma(values: number[], alpha: number): number {
  if (values.length === 0) return 0;
  let acc = values[0];
  for (let i = 1; i < values.length; i++) {
    acc = alpha * values[i] + (1 - alpha) * acc;
  }
  return acc;
}

export interface HysteresisTracker {
  committedState: PredictionState;
  recoveryStreak: number;
}

export function evaluateNetworkPrediction(
  history: TelemetrySample[],
  sampleIntervalSeconds = 2.5,
  hysteresis?: HysteresisTracker
): PredictionResult {
  const windowSamples = history.slice(-24);
  const n = windowSamples.length;
  const now = Date.now();

  if (n === 0) {
    return {
      state: 'healthy',
      healthScore: 98,
      riskScore: 0,
      confidenceScore: 15,
      predictedWindowSeconds: null,
      warningBanner: null,
      hysteresisActive: false,
      hysteresisNote: 'Collecting initial baseline probe samples.',
      predictedRttNext15s: 0,
      predictedBandwidthNext15s: 0,
      rttSlopePerSample: 0,
      bandwidthSlopePerSample: 0,
      volatilityIndex: 0,
      trendDirection: 'stable',
      sampleCount: 0,
      rSquared: 0,
      signals: [],
      explanation: 'Collecting initial baseline probe samples...',
      evaluatedAt: now,
    };
  }

  const latest = windowSamples[n - 1];
  const recent = windowSamples.slice(-10);
  const dataOrigin: DataOriginKind = latest.source === 'simulated-channel' ? 'simulated' : 'measured';

  if (!latest.effectiveOnline) {
    if (hysteresis) {
      hysteresis.committedState = 'offline';
      hysteresis.recoveryStreak = 0;
    }
    return {
      state: 'offline',
      healthScore: 0,
      riskScore: 100,
      confidenceScore: 99,
      predictedWindowSeconds: 0,
      warningBanner: 'Connectivity lost. Operating in offline-first resilient mode.',
      hysteresisActive: false,
      hysteresisNote: 'Immediate offline transition (bypassed upward hysteresis).',
      predictedRttNext15s: 9999,
      predictedBandwidthNext15s: 0,
      rttSlopePerSample: 0,
      bandwidthSlopePerSample: 0,
      volatilityIndex: 100,
      trendDirection: 'collapsing',
      sampleCount: n,
      rSquared: 1,
      signals: [
        {
          name: 'Connectivity State',
          weight: 1,
          value: 'Offline / Outage',
          origin: dataOrigin,
          impact: 'critical',
        },
      ],
      explanation:
        'Connectivity is currently offline. Serving from local IndexedDB/Service Worker caches and queuing mutations.',
      evaluatedAt: now,
    };
  }

  const rtts = recent.map((s) => s.rttMs);
  const bws = recent.map((s) => s.bandwidthKbps);
  const jitters = recent.map((s) => s.jitterMs);
  const losses = recent.map((s) => s.packetLossPct);
  const failures = recent.filter((s) => !s.probeSuccess).length;

  const rttReg = linearRegression(rtts);
  const bwReg = linearRegression(bws);

  const fastRttEwma = ewma(rtts, 0.45);
  const slowRttEwma = ewma(rtts, 0.15);
  const rttMomentum = fastRttEwma - slowRttEwma;

  const fastBwEwma = ewma(bws, 0.45);
  const slowBwEwma = ewma(bws, 0.15);
  const bwDropMomentumPct = slowBwEwma > 0 ? Math.max(0, ((slowBwEwma - fastBwEwma) / slowBwEwma) * 100) : 0;

  const meanRtt = rtts.reduce((a, b) => a + b, 0) / rtts.length;
  const rttStd = Math.sqrt(rtts.reduce((a, b) => a + (b - meanRtt) ** 2, 0) / rtts.length);
  const volatilityIndex = Math.min(100, Math.round((rttStd / Math.max(20, meanRtt)) * 100));

  const horizonSamples = Math.max(1, Math.round(15 / sampleIntervalSeconds));
  const predictedRttNext15s = Math.max(
    5,
    Math.round(latest.rttMs + rttReg.slope * horizonSamples + Math.max(0, rttMomentum * 0.4))
  );
  const predictedBandwidthNext15s = Math.max(
    16,
    Math.round(latest.bandwidthKbps + bwReg.slope * horizonSamples)
  );

  const avgLoss = losses.reduce((a, b) => a + b, 0) / losses.length;
  const latestJitter = jitters[jitters.length - 1] ?? 0;

  // Multi-factor Risk Score (0-100) and inverse Health Score (0-100)
  const rttLevelRisk = Math.min(35, Math.max(0, ((latest.rttMs - 70) / 550) * 35));
  const rttTrendRisk = Math.min(25, Math.max(0, (rttReg.slope / 45) * 25));
  const bwRisk = Math.min(22, Math.max(0, ((2500 - latest.bandwidthKbps) / 2300) * 22));
  const bwDecayRisk = Math.min(14, Math.max(0, (bwDropMomentumPct / 45) * 14));
  const lossRisk = Math.min(28, Math.max(0, (Math.max(latest.packetLossPct, avgLoss) / 25) * 28 + failures * 6));
  const jitterRisk = Math.min(14, Math.max(0, (latestJitter / 180) * 14));

  const rawRisk = rttLevelRisk + rttTrendRisk + bwRisk + bwDecayRisk + lossRisk + jitterRisk;
  const riskScore = Math.max(0, Math.min(100, Math.round(rawRisk)));
  const healthScore = Math.max(0, Math.min(100, 100 - riskScore));

  // Estimate time-to-degradation / critical breach window in seconds
  const CRITICAL_RTT_THRESHOLD = 450;
  const CRITICAL_BW_THRESHOLD = 350;
  let predictedWindowSeconds: number | null = null;

  if (latest.rttMs >= CRITICAL_RTT_THRESHOLD || latest.bandwidthKbps <= CRITICAL_BW_THRESHOLD || latest.packetLossPct >= 15) {
    predictedWindowSeconds = 0;
  } else {
    const windows: number[] = [];
    if (rttReg.slope > 3) {
      const samplesToBreach = (CRITICAL_RTT_THRESHOLD - latest.rttMs) / rttReg.slope;
      if (samplesToBreach > 0 && samplesToBreach <= 24) {
        windows.push(Math.round(samplesToBreach * sampleIntervalSeconds));
      }
    }
    if (bwReg.slope < -40) {
      const samplesToBwBreach = (latest.bandwidthKbps - CRITICAL_BW_THRESHOLD) / Math.abs(bwReg.slope);
      if (samplesToBwBreach > 0 && samplesToBwBreach <= 24) {
        windows.push(Math.round(samplesToBwBreach * sampleIntervalSeconds));
      }
    }
    if (windows.length > 0) {
      predictedWindowSeconds = Math.max(2, Math.min(...windows));
    } else if (riskScore >= 45) {
      predictedWindowSeconds = Math.max(8, Math.min(15, Math.round((100 - riskScore) * 0.45)));
    }
  }

  // Raw instantaneous state classification
  let rawState: PredictionState = 'healthy';
  if (riskScore >= 72 || latest.packetLossPct >= 18 || latest.rttMs >= 650) {
    rawState = 'critical';
  } else if (riskScore >= 46 || predictedRttNext15s >= 320 || (rttReg.slope > 12 && latest.rttMs > 120)) {
    rawState = 'degrading';
  } else if (riskScore >= 24 || rttReg.slope > 5 || bwDropMomentumPct > 15 || latestJitter > 45) {
    rawState = 'watch';
  }

  // Apply Hysteresis when recovering toward a healthier state to avoid flapping
  let state: PredictionState = rawState;
  let hysteresisActive = false;
  let hysteresisNote = 'Direct classification (steady or escalating severity).';

  if (hysteresis) {
    const prevSeverity = STATE_SEVERITY[hysteresis.committedState];
    const nextSeverity = STATE_SEVERITY[rawState];

    if (nextSeverity >= prevSeverity) {
      // Escalate immediately when link worsens
      hysteresis.committedState = rawState;
      hysteresis.recoveryStreak = 0;
      state = rawState;
    } else {
      // Recovering from offline -> at least watch/healthy requires 2 stable samples unless jumping from offline to clean healthy
      const requiredRecoverySamples = hysteresis.committedState === 'offline' ? 1 : 2;
      hysteresis.recoveryStreak += 1;
      if (hysteresis.recoveryStreak >= requiredRecoverySamples) {
        hysteresis.committedState = rawState;
        hysteresis.recoveryStreak = 0;
        state = rawState;
        hysteresisNote = 'Recovery confirmed across consecutive stable probes.';
      } else {
        state = hysteresis.committedState;
        hysteresisActive = true;
        hysteresisNote = `Hysteresis holding ${hysteresis.committedState.toUpperCase()} (${hysteresis.recoveryStreak}/${requiredRecoverySamples} clean probes to step down).`;
      }
    }
  }

  let trendDirection: PredictionResult['trendDirection'] = 'stable';
  if (rttReg.slope > 18 || bwDropMomentumPct > 30 || latest.packetLossPct >= 15) {
    trendDirection = 'collapsing';
  } else if (rttReg.slope > 4 || bwReg.slope < -60 || rttMomentum > 18) {
    trendDirection = 'degrading';
  } else if (rttReg.slope < -5 && bwReg.slope > 40) {
    trendDirection = 'improving';
  }

  const sampleMaturity = Math.min(1, n / 10);
  const stabilityConsistency =
    volatilityIndex < 15 && Math.abs(rttReg.slope) <= 3 ? Math.max(0.85, 1 - volatilityIndex / 35) : 0;
  const fitConsistency = Math.max(rttReg.rSquared, bwReg.rSquared, stabilityConsistency);
  const signalsAgree =
    (rttReg.slope > 3 && bwReg.slope < -20) || (Math.abs(rttReg.slope) <= 3 && latest.packetLossPct < 2) ? 1 : 0.65;
  const noisePenalty = Math.min(0.35, volatilityIndex / 260);
  const confidenceScore = Math.max(
    18,
    Math.min(
      99,
      Math.round((0.35 * sampleMaturity + 0.35 * fitConsistency + 0.3 * signalsAgree - noisePenalty) * 100)
    )
  );

  const signals: PredictionSignal[] = [
    {
      name: 'RTT Linear Slope',
      weight: 0.3,
      value: `${rttReg.slope >= 0 ? '+' : ''}${rttReg.slope.toFixed(1)} ms/sample`,
      origin: 'estimated',
      impact: rttReg.slope > 12 ? 'critical' : rttReg.slope > 4 ? 'warning' : 'positive',
    },
    {
      name: 'Bandwidth Momentum',
      weight: 0.25,
      value: `${bwReg.slope >= 0 ? '+' : ''}${Math.round(bwReg.slope)} Kbps/sample`,
      origin: dataOrigin,
      impact: bwReg.slope < -120 ? 'critical' : bwReg.slope < -30 ? 'warning' : 'positive',
    },
    {
      name: 'Packet Loss Estimate',
      weight: 0.25,
      value: `${latest.packetLossPct.toFixed(1)}% (${failures} failed probes)`,
      origin: dataOrigin,
      impact: latest.packetLossPct >= 12 ? 'critical' : latest.packetLossPct >= 3 ? 'warning' : 'positive',
    },
    {
      name: 'Jitter & Volatility',
      weight: 0.2,
      value: `${Math.round(latestJitter)} ms (${volatilityIndex}% vol)`,
      origin: dataOrigin,
      impact: latestJitter >= 90 ? 'critical' : latestJitter >= 35 ? 'warning' : 'neutral',
    },
  ];

  let warningBanner: string | null = null;
  if (state === 'degrading') {
    warningBanner = 'Connectivity degradation likely within 15 seconds.';
  } else if (state === 'critical') {
    warningBanner = 'Critical network degradation active — outage protection and edge fallback engaged.';
  } else if (state === 'watch' && (rttReg.slope > 6 || bwDropMomentumPct > 18)) {
    warningBanner = 'Early drift detected — connectivity degradation likely within 15 seconds if trend continues.';
  }

  let explanation = `Channel healthy (Health ${healthScore}/100, ${Math.round(latest.rttMs)}ms RTT, ${Math.round(latest.bandwidthKbps)} Kbps). Full quality and cloud sync active.`;
  if (state === 'watch') {
    explanation = `Early drift detected (RTT slope +${rttReg.slope.toFixed(1)} ms/sample, ${Math.round(latestJitter)}ms jitter). Pre-warming critical caches.`;
  } else if (state === 'degrading') {
    explanation = `Connectivity degradation likely within 15 seconds${predictedWindowSeconds ? ` (~${predictedWindowSeconds}s horizon)` : ''} (projected RTT ${predictedRttNext15s}ms). Proactively prefetching essentials, compacting payloads, and shifting compute toward edge.`;
  } else if (state === 'critical') {
    explanation = `Severe link degradation (${Math.round(latest.rttMs)}ms RTT, ${latest.packetLossPct.toFixed(0)}% loss). Edge compute, local cache-first, low-tier media, and non-critical mutation queuing engaged.`;
  }

  return {
    state,
    healthScore,
    riskScore,
    confidenceScore,
    predictedWindowSeconds,
    warningBanner,
    hysteresisActive,
    hysteresisNote,
    predictedRttNext15s,
    predictedBandwidthNext15s,
    rttSlopePerSample: Number(rttReg.slope.toFixed(2)),
    bandwidthSlopePerSample: Number(bwReg.slope.toFixed(1)),
    volatilityIndex,
    trendDirection,
    sampleCount: n,
    rSquared: Number(fitConsistency.toFixed(2)),
    signals,
    explanation,
    evaluatedAt: now,
  };
}
