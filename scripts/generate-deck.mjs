import PptxGenJS from 'pptxgenjs';
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const SHOT_DIR = path.resolve('deliverables/deck-shots');
fs.mkdirSync(SHOT_DIR, { recursive: true });

// Capture 2 live screenshots from the running unslopped WebPulse app
async function captureScreenshots() {
  const browser = await chromium.launch({ executablePath: EDGE_PATH, headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const baseUrl = 'http://localhost:5173';

  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);

  // Trigger Scenario B so the 15s predictive warning banner & live telemetry are visible
  await page.getByRole('button', { name: /Simulation Lab/i }).click();
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: /B · Degrading Connection/i }).click();
  await page.waitForTimeout(2200);
  await page.getByRole('button', { name: /Overview/i }).click();
  await page.waitForTimeout(1800);

  const shotOverview = path.join(SHOT_DIR, 'overview-degrading.png');
  await page.screenshot({ path: shotOverview });

  // Run Benchmark Report and capture
  await page.getByRole('button', { name: /Benchmark Report/i }).click();
  await page.waitForTimeout(600);
  await page.getByRole('button', { name: /Run benchmark/i }).click();
  await page.waitForSelector('text=Failed requests', { timeout: 25000 });
  await page.waitForTimeout(1500);

  const shotBenchmark = path.join(SHOT_DIR, 'benchmark-report.png');
  await page.screenshot({ path: shotBenchmark });

  await browser.close();
  return { shotOverview, shotBenchmark };
}

const { shotOverview, shotBenchmark } = await captureScreenshots();

const pptx = new PptxGenJS();
pptx.layout = 'LAYOUT_16x9';
pptx.title = 'WebPulse — SNH-WD-04 · Predictive Network-Aware Web Application';
pptx.author = 'Nikilesh (ECE, Final Year, MVJ College of Engineering)';

// Palette matching the SNH'26 SpectoV Hackathon light-teal executive deck
const BG = 'F8FAFC';
const WHITE = 'FFFFFF';
const SOFT = 'F1F5F9';
const BORDER = 'CBD5E1';
const TEXT = '0F172A';
const MUTED = '475569';
const LIGHT_MUTED = '64748B';
const TEAL = '0F766E';
const TEAL_BG = 'CCFBF1';
const TEAL_BORDER = '99F6E4';
const AMBER = 'B45309';
const EMERALD = '047857';
const ROSE = 'BE123C';

const FONT = 'Segoe UI';

function addSlideChrome(slide, sectionLabel, title, subtitle, pageNum) {
  slide.background = { color: BG };
  slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 0.06, fill: { color: TEAL } });

  slide.addText(sectionLabel, {
    x: 0.55,
    y: 0.25,
    w: 9.5,
    h: 0.24,
    fontSize: 10,
    bold: true,
    color: TEAL,
    fontFace: FONT,
  });

  slide.addText(`${pageNum} / 07`, {
    x: 11.7,
    y: 0.25,
    w: 1.1,
    h: 0.24,
    fontSize: 10,
    bold: true,
    color: LIGHT_MUTED,
    align: 'right',
    fontFace: FONT,
  });

  slide.addText(title, {
    x: 0.55,
    y: 0.5,
    w: 12.2,
    h: 0.42,
    fontSize: 22,
    bold: true,
    color: TEXT,
    fontFace: FONT,
  });

  if (subtitle) {
    slide.addText(subtitle, {
      x: 0.55,
      y: 0.92,
      w: 12.2,
      h: 0.28,
      fontSize: 11.5,
      color: MUTED,
      fontFace: FONT,
    });
  }

  slide.addShape(pptx.ShapeType.line, {
    x: 0.55,
    y: 7.02,
    w: 12.23,
    h: 0,
    line: { color: BORDER, width: 0.75 },
  });

  slide.addText("WebPulse · SNH'26 SpectoV Hackathon · Web Development Track · Nikilesh (ECE, MVJ College of Engineering)", {
    x: 0.55,
    y: 7.08,
    w: 12.2,
    h: 0.26,
    fontSize: 9,
    color: LIGHT_MUTED,
    fontFace: FONT,
  });
}

