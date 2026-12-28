// BowlingLab V26 — Procedural High-Resolution PBR Texture Generator (100% Local, Zero Remote URLs)
// Generates albedo, bump, and roughness CanvasTextures for:
//   - Natural multi-scale mowed outfield grass (NO flat chessboard!)
//   - Rolled clay cricket pitch reacting authentically to all 6 Pitch Conditions
//   - Natural wood grain for stumps & bails
//   - Stitched red leather cricket ball surface
//   - Stadium LED scoreboard dynamic canvas

import * as THREE from 'three';
import type { PitchConditionId } from '../types/domain';
import { PITCH_CONDITIONS } from '../physics/effectiveParams';

function seededRand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createOutfieldPBR(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 1024;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = 512;
  b.height = 512;
  const bCtx = b.getContext('2d')!;

  const r = document.createElement('canvas');
  r.width = 512;
  r.height = 512;
  const rCtx = r.getContext('2d')!;

  // Rich natural turf base
  ctx.fillStyle = '#2e6a2e';
  ctx.fillRect(0, 0, size, size);

  // Subtle concentric + alternating directional mower bands (restrained contrast — never chessboard!)
  const numStripes = 20;
  const sw = size / numStripes;
  for (let i = 0; i < numStripes; i++) {
    const shade = i % 2 === 0 ? 'rgba(84,158,64,0.22)' : 'rgba(22,62,24,0.18)';
    ctx.fillStyle = shade;
    ctx.fillRect(i * sw, 0, sw, size);
  }

  // Organic large-scale soil/sun patches
  const rnd = seededRand(202620);
  for (let i = 0; i < 120; i++) {
    const px = rnd() * size;
    const py = rnd() * size;
    const rad = 28 + rnd() * 90;
    const grad = ctx.createRadialGradient(px, py, 2, px, py, rad);
    const col = rnd() > 0.45 ? 'rgba(116,158,66,0.09)' : 'rgba(30,68,28,0.11)';
    grad.addColorStop(0, col);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Thousands of fine blade-level strokes
  for (let i = 0; i < 24000; i++) {
    const px = rnd() * size;
    const py = rnd() * size;
    const len = 1.5 + rnd() * 4.5;
    const v = rnd();
    ctx.fillStyle =
      v > 0.65
        ? 'rgba(128,176,82,0.24)'
        : v > 0.3
          ? 'rgba(42,96,38,0.24)'
          : 'rgba(22,52,20,0.22)';
    ctx.fillRect(px, py, 1.3, len);
  }

  // Bump & Roughness noise
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 512, 512);
  rCtx.fillStyle = '#d4d4d4';
  rCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 14000; i++) {
    const x = rnd() * 512;
    const y = rnd() * 512;
    const g = Math.floor(80 + rnd() * 110);
    bCtx.fillStyle = `rgb(${g},${g},${g})`;
    bCtx.fillRect(x, y, 2, 2);
    const rg = Math.floor(190 + rnd() * 60);
    rCtx.fillStyle = `rgb(${rg},${rg},${rg})`;
    rCtx.fillRect(x, y, 3, 3);
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 3);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(5, 5);

  const roughnessMap = new THREE.CanvasTexture(r);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(4, 4);

  return { map, bumpMap, roughnessMap };
}

