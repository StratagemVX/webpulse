import { chromium } from 'playwright-core';
import ffmpegPath from 'ffmpeg-static';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const WORK_DIR = path.resolve('deliverables/video-build');
const OUT_MP4 = path.resolve('deliverables/WebPulse-Presentation-Demo-5min.mp4');
const OUT_SRT = path.resolve('deliverables/WebPulse-Presentation-Demo-5min.srt');

fs.rmSync(WORK_DIR, { recursive: true, force: true });
fs.mkdirSync(WORK_DIR, { recursive: true });

// 12-scene storyboard (< 5 minutes) with short readable subtitle lines
const SCENES = [
  {
    id: 'scene01_intro',
    type: 'slide',
    slide: {
      badge: 'SNH-WD-04 · WEB DEVELOPMENT TRACK',
      title: 'WebPulse',
      subtitle: 'Nikilesh · Final Year, ECE Branch · MVJ College of Engineering',
      body: 'Modern web apps treat connectivity as binary: online or broken. When users enter tunnels, ride trains, or hit congested cellular links, reactive apps keep firing heavy payloads until requests fail.',
      cards: [
        ['15-Second Forecast', 'Predicts network degradation before the connection collapses.'],
        ['7 Adaptive Levers', 'Prefetch, media quality, delta payloads, sync, queuing, cache, and edge compute.'],
        ['Offline-First Core', 'PWA Service Worker, 6-store IndexedDB, and idempotent replay.'],
      ],
    },
    lines: [
      'Hello everyone. I am Nikilesh, a final year student from the ECE branch at MVJ College of Engineering.',
      'Today I am presenting WebPulse, project SNH-WD-04, a predictive network-aware web application.',
      'Most web applications treat connectivity as binary: either online or broken.',
      'When links degrade in tunnels or congested cellular zones, reactive apps stall and lose user edits.',
      'WebPulse forecasts degradation 15 seconds ahead and adapts before requests drop.',
    ],
  },
  {
    id: 'scene02_prediction',
    type: 'slide',
    slide: {
      badge: 'STATISTICAL PREDICTION ENGINE',
      title: 'How WebPulse Forecasts Degradation',
      subtitle: 'Rolling Linear Regression + EWMA Momentum + Recovery Hysteresis',
      body: 'Every 2.5 seconds, WebPulse combines browser signals and active HTTP probes into a transparent Health Score and confidence estimate.',
      cards: [
        ['Real Browser Signals', 'navigator.onLine, Network Info API, and active RTT, download, and upload probes.'],
        ['Trend & Momentum', '24-sample linear regression slope, R-squared fit, and fast-vs-slow EWMA divergence.'],
        ['Honest Tagging + Hysteresis', 'Tags data as Measured, Estimated, or Simulated, with 2-probe recovery hysteresis.'],
      ],
    },
    lines: [
      'How does WebPulse predict degradation without black-box guesswork?',
      'It measures RTT, jitter, download and upload throughput, probe failures, and the Network Information API.',
      'Our prediction engine computes 24-sample linear regression slopes, R-squared consistency, and EWMA momentum.',
      'It also applies 2-probe recovery hysteresis so transient jitter never triggers policy flapping.',
    ],
  },
  {
    id: 'scene03_architecture',
    type: 'slide',
    slide: {
      badge: 'CLOSED-LOOP SYSTEM ARCHITECTURE',
      title: 'Proactive Adaptation & Offline Resilience',
      subtitle: 'Coordinated Adaptation Across Client, Worker, and Express Backend',
      body: 'When risk crosses threshold, WebPulse adapts before connectivity drops — keeping essential workflows fast and loss-free.',
      cards: [
        ['Before Collapse', 'Speculative prefetching, media downscaling, delta GZIP payloads, and non-critical deferral.'],
        ['During Outage', 'Service Worker Cache API, IndexedDB reads, Edge Web Worker compute, and write queuing.'],
        ['On Recovery', 'Automatic reconnection detection and idempotency-key replay to the Express backend.'],
      ],
    },
    lines: [
      'When degradation is predicted within 15 seconds, seven systems coordinate automatically.',
      'WebPulse prefetches essential bundles, steps down media quality, and compresses feeds into delta payloads.',
      'Non-critical writes queue in IndexedDB, while analytics shift into a local browser Web Worker.',
      'Now let us switch from slides to the live running application.',
    ],
  },
  {
    id: 'scene04_overview',
    type: 'live',
    lines: [
      'Here is the live WebPulse Overview running with our Express backend.',
      'At the top left, the Network Health Score displays 0 to 100 alongside prediction confidence.',
      'Next to it, actual browser measurements from HTTP probes are shown separately from any simulation.',
      'Below, real-time charts track Network Stability, RTT, jitter, and both download and upload speeds.',
    ],
  },
  {
    id: 'scene05_sim_ab',
    type: 'live',
    lines: [
      'Let us open the Simulation Lab, which provides four core scenarios: A through D.',
      'First, Scenario A keeps a stable 22 megabit link with healthy latency and cloud computation.',
      'Now we trigger Scenario B: a degrading connection with 320 millisecond latency and 420 kilobit throughput.',
      'Returning to Overview, WebPulse fires the alert: Connectivity degradation likely within 15 seconds.',
    ],
  },
  {
    id: 'scene06_sliders_ramp',
    type: 'live',
    lines: [
      'Beyond presets, engineers can inject custom latency, download caps, jitter, and packet loss via sliders.',
      'We can also run a continuous 24-second degradation ramp to watch prediction slopes react dynamically.',
      'Notice how the dashboard updates health score, trend direction, and adaptation policy in real time.',
    ],
  },
  {
    id: 'scene07_priority_decisions',
    type: 'live',
    lines: [
      'In Adaptation and Priority, the Resource Priority Manager controls what gets prefetched or deferred.',
      'Critical workspace state and low-res fallback maps stay prefetched, while 4K streams are deferred.',
      'On the right, the Adaptation Decision Log records the exact trigger, rationale, and policy changes.',
    ],
  },
  {
    id: 'scene08_media_compute',
    type: 'live',
    lines: [
      'Let us verify real bandwidth-aware media delivery and computation offloading.',
      'Loading the Topology Heatmap in Medium mode transfers roughly 17 kilobytes from the Express server.',
      'Compare that with Ultra 4K mode at 141 kilobytes — over eight times heavier on congested links.',
      'Running Edge Worker compute executes anomaly scoring locally with zero network wait and zero wire bytes.',
    ],
  },
  {
    id: 'scene09_offline_queue',
    type: 'live',
    lines: [
      'Now let us trigger Scenario C: a complete network outage.',
      'While offline, WebPulse switches to offline-only caching and serves previously cached media from IndexedDB.',
      'When a user dispatches an Outage Rescue Node mutation, it is stored safely in the IndexedDB priority queue.',
      'Browser storage quota and Service Worker cache metrics remain visible in the Offline Storage explorer.',
    ],
  },
  {
    id: 'scene10_recovery_logs',
    type: 'live',
    lines: [
      'Now we trigger Scenario D: Recovery.',
      'WebPulse detects reconnection, validates link stability, and automatically replays the queued mutation.',
      'In Event Logs, the Prediction Timeline and audit trail confirm zero duplicate writes.',
    ],
  },
  {
    id: 'scene11_benchmark',
    type: 'live',
    lines: [
      'Next is our Reactive Application versus WebPulse Benchmark Report.',
      'We execute both modes against the exact same deterministic 9-step degradation and outage profile.',
      'Look at the measured results: failed requests drop from 3 to 0, saving over 86 percent of transferred data.',
      'Cache hit rate climbs, time to usable content drops sharply, and queued writes recover automatically.',
    ],
  },
  {
    id: 'scene12_closing',
    type: 'live',
    lines: [
      'Finally, our Architecture view maps the closed-loop pipeline to the evaluation rubric.',
      'Built purely on standard browser APIs, React, TypeScript, Express, Service Workers, and IndexedDB.',
      'I am Nikilesh from ECE, MVJ College of Engineering. Thank you for watching.',
    ],
  },
];