function addBox(slide, x, y, w, h, opts = {}) {
  slide.addShape(pptx.ShapeType.roundRect, {
    x,
    y,
    w,
    h,
    rectRadius: 0.08,
    fill: { color: opts.fill || WHITE },
    line: { color: opts.border || BORDER, width: 1 },
  });
}

// ============================================================================
// SLIDE 1: 01 BASIC INFORMATION
// ============================================================================
{
  const s = pptx.addSlide();
  s.background = { color: BG };
  s.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 0.08, fill: { color: TEAL } });

  s.addText("SNH'26 SPECTOV HACKATHON · 01 BASIC INFORMATION", {
    x: 0.6,
    y: 0.45,
    w: 8.0,
    h: 0.28,
    fontSize: 10.5,
    bold: true,
    color: TEAL,
    fontFace: FONT,
  });

  s.addText('WebPulse', {
    x: 0.6,
    y: 0.8,
    w: 7.0,
    h: 0.65,
    fontSize: 38,
    bold: true,
    color: TEXT,
    fontFace: FONT,
  });

  s.addText('Predictive Network-Aware Web Application', {
    x: 0.6,
    y: 1.48,
    w: 7.0,
    h: 0.38,
    fontSize: 18,
    bold: true,
    color: TEAL,
    fontFace: FONT,
  });

  s.addText('Forecast network degradation 15 seconds ahead. Adapt before requests drop.', {
    x: 0.6,
    y: 1.9,
    w: 7.0,
    h: 0.35,
    fontSize: 12.5,
    color: TEXT,
    fontFace: FONT,
  });

  s.addText(
    'Browser-first telemetry, rolling statistical regression, proactive adaptation, and offline-first persistence.',
    {
      x: 0.6,
      y: 2.26,
      w: 7.0,
      h: 0.4,
      fontSize: 11.5,
      color: MUTED,
      fontFace: FONT,
    }
  );

  // Metadata table card
  addBox(s, 0.6, 2.85, 7.1, 3.75, { fill: WHITE, border: BORDER });
  const metaRows = [
    ['Project Title', 'WebPulse: Predictive Network-Aware Web Application'],
    ['Track Name', 'Web Development'],
    ['Project ID', 'SNH-WD-04'],
    ['Participant Full Name', 'Nikilesh'],
    ['Branch & Year', 'ECE · Final Year'],
    ['College', 'MVJ College of Engineering'],
  ];
  metaRows.forEach(([k, v], idx) => {
    const ry = 3.02 + idx * 0.58;
    if (idx > 0) {
      s.addShape(pptx.ShapeType.line, {
        x: 0.8,
        y: ry - 0.08,
        w: 6.7,
        h: 0,
        line: { color: SOFT, width: 1 },
      });
    }
    s.addText(k, {
      x: 0.85,
      y: ry,
      w: 2.2,
      h: 0.4,
      fontSize: 10.5,
      bold: true,
      color: MUTED,
      fontFace: FONT,
    });
    s.addText(v, {
      x: 3.15,
      y: ry,
      w: 4.35,
      h: 0.4,
      fontSize: 11.5,
      bold: idx === 0 || idx === 3,
      color: TEXT,
      fontFace: FONT,
    });
  });

  // Right side: Boundary flow diagram
  addBox(s, 8.05, 0.7, 4.7, 5.9, { fill: WHITE, border: TEAL_BORDER });
  s.addText('USER DEVICE (BROWSER BOUNDARY)', {
    x: 8.3,
    y: 0.9,
    w: 4.2,
    h: 0.3,
    fontSize: 10.5,
    bold: true,
    color: TEAL,
    fontFace: FONT,
  });

  const steps = [
    ['1. Real-Time Telemetry Probes', 'Measures RTT, jitter, down/upload Mbps & Network Info API'],
    ['2. 15s Statistical Prediction Engine', 'OLS regression + EWMA momentum + recovery hysteresis'],
    ['3. Proactive Adaptation & Offline Core', 'Prefetch, media scaling, delta sync & IndexedDB queue'],
  ];
  steps.forEach(([st, sd], idx) => {
    const sy = 1.32 + idx * 1.18;
    addBox(s, 8.3, sy, 4.2, 0.98, { fill: SOFT, border: BORDER });
    s.addText(st, { x: 8.48, y: sy + 0.12, w: 3.85, h: 0.28, fontSize: 11.5, bold: true, color: TEXT, fontFace: FONT });
    s.addText(sd, { x: 8.48, y: sy + 0.44, w: 3.85, h: 0.42, fontSize: 10, color: MUTED, fontFace: FONT });
  });

  s.addText('↓  Delta / GZIP + Idempotency Keys', {
    x: 8.3,
    y: 4.92,
    w: 4.2,
    h: 0.28,
    fontSize: 10.5,
    bold: true,
    color: TEAL,
    align: 'center',
    fontFace: FONT,
  });

  addBox(s, 8.3, 5.26, 4.2, 1.12, { fill: TEAL_BG, border: TEAL });
  s.addText('EXPRESS BACKEND & EDGE WORKER', {
    x: 8.48,
    y: 5.38,
    w: 3.85,
    h: 0.26,
    fontSize: 10.5,
    bold: true,
    color: TEAL,
    fontFace: FONT,
  });
  s.addText('Adaptive 5-tier SVG media · Delta sync\nZero duplicate writes on outage replay', {
    x: 8.48,
    y: 5.68,
    w: 3.85,
    h: 0.56,
    fontSize: 10,
    color: TEXT,
    fontFace: FONT,
  });

  s.addText("1 / 07 · WebPulse · SNH'26 SpectoV Hackathon", {
    x: 0.6,
    y: 7.06,
    w: 12.1,
    h: 0.28,
    fontSize: 9,
    color: LIGHT_MUTED,
    fontFace: FONT,
  });
}

