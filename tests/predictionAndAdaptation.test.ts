import { describe, expect, it } from 'vitest';
import { deriveProactivePolicy, INITIAL_ADAPTIVE_POLICY } from '../src/services/adaptationEngine';
import { evaluateNetworkPrediction, HysteresisTracker } from '../src/services/predictionEngine';
import { generateAdaptiveMediaSvg } from '../server/mediaGenerator';
import type { TelemetrySample } from '../src/types/webpulse';

function makeSamples(rtts: number[], bws: number[], loss = 0, jitter = 5, online = true): TelemetrySample[] {
  const now = Date.now();
  return rtts.map((rtt, i) => ({
    id: `s-${i}`,
    timestamp: now + i * 2500,
    source: 'simulated-channel',
    originKind: 'simulated',
    rttMs: rtt,
    jitterMs: jitter,
    bandwidthKbps: bws[i] ?? 10000,
    uploadBandwidthKbps: Math.round((bws[i] ?? 10000) * 0.5),
    packetLossPct: loss,
    probeSuccess: online && loss < 50,
    rawBrowserRttMs: 14,
    rawBrowserDownlinkMbps: 25,
    effectiveOnline: online,
  }));
}

describe('WebPulse Prediction & Proactive Adaptation Engines', () => {
  it('classifies stable low-latency high-bandwidth samples as healthy with high health score and confidence', () => {
    const samples = makeSamples(
      [24, 25, 23, 26, 24, 25, 24, 25, 24, 25],
      [18000, 18200, 17900, 18100, 18000, 18300, 18050, 18100, 18200, 18000]
    );
    const pred = evaluateNetworkPrediction(samples, 2.5);
    expect(pred.state).toBe('healthy');
    expect(pred.healthScore).toBeGreaterThanOrEqual(80);
    expect(pred.riskScore).toBeLessThan(24);
    expect(pred.confidenceScore).toBeGreaterThanOrEqual(60);
    expect(pred.warningBanner).toBeNull();
  });

  it('predicts degradation early with 15s warning banner from rising RTT slope and falling bandwidth', () => {
    const samples = makeSamples(
      [40, 65, 95, 130, 175, 220, 270, 320],
      [14000, 11000, 8200, 6000, 4200, 2800, 1600, 950],
      3,
      45
    );
    const pred = evaluateNetworkPrediction(samples, 2.5);
    expect(['degrading', 'critical']).toContain(pred.state);
    expect(pred.rttSlopePerSample).toBeGreaterThan(20);
    expect(pred.predictedRttNext15s).toBeGreaterThan(350);
    expect(pred.predictedWindowSeconds).not.toBeNull();
    expect(pred.warningBanner).toBeTruthy();
  });

  it('applies hysteresis dampening during recovery before stepping down severity', () => {
    const tracker: HysteresisTracker = { committedState: 'degrading', recoveryStreak: 0 };
    const cleanSamples = makeSamples(
      [24, 25, 23, 24, 25, 24, 25, 24],
      [18000, 18200, 18100, 18000, 18200, 18100, 18300, 18200]
    );

    const firstRecovery = evaluateNetworkPrediction(cleanSamples, 2.5, tracker);
    expect(firstRecovery.state).toBe('degrading');
    expect(firstRecovery.hysteresisActive).toBe(true);

    const secondRecovery = evaluateNetworkPrediction(cleanSamples, 2.5, tracker);
    expect(secondRecovery.state).toBe('healthy');
    expect(secondRecovery.hysteresisActive).toBe(false);
  });

  it('proactively shifts compute, media quality, compression, and caching on degradation', () => {
    const samples = makeSamples(
      [50, 90, 140, 200, 260, 320, 380],
      [10000, 7500, 5000, 3200, 1800, 1100, 700],
      5,
      60
    );
    const pred = evaluateNetworkPrediction(samples, 2.5);
    const { next, transitions } = deriveProactivePolicy(INITIAL_ADAPTIVE_POLICY, pred, samples[samples.length - 1]);

    expect(transitions.length).toBeGreaterThan(0);
    expect(['medium', 'low']).toContain(next.mediaQuality);
    expect(next.compressionMode).toBe('delta');
    expect(['hybrid', 'edge']).toContain(next.computeLocation);
    expect(next.cacheStrategy).toBe('cache-first');
  });

  it('switches to edge compute, offline-only cache, and paused sync when offline', () => {
    const samples = makeSamples([9999], [0], 100, 0, false);
    const pred = evaluateNetworkPrediction(samples, 2.5);
    expect(pred.state).toBe('offline');
    expect(pred.healthScore).toBe(0);

    const { next } = deriveProactivePolicy(INITIAL_ADAPTIVE_POLICY, pred, samples[0]);
    expect(next.computeLocation).toBe('edge');
    expect(next.cacheStrategy).toBe('offline-only');
    expect(next.syncIntervalMs).toBe(0);
    expect(next.mediaQuality).toBe('placeholder');
  });

  it('generates distinct byte payloads across server adaptive media tiers with valid XML escaping', () => {
    const ultra = generateAdaptiveMediaSvg('topology-heatmap', 'ultra');
    const medium = generateAdaptiveMediaSvg('topology-heatmap', 'medium');
    const placeholder = generateAdaptiveMediaSvg('topology-heatmap', 'placeholder');

    expect(ultra.bytes).toBeGreaterThan(medium.bytes * 3);
    expect(medium.bytes).toBeGreaterThan(placeholder.bytes * 4);
    expect(ultra.svg).toContain('<svg');
    expect(ultra.svg).toContain('&amp;');
    expect(ultra.svg).not.toMatch(/ & /);
  });
});