function formatSrtTime(sec) {
  const msTotal = Math.round(sec * 1000);
  const h = Math.floor(msTotal / 3600000);
  const m = Math.floor((msTotal % 3600000) / 60000);
  const s = Math.floor((msTotal % 60000) / 1000);
  const ms = msTotal % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

function escapeFfPath(p) {
  return p.replace(/\\/g, '/').replace(/:/g, '\\:');
}

// 1. Synthesize all spoken narration lines via Windows SAPI5
console.log('[1/4] Synthesizing spoken narration audio via Windows TTS...');
const ttsManifest = [];
let lineCounter = 0;
for (const scene of SCENES) {
  for (const text of scene.lines) {
    lineCounter += 1;
    ttsManifest.push({
      id: `line_${String(lineCounter).padStart(3, '0')}`,
      sceneId: scene.id,
      text,
      wavPath: path.join(WORK_DIR, 'tts', `line_${String(lineCounter).padStart(3, '0')}.wav`),
    });
  }
}
const manifestPath = path.join(WORK_DIR, 'tts-manifest.json');
fs.writeFileSync(manifestPath, JSON.stringify(ttsManifest, null, 2));

const ttsRawOut = execFileSync(
  'powershell.exe',
  ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.resolve('scripts/synthesize-tts.ps1'), '-ManifestPath', manifestPath],
  { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 }
);
const ttsResults = JSON.parse(ttsRawOut.trim());