// ============================================================================
// SLIDE 2: 02 — PROBLEM & CONTEXT
// ============================================================================
{
  const s = pptx.addSlide();
  addSlideChrome(
    s,
    '02 — PROBLEM & CONTEXT',
    'Why react after failure when the browser can forecast degradation?',
    'Conventional web applications treat connectivity as binary: online or broken.',
    '02'
  );

  addBox(s, 0.55, 1.35, 5.95, 2.7, { fill: WHITE, border: BORDER });
  s.addText('Problem Statement & Mapped Challenge', {
    x: 0.78,
    y: 1.5,
    w: 5.5,
    h: 0.3,
    fontSize: 13,
    bold: true,
    color: TEAL,
    fontFace: FONT,
  });
  s.addText(
    [
      '• Reactive failure by default: Standard apps keep firing heavy images, unpruned JSON, and cloud compute requests until timeouts or dropped packets occur.',
      '• Operational consequences: Causes silent request drops, wasted mobile bandwidth, blank screens in tunnels/rural transit, and lost user edits.',
      '• Mapped challenge: SNH-WD-04 · WebPulse — Predictive Network-Aware Web Application.',
    ].join('\n\n'),
    { x: 0.78, y: 1.88, w: 5.5, h: 2.0, fontSize: 10.5, color: TEXT, fontFace: FONT }
  );

  addBox(s, 6.8, 1.35, 5.98, 2.7, { fill: WHITE, border: BORDER });
  s.addText('Target Users & Operational Relevance', {
    x: 7.03,
    y: 1.5,
    w: 5.5,
    h: 0.3,
    fontSize: 13,
    bold: true,
    color: TEAL,
    fontFace: FONT,
  });
  s.addText(
    [
      '• Target users: Field-service teams, commuters on cellular/rail networks, rural users, and web engineers building resilient PWAs.',
      '• Operational value: Saves bandwidth on congested links, keeps UI responsive offline, and guarantees zero duplicate writes upon reconnection.',
      '• Scope boundary: Prediction uses transparent rolling statistics (OLS + EWMA) and clearly separates Measured vs. Estimated vs. Simulated metrics.',
    ].join('\n\n'),
    { x: 7.03, y: 1.88, w: 5.5, h: 2.0, fontSize: 10.5, color: TEXT, fontFace: FONT }
  );

  // Architectural shift comparison
  addBox(s, 0.55, 4.28, 12.23, 2.52, { fill: WHITE, border: BORDER });
  s.addText('Architectural Shift: Reactive Failure vs. Predictive Adaptation', {
    x: 0.78,
    y: 4.44,
    w: 11.7,
    h: 0.3,
    fontSize: 13,
    bold: true,
    color: TEXT,
    fontFace: FONT,
  });

  const trad = [
    ['Heavy Request', '141 KB media + full JSON'],
    ['Congested Link', '320 ms+ RTT & packet loss'],
    ['Silent Drop', 'Timeout / failed mutation'],
    ['Broken UX', 'Blank view & lost edits'],
  ];
  s.addText('Traditional Flow (Reactive)', {
    x: 0.78,
    y: 4.86,
    w: 2.2,
    h: 0.5,
    fontSize: 10.5,
    bold: true,
    color: ROSE,
    fontFace: FONT,
  });
  trad.forEach(([t, d], i) => {
    const bx = 3.1 + i * 2.4;
    addBox(s, bx, 4.82, 2.1, 0.72, { fill: SOFT, border: BORDER });
    s.addText(t, { x: bx + 0.1, y: 4.88, w: 1.9, h: 0.24, fontSize: 10, bold: true, color: TEXT, fontFace: FONT });
    s.addText(d, { x: bx + 0.1, y: 5.14, w: 1.9, h: 0.32, fontSize: 9, color: MUTED, fontFace: FONT });
    if (i < 3) s.addText('→', { x: bx + 2.1, y: 4.98, w: 0.3, h: 0.3, fontSize: 12, bold: true, color: LIGHT_MUTED, align: 'center', fontFace: FONT });
  });

  const wpFlow = [
    ['15s Forecast', 'OLS + EWMA detects drift'],
    ['Proactive Shift', 'Prefetch + 17 KB media'],
    ['Offline Core', 'SW + IndexedDB queue'],
    ['Auto-Replay', 'Idempotent sync on recovery'],
  ];
  s.addText('WebPulse Flow (Predictive)', {
    x: 0.78,
    y: 5.82,
    w: 2.2,
    h: 0.5,
    fontSize: 10.5,
    bold: true,
    color: TEAL,
    fontFace: FONT,
  });
  wpFlow.forEach(([t, d], i) => {
    const bx = 3.1 + i * 2.4;
    addBox(s, bx, 5.76, 2.1, 0.72, { fill: TEAL_BG, border: TEAL_BORDER });
    s.addText(t, { x: bx + 0.1, y: 5.82, w: 1.9, h: 0.24, fontSize: 10, bold: true, color: TEAL, fontFace: FONT });
    s.addText(d, { x: bx + 0.1, y: 6.08, w: 1.9, h: 0.32, fontSize: 9, color: TEXT, fontFace: FONT });
    if (i < 3) s.addText('→', { x: bx + 2.1, y: 5.92, w: 0.3, h: 0.3, fontSize: 12, bold: true, color: TEAL, align: 'center', fontFace: FONT });
  });
}

