import * as THREE from 'three';
import { BEACH_BOUNDS } from './catalog';
import type { SpotId } from './types';

export interface SpotLandscapeHandle {
  group: THREE.Group;
  dispose: () => void;
}

export const SPOT_LANDSCAPE_SUMMARIES: Record<SpotId, string> = {
  lestrevet: 'Ménez-Hom (330 m), falaises de Pentrez, pointe de Saint-Nic, cale & base CVBM',
  st_brevin: 'Forêt de pins maritimes sur la dune et silhouette du Pont de Saint-Nazaire au nord',
  berck: 'Phare de Berck-sur-Mer, esplanade, cabines de plage rayées et dunes d’Authie',
  st_jean_monts: 'Estacade en bois sur l’Atlantique, pins vendéens et Île d’Yeu à l’horizon',
  quiberon: 'Fort de Penthièvre sur son éperon granitique, côte sauvage et Belle-Île au large',
  omaha: 'Falaises herbeuses d’Arromanches et caissons du port artificiel au large',
  le_touquet: 'Dunes de la Baie de Canche, Phare de la Canche en brique et cabines de plage',
};

/**
 * Builds authentic, lightweight procedural 3D coastal reliefs & local landmarks
 * tailored to each of the 7 real French land-yachting spots.
 * All geometries and materials are tracked for clean disposal on spot switch.
 */
