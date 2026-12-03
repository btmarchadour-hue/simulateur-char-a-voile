import * as THREE from 'three';

export type WindBadgeTier = 'calm' | 'steady' | 'gust' | 'strong';

export interface ProceduralTextureSet {
  hardSandMap: THREE.CanvasTexture;
  hardSandNormalMap: THREE.DataTexture;
  wetSandMap: THREE.CanvasTexture;
  wetSandNormalMap: THREE.DataTexture;
  ridinsSandMap: THREE.CanvasTexture;
  ridinsSandNormalMap: THREE.DataTexture;
  softSandMap: THREE.CanvasTexture;
  softSandNormalMap: THREE.DataTexture;
  asphaltMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  tireTreadMap: THREE.CanvasTexture;
  tireTreadNormalMap: THREE.DataTexture;
  carbonWeaveMap: THREE.CanvasTexture;
  carbonNormalMap: THREE.DataTexture;
  getWindSpeedBadge: (kts: number, tier: WindBadgeTier) => THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

// Deterministic pseudo-random for rich, consistent procedural micro-textures
function hash2(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

/**
 * Generates a seamlessly tiled tangent-space Normal DataTexture (linear space)
 * from a periodic height field callback h(u, v) in [0, 1].
 */
function buildNormalDataTexture(
  size: number,
  strength: number,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number,
  heightAt: (u: number, v: number, ix: number, iy: number) => number,
): THREE.DataTexture {
  const heights = new Float32Array(size * size);
  for (let iy = 0; iy < size; iy++) {
    const v = iy / size;
    for (let ix = 0; ix < size; ix++) {
      const u = ix / size;
      heights[iy * size + ix] = heightAt(u, v, ix, iy);
    }
  }

  const data = new Uint8Array(size * size * 4);
  for (let iy = 0; iy < size; iy++) {
    const ym = (iy - 1 + size) % size;
    const yp = (iy + 1) % size;
    for (let ix = 0; ix < size; ix++) {
      const xm = (ix - 1 + size) % size;
      const xp = (ix + 1) % size;

      const dX = (heights[iy * size + xp] - heights[iy * size + xm]) * strength;
      const dY = (heights[yp * size + ix] - heights[ym * size + ix]) * strength;

      let nx = -dX;
      let ny = -dY;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (iy * size + ix) * 4;
      data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1a. Realistic Breton compacted hard beach sand ('lisse') — Lestrevet golden-beige mineral grain
  const [hardCanvas, hCtx] = makeCanvas(512, 512);
  hCtx.fillStyle = '#cbb38a';
  hCtx.fillRect(0, 0, 512, 512);

  // Subtle tide-smoothed mineral streaks & moisture bands
  for (let y = 0; y < 512; y += 2) {
    const wave =
      Math.sin((y / 512) * Math.PI * 12) * 0.55 + Math.cos((y / 512) * Math.PI * 6) * 0.45;
    const alpha = 0.028 + Math.abs(wave) * 0.022;
    hCtx.fillStyle =
      wave > 0 ? `rgba(248, 236, 208, ${alpha})` : `rgba(124, 98, 66, ${alpha})`;
    hCtx.fillRect(0, y, 512, 2);
  }
  for (let i = 0; i < 42; i++) {
    const sx = hash2(i, 1.3) * 512;
    const sy = hash2(i, 7.1) * 512;
    const rad = 36 + hash2(i, 3.7) * 58;
    const g = hCtx.createRadialGradient(sx, sy, 4, sx, sy, rad);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(130, 104, 70, 0.13)' : 'rgba(246, 235, 206, 0.11)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    hCtx.fillStyle = g;
    hCtx.fillRect(sx - rad, sy - rad, rad * 2, rad * 2);
  }
  // Fine quartz, mica & shell-fragment grains
  for (let i = 0; i < 24000; i++) {
    const x = hash2(i * 0.71, 2.1) * 512;
    const y = hash2(i * 0.37, 5.9) * 512;
    const r = hash2(i, 9.4);
    hCtx.fillStyle =
      r > 0.88
        ? 'rgba(255,253,245,0.28)' // tiny shell / quartz fleck
        : r > 0.48
          ? 'rgba(248,238,214,0.16)'
          : 'rgba(92,72,46,0.15)';
    hCtx.fillRect(x, y, 1.4, 1.4);
  }

  const hardSandMap = new THREE.CanvasTexture(hardCanvas);
  hardSandMap.colorSpace = THREE.SRGBColorSpace;
  hardSandMap.wrapS = THREE.RepeatWrapping;
  hardSandMap.wrapT = THREE.RepeatWrapping;
  hardSandMap.repeat.set(44, 210);
  hardSandMap.anisotropy = maxAnisotropy;

  const hardSandNormalMap = buildNormalDataTexture(
    256,
    2.4,
    44,
    210,
    maxAnisotropy,
    (u, v, ix, iy) => {
      const ripple =
        Math.sin(u * Math.PI * 16 + Math.sin(v * Math.PI * 6) * 0.9) * 0.14 +
        Math.sin(v * Math.PI * 10) * 0.06;
      const grain = (hash2(ix, iy) - 0.5) * 0.22;
      return ripple + grain;
    },
  );

  // 1b. Wet dark mirror-like low-tide foreshore sand ('mouille')
  const [wetCanvas, wetCtx] = makeCanvas(512, 512);
  wetCtx.fillStyle = '#917d60';
  wetCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 48; i++) {
    const sx = hash2(i, 11.2) * 512;
    const sy = hash2(i, 15.8) * 512;
    const rad = 34 + hash2(i, 19.4) * 76;
    const g = wetCtx.createRadialGradient(sx, sy, 6, sx, sy, rad);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(66, 86, 98, 0.22)' : 'rgba(202, 222, 236, 0.15)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    wetCtx.fillStyle = g;
    wetCtx.fillRect(sx - rad, sy - rad, rad * 2, rad * 2);
  }
  for (let i = 0; i < 16000; i++) {
    const x = hash2(i * 0.53, 4.4) * 512;
    const y = hash2(i * 0.89, 8.2) * 512;
    wetCtx.fillStyle =
      hash2(i, 12.1) > 0.45 ? 'rgba(228,242,252,0.14)' : 'rgba(52,42,30,0.18)';
    wetCtx.fillRect(x, y, 1.4, 1.4);
  }
  const wetSandMap = new THREE.CanvasTexture(wetCanvas);
  wetSandMap.colorSpace = THREE.SRGBColorSpace;
  wetSandMap.wrapS = THREE.RepeatWrapping;
  wetSandMap.wrapT = THREE.RepeatWrapping;
  wetSandMap.repeat.set(42, 200);
  wetSandMap.anisotropy = maxAnisotropy;

  const wetSandNormalMap = buildNormalDataTexture(
    256,
    1.2,
    42,
    200,
    maxAnisotropy,
    (u, v, ix, iy) => {
      const film = Math.sin(u * Math.PI * 8 + v * Math.PI * 4) * 0.08;
      const grain = (hash2(ix, iy) - 0.5) * 0.1;
      return film + grain;
    },
  );

  // 1c. Tidal rippled sand ('ridins') with crisp alternating crests & shadowed troughs
  const [ridCanvas, rCtx] = makeCanvas(512, 512);
  rCtx.fillStyle = '#c1a67c';
  rCtx.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 512; x += 2) {
    const ridge = Math.sin((x / 512) * Math.PI * 24);
    const alpha = Math.abs(ridge) * 0.25;
    rCtx.fillStyle = ridge > 0 ? `rgba(255, 244, 218, ${alpha})` : `rgba(84, 62, 36, ${alpha})`;
    rCtx.fillRect(x, 0, 2, 512);
  }
  for (let i = 0; i < 18000; i++) {
    const x = hash2(i * 0.43, 6.2) * 512;
    const y = hash2(i * 0.91, 3.1) * 512;
    rCtx.fillStyle =
      hash2(i, 14.3) > 0.5 ? 'rgba(255,248,228,0.16)' : 'rgba(84,64,38,0.15)';
    rCtx.fillRect(x, y, 1.5, 1.5);
  }
  const ridinsSandMap = new THREE.CanvasTexture(ridCanvas);
  ridinsSandMap.colorSpace = THREE.SRGBColorSpace;
  ridinsSandMap.wrapS = THREE.RepeatWrapping;
  ridinsSandMap.wrapT = THREE.RepeatWrapping;
  ridinsSandMap.repeat.set(50, 200);
  ridinsSandMap.anisotropy = maxAnisotropy;

  const ridinsSandNormalMap = buildNormalDataTexture(
    256,
    5.4,
    50,
    200,
    maxAnisotropy,
    (u, v, ix, iy) => {
      const warp = Math.sin(v * Math.PI * 4) * 0.35;
      const ridge = Math.sin(u * Math.PI * 24 + warp) * 0.65;
      const grain = (hash2(ix, iy) - 0.5) * 0.16;
      return ridge + grain;
    },
  );

  // 2. Soft dry upper-beach sand ('mou')
  const [softCanvas, sCtx] = makeCanvas(256, 256);
  sCtx.fillStyle = '#e4cda2';
  sCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 14000; i++) {
    const x = hash2(i * 0.61, 1.9) * 256;
    const y = hash2(i * 0.29, 7.3) * 256;
    sCtx.fillStyle =
      hash2(i, 5.5) > 0.45 ? 'rgba(255,250,235,0.25)' : 'rgba(148,118,74,0.18)';
    sCtx.fillRect(x, y, 2, 2);
  }
  const softSandMap = new THREE.CanvasTexture(softCanvas);
  softSandMap.colorSpace = THREE.SRGBColorSpace;
  softSandMap.wrapS = THREE.RepeatWrapping;
  softSandMap.wrapT = THREE.RepeatWrapping;
  softSandMap.repeat.set(40, 200);
  softSandMap.anisotropy = maxAnisotropy;

  const softSandNormalMap = buildNormalDataTexture(
    256,
    3.6,
    40,
    200,
    maxAnisotropy,
    (u, v, ix, iy) => {
      const dune =
        Math.sin(u * Math.PI * 10 + v * Math.PI * 6) * 0.3 +
        Math.cos(v * Math.PI * 14 - u * Math.PI * 4) * 0.2;
      const grain = (hash2(ix, iy) - 0.5) * 0.35;
      return dune + grain;
    },
  );

  // 3. Detailed Circuit Asphalt texture
  const [asphCanvas, aCtx] = makeCanvas(512, 512);
  aCtx.fillStyle = '#2c323b';
  aCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 42; i++) {
    const cx = hash2(i, 21.1) * 512;
    const cy = hash2(i, 23.7) * 512;
    const rad = 28 + hash2(i, 25.3) * 56;
    const ag = aCtx.createRadialGradient(cx, cy, 4, cx, cy, rad);
    ag.addColorStop(0, i % 2 === 0 ? 'rgba(22,26,32,0.22)' : 'rgba(84,94,108,0.14)');
    ag.addColorStop(1, 'rgba(0,0,0,0)');
    aCtx.fillStyle = ag;
    aCtx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
  }
  for (let i = 0; i < 24000; i++) {
    const x = hash2(i * 0.77, 13.1) * 512;
    const y = hash2(i * 0.31, 17.5) * 512;
    const r = hash2(i, 29.2);
    aCtx.fillStyle =
      r > 0.62
        ? 'rgba(185,196,210,0.14)'
        : r > 0.25
          ? 'rgba(12,15,20,0.26)'
          : 'rgba(125,136,152,0.12)';
    aCtx.fillRect(x, y, 1.5, 1.5);
  }
  const asphaltMap = new THREE.CanvasTexture(asphCanvas);
  asphaltMap.colorSpace = THREE.SRGBColorSpace;
  asphaltMap.wrapS = THREE.RepeatWrapping;
  asphaltMap.wrapT = THREE.RepeatWrapping;
  asphaltMap.repeat.set(0.08, 0.08);
  asphaltMap.anisotropy = maxAnisotropy;