// ============================================================================
// SLIDE 3: 03 — SOLUTION OVERVIEW
// ============================================================================
{
  const s = pptx.addSlide();
  addSlideChrome(
    s,
    '03 — SOLUTION OVERVIEW',
    'Closed-loop telemetry, 15s prediction, and 7 coordinated adaptation levers',
    'Every 2.5 seconds, WebPulse scores link health and adapts before the connection collapses.',
    '03'
  );

  // Top pipeline
  const pipe = [
    ['1. Telemetry Layer', 'navigator.connection + /api/probe RTT, down & up'],
    ['2. Prediction Engine', '24-sample OLS slope, R² & EWMA + hysteresis'],
    ['3. Policy Engine', 'Maps risk to 7 levers (auto or manual override)'],
    ['4. Offline & Edge', 'SW Cache API, 6-store IDB & Web Worker compute'],
  ];
  pipe.forEach(([t, d], i) => {
    const bx = 0.55 + i * 3.12;
    addBox(s, bx, 1.35, 2.86, 1.32, { fill: WHITE, border: i === 1 ? TEAL : BORDER });
    s.addText(t, { x: bx + 0.16, y: 1.48, w: 2.54, h: 0.26, fontSize: 11.5, bold: true, color: TEAL, fontFace: FONT });
    s.addText(d, { x: bx + 0.16, y: 1.8, w: 2.54, h: 0.72, fontSize: 10, color: MUTED, fontFace: FONT });
    if (i < 3) {
      s.addText('→', { x: bx + 2.86, y: 1.82, w: 0.26, h: 0.3, fontSize: 14, bold: true, color: TEAL, align: 'center', fontFace: FONT });
    }
  });

  // 3 Branch cards
  addBox(s, 0.55, 2.88, 3.9, 2.15, { fill: WHITE, border: BORDER });
  s.addText('Before Collapse (Degrading)', { x: 0.75, y: 3.02, w: 3.5, h: 0.28, fontSize: 12, bold: true, color: AMBER, fontFace: FONT });
  s.addText(
    '• Speculative prefetch of essential bundles\n• Media steps down Ultra → Medium / Low\n• Payload switches to compact / delta + GZIP\n• Sync interval backs off (2.5s → 8s / 15s)',
    { x: 0.75, y: 3.36, w: 3.5, h: 1.5, fontSize: 10, color: TEXT, fontFace: FONT }
  );

  addBox(s, 4.72, 2.88, 3.9, 2.15, { fill: WHITE, border: BORDER });
  s.addText('During Outage (Offline-First)', { x: 4.92, y: 3.02, w: 3.5, h: 0.28, fontSize: 12, bold: true, color: ROSE, fontFace: FONT });
  s.addText(
    '• Service Worker serves cached shell & media\n• IndexedDB serves workspace & API reads\n• Edge Web Worker computes anomaly scores at 0 B\n• All writes queue with UUID idempotency keys',
    { x: 4.92, y: 3.36, w: 3.5, h: 1.5, fontSize: 10, color: TEXT, fontFace: FONT }
  );

  addBox(s, 8.88, 2.88, 3.9, 2.15, { fill: TEAL_BG, border: TEAL_BORDER });
  s.addText('On Recovery (Auto-Replay)', { x: 9.08, y: 3.02, w: 3.5, h: 0.28, fontSize: 12, bold: true, color: TEAL, fontFace: FONT });
  s.addText(
    '• 2-probe recovery hysteresis prevents flapping\n• Automatic queue flush in priority order\n• Express server deduplicates idempotency keys\n• Audit log & timeline record zero data loss',
    { x: 9.08, y: 3.36, w: 3.5, h: 1.5, fontSize: 10, color: TEXT, fontFace: FONT }
  );

  // Bottom 2 boxes
  addBox(s, 0.55, 5.22, 5.95, 1.58, { fill: WHITE, border: BORDER });
  s.addText('Verified Technologies', { x: 0.75, y: 5.34, w: 5.5, h: 0.26, fontSize: 11.5, bold: true, color: TEAL, fontFace: FONT });
  s.addText(
    '• Frontend: React 19, TypeScript 5.7, Vite 6, Recharts, Web Workers, Service Worker\n• Backend: Node.js, Express 4, Compression (GZIP), Dynamic SVG Media Generator\n• Storage: IndexedDB (6 object stores) + Cache API (sw.js)',
    { x: 0.75, y: 5.66, w: 5.5, h: 1.0, fontSize: 10, color: TEXT, fontFace: FONT }
  );

  addBox(s, 6.83, 5.22, 5.95, 1.58, { fill: WHITE, border: BORDER });
  s.addText('Built During Hackathon', { x: 7.03, y: 5.34, w: 5.5, h: 0.26, fontSize: 11.5, bold: true, color: TEAL, fontFace: FONT });
  s.addText(
    '• Core engines: Prediction engine, 7-lever adaptation policy, idempotent request queue\n• Interactive workbench: Overview, Simulation Lab (A–D + 24s ramp), Priority Manager\n• Verification: Deterministic Reactive vs. WebPulse Benchmark + Vitest suite (6/6)',
    { x: 7.03, y: 5.66, w: 5.5, h: 1.0, fontSize: 10, color: TEXT, fontFace: FONT }
  );
}

