import express, { Request, Response } from 'express';
import compression from 'compression';
import cors from 'cors';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serverStore } from './dataStore.js';
import { generateAdaptiveMediaSvg, type ServerMediaTier } from './mediaGenerator.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT || 4000);

app.use(cors());
app.use(express.json({ limit: '4mb' }));
app.use(express.text({ limit: '1mb' }));

// Real HTTP compression that honors client baseline override header for verifiable A/B benchmarking
app.use(
  compression({
    threshold: 256,
    filter: (req: Request, res: Response) => {
      if (req.headers['x-webpulse-no-compress'] === 'true') {
        return false;
      }
      return compression.filter(req, res);
    },
  })
);

let probeCounter = 0;

// Periodically introduce subtle realistic telemetry drift on server workspace records
setInterval(() => {
  serverStore.tickDrift();
}, 6000);

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    service: 'webpulse-backend',
    version: serverStore.getVersion(),
    uptimeSec: Math.round(process.uptime()),
    timestamp: Date.now(),
  });
});

app.get('/api/probe', (_req: Request, res: Response) => {
  probeCounter += 1;
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.json({
    ok: true,
    seq: probeCounter,
    serverTime: Date.now(),
    storeVersion: serverStore.getVersion(),
  });
});

app.get('/api/payload-probe', (req: Request, res: Response) => {
  const kb = Math.max(4, Math.min(512, Number(req.query.kb) || 64));
  const targetBytes = kb * 1024;
  // Use random-like hex block so gzip doesn't collapse throughput probe artificially when no-compress is set
  const chunk = 'A7F3C91D8E2B40659A1C3E7F2D4B6081';
  const repeats = Math.ceil(targetBytes / chunk.length);
  const payload = chunk.repeat(repeats).slice(0, targetBytes);

  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Probe-Bytes', String(Buffer.byteLength(payload, 'utf8')));
  res.type('text/plain').send(payload);
});

app.post('/api/upload-probe', (req: Request, res: Response) => {
  const rawBody = typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? '');
  const receivedBytes = Buffer.byteLength(rawBody, 'utf8');
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    ok: true,
    receivedBytes,
    serverTime: Date.now(),
  });
});

app.get('/api/feed', (req: Request, res: Response) => {
  const rawMode = String(req.query.mode || 'compact');
  const mode = rawMode === 'full' || rawMode === 'delta' ? rawMode : 'compact';
  const since = Number(req.query.since || 0);

  const payload = serverStore.getFeedPayload(mode, since);
  const serialized = JSON.stringify(payload);
  const uncompressedBytes = Buffer.byteLength(serialized, 'utf8');

  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Payload-Mode', mode);
  res.setHeader('X-Payload-Uncompressed-Bytes', String(uncompressedBytes));
  res.setHeader('Access-Control-Expose-Headers', 'X-Payload-Mode, X-Payload-Uncompressed-Bytes, Content-Length');
  res.type('application/json').send(serialized);
});

app.get('/api/media/:assetId', (req: Request, res: Response) => {
  const assetId = String(req.params.assetId || 'topology-heatmap');
  const rawQuality = String(req.query.quality || 'medium') as ServerMediaTier;
  const validTiers: ServerMediaTier[] = ['ultra', 'high', 'medium', 'low', 'placeholder'];
  const tier: ServerMediaTier = validTiers.includes(rawQuality) ? rawQuality : 'medium';

  const rendered = generateAdaptiveMediaSvg(assetId, tier);

  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=120');
  res.setHeader('X-Media-Tier', tier);
  res.setHeader('X-Media-Bytes', String(rendered.bytes));
  res.setHeader('X-Media-Width', String(rendered.width));
  res.setHeader('X-Media-Height', String(rendered.height));
  res.setHeader(
    'Access-Control-Expose-Headers',
    'X-Media-Tier, X-Media-Bytes, X-Media-Width, X-Media-Height, Content-Length'
  );
  res.send(rendered.svg);
});

app.get('/api/prefetch-bundle', (_req: Request, res: Response) => {
  const compact = serverStore.getFeedPayload('compact', 0);
  const thumbnailPreview = generateAdaptiveMediaSvg('topology-heatmap', 'low');
  const payload = {
    bundledAt: Date.now(),
    version: compact.version,
    records: compact.records,
    previewSvgBytes: thumbnailPreview.bytes,
    assetsToWarm: [
      '/api/media/topology-heatmap?quality=low',
      '/api/media/spectrum-waterfall?quality=low',
      '/api/media/edge-cluster-map?quality=low',
    ],
  };

  const serialized = JSON.stringify(payload);
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Payload-Uncompressed-Bytes', String(Buffer.byteLength(serialized, 'utf8')));
  res.setHeader('Access-Control-Expose-Headers', 'X-Payload-Uncompressed-Bytes');
  res.type('application/json').send(serialized);
});

app.post('/api/workspace/mutate', (req: Request, res: Response) => {
  const body = req.body ?? {};
  const result = serverStore.applyMutation({
    idempotencyKey: typeof body.idempotencyKey === 'string' ? body.idempotencyKey : undefined,
    id: typeof body.id === 'string' ? body.id : undefined,
    title: typeof body.title === 'string' ? body.title : undefined,
    region: typeof body.region === 'string' ? body.region : undefined,
    category: body.category,
    severity: body.severity,
    value: typeof body.value === 'number' ? body.value : undefined,
  });

  res.status(result.deduplicated ? 200 : 201).json({
    ok: true,
    ...result,
    serverTime: Date.now(),
  });
});

app.post('/api/compute/analyze', (req: Request, res: Response) => {
  const started = performance.now();
  const body = req.body ?? {};
  const inputValues: number[] = Array.isArray(body.values)
    ? body.values.filter((n: unknown) => typeof n === 'number' && Number.isFinite(n))
    : [];

  const series =
    inputValues.length > 0
      ? inputValues
      : serverStore.getItems().flatMap((item) => item.telemetryHistory);

  // Real statistical aggregation & anomaly detection pass
  const n = Math.max(1, series.length);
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

  res.json({
    ok: true,
    location: 'cloud',
    recordCount: n,
    meanValue: Number(mean.toFixed(2)),
    stdDev: Number(stdDev.toFixed(2)),
    p95Value: Number(p95.toFixed(2)),
    anomalyCount,
    riskIndex,
    computeTimeMs,
    serverTime: Date.now(),
  });
});

// Serve built Vite static files when running in production mode
const distDir = path.resolve(__dirname, '../dist');
app.use(express.static(distDir));
app.get('*', (req: Request, res: Response, next) => {
  if (req.path.startsWith('/api/')) {
    return next();
  }
  res.sendFile(path.join(distDir, 'index.html'), (err) => {
    if (err) {
      res.status(404).json({ error: 'Frontend build not found. Run npm run build or use Vite dev server.' });
    }
  });
});

app.listen(PORT, () => {
  console.log(`[WebPulse Server] Listening on http://localhost:${PORT}`);
});