export function buildSpotLandscape(spotId: SpotId): SpotLandscapeHandle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const addReliefMassif = (opts: {
    x: number;
    z: number;
    width: number;
    depth: number;
    peakH: number;
    baseColor: string;
    midColor: string;
    topColor: string;
    seed?: number;
    rotY?: number;
    steepness?: number;
  }) => {
    const geo = track(new THREE.PlaneGeometry(opts.width, opts.depth, 30, 22));
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const cols = new Float32Array(pos.count * 3);
    const cLow = new THREE.Color(opts.baseColor);
    const cMid = new THREE.Color(opts.midColor);
    const cHigh = new THREE.Color(opts.topColor);
    const cTmp = new THREE.Color();
    const seed = opts.seed ?? 1.0;
    const steep = opts.steepness ?? 1.25;

    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const lz = pos.getZ(i);
      const nx = lx / (opts.width * 0.5);
      const nz = lz / (opts.depth * 0.5);
      const dist = Math.hypot(nx * 0.92, nz);
      const envelope = Math.max(0, 1 - dist * dist);
      const ridge =
        0.68 +
        0.22 * Math.sin(lx * 0.014 + lz * 0.017 + seed) +
        0.13 * Math.cos(lx * 0.031 - lz * 0.025 + seed * 2.1);
      const h = Math.pow(envelope, steep) * opts.peakH * ridge;
      pos.setY(i, h - 1.5);

      const t = THREE.MathUtils.clamp(h / Math.max(1, opts.peakH), 0, 1);
      if (t < 0.45) {
        cTmp.copy(cLow).lerp(cMid, t / 0.45);
      } else {
        cTmp.copy(cMid).lerp(cHigh, (t - 0.45) / 0.55);
      }
      cols[i * 3] = cTmp.r;
      cols[i * 3 + 1] = cTmp.g;
      cols[i * 3 + 2] = cTmp.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    geo.computeVertexNormals();
    const mat = track(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.94,
        metalness: 0.02,
      }),
    );
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(opts.x, 0, opts.z);
    if (opts.rotY) mesh.rotation.y = opts.rotY;
    group.add(mesh);
  };

  const addLighthouse = (opts: {
    x: number;
    y: number;
    z: number;
    height: number;
    bodyColor: string;
    topBandColor: string;
    radiusBottom?: number;
  }) => {
    const lh = new THREE.Group();
    lh.position.set(opts.x, opts.y, opts.z);
    const rB = opts.radiusBottom ?? 4.2;
    const rT = rB * 0.68;

    const bodyMat = track(new THREE.MeshStandardMaterial({ color: opts.bodyColor, roughness: 0.62 }));
    const bandMat = track(new THREE.MeshStandardMaterial({ color: opts.topBandColor, roughness: 0.48 }));
    const lanternMat = track(
      new THREE.MeshStandardMaterial({
        color: '#fef08a',
        emissive: '#fbbf24',
        emissiveIntensity: 1.35,
        roughness: 0.2,
      }),
    );

    const tower = new THREE.Mesh(
      track(new THREE.CylinderGeometry(rT, rB, opts.height, 16)),
      bodyMat,
    );
    tower.position.y = opts.height * 0.5;
    lh.add(tower);

    const bandH = opts.height * 0.22;
    const band = new THREE.Mesh(
      track(new THREE.CylinderGeometry(rT * 0.96, rT * 1.04, bandH, 16)),
      bandMat,
    );
    band.position.y = opts.height - bandH * 0.52;
    lh.add(band);

    const lantern = new THREE.Mesh(
      track(new THREE.CylinderGeometry(rT * 0.72, rT * 0.72, 3.4, 12)),
      lanternMat,
    );
    lantern.position.y = opts.height + 1.7;
    lh.add(lantern);

    const roof = new THREE.Mesh(track(new THREE.ConeGeometry(rT * 0.92, 3.2, 12)), bandMat);
    roof.position.y = opts.height + 4.8;
    lh.add(roof);

    group.add(lh);
  };

  const addBeachCabins = (startZ: number, count: number, spacing: number, xPos: number) => {
    const bodyGeo = track(new THREE.BoxGeometry(2.6, 2.7, 2.2));
    const roofGeo = track(new THREE.ConeGeometry(2.05, 1.1, 4));
    roofGeo.rotateY(Math.PI / 4);
    const whiteMat = track(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.68 }));
    const stripeColors = ['#0284c7', '#dc2626', '#eab308', '#16a34a', '#ea580c'];
    const roofMats = stripeColors.map((hex) =>
      track(new THREE.MeshStandardMaterial({ color: hex, roughness: 0.55 })),
    );

    for (let i = 0; i < count; i++) {
      const z = startZ + i * spacing;
      const cabin = new THREE.Group();
      cabin.position.set(xPos, 0.85, z);
      const body = new THREE.Mesh(bodyGeo, whiteMat);
      body.position.y = 1.35;
      const roof = new THREE.Mesh(roofGeo, roofMats[i % roofMats.length]);
      roof.position.y = 3.22;
      cabin.add(body, roof);
      group.add(cabin);
    }
  };

  const addMaritimePineBelt = (count: number, minX: number, spanX: number, zMin: number, zMax: number) => {
    const trunkGeo = track(new THREE.CylinderGeometry(0.18, 0.34, 6.2, 6));
    trunkGeo.translate(0, 3.1, 0);
    const trunkMat = track(new THREE.MeshStandardMaterial({ color: '#5c412d', roughness: 0.92 }));
    const canopyGeo = track(new THREE.IcosahedronGeometry(2.8, 1));
    canopyGeo.scale(1.25, 0.48, 1.25);
    const canopyMat = track(new THREE.MeshStandardMaterial({ color: '#2b4730', roughness: 0.88 }));

    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
    const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, count * 2);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    for (let i = 0; i < count; i++) {
      const t = i / Math.max(1, count - 1);
      const hashA = Math.abs(Math.sin(i * 12.9898 + 4.14) * 43758.5453) % 1;
      const hashB = Math.abs(Math.sin(i * 78.233 + 1.91) * 43758.5453) % 1;
      const px = minX + hashA * spanX;
      const pz = THREE.MathUtils.lerp(zMin, zMax, t) + (hashB - 0.5) * 26;
      const dt = THREE.MathUtils.clamp((px - BEACH_BOUNDS.duneEdgeX) / 170, 0, 1);
      const py = Math.pow(dt, 1.38) * 14.5 + 0.4;
      const sc = 0.85 + hashB * 0.65;

      dummy.position.set(px, py - 0.3, pz);
      dummy.rotation.set(0, hashA * Math.PI * 2, -0.09);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(px + 0.3 * sc, py + 5.7 * sc, pz);
      dummy.rotation.set(0.05, hashB * Math.PI, -0.04);
      dummy.scale.set(sc * 1.15, sc * 0.9, sc * 1.1);
      dummy.updateMatrix();
      canopyInst.setMatrixAt(i * 2, dummy.matrix);

      dummy.position.set(px - 0.55 * sc, py + 4.6 * sc, pz + 0.4 * sc);
      dummy.scale.set(sc * 0.86, sc * 0.78, sc * 0.9);
      dummy.updateMatrix();
      canopyInst.setMatrixAt(i * 2 + 1, dummy.matrix);

      color.setHSL(0.32 + (hashA - 0.5) * 0.04, 0.28, 0.2 + hashB * 0.08);
      canopyInst.setColorAt(i * 2, color);
      canopyInst.setColorAt(i * 2 + 1, color);
    }

    trunkInst.instanceMatrix.needsUpdate = true;
    canopyInst.instanceMatrix.needsUpdate = true;
    if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
    trunkInst.computeBoundingSphere();
    canopyInst.computeBoundingSphere();
    group.add(trunkInst, canopyInst);
  };

  if (spotId === 'lestrevet') {
    // 1. Le Ménez-Hom (330 m) — twin iconic Finistère summits rising inland behind Plomodiern!
    addReliefMassif({
      x: 560,
      z: -240,
      width: 620,
      depth: 820,
      peakH: 138,
      baseColor: '#4a5f46',
      midColor: '#5c6b54',
      topColor: '#69727e',
      seed: 1.7,
      steepness: 1.15,
    });
    // Petit Ménez-Hom shoulder ridge extending south
    addReliefMassif({
      x: 520,
      z: 280,
      width: 480,
      depth: 620,
      peakH: 96,
      baseColor: '#4c6248',
      midColor: '#647056',
      topColor: '#767f82',
      seed: 4.2,
      steepness: 1.2,
    });

    // 2. Low, sweeping Breton hillside of Pentrez / Saint-Nic dotted with white slate-roofed houses (exact photo horizon!)
    addReliefMassif({
      x: -40,
      z: -980,
      width: 780,
      depth: 300,
      peakH: 34,
      baseColor: '#4e5446',
      midColor: '#5c614c',
      topColor: '#3f503a',
      seed: 2.3,
      steepness: 1.05,
    });
    // Distant Crozon headland extending further west across the Baie de Douarnenez
    addReliefMassif({
      x: -520,
      z: -990,
      width: 520,
      depth: 220,
      peakH: 28,
      baseColor: '#5b6c7d',
      midColor: '#667686',
      topColor: '#56696e',
      seed: 5.5,
      steepness: 1.1,
    });

    // Cluster of authentic whitewashed Breton houses with dark slate roofs perched along the Saint-Nic / Pentrez slope
    const houseWallGeo = track(new THREE.BoxGeometry(9.5, 5.2, 7.2));
    const houseRoofGeo = track(new THREE.ConeGeometry(7.2, 3.8, 4));
    houseRoofGeo.rotateY(Math.PI / 4);
    const bretonWhiteMat = track(new THREE.MeshStandardMaterial({ color: '#ecece6', roughness: 0.72 }));
    const bretonCreamMat = track(new THREE.MeshStandardMaterial({ color: '#dcd7ca', roughness: 0.78 }));
    const slateRoofMat = track(new THREE.MeshStandardMaterial({ color: '#2b3440', roughness: 0.72 }));

    const villageHouses: Array<[number, number, number, number]> = [
      [-175, 8.5, -915, 0.95],
      [-142, 11.0, -922, 1.1],
      [-114, 13.2, -912, 0.9],
      [-86, 15.0, -925, 1.15],
      [-55, 16.5, -918, 1.0],
      [-28, 17.8, -930, 1.2],
      [4, 17.2, -920, 0.95],
      [34, 15.8, -914, 1.1],
      [66, 14.2, -926, 0.92],
      [98, 13.0, -916, 1.05],
      [130, 11.4, -922, 0.9],
      [-98, 18.4, -948, 1.05],
      [-42, 20.5, -955, 1.15],
      [18, 19.6, -948, 1.0],
      [78, 17.2, -952, 0.95],
      [-155, 12.2, -942, 0.88],
      [-12, 14.5, -898, 0.92],
      [48, 12.8, -896, 1.0],
    ];

    villageHouses.forEach(([hx, hy, hz, sc], idx) => {
      const hGrp = new THREE.Group();
      hGrp.position.set(hx, hy, hz);
      hGrp.scale.setScalar(sc);
      const wall = new THREE.Mesh(houseWallGeo, idx % 3 === 0 ? bretonCreamMat : bretonWhiteMat);
      wall.position.y = 2.6;
      const roof = new THREE.Mesh(houseRoofGeo, slateRoofMat);
      roof.position.y = 7.0;
      hGrp.add(wall, roof);
      group.add(hGrp);
    });

    // Small Breton stone church bell tower rising subtly among the Pentrez / Saint-Nic houses
    const steepleGroup = new THREE.Group();
    steepleGroup.position.set(-46, 20.5, -946);
    const towerBase = new THREE.Mesh(track(new THREE.BoxGeometry(7.2, 12.5, 7.2)), bretonCreamMat);
    towerBase.position.y = 6.25;
    const spire = new THREE.Mesh(track(new THREE.ConeGeometry(4.4, 11.5, 4)), slateRoofMat);
    spire.rotation.y = Math.PI / 4;
    spire.position.y = 18.0;
    steepleGroup.add(towerBase, spire);
    group.add(steepleGroup);

    // 3. Falaises de Pentrez / Cap Sizun closing the South bay
    addReliefMassif({
      x: -105,
      z: 1060,
      width: 600,
      depth: 290,
      peakH: 38,
      baseColor: '#53585e',
      midColor: '#766955',
      topColor: '#4d6346',
      seed: 3.1,
    });

    // 4. Base du Char à Voile du Bout du Monde (CVBM) & Cale d'accès at Lestrevet dune edge!
    const baseGroup = new THREE.Group();
    baseGroup.position.set(BEACH_BOUNDS.duneEdgeX + 8, 0.55, 22);

    const slipMat = track(new THREE.MeshStandardMaterial({ color: '#b8b2a6', roughness: 0.9 }));
    const slipway = new THREE.Mesh(track(new THREE.BoxGeometry(22, 0.45, 7.5)), slipMat);
    slipway.position.set(-10, -0.1, 0);
    slipway.rotation.z = 0.04;
    baseGroup.add(slipway);

    // Timber Breton sailing club cabin (slate blue-grey cladding + pitched roof + orange/yellow fascia)
    const woodMat = track(new THREE.MeshStandardMaterial({ color: '#2b3d52', roughness: 0.78 }));
    const trimMat = track(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.55 }));
    const roofMat = track(new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.65 }));
    const accentMat = track(new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.48 }));
    const goldMat = track(new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.45 }));

    const cabin = new THREE.Mesh(track(new THREE.BoxGeometry(8.2, 3.6, 13.5)), woodMat);
    cabin.position.set(4.5, 1.8, 0);
    cabin.castShadow = true;
    baseGroup.add(cabin);

    const fascia = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.42, 13.6)), goldMat);
    fascia.position.set(0.36, 3.2, 0);
    baseGroup.add(fascia);

    const door = new THREE.Mesh(track(new THREE.BoxGeometry(0.2, 2.4, 3.4)), trimMat);
    door.position.set(0.36, 1.2, 0);
    baseGroup.add(door);

    const roof = new THREE.Mesh(track(new THREE.BoxGeometry(9.4, 0.55, 14.4)), roofMat);
    roof.position.set(4.5, 3.85, 0);
    roof.rotation.z = -0.12;
    baseGroup.add(roof);

    // Beach club flag pole with orange/yellow CVBM oriflamme
    const poleMat = track(new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.7, roughness: 0.3 }));
    const pole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.06, 0.08, 7.2, 8)), poleMat);
    pole.position.set(-1.5, 3.6, -8.5);
    const flag = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 2.2, 0.9)), accentMat);
    flag.position.set(-1.5, 5.9, -9.0);
    baseGroup.add(pole, flag);

    group.add(baseGroup);
    addMaritimePineBelt(20, BEACH_BOUNDS.duneEdgeX + 86, 85, -720, 720);
  } else if (spotId === 'st_brevin') {
    // Dense Maritime Pine Forest along Saint-Brevin-les-Pins dunes
    addMaritimePineBelt(76, BEACH_BOUNDS.duneEdgeX + 54, 118, -900, 900);

    // Iconic Pont de Saint-Nazaire spanning the Loire estuary to the North!
    const bridge = new THREE.Group();
    bridge.position.set(-140, 0, -960);

    const steelMat = track(new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.42, metalness: 0.55 }));
    const concreteMat = track(new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.85 }));

    // Sweeping bridge deck curve across the estuary
    const deckCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(340, 12, 0),
      new THREE.Vector3(140, 34, 0),
      new THREE.Vector3(0, 56, 0),
      new THREE.Vector3(-140, 34, 0),
      new THREE.Vector3(-340, 12, 0),
    ]);
    const deckGeo = track(new THREE.TubeGeometry(deckCurve, 32, 3.2, 6, false));
    deckGeo.scale(1, 0.45, 2.2);
    bridge.add(new THREE.Mesh(deckGeo, concreteMat));

    // Twin iconic A-frame cable-stayed pylons (130m scaled to visual horizon proportion)
    const pylonGeo = track(new THREE.CylinderGeometry(1.6, 2.8, 108, 8));
    for (const px of [-92, 92]) {
      const legL = new THREE.Mesh(pylonGeo, steelMat);
      legL.position.set(px, 54, -9);
      legL.rotation.x = 0.14;
      const legR = new THREE.Mesh(pylonGeo, steelMat);
      legR.position.set(px, 54, 9);
      legR.rotation.x = -0.14;
      bridge.add(legL, legR);

      // Stay cables fanning down to the deck
      for (const span of [-75, -50, -25, 25, 50, 75]) {
        const cableCurve = new THREE.LineCurve3(
          new THREE.Vector3(px, 100, 0),
          new THREE.Vector3(px + span, 44, 0),
        );
        bridge.add(new THREE.Mesh(track(new THREE.TubeGeometry(cableCurve, 2, 0.32, 5, false)), steelMat));
      }
    }
    group.add(bridge);
  } else if (spotId === 'berck') {
    // Iconic Phare de Berck-sur-Mer + Côte d'Opale esplanade & beach cabins + Authie dunes
    addLighthouse({
      x: BEACH_BOUNDS.duneEdgeX + 46,
      y: 4.5,
      z: -190,
      height: 38,
      bodyColor: '#f8fafc',
      topBandColor: '#dc2626',
      radiusBottom: 4.8,
    });
    addBeachCabins(-120, 16, 15, BEACH_BOUNDS.duneEdgeX + 12);
    // Low rolling sand dunes of Baie d'Authie to the south
    addReliefMassif({
      x: 240,
      z: 740,
      width: 340,
      depth: 520,
      peakH: 24,
      baseColor: '#d2bf98',
      midColor: '#8d9269',
      topColor: '#6f7e58',
      seed: 6.1,
    });
  } else if (spotId === 'st_jean_monts') {
    // Dense Vendée pine forest
    addMaritimePineBelt(68, BEACH_BOUNDS.duneEdgeX + 58, 112, -880, 880);

    // Iconic Estacade en bois (wooden pier) jutting into the Atlantic ocean!
    const pier = new THREE.Group();
    pier.position.set(BEACH_BOUNDS.seaEdgeX - 85, 3.8, -260);
    const woodMat = track(new THREE.MeshStandardMaterial({ color: '#7c5d3b', roughness: 0.88 }));
    const railMat = track(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.6 }));

    const deck = new THREE.Mesh(track(new THREE.BoxGeometry(220, 0.55, 6.2)), woodMat);
    pier.add(deck);
    for (const side of [-2.9, 2.9]) {
      const rail = new THREE.Mesh(track(new THREE.BoxGeometry(220, 0.25, 0.18)), railMat);
      rail.position.set(0, 1.15, side);
      pier.add(rail);
    }
    const pilingGeo = track(new THREE.CylinderGeometry(0.28, 0.34, 8.5, 8));
    for (let x = -100; x <= 100; x += 14) {
      for (const pz of [-2.4, 2.4]) {
        const pile = new THREE.Mesh(pilingGeo, woodMat);
        pile.position.set(x, -4.1, pz);
        pier.add(pile);
      }
    }
    group.add(pier);

    // Distant silhouette of Île d'Yeu on the western sea horizon
    addReliefMassif({
      x: -690,
      z: 180,
      width: 140,
      depth: 520,
      peakH: 18,
      baseColor: '#7b92a6',
      midColor: '#879cae',
      topColor: '#91a5b5',
      seed: 8.2,
    });
  } else if (spotId === 'quiberon') {
    // Iconic Fort de Penthièvre perched on dark granite promontory at the South end of the isthmus!
    addReliefMassif({
      x: -40,
      z: 860,
      width: 440,
      depth: 260,
      peakH: 34,
      baseColor: '#484d54',
      midColor: '#666158',
      topColor: '#56694a',
      seed: 3.9,
    });
    const fortMat = track(new THREE.MeshStandardMaterial({ color: '#9a9385', roughness: 0.88 }));
    const fortRoof = track(new THREE.MeshStandardMaterial({ color: '#3b4252', roughness: 0.7 }));
    const fort = new THREE.Group();
    fort.position.set(-20, 22, 835);
    const rampart = new THREE.Mesh(track(new THREE.BoxGeometry(46, 12, 34)), fortMat);
    const keep = new THREE.Mesh(track(new THREE.BoxGeometry(22, 11, 16)), fortMat);
    keep.position.y = 11;
    const roof = new THREE.Mesh(track(new THREE.ConeGeometry(16, 6, 4)), fortRoof);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 19.5;
    fort.add(rampart, keep, roof);
    group.add(fort);

    // Distant Belle-Île-en-Mer & Côte Sauvage granite islets offshore
    addReliefMassif({
      x: -660,
      z: -140,
      width: 180,
      depth: 620,
      peakH: 26,
      baseColor: '#6e8496',
      midColor: '#7a8ea0',
      topColor: '#8496a3',
      seed: 9.4,
    });
    addMaritimePineBelt(22, BEACH_BOUNDS.duneEdgeX + 82, 80, -680, 480);
  } else if (spotId === 'omaha') {
    // Sweeping grassy Normandy coastal bluffs (Falaises d'Arromanches / Omaha) behind the beach!
    addReliefMassif({
      x: 340,
      z: -320,
      width: 380,
      depth: 940,
      peakH: 58,
      baseColor: '#7d735f',
      midColor: '#6d7a55',
      topColor: '#567248',
      seed: 2.8,
      steepness: 0.9,
    });
    addReliefMassif({
      x: 330,
      z: 460,
      width: 360,
      depth: 860,
      peakH: 54,
      baseColor: '#7d735f',
      midColor: '#6d7a55',
      topColor: '#567248',
      seed: 5.1,
      steepness: 0.9,
    });

    // Evocative offshore Phoenix caissons (Arromanches / Mulberry harbour silhouettes)
    const caissonMat = track(new THREE.MeshStandardMaterial({ color: '#7a8086', roughness: 0.92 }));
    const caissonGeo = track(new THREE.BoxGeometry(16, 7.5, 42));
    for (let i = 0; i < 6; i++) {
      const c = new THREE.Mesh(caissonGeo, caissonMat);
      c.position.set(BEACH_BOUNDS.seaEdgeX - 210 - (i % 2) * 35, 2.2, -340 + i * 118);
      c.rotation.y = 0.08 * (i - 2.5);
      group.add(c);
    }
  } else if (spotId === 'le_touquet') {
    // Historic red-brick Phare de la Canche rising over Le Touquet pine forest + beach cabins
    addMaritimePineBelt(60, BEACH_BOUNDS.duneEdgeX + 64, 110, -860, 860);
    addLighthouse({
      x: BEACH_BOUNDS.duneEdgeX + 108,
      y: 8.5,
      z: 40,
      height: 46,
      bodyColor: '#9f3e2d',
      topBandColor: '#f8fafc',
      radiusBottom: 5.2,
    });
    addBeachCabins(-160, 18, 16, BEACH_BOUNDS.duneEdgeX + 12);
    addReliefMassif({
      x: 240,
      z: -860,
      width: 380,
      depth: 440,
      peakH: 28,
      baseColor: '#d4c19a',
      midColor: '#8d9268',
      topColor: '#687a53',
      seed: 7.4,
    });
  }

  return {
    group,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