// ============================================================================
// SLIDE 4: 04 — TRACK-SPECIFIC GUIDANCE: WEB DEVELOPMENT
// ============================================================================
{
  const s = pptx.addSlide();
  addSlideChrome(
    s,
    '04 — TRACK-SPECIFIC GUIDANCE: WEB DEVELOPMENT',
    'React, Express, Service Worker, and IndexedDB workflow with live evidence',
    'Live screenshots captured from the running WebPulse console.',
    '04'
  );

  const flow = ['1. React 19 UI', '2. HTTP Probes', '3. OLS + EWMA', '4. Policy Shift', '5. SW + IDB', '6. Edge Worker', '7. Auto-Replay'];
  flow.forEach((step, i) => {
    const bx = 0.55 + i * 1.76;
    addBox(s, bx, 1.3, 1.58, 0.36, { fill: TEAL_BG, border: TEAL_BORDER });
    s.addText(step, { x: bx + 0.04, y: 1.35, w: 1.5, h: 0.26, fontSize: 9.5, bold: true, color: TEAL, align: 'center', fontFace: FONT });
    if (i < 6) s.addText('→', { x: bx + 1.58, y: 1.34, w: 0.18, h: 0.26, fontSize: 10, bold: true, color: TEAL, align: 'center', fontFace: FONT });
  });

  addBox(s, 0.55, 1.78, 12.23, 1.15, { fill: WHITE, border: BORDER });
  s.addText(
    [
      '• Frontend: React 19 + TypeScript measures real browser telemetry and renders 3 rolling Recharts windows without UI blocking.',
      '• Backend: Express API serves /api/probe, /api/payload-probe, /api/upload-probe, adaptive /api/media/:id (5 tiers), and idempotent /api/workspace/mutate.',
      '• Offline-first PWA: Service Worker (sw.js) + 6-store IndexedDB (telemetry, apiCache, mediaCache, prefetchCache, requestQueue, benchmarks).',
    ].join('\n'),
    { x: 0.75, y: 1.88, w: 11.8, h: 0.96, fontSize: 9.8, color: TEXT, fontFace: FONT }
  );

  // Live Screenshot 1
  addBox(s, 0.55, 3.06, 5.95, 3.82, { fill: WHITE, border: BORDER });
  s.addText('Live Overview — Scenario B (15s Degradation Warning & Rolling Charts)', {
    x: 0.72,
    y: 3.14,
    w: 5.6,
    h: 0.24,
    fontSize: 10,
    bold: true,
    color: TEAL,
    fontFace: FONT,
  });
  s.addImage({ path: shotOverview, x: 0.7, y: 3.42, w: 5.65, h: 3.18 });

  // Live Screenshot 2
  addBox(s, 6.83, 3.06, 5.95, 3.82, { fill: WHITE, border: BORDER });
  s.addText('Live Benchmark Report — Deterministic 9-Step Reactive vs. WebPulse', {
    x: 7.0,
    y: 3.14,
    w: 5.6,
    h: 0.24,
    fontSize: 10,
    bold: true,
    color: TEAL,
    fontFace: FONT,
  });
  s.addImage({ path: shotBenchmark, x: 6.98, y: 3.42, w: 5.65, h: 3.18 });
}