export function createPitchStripPBR(condition: PitchConditionId): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const spec = PITCH_CONDITIONS[condition];
  const W = 1536;
  const H = 384;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = 768;
  b.height = 192;
  const bCtx = b.getContext('2d')!;

  // Rolled clay base
  ctx.fillStyle = spec.baseColorHex;
  ctx.fillRect(0, 0, W, H);

  // Subtle green live-grass sheen on top/bottom edges blending into outfield
  const edgeGradT = ctx.createLinearGradient(0, 0, 0, 48);
  edgeGradT.addColorStop(0, 'rgba(64,112,48,0.55)');
  edgeGradT.addColorStop(1, 'rgba(64,112,48,0)');
  ctx.fillStyle = edgeGradT;
  ctx.fillRect(0, 0, W, 48);
  const edgeGradB = ctx.createLinearGradient(0, H, 0, H - 48);
  edgeGradB.addColorStop(0, 'rgba(64,112,48,0.55)');
  edgeGradB.addColorStop(1, 'rgba(64,112,48,0)');
  ctx.fillStyle = edgeGradB;
  ctx.fillRect(0, H - 48, W, 48);

  const rnd = seededRand(8800 + condition.charCodeAt(0) * 97);

  // Live grass remnants for balanced / green / damp pitches
  const grassCount = Math.round(spec.grassTintOpacity * 7000);
  for (let i = 0; i < grassCount; i++) {
    ctx.fillStyle = `rgba(88,128,56,${0.12 + rnd() * 0.22})`;
    ctx.fillRect(rnd() * W, rnd() * H, 2 + rnd() * 9, 1.4);
  }

  // Fine mineral soil grain
  for (let i = 0; i < 16000; i++) {
    const px = rnd() * W;
    const py = rnd() * H;
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,244,218,0.13)' : 'rgba(92,70,44,0.14)';
    ctx.fillRect(px, py, 1.8, 1.8);
  }

  // Worn good-length patches & bowler footmarks near creases
  const drawWear = (cx: number, cy: number, rx: number, ry: number, alpha: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, 4, 0, 0, rx);
    g.addColorStop(0, `rgba(104,80,52,${alpha})`);
    g.addColorStop(1, 'rgba(104,80,52,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  drawWear(W * 0.14, H * 0.58, 95, 36, 0.28);
  drawWear(W * 0.86, H * 0.42, 95, 36, 0.28);
  drawWear(W * 0.72, H * 0.50, 140, 52, 0.25 + spec.crackOpacity * 0.22);
  drawWear(W * 0.28, H * 0.50, 110, 46, 0.18);

  // Fine dry clay cracks
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 768, 192);
  const crackCount = Math.round(spec.crackOpacity * 90);
  ctx.strokeStyle = `rgba(74,56,36,${Math.min(0.6, spec.crackOpacity + 0.1)})`;
  ctx.lineWidth = 1.2;
  bCtx.strokeStyle = '#383838';
  bCtx.lineWidth = 1.1;
  for (let i = 0; i < crackCount; i++) {
    let x = rnd() * W;
    let y = 30 + rnd() * (H - 60);
    ctx.beginPath();
    bCtx.beginPath();
    ctx.moveTo(x, y);
    bCtx.moveTo(x * 0.5, y * 0.5);
    const segs = 3 + Math.floor(rnd() * 5);
    for (let s = 0; s < segs; s++) {
      x += (rnd() - 0.5) * 44;
      y += (rnd() - 0.5) * 26;
      ctx.lineTo(x, y);
      bCtx.lineTo(x * 0.5, y * 0.5);
    }
    ctx.stroke();
    bCtx.stroke();
  }

  for (let i = 0; i < 6500; i++) {
    const g = Math.floor(96 + rnd() * 68);
    bCtx.fillStyle = `rgb(${g},${g},${g})`;
    bCtx.fillRect(rnd() * 768, rnd() * 192, 2, 2);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(b);
  const rCanvas = document.createElement('canvas');
  rCanvas.width = 64;
  rCanvas.height = 64;
  const rCtx = rCanvas.getContext('2d')!;
  const rv = Math.round(spec.roughness * 255);
  rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
  rCtx.fillRect(0, 0, 64, 64);
  const roughnessMap = new THREE.CanvasTexture(rCanvas);

  return { map, bumpMap, roughnessMap };
}