  // 4. Soft radial contact shadow beneath the land yacht
  const [shadowCanvas, shCtx] = makeCanvas(256, 256);
  const grad = shCtx.createRadialGradient(128, 128, 16, 128, 128, 124);
  grad.addColorStop(0, 'rgba(12, 18, 28, 0.62)');
  grad.addColorStop(0.5, 'rgba(12, 18, 28, 0.28)');
  grad.addColorStop(1, 'rgba(12, 18, 28, 0.0)');
  shCtx.fillStyle = grad;
  shCtx.fillRect(0, 0, 256, 256);
  const contactShadowMap = new THREE.CanvasTexture(shadowCanvas);
  contactShadowMap.colorSpace = THREE.SRGBColorSpace;

  // 5. Realistic Pneumatic Beach Tire Tread + Normal Map (chevron + circumferential sand ribs)
  const [tireCanvas, tCtx] = makeCanvas(256, 256);
  tCtx.fillStyle = '#1b2027';
  tCtx.fillRect(0, 0, 256, 256);
  // Subtle sandy dust tint on center contact patch
  const dustGrad = tCtx.createLinearGradient(0, 0, 256, 0);
  dustGrad.addColorStop(0.0, 'rgba(20, 24, 30, 0)');
  dustGrad.addColorStop(0.32, 'rgba(186, 164, 128, 0.14)');
  dustGrad.addColorStop(0.5, 'rgba(196, 174, 138, 0.22)');
  dustGrad.addColorStop(0.68, 'rgba(186, 164, 128, 0.14)');
  dustGrad.addColorStop(1.0, 'rgba(20, 24, 30, 0)');
  tCtx.fillStyle = dustGrad;
  tCtx.fillRect(0, 0, 256, 256);
  // Circumferential grooves
  tCtx.fillStyle = '#0e1217';
  for (const gx of [74, 108, 148, 182]) {
    tCtx.fillRect(gx, 0, 6, 256);
  }
  // Cross tread ribs
  for (let y = 0; y < 256; y += 16) {
    tCtx.fillStyle = 'rgba(10, 13, 18, 0.72)';
    tCtx.fillRect(58, y, 140, 5);
  }
  const tireTreadMap = new THREE.CanvasTexture(tireCanvas);
  tireTreadMap.colorSpace = THREE.SRGBColorSpace;
  tireTreadMap.wrapS = THREE.RepeatWrapping;
  tireTreadMap.wrapT = THREE.RepeatWrapping;
  tireTreadMap.anisotropy = maxAnisotropy;