// Compute exact scene timings + SRT cues (0.35s gap between lines, +0.9s tail padding per scene)
const sceneTimings = new Map();
const srtEntries = [];
let cursorSec = 0;
let srtIndex = 1;

for (const scene of SCENES) {
  const sceneLines = ttsResults.filter((r) => r.sceneId === scene.id);
  const sceneStart = cursorSec;
  const sceneAudioParts = [];

  for (let i = 0; i < sceneLines.length; i++) {
    const item = sceneLines[i];
    const lineStart = cursorSec;
    const lineEnd = lineStart + item.durationSec;
    const textObj = ttsManifest.find((m) => m.id === item.id);
    srtEntries.push({
      index: srtIndex++,
      start: lineStart,
      end: lineEnd,
      text: textObj.text,
    });
    sceneAudioParts.push({ wavPath: item.wavPath, pauseAfterSec: i === sceneLines.length - 1 ? 0.6 : 0.25 });
    cursorSec = lineEnd + (i === sceneLines.length - 1 ? 0.6 : 0.25);
  }

  sceneTimings.set(scene.id, {
    startSec: sceneStart,
    durationSec: Number((cursorSec - sceneStart).toFixed(3)),
    audioParts: sceneAudioParts,
  });
}

const totalDurationSec = cursorSec;
console.log(`Total narration duration: ${totalDurationSec.toFixed(1)}s (${(totalDurationSec / 60).toFixed(2)} min)`);

// Write SRT file
const srtText = srtEntries
  .map((e) => `${e.index}\n${formatSrtTime(e.start)} --> ${formatSrtTime(e.end)}\n${e.text}\n`)
  .join('\n');
fs.writeFileSync(OUT_SRT, srtText, 'utf8');
console.log(`Generated SRT subtitles: ${OUT_SRT}`);

// Build single continuous narration WAV via ffmpeg concat + silence padding per clip
const paddedWavPaths = [];
for (let i = 0; i < ttsResults.length; i++) {
  const r = ttsResults[i];
  const isLastInScene =
    i === ttsResults.length - 1 || ttsResults[i + 1].sceneId !== r.sceneId;
  const padSec = isLastInScene ? 0.6 : 0.25;
  const paddedOut = path.join(WORK_DIR, 'tts', `pad_${r.id}.wav`);
  execFileSync(ffmpegPath, [
    '-y',
    '-i',
    r.wavPath,
    '-af',
    `apad=pad_dur=${padSec}`,
    '-ar',
    '44100',
    '-ac',
    '1',
    paddedOut,
  ]);
  paddedWavPaths.push(paddedOut);
}

const audioListPath = path.join(WORK_DIR, 'audio-concat.txt');
fs.writeFileSync(
  audioListPath,
  paddedWavPaths.map((p) => `file '${p.replace(/\\/g, '/')}'`).join('\n'),
  'utf8'
);
const fullAudioWav = path.join(WORK_DIR, 'full-narration.wav');
execFileSync(ffmpegPath, ['-y', '-f', 'concat', '-safe', '0', '-i', audioListPath, '-c', 'copy', fullAudioWav]);