// ============================================================================
// SLIDE 5: 05 — IMPACT & DEMO SUMMARY
// ============================================================================
{
  const s = pptx.addSlide();
  addSlideChrome(
    s,
    '05 — IMPACT & DEMO SUMMARY',
    'Measured bandwidth reduction, outage continuity, and verifiable live demo flow',
    'Evaluated against a deterministic 9-step degradation, outage, and recovery profile.',
    '05'
  );

  // Left: Measured impact bars
  addBox(s, 0.55, 1.35, 6.1, 3.65, { fill: WHITE, border: BORDER });
  s.addText('Measured Media & Benchmark Impact', {
    x: 0.78,
    y: 1.5,
    w: 5.6,
    h: 0.3,
    fontSize: 13,
    bold: true,
    color: TEAL,
    fontFace: FONT,
  });

  const bars = [
    ['Reactive Media (Ultra 1280×720)', '141.0 KB · 100%', 4.8, ROSE],
    ['Adaptive Media (Medium 640×360)', '17.0 KB · 88% saved', 1.1, TEAL],
    ['Benchmark Failed Requests', '3 → 0 failed (100% success)', 4.2, EMERALD],
    ['Benchmark Total Data Saved', '86%+ bandwidth reduction', 4.5, TEAL],
    ['Edge Worker Compute Egress', '0 B · 0 ms network wait', 0.4, EMERALD],
  ];
  bars.forEach(([label, val, bw, col], idx) => {
    const by = 1.92 + idx * 0.58;
    s.addText(label, { x: 0.78, y: by, w: 3.3, h: 0.22, fontSize: 10, bold: true, color: TEXT, fontFace: FONT });
    s.addText(val, { x: 4.1, y: by, w: 2.35, h: 0.22, fontSize: 10, bold: true, color: col, align: 'right', fontFace: FONT });
    s.addShape(pptx.ShapeType.roundRect, { x: 0.78, y: by + 0.25, w: 5.65, h: 0.14, rectRadius: 0.04, fill: { color: SOFT } });
    s.addShape(pptx.ShapeType.roundRect, { x: 0.78, y: by + 0.25, w: bw, h: 0.14, rectRadius: 0.04, fill: { color: col } });
  });

  // Right: Key Differentiators
  addBox(s, 6.9, 1.35, 5.88, 3.65, { fill: WHITE, border: BORDER });
  s.addText('Key Architectural Differentiators', {
    x: 7.12,
    y: 1.5,
    w: 5.4,
    h: 0.3,
    fontSize: 13,
    bold: true,
    color: TEAL,
    fontFace: FONT,
  });
  s.addText(
    [
      '• 15-second lead time: Acts before the link collapses instead of waiting for timeouts.',
      '• Honest telemetry tagging: Separates Measured, Estimated, and Simulated values.',
      '• Hysteresis anti-flap: Requires 2 consecutive healthy probes before stepping back up.',
      '• Zero-drop offline writes: IndexedDB priority queue + UUID idempotency keys.',
      '• Edge Worker offload: Shifts anomaly scoring locally with 0 B network egress.',
    ].join('\n\n'),
    { x: 7.12, y: 1.9, w: 5.4, h: 2.9, fontSize: 10.5, color: TEXT, fontFace: FONT }
  );

  // Evaluator Live Demo Sequence + Quote
  addBox(s, 0.55, 5.2, 12.23, 0.85, { fill: WHITE, border: BORDER });
  s.addText('Evaluator Live Demo Sequence', {
    x: 0.78,
    y: 5.28,
    w: 11.7,
    h: 0.24,
    fontSize: 11,
    bold: true,
    color: TEAL,
    fontFace: FONT,
  });
  s.addText(
    '1. Inspect live Overview  →  2. Run Scenario A/B  →  3. Observe 15s warning  →  4. Test Medium vs Ultra media & Edge Worker  →  5. Trigger Scenario C Outage & queue write  →  6. Trigger Scenario D Recovery & verify replay  →  7. Run Benchmark Report',
    { x: 0.78, y: 5.56, w: 11.7, h: 0.4, fontSize: 10, color: TEXT, fontFace: FONT }
  );

  addBox(s, 0.55, 6.18, 12.23, 0.66, { fill: TEAL_BG, border: TEAL_BORDER });
  s.addText('“The most resilient network request is the one adapted before the link fails.”', {
    x: 0.78,
    y: 6.26,
    w: 11.7,
    h: 0.26,
    fontSize: 11.5,
    bold: true,
    color: TEAL,
    fontFace: FONT,
  });
  s.addText('Design principle guiding WebPulse’s predictive browser-first architecture.', {
    x: 0.78,
    y: 6.53,
    w: 11.7,
    h: 0.22,
    fontSize: 9.5,
    color: MUTED,
    fontFace: FONT,
  });
}