  const tireTreadNormalMap = buildNormalDataTexture(
    128,
    4.0,
    1,
    1,
    maxAnisotropy,
    (u, v) => {
      const centerMask = Math.exp(-Math.pow((u - 0.5) / 0.28, 2));
      const rib = Math.sin(v * Math.PI * 32) * 0.45;
      const groove = Math.cos(u * Math.PI * 16) * 0.3;
      return (rib + groove) * centerMask;
    },
  );

  // 6. Authentic 2x2 Twill Carbon Fiber Weave (Albedo + Normal Map)
  const [carbonCanvas, cCtx] = makeCanvas(128, 128);
  cCtx.fillStyle = '#141a24';
  cCtx.fillRect(0, 0, 128, 128);
  const cell = 8;
  for (let y = 0; y < 128; y += cell) {
    for (let x = 0; x < 128; x += cell) {
      const phase = ((x / cell + y / cell) % 4 + 4) % 4;
      cCtx.fillStyle =
        phase < 2 ? 'rgba(56, 68, 86, 0.55)' : 'rgba(12, 16, 24, 0.75)';
      cCtx.fillRect(x, y, cell - 1, cell - 1);
    }
  }
  const carbonWeaveMap = new THREE.CanvasTexture(carbonCanvas);
  carbonWeaveMap.colorSpace = THREE.SRGBColorSpace;
  carbonWeaveMap.wrapS = THREE.RepeatWrapping;
  carbonWeaveMap.wrapT = THREE.RepeatWrapping;
  carbonWeaveMap.repeat.set(6, 18);
  carbonWeaveMap.anisotropy = maxAnisotropy;