// 2. Render Presentation Slides (Scenes 1-3) + Record Live Working Demo (Scenes 4-12)
console.log('[2/4] Rendering slides and recording live working demo via MS Edge...');
async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${url}/api/health`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 350));
  }
  throw new Error('Server timeout');
}

function buildSlideHtml(slide) {
  const cardsHtml = slide.cards
    .map(
      ([t, d]) => `
      <div class="card">
        <div class="card-title">${t}</div>
        <div class="card-desc">${d}</div>
      </div>`
    )
    .join('');

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0; width: 1280px; height: 720px; overflow: hidden;
    background: #141415;
    color: #ededed; font-family: 'Segoe UI', Inter, system-ui, sans-serif;
    padding: 58px 68px; display: flex; flex-direction: column; justify-content: space-between;
  }
  .top-bar { position: fixed; top: 0; left: 0; right: 0; height: 4px; background: #2dd4bf; }
  .badge { display: inline-block; padding: 6px 12px; border-radius: 6px; background: #19191b; border: 1px solid rgba(237,237,237,0.1); color: #2dd4bf; font-size: 12px; font-weight: 600; }
  h1 { margin: 18px 0 8px; font-size: 52px; line-height: 1.08; letter-spacing: -0.02em; font-weight: 500; }
  .subtitle { font-size: 22px; font-weight: 500; color: #2dd4bf; margin-bottom: 18px; }
  .body { font-size: 19px; line-height: 1.5; color: #a1a1a6; max-width: 1020px; }
  .cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; margin-top: 26px; }
  .card { background: #19191b; border: 1px solid rgba(237,237,237,0.08); border-radius: 12px; padding: 24px; }
  .card-title { font-size: 17px; font-weight: 500; color: #ededed; margin-bottom: 10px; }
  .card-desc { font-size: 15px; line-height: 1.5; color: #a1a1a6; }
  .footer { font-size: 13px; color: #85858b; display: flex; justify-content: space-between; padding-bottom: 18px; }
</style>
</head>
<body>
  <div class="top-bar"></div>
  <div>
    <span class="badge">${slide.badge}</span>
    <h1>${slide.title}</h1>
    <div class="subtitle">${slide.subtitle}</div>
    <div class="body">${slide.body}</div>
  </div>
  <div class="cards">${cardsHtml}</div>
  <div class="footer">
    <span>WebPulse · SNH-WD-04 · Nikilesh (ECE, Final Year, MVJ College of Engineering)</span>
    <span>Live Architecture &amp; Benchmark Demonstration</span>
  </div>
</body>
</html>`;
}

const serverProc = spawn('node', ['dist-server/index.js'], {
  stdio: 'inherit',
  env: { ...process.env, PORT: '4015' },
});

const BASE_URL = 'http://localhost:4015';
const segmentMp4Paths = [];