// ============================================================================
// SLIDE 6: TRACK CHECKLIST — WEB DEVELOPMENT (9/9 items)
// ============================================================================
{
  const s = pptx.addSlide();
  addSlideChrome(
    s,
    'TRACK CHECKLIST — WEB DEVELOPMENT',
    'Verified full-stack implementation specification (9/9 items)',
    'All modules built, typechecked, and verified with automated tests.',
    '06'
  );

  const items = [
    ['1. Frontend Technologies', 'React 19, TypeScript 5.7, Vite 6.2, Tailwind CSS v4, Recharts, Web Workers, Service Worker (sw.js).'],
    ['2. Backend Technologies', 'Node.js, Express 4.21, TypeScript, HTTP compression (GZIP), dynamic 5-tier SVG media generator.'],
    ['3. Offline Storage & Cache', 'IndexedDB (webpulse-db with 6 object stores) + Service Worker Cache API + Storage Quota monitoring.'],
    ['4. APIs & Integrations', 'Internal REST endpoints: /api/health, /api/probe, /api/payload-probe, /api/upload-probe, /api/media/:id, /api/workspace/feed & mutate.'],
    ['5. Resilience & Idempotency', 'UUID idempotency keys on every mutation, priority queue (critical/normal/background), exponential backoff, auto-replay.'],
    ['6. Hosting / Deployment', 'Local dev (localhost:5173 & :4000), production build (npm run build + npm start), PWA manifest & sw.js.'],
    ['7. Architecture', 'Closed-loop client-worker-server pipeline: Telemetry → OLS/EWMA Prediction → 7-Lever Policy → Offline/Edge → Replay.'],
    ['8. Performance', '0 B Edge Worker compute, 88% media payload reduction (141 KB → 17 KB), 86%+ benchmark bandwidth savings, 0 failed requests.'],
    ['9. Key Libraries & QA', 'Lucide icons, Playwright, PptxGenJS, FFmpeg; TypeScript strict check + Vitest unit suite (6/6 passed).'],
  ];

  items.forEach(([title, desc], idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const bx = 0.55 + col * 4.14;
    const by = 1.35 + row * 1.82;
    addBox(s, bx, by, 3.94, 1.64, { fill: WHITE, border: BORDER });
    s.addText(title, { x: bx + 0.18, y: by + 0.14, w: 3.58, h: 0.28, fontSize: 11, bold: true, color: TEAL, fontFace: FONT });
    s.addText(desc, { x: bx + 0.18, y: by + 0.48, w: 3.58, h: 1.02, fontSize: 10, color: TEXT, fontFace: FONT });
  });
}