  const carbonNormalMap = buildNormalDataTexture(
    128,
    2.2,
    6,
    18,
    maxAnisotropy,
    (u, v) => {
      const gx = Math.floor(u * 16);
      const gy = Math.floor(v * 16);
      const twill = (gx + gy) % 4 < 2 ? 0.5 : -0.5;
      const weave = Math.sin(u * Math.PI * 32) * Math.sin(v * Math.PI * 32) * 0.25;
      return twill * 0.4 + weave;
    },
  );

  // 7. Discrete Outlined Wind-Speed Micro-Labels ("16", "21" — zero bulky dark boxes!)
  const badgeCache = new Map<string, THREE.CanvasTexture>();
  const TIER_COLORS: Record<WindBadgeTier, string> = {
    calm: '#e2e8f0',
    steady: '#bae6fd',
    gust: '#a7f3d0',
    strong: '#fde68a',
  };

  const getWindSpeedBadge = (kts: number, tier: WindBadgeTier): THREE.CanvasTexture => {
    const rounded = Math.max(0, Math.min(45, Math.round(kts)));
    const key = `${rounded}_${tier}`;
    const existing = badgeCache.get(key);
    if (existing) return existing;

    const [bCanvas, bCtx] = makeCanvas(128, 56);
    bCtx.clearRect(0, 0, 128, 56);

    bCtx.textBaseline = 'middle';
    bCtx.textAlign = 'center';
    bCtx.font = '800 32px "Oxanium", "Plus Jakarta Sans", sans-serif';
    bCtx.lineJoin = 'round';
    bCtx.lineWidth = 6;
    bCtx.strokeStyle = 'rgba(7, 15, 28, 0.78)';
    bCtx.strokeText(`${rounded}kt`, 64, 29);

    bCtx.fillStyle = TIER_COLORS[tier];
    bCtx.fillText(`${rounded}kt`, 64, 29);

    const tex = new THREE.CanvasTexture(bCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    badgeCache.set(key, tex);
    return tex;
  };

  return {
    hardSandMap,
    hardSandNormalMap,
    wetSandMap,
    wetSandNormalMap,
    ridinsSandMap,
    ridinsSandNormalMap,
    softSandMap,
    softSandNormalMap,
    asphaltMap,
    contactShadowMap,
    tireTreadMap,
    tireTreadNormalMap,
    carbonWeaveMap,
    carbonNormalMap,
    getWindSpeedBadge,
    dispose: () => {
      hardSandMap.dispose();
      hardSandNormalMap.dispose();
      wetSandMap.dispose();
      wetSandNormalMap.dispose();
      ridinsSandMap.dispose();
      ridinsSandNormalMap.dispose();
      softSandMap.dispose();
      softSandNormalMap.dispose();
      asphaltMap.dispose();
      contactShadowMap.dispose();
      tireTreadMap.dispose();
      tireTreadNormalMap.dispose();
      carbonWeaveMap.dispose();
      carbonNormalMap.dispose();
      badgeCache.forEach((tex) => tex.dispose());
      badgeCache.clear();
    },
  };
}

function isDarkHex(hex: string): boolean {
  const c = hex.replace('#', '');
  if (c.length !== 6) return false;
  const r = parseInt(c.slice(0, 2), 16);
  const g = parseInt(c.slice(2, 4), 16);
  const b = parseInt(c.slice(4, 6), 16);
  return r * 0.299 + g * 0.587 + b * 0.114 < 128;
}

export function createSailTexture(
  primaryColor: string,
  accentColor: string,
  sailNumber: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(768, 1536);
  ctx.scale(1.5, 1.5); // Crisp high-DPI 1.5x detail using the same 512×1024 logical layout

  // Base Dacron / X-Ply sail cloth with subtle woven luminosity gradient
  const baseGrad = ctx.createLinearGradient(0, 0, 512, 1024);
  baseGrad.addColorStop(0, primaryColor);
  baseGrad.addColorStop(1, primaryColor);
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 512, 1024);