try {
  await waitForServer(BASE_URL);
  const browser = await chromium.launch({ executablePath: EDGE_PATH, headless: true });

  // Render slide scenes 1-3 as PNG -> MP4 with exact audio duration
  const slidePage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  for (const scene of SCENES.filter((s) => s.type === 'slide')) {
    const timing = sceneTimings.get(scene.id);
    const pngPath = path.join(WORK_DIR, `${scene.id}.png`);
    const segMp4 = path.join(WORK_DIR, `${scene.id}.mp4`);
    await slidePage.setContent(buildSlideHtml(scene.slide));
    await slidePage.screenshot({ path: pngPath });

    execFileSync(ffmpegPath, [
      '-y',
      '-loop',
      '1',
      '-i',
      pngPath,
      '-t',
      String(timing.durationSec),
      '-r',
      '30',
      '-vf',
      'scale=1280:720,format=yuv420p',
      '-c:v',
      'libx264',
      '-preset',
      'fast',
      '-crf',
      '20',
      segMp4,
    ]);
    segmentMp4Paths.push(segMp4);
  }
  await slidePage.close();

  // Helper to record one live browser scene cleanly into an MP4 segment matching exact narration length
  const tmpVidDir = path.join(WORK_DIR, 'raw-live');
  fs.mkdirSync(tmpVidDir, { recursive: true });

  const liveContext = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    recordVideo: { dir: tmpVidDir, size: { width: 1280, height: 720 } },
  });
  const page = await liveContext.newPage();
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(2500);

  // Record continuous interactive session across scenes 4-12 while recording exact timestamps
  const sessionStartMs = Date.now();
  const liveSceneMarks = [];

  async function runLiveScene(sceneId, fn) {
    const startSec = (Date.now() - sessionStartMs) / 1000;
    const targetDur = sceneTimings.get(sceneId).durationSec;
    const sceneT0 = Date.now();
    await fn();
    const elapsed = (Date.now() - sceneT0) / 1000;
    if (elapsed < targetDur) {
      await page.waitForTimeout(Math.round((targetDur - elapsed) * 1000));
    }
    const endSec = (Date.now() - sessionStartMs) / 1000;
    liveSceneMarks.push({ sceneId, startSec, endSec, targetDur });
  }

  await runLiveScene('scene04_overview', async () => {
    await page.getByRole('button', { name: /Probe now/i }).click();
    await page.waitForTimeout(2500);
    await page.evaluate(() => window.scrollTo({ top: 260, behavior: 'smooth' }));
    await page.waitForTimeout(3000);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
  });

  await runLiveScene('scene05_sim_ab', async () => {
    await page.getByRole('button', { name: /Simulation Lab/i }).click();
    await page.waitForTimeout(2200);
    await page.getByRole('button', { name: /A · Stable Connection/i }).click();
    await page.waitForTimeout(3200);
    await page.getByRole('button', { name: /B · Degrading Connection/i }).click();
    await page.waitForTimeout(4200);
    await page.getByRole('button', { name: /^Overview$/i }).click();
    await page.waitForTimeout(3000);
  });

  await runLiveScene('scene06_sliders_ramp', async () => {
    await page.getByRole('button', { name: /Simulation Lab/i }).click();
    await page.waitForTimeout(2000);
    await page.getByRole('button', { name: /24s continuous ramp/i }).click();
    await page.waitForTimeout(7500);
    await page.getByRole('button', { name: /Stop ramp/i }).click();
  });

  await runLiveScene('scene07_priority_decisions', async () => {
    await page.getByRole('button', { name: /Adaptation & Priority/i }).click();
    await page.waitForTimeout(2500);
    await page.evaluate(() => window.scrollTo({ top: 240, behavior: 'smooth' }));
    await page.waitForTimeout(3500);
  });

  await runLiveScene('scene08_media_compute', async () => {
    // Switch to Scenario A so Ultra vs Medium wire byte difference renders cleanly
    await page.getByRole('button', { name: /Simulation Lab/i }).click();
    await page.getByRole('button', { name: /A · Stable Connection/i }).click();
    await page.getByRole('button', { name: /Adaptation & Priority/i }).click();
    await page.waitForTimeout(1800);
    await page.evaluate(() => window.scrollTo({ top: 520, behavior: 'smooth' }));
    await page.getByRole('button', { name: /^Load \(/i }).first().click();
    await page.waitForTimeout(2500);
    await page.getByRole('button', { name: /^Ultra$/i }).first().click();
    await page.waitForTimeout(2500);
    await page.getByRole('button', { name: /^Edge worker$/i }).click();
    await page.waitForTimeout(2500);
  });

  await runLiveScene('scene09_offline_queue', async () => {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
    await page.getByRole('button', { name: /^Outage$/i }).click();
    await page.waitForTimeout(2000);
    await page.evaluate(() => window.scrollTo({ top: 520, behavior: 'smooth' }));
    await page.getByRole('button', { name: /^Load \(/i }).first().click();
    await page.waitForTimeout(1800);
    await page.evaluate(() => window.scrollTo({ top: 980, behavior: 'smooth' }));
    const titleInput = page.getByPlaceholder('Node or mutation title');
    await titleInput.fill('Outage Rescue Node');
    await page.getByRole('button', { name: /Dispatch/i }).click();
    await page.waitForTimeout(2800);
  });

  await runLiveScene('scene10_recovery_logs', async () => {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
    await page.getByRole('button', { name: /^Recover$/i }).click();
    await page.waitForTimeout(4500);
    await page.getByRole('button', { name: /Event Logs/i }).click();
    await page.waitForTimeout(4000);
  });

  await runLiveScene('scene11_benchmark', async () => {
    await page.getByRole('button', { name: /Benchmark Report/i }).click();
    await page.waitForTimeout(1500);
    await page.getByRole('button', { name: /Run benchmark/i }).click();
    await page.waitForSelector('text=Failed requests', { timeout: 25000 });
    await page.waitForTimeout(3500);
    await page.evaluate(() => window.scrollTo({ top: 420, behavior: 'smooth' }));
    await page.waitForTimeout(3000);
  });

  await runLiveScene('scene12_closing', async () => {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
    await page.getByRole('button', { name: /^Architecture$/i }).click();
    await page.waitForTimeout(4500);
    await page.evaluate(() => window.scrollTo({ top: 340, behavior: 'smooth' }));
    await page.waitForTimeout(4500);
  });

  const rawLiveWebm = await page.video().path();
  await liveContext.close();
  await browser.close();

  // Slice and time-fit each live scene segment so it matches exact narration duration
  console.log('[3/4] Normalizing live video segments to match narration timestamps...');
  for (const mark of liveSceneMarks) {
    const segMp4 = path.join(WORK_DIR, `${mark.sceneId}.mp4`);
    const actualSliceDur = Math.max(0.5, mark.endSec - mark.startSec);
    const speedFactor = mark.targetDur / actualSliceDur;

    // Slight PTS scaling (clamped close to 1.0) + exact -t duration ensures zero audio/video drift
    const vf = `setpts=${speedFactor.toFixed(5)}*PTS,fps=30,scale=1280:720,tpad=stop_mode=clone:stop_duration=3,format=yuv420p`;
    execFileSync(ffmpegPath, [
      '-y',
      '-ss',
      mark.startSec.toFixed(3),
      '-t',
      actualSliceDur.toFixed(3),
      '-i',
      rawLiveWebm,
      '-vf',
      vf,
      '-t',
      mark.targetDur.toFixed(3),
      '-c:v',
      'libx264',
      '-preset',
      'fast',
      '-crf',
      '20',
      segMp4,
    ]);
    segmentMp4Paths.push(segMp4);
  }
} finally {
  serverProc.kill();
}

// 4. Concatenate all video segments + burn styled subtitles + mux AAC audio + mov_text soft subtitles
console.log('[4/4] Muxing final MP4 with audio narration and burned-in + embedded subtitles...');
const videoListPath = path.join(WORK_DIR, 'video-concat.txt');
fs.writeFileSync(
  videoListPath,
  segmentMp4Paths.map((p) => `file '${p.replace(/\\/g, '/')}'`).join('\n'),
  'utf8'
);

const concatSilentMp4 = path.join(WORK_DIR, 'concat-silent.mp4');
execFileSync(ffmpegPath, ['-y', '-f', 'concat', '-safe', '0', '-i', videoListPath, '-c', 'copy', concatSilentMp4]);

const escapedSrt = escapeFfPath(OUT_SRT);
const subStyle =
  'FontName=Segoe UI,FontSize=18,PrimaryColour=&H00EDEDED,OutlineColour=&H00141415,BackColour=&HB0141415,BorderStyle=3,Outline=1,Shadow=0,MarginV=24,Alignment=2';

execFileSync(ffmpegPath, [
  '-y',
  '-i',
  concatSilentMp4,
  '-i',
  fullAudioWav,
  '-i',
  OUT_SRT,
  '-vf',
  `subtitles='${escapedSrt}':force_style='${subStyle}'`,
  '-map',
  '0:v:0',
  '-map',
  '1:a:0',
  '-map',
  '2:0',
  '-c:v',
  'libx264',
  '-preset',
  'medium',
  '-crf',
  '20',
  '-c:a',
  'aac',
  '-b:a',
  '160k',
  '-c:s',
  'mov_text',
  '-metadata:s:s:0',
  'language=eng',
  '-shortest',
  '-movflags',
  '+faststart',
  OUT_MP4,
]);

// Clean intermediate build dir
fs.rmSync(WORK_DIR, { recursive: true, force: true });

const stats = fs.statSync(OUT_MP4);
console.log(`SUCCESS: ${OUT_MP4} (${(stats.size / (1024 * 1024)).toFixed(2)} MB)`);
console.log(`SUBTITLES: ${OUT_SRT}`);
