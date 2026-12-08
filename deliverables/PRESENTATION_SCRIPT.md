# WebPulse (`SNH-WD-04`) — Hackathon Presentation & Live Demo Script

**Product:** WebPulse — *Anticipate. Adapt. Continue.*  
**Problem Statement:** SNH-WD-04 — Predictive Network-Aware Web Application  
**Target Duration:** 4–5 minutes (3 min pitch + 2 min live demo)

---

### Slide 1 — Hook & Problem (0:00 – 0:45)
> "Every modern web app treats connectivity as binary: online or broken. When a user enters a tunnel, rides a commuter train, or hits congested rural cellular links, reactive apps keep requesting 4K assets, firing heavy API polls, and hanging on cloud computations until requests time out and user edits are lost.  
> **WebPulse** flips that model: **Anticipate. Adapt. Continue.** Instead of reacting *after* failure, WebPulse forecasts network degradation ~15 seconds ahead and reshapes its behavior before the drop happens."

### Slide 2 — Prediction Engine & Explainability (0:45 – 1:30)
> "How do we predict degradation without black-box magic? WebPulse combines `navigator.connection`, `online/offline` listeners, and active RTT, download, and upload HTTP probes. Every 2.5 seconds, our rolling-window engine computes linear regression slopes, $R^2$ fit consistency, and fast-vs-slow EWMA momentum, protected by recovery hysteresis so transient jitter doesn't cause flapping.  
> We always tag metrics honestly as **Measured**, **Estimated**, or **Simulated**, and surface a clear 0–100 Health Score, Confidence percentage, and a 15-second degradation warning."

### Slide 3 — Proactive Adaptation & Offline-First Stack (1:30 – 2:15)
> "When WebPulse predicts degradation within 15 seconds, seven systems coordinate automatically:
> 1. **Speculative Prefetch** warms essential state and low-res fallback maps *before* bandwidth vanishes.
> 2. **Media Quality** scales down across 5 real server-generated tiers.
> 3. **Payload Compression** switches from full JSON to compact/delta with GZIP.
> 4. **Sync Cadence** slows from 2.5s to 8–15s.
> 5. **Priority Request Queue** defers non-critical writes into IndexedDB with idempotency keys.
> 6. **Compute Offloading** moves anomaly scoring from Express to a local browser Web Worker.
> 7. **PWA + Service Worker + IndexedDB** keep reads working completely offline."

### Live Demo Walkthrough (2:15 – 4:15)
1. **Open Command Overview (`http://localhost:4000`)**:
   - Point out the **Network Health Score (0–100)**, **Measured Browser Telemetry** (`navigator.connection` + raw RTT/down/up probes), and **Offline Storage Indicator**.
2. **Click `Demo Mode` (or open `Network Sim Lab` -> `Run Guided Demo A → D`)**:
   - **Scenario A (Stable):** Show 26ms latency, high health score, cloud compute, high media tier.
   - **Scenario B (Degrading):** Point to the amber banner: *"Connectivity degradation likely within 15 seconds."* Show the Decision Log recording speculative prefetch, delta compression, media downgrade, and edge offload.
   - **Scenario C (Critical / Offline):** Trigger hard outage. Dispatch a mutation in **Adaptation & Priority**—show it persisted safely in IndexedDB while offline-first reads keep working and Edge Worker computes with `0ms` network wait.
   - **Scenario D (Recovery):** Click **Recover**. Show automatic reconnection detection and queued mutation replay (`synced`) with zero duplicates.
3. **Open `Benchmark Report` -> `Run Reactive vs. WebPulse Benchmark`**:
   - Show the deterministic 9-step comparison executed live against the backend: **0 failed requests vs. reactive failures, ~85%+ data saved, ~70%+ latency reduction, faster time to usable content, and automated queue recovery**.

### Closing (4:15 – 4:45)
> "WebPulse uses standard Web APIs—React, TypeScript, Service Workers, IndexedDB, and Web Workers—with zero proprietary client plugins. It is measurable, explainable, offline-first, and ready to drop into real-world web apps. **WebPulse: Anticipate. Adapt. Continue.** Thank you!"
