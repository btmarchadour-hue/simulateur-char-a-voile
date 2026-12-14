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
  // 1a. Authentic Lestrevet Finistère compacted foreshore sand ('lisse') — warm golden-ochre/taupe with fine shell flecks
  const [hardCanvas, hCtx] = makeCanvas(512, 512);
  hCtx.fillStyle = '#aa916d';
  hCtx.fillRect(0, 0, 512, 512);

  // Subtle tide-smoothed mineral streaks & damp ochre moisture bands
  for (let y = 0; y < 512; y += 2) {
    const wave =
      Math.sin((y / 512) * Math.PI * 10) * 0.55 + Math.cos((y / 512) * Math.PI * 5) * 0.45;
    const alpha = 0.032 + Math.abs(wave) * 0.024;
    hCtx.fillStyle =
      wave > 0 ? `rgba(218, 194, 156, ${alpha})` : `rgba(104, 82, 54, ${alpha})`;
    hCtx.fillRect(0, y, 512, 2);
  }
  for (let i = 0; i < 46; i++) {
    const sx = hash2(i, 1.3) * 512;
    const sy = hash2(i, 7.1) * 512;
    const rad = 34 + hash2(i, 3.7) * 62;
    const g = hCtx.createRadialGradient(sx, sy, 4, sx, sy, rad);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(96, 76, 50, 0.14)' : 'rgba(208, 184, 146, 0.11)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    hCtx.fillStyle = g;
    hCtx.fillRect(sx - rad, sy - rad, rad * 2, rad * 2);
  }
  // Fine mineral grain, tiny pale broken Breton seashells & subtle dark seaweed specks
  for (let i = 0; i < 26000; i++) {
    const x = hash2(i * 0.71, 2.1) * 512;
    const y = hash2(i * 0.37, 5.9) * 512;
    const r = hash2(i, 9.4);
    if (r > 0.965) {
      // Tiny white/cream crushed shell fragment (authentic Finistère foreshore detail!)
      hCtx.fillStyle = 'rgba(245, 240, 228, 0.52)';
      hCtx.fillRect(x, y, 2.0, 1.5);
    } else if (r < 0.03) {
      // Occasional tiny dark mineral/seaweed speck
      hCtx.fillStyle = 'rgba(54, 42, 28, 0.34)';
      hCtx.fillRect(x, y, 2.0, 1.4);
    } else {
      hCtx.fillStyle =
        r > 0.52 ? 'rgba(224, 202, 166, 0.16)' : 'rgba(84, 65, 42, 0.17)';
      hCtx.fillRect(x, y, 1.4, 1.4);
    }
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
    bCtx.font = '800 26px "Oxanium", "Plus Jakarta Sans", sans-serif';
    bCtx.lineJoin = 'round';
    bCtx.lineWidth = 5;
    bCtx.strokeStyle = 'rgba(7, 15, 28, 0.78)';
    bCtx.strokeText(`${rounded} nds`, 64, 29);

    bCtx.fillStyle = TIER_COLORS[tier];
    bCtx.fillText(`${rounded} nds`, 64, 29);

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

  // Base crisp woven white/light Dacron sail cloth (authentic Seagull Ludic club sail!)
  const baseGrad = ctx.createLinearGradient(0, 0, 512, 1024);
  baseGrad.addColorStop(0, primaryColor);
  baseGrad.addColorStop(0.55, primaryColor);
  baseGrad.addColorStop(1, primaryColor);
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 512, 1024);

  // Subtle Dacron woven ripstop micro-grid & stitched horizontal panel seams
  const darkBase = isDarkHex(primaryColor);
  ctx.strokeStyle = darkBase ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 23, 42, 0.075)';
  ctx.lineWidth = 1;
  for (let x = 0; x < 512; x += 26) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 1024);
    ctx.stroke();
  }
  for (let y = 0; y < 1024; y += 26) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  // Subtle diagonal white panel seam & zig-zag stitch lines (matching real Ludic Dacron sail)
  ctx.strokeStyle = darkBase ? 'rgba(255,255,255,0.16)' : 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = 3;
  for (const seamY of [210, 440, 680, 865]) {
    ctx.beginPath();
    ctx.moveTo(42, seamY + 26);
    ctx.lineTo(512, seamY - 18);
    ctx.stroke();
  }

  // Clear lightweight Monofilm vision window strip (subtle & clean, no heavy black box)
  const winX = 64;
  const winY = 678;
  const winW = 372;
  const winH = 112;
  ctx.clearRect(winX, winY, winW, winH);
  const filmGrad = ctx.createLinearGradient(winX, winY, winX + winW, winY + winH);
  filmGrad.addColorStop(0, 'rgba(232, 246, 255, 0.22)');
  filmGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0.34)');
  filmGrad.addColorStop(1, 'rgba(220, 238, 250, 0.2)');
  ctx.fillStyle = filmGrad;
  ctx.fillRect(winX, winY, winW, winH);
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 5;
  ctx.strokeRect(winX, winY, winW, winH);

  // Colored Dacron batten pockets ("goussets de lattes" in accentColor, matching real blue battens!)
  const battenAngles: Array<{ yLuff: number; yLeech: number }> = [
    { yLuff: 185, yLeech: 138 },
    { yLuff: 382, yLeech: 332 },
    { yLuff: 582, yLeech: 525 },
    { yLuff: 816, yLeech: 760 },
  ];
  for (const b of battenAngles) {
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 14;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(24, b.yLuff);
    ctx.lineTo(512, b.yLeech);
    ctx.stroke();

    // Crisp bright stitching highlight along batten pocket
    ctx.strokeStyle = 'rgba(255,255,255,0.34)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(32, b.yLuff - 4);
    ctx.lineTo(506, b.yLeech - 4);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Colored Dacron Luff Mast Sleeve ("fourreau de mât" in rich accentColor — Blue on CVBM Ludic!)
  // Thick sleeve along upper 72% of luff, tapering cleanly to narrow luff tape near the boom cut-out
  ctx.fillStyle = accentColor;
  ctx.fillRect(0, 0, 56, 742);
  ctx.fillRect(0, 742, 20, 282);

  // Subtle folded fabric sheen on mast luff sleeve
  const sleeveGrad = ctx.createLinearGradient(0, 0, 56, 0);
  sleeveGrad.addColorStop(0, 'rgba(0,0,0,0.22)');
  sleeveGrad.addColorStop(0.35, 'rgba(255,255,255,0.22)');
  sleeveGrad.addColorStop(0.75, 'rgba(0,0,0,0.08)');
  sleeveGrad.addColorStop(1, 'rgba(0,0,0,0.24)');
  ctx.fillStyle = sleeveGrad;
  ctx.fillRect(0, 0, 56, 742);

  // Black reinforced boom-collar cutout patch at bottom of luff sleeve (exact detail from photo!)
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(34, 718, 30, 52);

  // Colored Dacron triangular tack & clew corner reinforcements (just like the blue bottom corner in photo!)
  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.moveTo(0, 1024);
  ctx.lineTo(0, 882);
  ctx.lineTo(138, 1024);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(512, 1024);
  ctx.lineTo(512, 905);
  ctx.lineTo(392, 1024);
  ctx.closePath();
  ctx.fill();

  // Foot tape trim in accentColor
  ctx.fillStyle = accentColor;
  ctx.fillRect(0, 1006, 512, 18);

  // Black reinforcement webbing straps at tack corner + stainless grommet
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(14, 996);
  ctx.lineTo(66, 946);
  ctx.moveTo(22, 1004);
  ctx.lineTo(84, 964);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(478, 982, 10, 0, Math.PI * 2);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Stitched white club banner strip right across the upper-middle sail (EXACT match to real CVBM photo!)
  const drawClubBanner = (img: HTMLImageElement | null) => {
    ctx.save();
    ctx.translate(278, 466);
    ctx.rotate(-0.11);

    // Subtle off-white stitched Dacron banner strip
    ctx.fillStyle = 'rgba(252, 252, 250, 0.96)';
    ctx.fillRect(-208, -38, 416, 76);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(-208, -38, 416, 76);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#1e293b';
    ctx.font = '800 28px "Oxanium", "Plus Jakarta Sans", sans-serif';
    ctx.fillText('CHAR A VOILE DU BOUT DU MONDE', 0, -6);

    ctx.fillStyle = '#475569';
    ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('École de Char à Voile · Plage de Lestrevet', 0, 18);

    // Optional miniature official club badge on the left edge of the banner
    if (img && img.naturalWidth > 0) {
      ctx.drawImage(img, 12, 12, 92, 86, -200, -28, 52, 48);
    }
    ctx.restore();

    // Small blue telltale dot & yarn mark painted just below the banner (authentic detail from photo!)
    ctx.save();
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.arc(154, 526, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(154, 526);
    ctx.quadraticCurveTo(138, 548, 152, 574);
    ctx.stroke();
    ctx.restore();
  };

  drawClubBanner(null);

  // Pilot Sail Number cleanly positioned in the upper panel above the banner
  const textDark = !darkBase;
  const label = (sailNumber || 'CVBM 29').trim().slice(0, 9).toUpperCase();
  ctx.save();
  ctx.font = '800 68px "Oxanium", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 6;
  ctx.strokeStyle = textDark ? 'rgba(255,255,255,0.72)' : 'rgba(15,23,42,0.85)';
  ctx.strokeText(label, 256, 276);
  ctx.fillStyle = textDark ? '#0f172a' : '#f8fafc';
  ctx.fillText(label, 256, 276);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;

  const logoImg = new Image();
  logoImg.onload = () => {
    drawClubBanner(logoImg);
    tex.needsUpdate = true;
  };
  logoImg.src = `${import.meta.env.BASE_URL}assets/aistudio/image_fdaadd04.png`;

  return tex;
}
