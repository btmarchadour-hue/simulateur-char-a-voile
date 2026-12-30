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

export function createBraidedRopeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 256);
  // Base high-visibility marine polyester/Dyneema mainsheet orange
  ctx.fillStyle = '#ea580c';
  ctx.fillRect(0, 0, 128, 256);

  // Authentic 16-plait diagonal double-braid diamond weave with crisp white & navy tracers
  const step = 16;
  for (let y = -128; y < 384; y += step) {
    // Forward diagonal helix strand
    ctx.strokeStyle = 'rgba(255, 247, 237, 0.42)';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(128, y + 128);
    ctx.stroke();

    // Reverse diagonal helix strand (dark shadow crease for tactile 3D braid relief)
    ctx.strokeStyle = 'rgba(124, 45, 18, 0.48)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(128, y);
    ctx.lineTo(0, y + 128);
    ctx.stroke();
  }

  // Signature nautical fleck tracers (white & dark navy diamond dots like real Marlow/Lancelin écoutes!)
  for (let row = 0; row < 16; row++) {
    const cy = row * 16 + 8;
    const cxWhite = ((row * 32) % 128) + 8;
    const cxNavy = ((row * 32 + 64) % 128) + 8;

    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.ellipse(cxWhite, cy, 4.2, 6.2, Math.PI / 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.ellipse(cxNavy, cy, 3.6, 5.4, -Math.PI / 4, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 9);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createSailTexture(
  primaryColor: string,
  accentColor: string,
  sailNumber: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(768, 1536);
  ctx.scale(1.5, 1.5); // Crisp high-DPI 1.5x detail using the 512×1024 logical coordinate space

  // 1. Base translucent crisp woven Dacron cloth (matching real Seagull Ludic sail!)
  const baseGrad = ctx.createLinearGradient(0, 0, 512, 1024);
  baseGrad.addColorStop(0, primaryColor);
  baseGrad.addColorStop(0.5, primaryColor);
  baseGrad.addColorStop(1, primaryColor);
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 512, 1024);

  const darkBase = isDarkHex(primaryColor);
  const isClassicLudicWhite = !darkBase && isDarkHex(accentColor);

  // Authentic reinforced Dacron scrim micro-grid (more crisp & visible on translucent Ludic white sail)
  ctx.strokeStyle = isClassicLudicWhite
    ? 'rgba(15, 23, 42, 0.085)'
    : darkBase
      ? 'rgba(255, 255, 255, 0.065)'
      : 'rgba(15, 23, 42, 0.055)';
  ctx.lineWidth = isClassicLudicWhite ? 1.15 : 1;
  const gridStep = isClassicLudicWhite ? 16 : 22;
  for (let x = 0; x < 512; x += gridStep) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 1024);
    ctx.stroke();
  }
  for (let y = 0; y < 1024; y += gridStep) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  // Authentic diagonal & vertical crosscut Dacron panel seams with faint zig-zag stitching
  ctx.strokeStyle = darkBase ? 'rgba(255, 255, 255, 0.16)' : 'rgba(100, 116, 139, 0.28)';
  ctx.lineWidth = 2.4;
  for (const seamY of [158, 315, 488, 668, 845]) {
    ctx.beginPath();
    ctx.moveTo(42, seamY + 16);
    ctx.lineTo(486, seamY - 22);
    ctx.stroke();
  }
  // Vertical load-panel seams seen clearly on the real Ludic photo
  ctx.strokeStyle = darkBase ? 'rgba(255, 255, 255, 0.12)' : 'rgba(100, 116, 139, 0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(225, 110);
  ctx.quadraticCurveTo(186, 520, 148, 960);
  ctx.moveTo(352, 185);
  ctx.quadraticCurveTo(318, 560, 294, 965);
  ctx.stroke();

  if (isClassicLudicWhite) {
    // =========================================================================
    // AUTHENTIC SEAGULL LUDIC SAIL (Jérôme's real beach photo):
    // Clean white scrim sail, clean white Dacron luff sleeve, slim black leech
    // edge tape, 4 bold horizontal black full-length battens, iconic black
    // stylized "L" Ludic emblem + heel dot in the upper panel!
    // =========================================================================

    // Subtle slim black head-cap & trailing leech edge tape
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, 140, 24);
    ctx.beginPath();
    ctx.moveTo(498, 12);
    ctx.lineTo(512, 12);
    ctx.lineTo(512, 1024);
    ctx.lineTo(492, 1024);
    ctx.quadraticCurveTo(500, 560, 498, 12);
    ctx.closePath();
    ctx.fill();

    // Subtle translucent white foot hem with crisp seam
    ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
    ctx.fillRect(0, 996, 512, 28);
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.32)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(48, 996);
    ctx.lineTo(512, 996);
    ctx.stroke();

    // 4 Bold Black Full-Length Horizontal Batten Pockets matching the real Ludic photo!
    const ludicBattens: Array<{ yLuff: number; yLeech: number; width: number }> = [
      { yLuff: 184, yLeech: 164, width: 15 },
      { yLuff: 408, yLeech: 382, width: 16 },
      { yLuff: 632, yLeech: 604, width: 16 },
      { yLuff: 846, yLeech: 822, width: 17 },
    ];
    for (const b of ludicBattens) {
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = b.width;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.moveTo(46, b.yLuff);
      ctx.lineTo(512, b.yLeech);
      ctx.stroke();

      // Subtle sheen highlight along batten pocket edge
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(52, b.yLuff - b.width * 0.34);
      ctx.lineTo(504, b.yLeech - b.width * 0.34);
      ctx.stroke();

      // Molded luff batten-pocket reinforcement cap right beside the white mast sleeve
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(42, b.yLuff - 11, 24, 22);
      // Leech tensioner tab
      ctx.fillRect(486, b.yLeech - 10, 26, 20);
    }

    // Authentic clean WHITE Dacron mast luff sleeve ("fourreau blanc") with realistic tubular shading
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 50, 1024);
    const whiteSleeveGrad = ctx.createLinearGradient(0, 0, 50, 0);
    whiteSleeveGrad.addColorStop(0, 'rgba(15, 23, 42, 0.2)');
    whiteSleeveGrad.addColorStop(0.32, 'rgba(255, 255, 255, 0.48)');
    whiteSleeveGrad.addColorStop(0.75, 'rgba(148, 163, 184, 0.14)');
    whiteSleeveGrad.addColorStop(1, 'rgba(15, 23, 42, 0.26)');
    ctx.fillStyle = whiteSleeveGrad;
    ctx.fillRect(0, 0, 50, 1024);

    // Black mast-head cap & tack patch
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 54, 26);
    ctx.fillRect(0, 964, 58, 60);
  } else {
    // 2. Iconic Colored Seagull Accent Trim along head (têtière), curved leech (chute) & foot
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(512, 0);
    ctx.lineTo(512, 112);
    ctx.quadraticCurveTo(260, 142, 46, 98);
    ctx.lineTo(0, 98);
    ctx.closePath();
    ctx.fill();

    // Bold sweeping leech (chute) accent trim band tapering smoothly along the trailing edge
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.moveTo(458, 80);
    ctx.lineTo(512, 80);
    ctx.lineTo(512, 1024);
    ctx.lineTo(418, 1024);
    ctx.quadraticCurveTo(448, 760, 456, 520);
    ctx.quadraticCurveTo(462, 280, 458, 80);
    ctx.closePath();
    ctx.fill();

    // Lower luff & foot colored crescent sweep
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.moveTo(0, 742);
    ctx.quadraticCurveTo(106, 810, 96, 1024);
    ctx.lineTo(0, 1024);
    ctx.closePath();
    ctx.fill();

    // Foot tape trim band (bordure)
    ctx.fillStyle = accentColor;
    ctx.fillRect(0, 994, 512, 30);

    // 3. Clear lightweight Monofilm vision window between lower battens
    const winX = 88;
    const winY = 668;
    const winW = 344;
    const winH = 114;
    ctx.clearRect(winX, winY, winW, winH);
    const filmGrad = ctx.createLinearGradient(winX, winY, winX + winW, winY + winH);
    filmGrad.addColorStop(0, 'rgba(224, 244, 255, 0.24)');
    filmGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0.36)');
    filmGrad.addColorStop(1, 'rgba(206, 234, 248, 0.22)');
    ctx.fillStyle = filmGrad;
    ctx.fillRect(winX, winY, winW, winH);
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.82)';
    ctx.lineWidth = 4;
    ctx.strokeRect(winX, winY, winW, winH);
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 2;
    ctx.strokeRect(winX - 2, winY - 2, winW + 4, winH + 4);

    // 4. 6 Full-Length Battens ("6 lattes forcées") for colored perf sails
    const battenStations: Array<{ yLuff: number; yLeech: number; width: number }> = [
      { yLuff: 146, yLeech: 112, width: 11 },
      { yLuff: 306, yLeech: 264, width: 12 },
      { yLuff: 472, yLeech: 422, width: 13 },
      { yLuff: 644, yLeech: 590, width: 13 },
      { yLuff: 814, yLeech: 762, width: 14 },
      { yLuff: 964, yLeech: 942, width: 15 },
    ];

    for (const b of battenStations) {
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = b.width;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.moveTo(32, b.yLuff);
      ctx.lineTo(512, b.yLeech);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(15, 23, 42, 0.22)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(42, b.yLuff + 1);
      ctx.lineTo(506, b.yLeech + 1);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(46, b.yLuff - b.width * 0.34);
      ctx.lineTo(502, b.yLeech - b.width * 0.34);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(42, b.yLuff - 10);
      ctx.lineTo(74, b.yLuff - 6);
      ctx.lineTo(74, b.yLuff + 6);
      ctx.lineTo(42, b.yLuff + 10);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(482, b.yLeech - 9, 30, 18);
    }

    // 5. Full-length Colored Dacron Mast Luff Sleeve ("fourreau de mât")
    ctx.fillStyle = accentColor;
    ctx.fillRect(0, 0, 48, 1024);

    const sleeveGrad = ctx.createLinearGradient(0, 0, 48, 0);
    sleeveGrad.addColorStop(0, 'rgba(0, 0, 0, 0.28)');
    sleeveGrad.addColorStop(0.32, 'rgba(255, 255, 255, 0.24)');
    sleeveGrad.addColorStop(0.7, 'rgba(0, 0, 0, 0.08)');
    sleeveGrad.addColorStop(1, 'rgba(0, 0, 0, 0.32)');
    ctx.fillStyle = sleeveGrad;
    ctx.fillRect(0, 0, 48, 1024);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 52, 26);
    ctx.fillRect(0, 962, 62, 62);
  }

  // 6. Reinforced Clew ("point d'écoute") & Tack ("point d'amure") radial patches + pressed stainless grommets!
  ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.beginPath();
  ctx.moveTo(512, 1024);
  ctx.lineTo(385, 1024);
  ctx.arc(512, 1024, 127, Math.PI, Math.PI * 1.48);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.moveTo(14, 1004);
  ctx.lineTo(64, 956);
  ctx.moveTo(494, 1004);
  ctx.lineTo(430, 960);
  ctx.moveTo(496, 992);
  ctx.lineTo(426, 996);
  ctx.stroke();

  const drawGrommet = (gx: number, gy: number, r: number) => {
    ctx.save();
    ctx.beginPath();
    ctx.arc(gx, gy, r + 4, 0, Math.PI * 2);
    ctx.fillStyle = '#1e293b';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(gx, gy, r, 0, Math.PI * 2);
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 4.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(gx, gy, r - 2.5, 0, Math.PI * 2);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    ctx.restore();
  };
  drawGrommet(28, 992, 9);
  drawGrommet(476, 986, 12);

  // 7. Iconic Seagull Ludic Upper Sail Emblem (stylized black curved "L" sail wing + round wheel dot!)
  const inkColor = darkBase ? '#f8fafc' : '#111827';
  ctx.save();
  ctx.translate(isClassicLudicWhite ? 245 : 220, isClassicLudicWhite ? 290 : 212);
  const emblemScale = isClassicLudicWhite ? 1.32 : 1.0;
  ctx.scale(emblemScale, emblemScale);
  ctx.fillStyle = inkColor;
  // Curved minimalist Ludic "L" sail-silhouette icon matching Jérôme's photo
  ctx.beginPath();
  ctx.moveTo(16, -54);
  ctx.quadraticCurveTo(-14, -10, -22, 26);
  ctx.lineTo(42, 34);
  ctx.quadraticCurveTo(6, 10, 16, -54);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-28, 34, 8.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Bold Sail Number
  const label = (sailNumber || 'CVBM 29').trim().slice(0, 9).toUpperCase();
  ctx.save();
  ctx.font = isClassicLudicWhite
    ? '800 58px "Oxanium", "Bricolage Grotesque", sans-serif'
    : '800 66px "Oxanium", "Bricolage Grotesque", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 5;
  ctx.strokeStyle = darkBase ? 'rgba(15,23,42,0.85)' : 'rgba(255,255,255,0.85)';
  const numY = isClassicLudicWhite ? 512 : 344;
  ctx.strokeText(label, 255, numY);
  ctx.fillStyle = inkColor;
  ctx.fillText(label, 255, numY);
  ctx.restore();

  // Subtle stitched CVBM club strip across lower-middle panel
  const drawClubBanner = (img: HTMLImageElement | null) => {
    ctx.save();
    ctx.translate(268, 566);
    ctx.rotate(-0.09);

    ctx.fillStyle = 'rgba(252, 252, 250, 0.94)';
    ctx.fillRect(-194, -30, 388, 60);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(-194, -30, 388, 60);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#0f172a';
    ctx.font = '800 24px "Oxanium", "Plus Jakarta Sans", sans-serif';
    ctx.fillText('CHAR A VOILE DU BOUT DU MONDE', img ? 18 : 0, -5);

    ctx.fillStyle = '#475569';
    ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('École CVBM · Plage de Lestrevet', img ? 18 : 0, 15);

    if (img && img.naturalWidth > 0) {
      ctx.drawImage(img, 12, 12, 92, 86, -186, -22, 44, 42);
    }
    ctx.restore();
  };

  drawClubBanner(null);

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

