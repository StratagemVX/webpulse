# WebPulse (`SNH-WD-04`) — Architecture & Engineering Guide

![WebPulse System Architecture](./webpulse-architecture.svg)

## 1. Closed-Loop Predictive Control Flow

WebPulse operates as a continuous 2.5-second telemetry-prediction-adaptation control loop:

1. **Telemetry Layer (`src/services/networkTransport.ts`)**
   - Reads browser-native `navigator.onLine` and `navigator.connection` (`effectiveType`, `downlink`, `rtt`, `saveData`).
   - Runs active unthrottled probes against `/api/probe` (RTT + jitter), `/api/payload-probe` (download throughput), and `/api/upload-probe` (upload throughput).
   - Tags every sample with `originKind: 'measured' | 'estimated' | 'simulated'` so Simulation Lab overrides never masquerade as physical browser metrics.

2. **Explainable Prediction Engine (`src/services/predictionEngine.ts`)**
   - Evaluates a 24-sample rolling window (10-sample short horizon) using:
     - Ordinary Least Squares linear regression (`rttSlopePerSample`, `bandwidthSlopePerSample`, `rSquared`).
     - Fast (`α = 0.45`) vs. Slow (`α = 0.15`) EWMA divergence for sudden momentum shifts.
     - Volatility index and failed-probe counts.
   - Outputs **Health Score (0–100)**, **Risk Score (0–100)**, **Confidence Score (0–100%)**, estimated breach window in seconds, and `"Connectivity degradation likely within 15 seconds."`
   - Applies **recovery hysteresis** (2 consecutive clean probes required to step down severity) to prevent oscillation under noisy jitter.

3. **Proactive Adaptation Engine (`src/services/adaptationEngine.ts`)**
   - Translates prediction state into coordinated changes across:
     - **Speculative Prefetch**: Warms essential state and low-res fallback media before collapse.
     - **Resource Priority Manager**: Marks resources `critical`, `high`, or `deferred`.
     - **Media Quality**: Scales across `ultra` → `high` → `medium` → `low` → `placeholder`.
     - **Payload Compression**: Negotiates `full` → `compact` → `delta` with Express GZIP.
     - **Sync Frequency**: Scales 2.5s → 4.5s → 8s → 15s → paused offline.
     - **Request Queue (`src/services/requestQueue.ts`)**: Proactively defers non-critical API writes during predicted degradation and queues all writes during outage.
     - **Compute Location (`src/services/computeEngine.ts`)**: Shifts analytics from Express (`cloud`) to `hybrid` to local browser Web Worker (`edge`).

4. **Offline-First Persistence (`public/sw.js`, `src/storage/indexedDb.ts`)**
   - PWA manifest (`public/manifest.webmanifest`) + Service Worker (`webpulse-v2`) implementing network-first navigation with offline HTML fallback, cache-first media, and normalized API fallback.
   - `webpulse-db` IndexedDB database with 6 object stores (`telemetry`, `requestQueue`, `apiCache`, `mediaCache`, `prefetchCache`, `benchmarks`).
   - Reconnection listener + idempotency-key deduplication (`/api/workspace/mutate`) safely replays queued writes upon recovery.
