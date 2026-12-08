export type ServerMediaTier = 'ultra' | 'high' | 'medium' | 'low' | 'placeholder';

interface MediaAssetSpec {
  id: string;
  title: string;
  subtitle: string;
  accentA: string;
  accentB: string;
}

const ASSETS: Record<string, MediaAssetSpec> = {
  'topology-heatmap': {
    id: 'topology-heatmap',
    title: 'Global Mesh Topology',
    subtitle: 'Predictive Routing & Latency Spectrum',
    accentA: '#3b82f6',
    accentB: '#06b6d4',
  },
  'spectrum-waterfall': {
    id: 'spectrum-waterfall',
    title: 'Packet Throughput Waterfall',
    subtitle: 'Adaptive Bitrate & Congestion Map',
    accentA: '#8b5cf6',
    accentB: '#06b6d4',
  },
  'edge-cluster-map': {
    id: 'edge-cluster-map',
    title: 'Edge Compute Offload Grid',
    subtitle: 'Worker Synchronization Nodes',
    accentA: '#06b6d4',
    accentB: '#10b981',
  },
};

const TIER_CONFIG: Record<
  ServerMediaTier,
  { width: number; height: number; detailCount: number; gridLines: number; label: string }
> = {
  ultra: { width: 1280, height: 720, detailCount: 1400, gridLines: 24, label: 'ULTRA 4K-DETAIL' },
  high: { width: 960, height: 540, detailCount: 520, gridLines: 16, label: 'HIGH HD' },
  medium: { width: 640, height: 360, detailCount: 150, gridLines: 10, label: 'MEDIUM SD' },
  low: { width: 320, height: 180, detailCount: 28, gridLines: 4, label: 'LOW-DATA' },
  placeholder: { width: 160, height: 90, detailCount: 4, gridLines: 0, label: 'PLACEHOLDER' },
};

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function generateAdaptiveMediaSvg(assetId: string, tier: ServerMediaTier): {
  svg: string;
  width: number;
  height: number;
  bytes: number;
} {
  const spec = ASSETS[assetId] ?? ASSETS['topology-heatmap'];
  const cfg = TIER_CONFIG[tier] ?? TIER_CONFIG.medium;
  const { width, height, detailCount, gridLines, label } = cfg;

  const gridPaths: string[] = [];
  if (gridLines > 0) {
    for (let i = 1; i < gridLines; i++) {
      const x = Math.round((width / gridLines) * i);
      const y = Math.round((height / gridLines) * i);
      gridPaths.push(
        `<line x1="${x}" y1="0" x2="${x}" y2="${height}" stroke="rgba(148,163,184,0.12)" stroke-width="1"/>`,
        `<line x1="0" y1="${y}" x2="${width}" y2="${y}" stroke="rgba(148,163,184,0.12)" stroke-width="1"/>`
      );
    }
  }

  // Generate real layered SVG geometry proportional to quality tier so byte size & visual fidelity scale authentically
  const nodes: string[] = [];
  for (let i = 0; i < detailCount; i++) {
    const angle = (i / Math.max(1, detailCount)) * Math.PI * 12;
    const normX = ((i * 73) % 100) / 100;
    const cx = Math.round(width * (0.08 + normX * 0.84));
    const cy = Math.round(height * (0.28 + 0.56 * (0.5 + 0.45 * Math.sin(angle + i * 0.17))));
    const r = tier === 'placeholder' ? 4 : Number((1.5 + (i % 5) * 0.8).toFixed(1));
    const color = i % 3 === 0 ? spec.accentA : i % 3 === 1 ? spec.accentB : '#8b5cf6';
    const opacity = tier === 'ultra' ? '0.68' : tier === 'high' ? '0.62' : '0.75';
    nodes.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}" fill-opacity="${opacity}"/>`);
    if (i > 0 && i % 4 === 0 && tier !== 'placeholder') {
      const prevX = Math.round(width * (0.08 + ((((i - 1) * 73) % 100) / 100) * 0.84));
      const prevY = Math.round(height * (0.28 + 0.56 * (0.5 + 0.45 * Math.sin(angle - 0.2 + (i - 1) * 0.17))));
      nodes.push(
        `<line x1="${prevX}" y1="${prevY}" x2="${cx}" y2="${cy}" stroke="${color}" stroke-opacity="0.24" stroke-width="${tier === 'ultra' ? 1.4 : 1}"/>`
      );
    }
  }

  const fontSizeTitle = Math.max(10, Math.round(width * 0.025));
  const fontSizeSub = Math.max(8, Math.round(width * 0.015));
  const badgeFont = Math.max(8, Math.round(width * 0.014));

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
  <defs>
    <linearGradient id="bg-${assetId}-${tier}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#070b18"/>
      <stop offset="55%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#13102b"/>
    </linearGradient>
    <radialGradient id="glow-${assetId}-${tier}" cx="70%" cy="35%" r="55%">
      <stop offset="0%" stop-color="${spec.accentA}" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="${spec.accentB}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#bg-${assetId}-${tier})"/>
  <rect width="${width}" height="${height}" fill="url(#glow-${assetId}-${tier})"/>
  ${gridPaths.join('\n  ')}
  ${nodes.join('\n  ')}
  <rect x="${Math.round(width * 0.03)}" y="${Math.round(height * 0.05)}" width="${Math.round(width * 0.94)}" height="${Math.round(height * 0.18)}" rx="8" fill="rgba(6,9,19,0.72)" stroke="rgba(148,163,184,0.22)"/>
  <text x="${Math.round(width * 0.05)}" y="${Math.round(height * 0.13)}" fill="#f8fafc" font-family="Inter, system-ui, sans-serif" font-size="${fontSizeTitle}" font-weight="700">${escapeXml(spec.title)}</text>
  <text x="${Math.round(width * 0.05)}" y="${Math.round(height * 0.19)}" fill="#94a3b8" font-family="Inter, system-ui, sans-serif" font-size="${fontSizeSub}">${escapeXml(spec.subtitle)} · ${width}x${height}</text>
  <text x="${Math.round(width * 0.94)}" y="${Math.round(height * 0.15)}" text-anchor="end" fill="${spec.accentB}" font-family="monospace" font-size="${badgeFont}" font-weight="700">${escapeXml(label)}</text>
</svg>`;

  return {
    svg,
    width,
    height,
    bytes: Buffer.byteLength(svg, 'utf8'),
  };
}