  // Subtle horizontal cloth panels + radial X-ply laminate scrim threads
  const darkBase = isDarkHex(primaryColor);
  ctx.strokeStyle = darkBase ? 'rgba(255, 255, 255, 0.09)' : 'rgba(15, 23, 42, 0.09)';
  ctx.lineWidth = 1;
  for (let x = 0; x < 512; x += 28) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 1024);
    ctx.stroke();
  }
  for (let y = 0; y < 1024; y += 28) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }
  // Subtle diagonal X-ply fibers
  ctx.strokeStyle = darkBase ? 'rgba(255, 255, 255, 0.045)' : 'rgba(15, 23, 42, 0.045)';
  for (let k = -512; k < 1024; k += 44) {
    ctx.beginPath();
    ctx.moveTo(0, k);
    ctx.lineTo(512, k + 512);
    ctx.stroke();
  }

  // Upper racing chevron & lower dynamic stripe
  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.moveTo(0, 235);
  ctx.lineTo(512, 140);
  ctx.lineTo(512, 226);
  ctx.lineTo(0, 320);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = accentColor;
  ctx.globalAlpha = 0.24;
  ctx.beginPath();
  ctx.moveTo(0, 790);
  ctx.lineTo(512, 720);
  ctx.lineTo(512, 815);
  ctx.lineTo(0, 885);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  // Authentic ALPHA-TRANSPARENT Monofilm viewing window (see beach/sky through the sail!)
  const winX = 48;
  const winY = 545;
  const winW = 420;
  const winH = 148;
  ctx.clearRect(winX, winY, winW, winH);
  const filmGrad = ctx.createLinearGradient(winX, winY, winX + winW, winY + winH);
  filmGrad.addColorStop(0, 'rgba(224, 244, 255, 0.22)');
  filmGrad.addColorStop(0.42, 'rgba(255, 255, 255, 0.36)');
  filmGrad.addColorStop(0.55, 'rgba(210, 236, 250, 0.14)');
  filmGrad.addColorStop(1, 'rgba(220, 240, 252, 0.22)');
  ctx.fillStyle = filmGrad;
  ctx.fillRect(winX, winY, winW, winH);

  // Dark stitched reinforcement frame around Monofilm window
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 8;
  ctx.strokeRect(winX, winY, winW, winH);
  ctx.strokeStyle = 'rgba(255,255,255,0.42)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([6, 4]);
  ctx.strokeRect(winX + 6, winY + 6, winW - 12, winH - 12);
  ctx.setLineDash([]);

  // 5 Horizontal carbon batten pockets (lattes) with subtle shading & end tensioners
  const battenYs = [148, 326, 514, 718, 882];
  for (const by of battenYs) {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, by, 512, 12);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(0, by + 2, 512, 2);
    ctx.fillStyle = '#475569';
    ctx.fillRect(486, by - 1, 26, 14);
  }

  // Reinforced black Dacron mast sleeve along luff (u = 0) with stitching
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 40, 1024);
  ctx.strokeStyle = 'rgba(255,255,255,0.24)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.moveTo(35, 0);
  ctx.lineTo(35, 1024);
  ctx.stroke();
  ctx.setLineDash([]);

  // Clew, tack & head radial Kevlar reinforcement patches
  ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
  ctx.beginPath();
  ctx.arc(38, 990, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(496, 986, 56, 0, Math.PI * 2);
  ctx.fill();
  // Stainless clew grommet ring
  ctx.beginPath();
  ctx.arc(478, 976, 10, 0, Math.PI * 2);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Crisp customizable Pilot Sail Number (high contrast!)
  const textDark = !darkBase;
  const label = (sailNumber || 'CVBM 29').trim().slice(0, 9).toUpperCase();
  ctx.save();
  ctx.font = '800 84px "Oxanium", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 7;
  ctx.strokeStyle = textDark ? 'rgba(255,255,255,0.68)' : 'rgba(15,23,42,0.85)';
  ctx.strokeText(label, 258, 430);
  ctx.fillStyle = textDark ? '#0f172a' : '#f8fafc';
  ctx.fillText(label, 258, 430);

  // Crisp LUDIC model signature between window and club logo
  ctx.save();
  ctx.font = '800 32px "Oxanium", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = accentColor;
  ctx.fillText('L U D I C', 258, 742);
  ctx.restore();

  // Official "Char à Voile du Bout du Monde" logo patch on the lower sail panel
  const drawOfficialLogoPatch = (img: HTMLImageElement | null) => {
    ctx.save();
    // Clean rounded white sail-cloth badge with subtle golden-amber accent border
    const patchX = 112;
    const patchY = 774;
    const patchW = 292;
    const patchH = 104;
    const r = 14;
    ctx.beginPath();
    ctx.moveTo(patchX + r, patchY);
    ctx.lineTo(patchX + patchW - r, patchY);
    ctx.quadraticCurveTo(patchX + patchW, patchY, patchX + patchW, patchY + r);
    ctx.lineTo(patchX + patchW, patchY + patchH - r);
    ctx.quadraticCurveTo(patchX + patchW, patchY + patchH, patchX + patchW - r, patchY + patchH);
    ctx.lineTo(patchX + r, patchY + patchH);
    ctx.quadraticCurveTo(patchX, patchY + patchH, patchX, patchY + patchH - r);
    ctx.lineTo(patchX, patchY + r);
    ctx.quadraticCurveTo(patchX, patchY, patchX + r, patchY);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(234, 179, 8, 0.85)';
    ctx.stroke();

    if (img && img.naturalWidth > 0) {
      // Crop the official left graphic lockup (Crozon + orange land yacht + hand-lettered club name)
      // Source 656×116 -> sx:12, sy:12, sw:224, sh:86
      ctx.drawImage(img, 12, 12, 224, 86, patchX + 14, patchY + 8, patchW - 28, patchH - 16);
    } else {
      ctx.font = '800 18px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#0f172a';
      ctx.fillText('CHAR À VOILE DU BOUT DU MONDE', patchX + patchW * 0.5, patchY + patchH * 0.5);
    }
    ctx.restore();
  };

  drawOfficialLogoPatch(null);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;

  const logoImg = new Image();
  logoImg.onload = () => {
    drawOfficialLogoPatch(logoImg);
    tex.needsUpdate = true;
  };
  logoImg.src = `${import.meta.env.BASE_URL}assets/aistudio/image_fdaadd04.png`;

  return tex;
}