// ============================================================================
// SLIDE 7: THANK YOU
// ============================================================================
{
  const s = pptx.addSlide();
  s.background = { color: BG };
  s.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 0.08, fill: { color: TEAL } });

  s.addText("SNH'26 SPECTOV HACKATHON · WEB DEVELOPMENT", {
    x: 0.8,
    y: 1.15,
    w: 11.7,
    h: 0.3,
    fontSize: 11,
    bold: true,
    color: TEAL,
    align: 'center',
    fontFace: FONT,
  });

  s.addText('Thank You', {
    x: 0.8,
    y: 1.65,
    w: 11.7,
    h: 0.8,
    fontSize: 44,
    bold: true,
    color: TEXT,
    align: 'center',
    fontFace: FONT,
  });

  s.addText('WebPulse: Predictive Network-Aware Web Application', {
    x: 0.8,
    y: 2.55,
    w: 11.7,
    h: 0.4,
    fontSize: 18,
    bold: true,
    color: TEAL,
    align: 'center',
    fontFace: FONT,
  });

  s.addText('Forecast degradation 15 seconds ahead. Adapt before requests drop.', {
    x: 0.8,
    y: 3.0,
    w: 11.7,
    h: 0.35,
    fontSize: 13,
    color: MUTED,
    align: 'center',
    fontFace: FONT,
  });

  addBox(s, 2.3, 3.75, 8.73, 2.35, { fill: WHITE, border: BORDER });
  const closingRows = [
    ['Presenter', 'Nikilesh · Final Year, ECE Branch'],
    ['Institution', 'MVJ College of Engineering'],
    ['Project ID', 'SNH-WD-04 · Web Development Track'],
    ['Live Console', 'http://localhost:5173  (Express API on :4000)'],
  ];
  closingRows.forEach(([k, v], idx) => {
    const ry = 3.92 + idx * 0.52;
    s.addText(k, { x: 2.6, y: ry, w: 2.2, h: 0.34, fontSize: 11, bold: true, color: MUTED, fontFace: FONT });
    s.addText(v, { x: 4.9, y: ry, w: 5.8, h: 0.34, fontSize: 11.5, bold: idx === 0, color: TEXT, fontFace: FONT });
  });

  s.addText("7 / 07 · WebPulse · SNH'26 SpectoV Hackathon", {
    x: 0.6,
    y: 7.06,
    w: 12.1,
    h: 0.28,
    fontSize: 9,
    color: LIGHT_MUTED,
    align: 'center',
    fontFace: FONT,
  });
}

const outPath = path.resolve('deliverables/WebPulse-SNH-WD-04-Deck.pptx');
await pptx.writeFile({ fileName: outPath });
fs.rmSync(SHOT_DIR, { recursive: true, force: true });
console.log(`Generated PPTX: ${outPath}`);