export function createStumpWoodTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#e1bd82';
  ctx.fillRect(0, 0, 256, 256);
  const rnd = seededRand(5050);
  for (let i = 0; i < 240; i++) {
    const x = rnd() * 256;
    ctx.strokeStyle = rnd() > 0.5 ? 'rgba(168,120,62,0.22)' : 'rgba(248,228,186,0.22)';
    ctx.lineWidth = 0.8 + rnd() * 2.2;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + (rnd() - 0.5) * 14, 85, x + (rnd() - 0.5) * 14, 170, x + (rnd() - 0.5) * 6, 256);
    ctx.stroke();
  }
  // Subtle BowlingLab painted mid-band markings
  ctx.fillStyle = 'rgba(15,23,42,0.8)';
  ctx.fillRect(0, 96, 256, 18);
  ctx.fillStyle = '#c5f82a';
  ctx.fillRect(0, 114, 256, 5);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCricketBallPBR(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#6a0c12');
  grad.addColorStop(0.5, '#8f131b');
  grad.addColorStop(1, '#5d0a10');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  const b = document.createElement('canvas');
  b.width = 512;
  b.height = 256;
  const bCtx = b.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 512, 256);

  const rnd = seededRand(9901);
  // Leather pebble grain
  for (let i = 0; i < 6000; i++) {
    const x = rnd() * 512;
    const y = rnd() * 256;
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,95,95,0.08)' : 'rgba(30,0,0,0.12)';
    ctx.fillRect(x, y, 2, 2);
    const gv = Math.floor(90 + rnd() * 80);
    bCtx.fillStyle = `rgb(${gv},${gv},${gv})`;
    bCtx.fillRect(x, y, 2, 2);
  }
  // Subtle cream stitched seam rows along equator
  ctx.fillStyle = '#f5f0e2';
  for (let x = 0; x < 512; x += 9) {
    ctx.fillRect(x, 121, 5, 2.5);
    ctx.fillRect(x + 2, 132, 5, 2.5);
    bCtx.fillStyle = '#e8e8e8';
    bCtx.fillRect(x, 121, 5, 2.5);
    bCtx.fillRect(x + 2, 132, 5, 2.5);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(b);
  return { map, bumpMap };
}

