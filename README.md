# WebPulse (`SNH-WD-04`) — Predictive Network-Aware Application

**Tagline:** *Anticipate. Adapt. Continue.*

WebPulse is a full-stack, offline-first, predictive network-aware Progressive Web App built with **React 19, TypeScript, Vite, Tailwind CSS v4, Recharts, Express, Service Workers, IndexedDB, and Web Workers**.

Instead of only reacting after requests fail, WebPulse continuously monitors connectivity, forecasts degradation roughly **15 seconds ahead** using rolling linear regression, EWMA momentum, and hysteresis dampening, and proactively adapts resource prefetching, media quality, payload compression, synchronization frequency, non-critical request queuing, and computation location.

---

## Core Capabilities

- **Main Observability Dashboard**
  - Network Health Score (`0–100`), internet connectivity status, latency (ms), jitter (ms), packet loss estimates, **download & upload throughput**, Network Stability & Risk History chart, prediction confidence (`0–100%`), a high-visibility **15-second degradation warning banner**, and recent adaptation activity.
  - Explicit **Measured**, **Estimated**, and **Simulated** origin tagging on all metrics.
- **Explainable Prediction Engine (`src/services/predictionEngine.ts`)**
  - Monitors RTT trends, jitter trends, throughput decay, probe failures, `online`/`offline` events, and `navigator.connection`.
  - Uses 24-sample rolling regression, $R^2$ consistency, EWMA divergence, confidence scoring, and recovery hysteresis.
- **Proactive Adaptation & Resource Priority (`src/services/adaptationEngine.ts`)**
  - Speculative prefetching, Resource Priority Manager, 5-tier adaptive SVG media (`/api/media/:assetId`), `full` / `compact` / `delta` payload modes + Express GZIP, adaptive sync cadence, proactive non-critical request queuing, and Cloud / Hybrid / Edge Web Worker computation offloading.
- **Offline-First PWA (`public/sw.js`, `public/manifest.webmanifest`, `src/storage/indexedDb.ts`)**
  - Service Worker Cache API + offline HTML fallback, 6 IndexedDB object stores (`webpulse-db`), Storage Quota indicator (`navigator.storage.estimate()`), reconnection detection, and idempotency-key queue replay.
- **Simulation Lab & Hackathon Demo Mode**
  - Four core scenarios (**A. Stable Connection**, **B. Degrading Connection**, **C. Critical / Offline**, **D. Recovery**), custom sliders (Latency, Jitter, Packet Loss, Download Speed), a 24s continuous degradation ramp, and a 5-step **Guided Demo Mode** with live captions.
- **Reactive App vs. WebPulse Benchmarking (`src/services/benchmarkEngine.ts`)**
  - Deterministic 9-step comparison measuring failed requests, data transferred, cache hit rate, time to usable content, and request recovery time, with JSON/CSV export.

---

## Final Deliverables Included

- **Web Application Source & Production Build:** `src/`, `server/`, `public/`
- **PowerPoint Presentation:** `deliverables/WebPulse-SNH-WD-04-Deck.pptx`
- **Captioned Demo Video:** `deliverables/webpulse-demo.webm`
- **Architecture Diagram & Docs:** `deliverables/webpulse-architecture.svg`, `deliverables/ARCHITECTURE.md`
- **Presentation Script:** `deliverables/PRESENTATION_SCRIPT.md`

---

## Setup & Running Locally

### Prerequisites
- **Node.js v20+** (verified on Node.js `v26.14.0`)

### Install Dependencies
```bash
npm install
```
*(In Windows PowerShell if script execution policy restricts `npm`, run `npm.cmd install`.)*

### Development Mode (Vite + Express)
```bash
npm run dev
```
- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:4000` (proxied via `/api`)

### Verify Types, Unit Tests & Production Build
```bash
npm run typecheck
npm test
npm run build
npm start
```
In production (`npm start`), Express serves both `/api/*` and the compiled Vite bundle (`dist/`) on `http://localhost:4000`.
