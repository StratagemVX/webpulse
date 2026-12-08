// Dedicated Web Worker for local Edge Computation Offloading
self.onmessage = (event: MessageEvent<{ requestId: string; values: number[] }>) => {
  const started = performance.now();
  const { requestId, values } = event.data;
  const series = Array.isArray(values) && values.length > 0 ? values : [42.6, 78.4, 64.2, 31.9, 53.1, 91.8, 47.5, 69.7];

  const n = series.length;
  const sum = series.reduce((acc, v) => acc + v, 0);
  const mean = sum / n;
  const variance = series.reduce((acc, v) => acc + (v - mean) ** 2, 0) / n;
  const stdDev = Math.sqrt(variance);
  const sorted = [...series].sort((a, b) => a - b);
  const p95 = sorted[Math.min(n - 1, Math.floor(n * 0.95))] ?? mean;
  const threshold = mean + 1.5 * stdDev;
  const anomalyCount = series.filter((v) => v > threshold).length;
  const riskIndex = Math.min(100, Math.round((anomalyCount / n) * 220 + (p95 / 100) * 35));

  const computeTimeMs = Number((performance.now() - started).toFixed(2));

  self.postMessage({
    requestId,
    recordCount: n,
    meanValue: Number(mean.toFixed(2)),
    stdDev: Number(stdDev.toFixed(2)),
    p95Value: Number(p95.toFixed(2)),
    anomalyCount,
    riskIndex,
    computeTimeMs,
  });
};