export function createLedBoardTexture(label: string, accentHex = '#c5f82a'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 384;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#090e14';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, c.width, 14);
  ctx.fillRect(0, c.height - 14, c.width, 14);
  // Each instanced board has its own full UV range. Fit one sign per board.
  const [title, ...rest] = label.split('·').map(part => part.trim()).filter(Boolean);
  const detail = rest.join('  ·  ');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  fitCanvasText(ctx, title, c.width - 80, 174, 32, '800', 'Saira, sans-serif');
  ctx.fillText(title, c.width / 2, detail ? 134 : c.height / 2);
  if (detail) {
    ctx.fillStyle = '#f5f7fa';
    fitCanvasText(ctx, detail, c.width - 80, 100, 24, '650', 'Inter, sans-serif');
    ctx.fillText(detail, c.width / 2, 289);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createScoreboardTexture(data: {
  configKey: string;
  deliveryNum: number;
  speedKmh: string;
  angleDeg: string;
  spinRpm: string;
  bounceM: string;
  outcome: string;
  presetLabel: string;
  overBalls?: string[];
}): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 1024;
  const ctx = c.getContext('2d')!;
  ctx.scale(2, 2);
  updateScoreboardCanvas(ctx, data);
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function fitCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxW: number,
  startSize: number,
  minSize: number,
  weight: string,
  family: string
): number {
  let sz = startSize;
  while (sz > minSize) {
    ctx.font = `${weight} ${sz}px ${family}`;
    if (ctx.measureText(text).width <= maxW) break;
    sz -= 2;
  }
  ctx.font = `${weight} ${sz}px ${family}`;
  return sz;
}

export function updateScoreboardCanvas(
  ctx: CanvasRenderingContext2D,
  data: {
    configKey: string;
    deliveryNum: number;
    speedKmh: string;
    angleDeg: string;
    spinRpm: string;
    bounceM: string;
    outcome: string;
    presetLabel: string;
    overBalls?: string[];
  }
) {
  ctx.fillStyle = '#070b10';
  ctx.fillRect(0, 0, 1024, 512);

  // Clean LED bezel border
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 5;
  ctx.strokeRect(10, 10, 1004, 492);

  // Header strip
  ctx.fillStyle = '#101822';
  ctx.fillRect(14, 14, 996, 74);
  ctx.fillStyle = '#c5f82a';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  fitCanvasText(ctx, 'BOWLINGLAB V26  ·  STADIUM TELEMETRY', 600, 31, 18, '800', 'Saira, sans-serif');
  ctx.fillText('BOWLINGLAB V26  ·  STADIUM TELEMETRY', 34, 51);
  ctx.fillStyle = '#54c8ff';
  ctx.textAlign = 'right';
  const hdrRight = `CONFIG ${data.configKey}  |  BALL #${data.deliveryNum}`;
  fitCanvasText(ctx, hdrRight, 340, 26, 16, '700', '"JetBrains Mono", monospace');
  ctx.fillText(hdrRight, 988, 51);

  // Speed Hero (left column strictly clamped inside x=40..490!)
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#a7b2bf';
  ctx.font = '700 20px Inter, sans-serif';
  ctx.fillText('RELEASE SPEED', 44, 140);
  ctx.fillStyle = '#c5f82a';
  const spdText = data.speedKmh.replace(/\s*km\/h/i, '');
  fitCanvasText(ctx, spdText, 430, 108, 46, '760', 'Saira, sans-serif');
  ctx.fillText(spdText, 42, 246);
  ctx.fillStyle = '#96a6b8';
  ctx.font = '700 26px Inter, sans-serif';
  ctx.fillText(data.speedKmh.toLowerCase().includes('tgt') ? 'TARGET (km/h)' : 'KM/H  ACTUAL', 44, 286);

  // Right metrics grid with strict measureText clamping
  const drawCell = (x: number, y: number, label: string, val: string, color = '#f4f7fa') => {
    ctx.fillStyle = '#121a24';
    ctx.fillRect(x, y, 232, 108);
    ctx.strokeStyle = '#29333e';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, 232, 108);
    ctx.fillStyle = '#a7b2bf';
    ctx.font = '700 17px Inter, sans-serif';
    ctx.fillText(label, x + 16, y + 32);
    ctx.fillStyle = color;
    fitCanvasText(ctx, val, 200, 34, 18, '700', '"JetBrains Mono", monospace');
    ctx.fillText(val, x + 16, y + 82);
  };

  drawCell(512, 118, 'ELEVATION', data.angleDeg, '#54c8ff');
  drawCell(756, 118, 'BOUNCE DIST', data.bounceM, '#f4f7fa');
  drawCell(512, 242, 'SPIN RATE', data.spinRpm, '#54c8ff');
  drawCell(756, 242, 'OUTCOME', data.outcome, data.outcome.includes('HIT') ? '#36d399' : '#ffb84d');

  // Bottom delivery & over bar
  ctx.fillStyle = '#0f1620';
  ctx.fillRect(42, 378, 944, 92);
  ctx.strokeStyle = '#232f3c';
  ctx.lineWidth = 2;
  ctx.strokeRect(42, 378, 944, 92);
  ctx.fillStyle = '#e2e8f0';
  const presetLine = `DELIVERY: ${data.presetLabel}`;
  fitCanvasText(ctx, presetLine, 900, 22, 15, '700', 'Inter, sans-serif');
  ctx.fillText(presetLine, 64, 418);
  const subLine = data.overBalls && data.overBalls.length
    ? `OVER: ${data.overBalls.join('  ·  ')}`
    : '20.12 m MCC PITCH  ·  SIMULATION-FIRST PHYSICS DATA';
  ctx.fillStyle = '#54c8ff';
  fitCanvasText(ctx, subLine, 900, 20, 14, '700', '"JetBrains Mono", monospace');
  ctx.fillText(subLine, 64, 452);
}

export function loadV21Texture(
  url: string,
  srgb = true,
  repeat?: [number, number]
): THREE.Texture {
  const loader = new THREE.TextureLoader();
  const tex = loader.load(url);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  return tex;
}
