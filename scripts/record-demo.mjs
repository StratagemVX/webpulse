import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const TMP_VIDEO_DIR = path.resolve('deliverables/video-tmp');
const FINAL_VIDEO_PATH = path.resolve('deliverables/webpulse-demo.webm');

fs.mkdirSync(TMP_VIDEO_DIR, { recursive: true });

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${url}/api/health`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error('Server did not become ready in time');
}

const serverProc = spawn('node', ['dist-server/index.js'], {
  stdio: 'inherit',
  env: { ...process.env, PORT: '4010' },
});

const BASE_URL = 'http://localhost:4010';

try {
  await waitForServer(BASE_URL);

  const browser = await chromium.launch({
    executablePath: EDGE_PATH,
    headless: true,
  });

  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    recordVideo: {
      dir: TMP_VIDEO_DIR,
      size: { width: 1280, height: 720 },
    },
  });

  const page = await context.newPage();
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(2500);

  // Start Guided Demo Mode (shows live on-screen captions across Scenarios A -> B -> C -> D)
  const demoBtn = page.getByRole('button', { name: /Demo Mode/i }).first();
  await demoBtn.click();
  await page.waitForTimeout(7000); // Scenario A -> B (15s warning)

  await page.waitForTimeout(6000); // Proactive queueing & Edge compute

  // Briefly show Adaptation & Priority view during Demo
  await page.getByRole('button', { name: /Adaptation & Priority/i }).click();
  await page.waitForTimeout(5500);

  // Switch back to Overview for Scenario C -> D
  await page.getByRole('button', { name: /Command Overview/i }).click();
  await page.waitForTimeout(6500);

  // Open Benchmark Report and run real Reactive vs. WebPulse benchmark
  await page.getByRole('button', { name: /Benchmark Report/i }).click();
  await page.waitForTimeout(1000);
  await page.getByRole('button', { name: /Run Reactive vs\. WebPulse Benchmark/i }).click();
  await page.waitForSelector('text=Failed Requests', { timeout: 25000 });
  await page.waitForTimeout(3500);

  // Show Architecture & Judging view
  await page.getByRole('button', { name: /Architecture & Judging/i }).click();
  await page.waitForTimeout(3000);

  const videoPath = await page.video()?.path();
  await context.close();
  await browser.close();

  if (videoPath && fs.existsSync(videoPath)) {
    fs.copyFileSync(videoPath, FINAL_VIDEO_PATH);
    fs.rmSync(TMP_VIDEO_DIR, { recursive: true, force: true });
    const sizeKb = Math.round(fs.statSync(FINAL_VIDEO_PATH).size / 1024);
    console.log(`Recorded captioned demo video: ${FINAL_VIDEO_PATH} (${sizeKb} KB)`);
  } else {
    throw new Error('Video file was not generated');
  }
} finally {
  serverProc.kill();
}
