import * as THREE from 'three';
import { CHASSIS_SPECS } from './catalog';
import { createBraidedRopeTexture, createSailTexture } from './textures';
import type { AutoReleaseState, ChassisId, SailFlowState, YachtSpec } from './types';

export interface SleekVectorArrow3D {
  group: THREE.Group;
  shaft: THREE.Mesh;
  head: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
}

export interface YachtRigHandles {
  root: THREE.Group;
  heelPivot: THREE.Group;
  bodyGroup: THREE.Group;
  pilotHeadGroup: THREE.Group;
  hullMat: THREE.MeshPhysicalMaterial;
  seatMat: THREE.MeshStandardMaterial;
  axleMesh: THREE.Mesh;
  axleBasePositions: Float32Array;
  frontSteerAxis: THREE.Group;
  frontFork: THREE.Group;
  frontWheel: THREE.Mesh;
  leftRearWheel: THREE.Mesh;
  rightRearWheel: THREE.Mesh;
  palonnierGroup: THREE.Group;
  palonnierBar: THREE.Mesh;
  tieRodLeft: THREE.Mesh;
  tieRodRight: THREE.Mesh;
  tieRodJoints: THREE.Mesh[];
  leftLegGroup: THREE.Group;
  rightLegGroup: THREE.Group;
  rightArmGroup: THREE.Group;
  leftArmGroup: THREE.Group;
  bowTelltalePivot: THREE.Group;
  mastPivot: THREE.Group;
  mastMesh: THREE.Mesh;
  mastBasePositions: Float32Array;
  boomPivot: THREE.Group;
  sailMesh: THREE.Mesh;
  sailBasePositions: Float32Array;
  battenTipMeshes: THREE.Mesh[];
  battenRodMeshes: THREE.Mesh[];
  wingFlapPivot: THREE.Group | null;
  telltalePivot: THREE.Group;
  sailPenonLeft: THREE.Mesh;
  sailPenonRight: THREE.Mesh;
  sailPenonUpperLeft: THREE.Mesh;
  sailPenonUpperRight: THREE.Mesh;
  clewBlockGroup: THREE.Group;
  clewSheave: THREE.Mesh;
  clewBecketAnchor: THREE.Object3D;
  clewSheaveAnchor: THREE.Object3D;
  mastFootBlockGroup: THREE.Group;
  mastFootSheave: THREE.Mesh;
  mastFootAnchor: THREE.Object3D;
  cockpitTurretGroup: THREE.Group;
  cockpitSheave: THREE.Mesh;
  cockpitPulleyAnchor: THREE.Object3D;
  cunninghamRope: THREE.Mesh;
  sheetSpanA: THREE.Mesh[];
  sheetSpanB: THREE.Mesh[];
  sheetSpanC: THREE.Mesh[];
  sheetSpanD: THREE.Mesh[];
  sheetTailSegs: THREE.Mesh[];
  sheetRopeSegments: THREE.Mesh[];
  sheetRopeLine: THREE.Line;
  ropeTexture: THREE.CanvasTexture | null;
  boomTackleAnchor: THREE.Object3D;
  pilotHandAnchor: THREE.Object3D;
  autoReleaseServoArm: THREE.Mesh;
  ledGreenMat: THREE.MeshStandardMaterial;
  ledRedMat: THREE.MeshStandardMaterial;
  contactShadow: THREE.Mesh;
  sailWindArrows: SleekVectorArrow3D[];
  sailArrowPins: THREE.Mesh[];
  windTriangleGroup: THREE.Group;
  trueWindVecArrow: SleekVectorArrow3D;
  speedWindVecArrow: SleekVectorArrow3D;
  apparentWindVecArrow: SleekVectorArrow3D;
  trueWindLabel: THREE.Sprite;
  speedWindLabel: THREE.Sprite;
  apparentWindLabel: THREE.Sprite;
  sailMastHeightM: number;
  sailBoomLengthM: number;
  isSweptFootRig: boolean;
  prevSheetTrim: number;
  sheaveSpinRad: number;
  vectorsGroup: THREE.Group;
  dispose: () => void;
}

const _upAxis = new THREE.Vector3(0, 1, 0);
const _fwdAxis = new THREE.Vector3(0, 0, 1);
const _segDir = new THREE.Vector3();
const _segMid = new THREE.Vector3();
const _segQuat = new THREE.Quaternion();
const _vecDir = new THREE.Vector3();
const _vecQuat = new THREE.Quaternion();
const _sailArrowColor = new THREE.Color('#22c55e');

const SAIL_ARROW_TIERS = [
  { v: 0.27, lenScale: 1.0, phase: 0.0 },
  { v: 0.51, lenScale: 1.08, phase: 2.1 },
  { v: 0.74, lenScale: 0.90, phase: 4.2 },
] as const;

function createWindVectorLabelSprite(
  text: string,
  bgColor: string,
  borderColor: string,
  track: <T extends { dispose: () => void }>(item: T) => T,
): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 72;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const r = 18;
    const x = 10;
    const y = 10;
    const w = canvas.width - 20;
    const h = canvas.height - 20;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    ctx.fillStyle = bgColor;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = borderColor;
    ctx.stroke();

    ctx.font = '800 28px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 1);
  }
  const tex = track(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = track(
    new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    }),
  );
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.12, 0.315, 1);
  sprite.renderOrder = 22;
  return sprite;
}

function buildSleekShaftGeometry(): THREE.BufferGeometry {
  // Ultra-sleek tapered crossed-fin blade matching the beach wind arrows (unit length 0..1 along +Y)
  const positions: number[] = [];
  const indices: number[] = [];
  const pushQuad = (
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    dx: number, dy: number, dz: number,
  ) => {
    const base = positions.length / 3;
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  const wTail = 0.022;
  const wNeck = 0.044;
  // Horizontal fin (XY plane) + orthogonal crossed fin (ZY plane) so razor-sharp from EVERY camera angle
  pushQuad(-wTail, 0, 0, wTail, 0, 0, wNeck, 1, 0, -wNeck, 1, 0);
  pushQuad(0, 0, -wTail, 0, 0, wTail, 0, 1, wNeck, 0, 1, -wNeck);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  return geo;
}

function buildSleekHeadGeometry(): THREE.BufferGeometry {
  // Sharp swept notched arrowhead matching buildWindArrowGeometry on the beach (0..0.38 along +Y)
  const positions: number[] = [];
  const indices: number[] = [];
  const pushTri = (
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
  ) => {
    const base = positions.length / 3;
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    indices.push(base, base + 1, base + 2);
  };

  const tipY = 0.38;
  const notchY = 0.06;
  const wingY = 0.0;
  const wingW = 0.165;

  // Horizontal swept wings (XY plane)
  pushTri(0, tipY, 0, -wingW, wingY, 0, 0, notchY, 0);
  pushTri(0, tipY, 0, 0, notchY, 0, wingW, wingY, 0);

  // Vertical crossed swept fins (ZY plane)
  pushTri(0, tipY, 0, 0, wingY, -wingW * 0.85, 0, notchY, 0);
  pushTri(0, tipY, 0, 0, notchY, 0, 0, wingY, wingW * 0.85);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  return geo;
}

function updateSleekVectorArrow(
  arrow: SleekVectorArrow3D,
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  length: number,
  widthScale = 0.68,
): void {
  const mag = Math.hypot(dx, dy, dz);
  if (mag < 1e-4 || length < 0.18) {
    arrow.group.visible = false;
    return;
  }
  arrow.group.visible = true;
  const nx = dx / mag;
  const ny = dy / mag;
  const nz = dz / mag;

  arrow.group.position.set(ox, oy, oz);
  _vecDir.set(nx, ny, nz);
  _vecQuat.setFromUnitVectors(_upAxis, _vecDir);
  arrow.group.quaternion.copy(_vecQuat);

  const headLen = Math.min(0.24 * widthScale, length * 0.44);
  const headScale = headLen / 0.38;
  const shaftLen = Math.max(0.06, length - headLen + 0.05 * headScale);

  arrow.shaft.scale.set(widthScale, shaftLen, widthScale);
  arrow.shaft.position.set(0, 0, 0);
  arrow.head.scale.set(headScale, headScale, headScale);
  arrow.head.position.set(0, shaftLen - 0.05 * headScale, 0);
}

function orientCylinderBetween(
  mesh: THREE.Mesh,
  a: THREE.Vector3,
  b: THREE.Vector3,
  radiusScale = 1,
): void {
  _segDir.subVectors(b, a);
  const len = _segDir.length();
  if (len < 0.002) {
    mesh.visible = false;
    return;
  }
  mesh.visible = true;
  _segMid.addVectors(a, b).multiplyScalar(0.5);
  mesh.position.copy(_segMid);
  _segDir.divideScalar(len);
  _segQuat.setFromUnitVectors(_upAxis, _segDir);
  mesh.quaternion.copy(_segQuat);
  mesh.scale.set(radiusScale, len, radiusScale);
}

const SAIL_SEGS_U = 14;
const SAIL_SEGS_V = 24;

// 6 full-length batten normalized heights (matching the 6 battens in textures.ts & real Seagull Ludic photo!)
const BATTEN_V_STATIONS = [0.06, 0.21, 0.37, 0.54, 0.70, 0.86] as const;

const _tmpV0 = new THREE.Vector3();
const _tmpV1 = new THREE.Vector3();
const _tmpV2 = new THREE.Vector3();
const _tmpV3 = new THREE.Vector3();
const _tmpV4 = new THREE.Vector3();
const _tmpMid = new THREE.Vector3();
const _tmpPtA = new THREE.Vector3();
const _tmpPtB = new THREE.Vector3();
const _tmpLook = new THREE.Vector3();
const _tmpQuat = new THREE.Quaternion();
const _tmpAxis = new THREE.Vector3();
const _downAxis = new THREE.Vector3(0, -1, 0);

function computeSailPointRest(
  u: number,
  v: number,
  mastHeight: number,
  boomLength: number,
  sweptFoot: boolean,
): { y: number; z: number } {
  const sailH = mastHeight - 0.52;
  // Swept high-cut foot (bordure échancrée Seagull Ludic): rises from tack (u=0) up to clew (u=1)
  // Compensates for ~11.5° aft mast rake so the clew block sits cleanly above the pilot & roll hoop like the real photo!
  const footLift = sweptFoot ? Math.pow(u, 0.92) * Math.min(0.94, boomLength * 0.42) : 0;
  // Smoothly blend foot rise toward the top so upper battens fan gently like the real photo
  const footBlend = Math.pow(1 - v, 1.35);
  const y = v * sailH + footLift * footBlend;

  // Authentic high-aspect elliptical head + generous full-batten roach
  const headRound = Math.pow(Math.max(0, 1 - v), 0.58);
  const roach = Math.sin(v * Math.PI) * 0.24 * boomLength;
  const topCap = v > 0.92 ? Math.cos(((v - 0.92) / 0.08) * (Math.PI * 0.45)) : 1;
  const chord = (boomLength * 0.86 * headRound + roach + 0.14) * topCap;
  const luffZ = Math.pow(v, 2.0) * 0.24;
  return { y, z: luffZ + u * chord };
}

function buildSailGeometry(
  mastHeight: number,
  boomLength: number,
  sweptFoot: boolean,
): THREE.BufferGeometry {
  const geom = new THREE.BufferGeometry();
  const vertCount = (SAIL_SEGS_U + 1) * (SAIL_SEGS_V + 1);
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);

  let pIdx = 0;
  let uvIdx = 0;
  for (let iv = 0; iv <= SAIL_SEGS_V; iv++) {
    const v = iv / SAIL_SEGS_V;
    for (let iu = 0; iu <= SAIL_SEGS_U; iu++) {
      const u = iu / SAIL_SEGS_U;
      const pt = computeSailPointRest(u, v, mastHeight, boomLength, sweptFoot);
      positions[pIdx++] = 0;
      positions[pIdx++] = pt.y;
      positions[pIdx++] = pt.z;
      uvs[uvIdx++] = u;
      uvs[uvIdx++] = 1 - v;
    }
  }

  const indices: number[] = [];
  const row = SAIL_SEGS_U + 1;
  for (let iv = 0; iv < SAIL_SEGS_V; iv++) {
    for (let iu = 0; iu < SAIL_SEGS_U; iu++) {
      const a = iv * row + iu;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds a genuinely tapered tubular mast (thicker at stainless mast-step, slender at head)
 * so the Seagull Ludic composite/anodized mast silhouette matches the real beach photo.
 */
function buildTaperedMastGeometry(
  curve: THREE.CatmullRomCurve3,
  tubularSegments: number,
  baseRadius: number,
  tipRadius: number,
  radialSegments = 12,
): THREE.BufferGeometry {
  const geom = new THREE.TubeGeometry(curve, tubularSegments, 1.0, radialSegments, false);
  const pos = geom.attributes.position as THREE.BufferAttribute;
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const center = new THREE.Vector3();
  const offset = new THREE.Vector3();

  const ringStride = radialSegments + 1;
  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, center);
    // Smooth nonlinear composite mast taper: stout lower 35%, graceful taper to slender tip
    const radius = THREE.MathUtils.lerp(baseRadius, tipRadius, Math.pow(t, 1.18));
    for (let j = 0; j < ringStride; j++) {
      const idx = i * ringStride + j;
      offset.fromBufferAttribute(pos, idx).sub(center).multiplyScalar(radius).add(center);
      pos.setXYZ(idx, offset.x, offset.y, offset.z);
    }
  }
  void frames;
  geom.computeVertexNormals();
  return geom;
}

interface MarinePulleyBuildResult {
  group: THREE.Group;
  sheave: THREE.Mesh;
  becketAnchor: THREE.Object3D;
  sheaveAnchor: THREE.Object3D;
}

/**
 * Constructs a multi-part Harken/Ronstan-style marine pulley block with sculpted side cheeks,
 * grooved metallic spinning sheave, bronze bearing race, stainless swivel shackle, optional becket,
 * and optional twin-jaw serrated cam cleat + stainless wire fairlead!
 */
function buildMarinePulleyBlock(
  track: <T extends { dispose: () => void }>(item: T) => T,
  materials: {
    cheekMat: THREE.Material;
    sheaveMat: THREE.Material;
    alloyMat: THREE.Material;
    brassMat: THREE.Material;
    accentMat: THREE.Material;
  },
  opts: {
    sheaveRadius: number;
    hasBecket?: boolean;
    hasCamCleat?: boolean;
    isGhost?: boolean;
  },
): MarinePulleyBuildResult {
  const { sheaveRadius: r, hasBecket = false, hasCamCleat = false, isGhost = false } = opts;
  const group = new THREE.Group();

  // 1. Grooved CNC metallic sheave wheel (réa cannelé) — spins on X axis!
  const sheaveProfile: THREE.Vector2[] = [
    new THREE.Vector2(r * 0.24, -r * 0.36),
    new THREE.Vector2(r * 0.98, -r * 0.36),
    new THREE.Vector2(r * 0.72, -r * 0.14),
    new THREE.Vector2(r * 0.68, 0),
    new THREE.Vector2(r * 0.72, r * 0.14),
    new THREE.Vector2(r * 0.98, r * 0.36),
    new THREE.Vector2(r * 0.24, r * 0.36),
  ];
  const sheaveGeo = track(new THREE.LatheGeometry(sheaveProfile, 22));
  sheaveGeo.rotateZ(Math.PI / 2);
  const sheave = new THREE.Mesh(sheaveGeo, materials.sheaveMat);
  sheave.castShadow = !isGhost;

  // Radial spoke notches on the sheave face so rotation is unmistakably visible as you border/choquer!
  const notchGeo = track(new THREE.BoxGeometry(r * 0.74, r * 1.48, r * 0.14));
  for (let k = 0; k < 3; k++) {
    const notch = new THREE.Mesh(notchGeo, materials.brassMat);
    notch.rotation.x = (k * Math.PI) / 3;
    sheave.add(notch);
  }
  group.add(sheave);

  // Central stainless axle rivet & bronze bearing race
  const axleGeo = track(new THREE.CylinderGeometry(r * 0.22, r * 0.22, r * 1.16, 12));
  axleGeo.rotateZ(Math.PI / 2);
  const axleMesh = new THREE.Mesh(axleGeo, materials.alloyMat);
  group.add(axleMesh);

  // 2. Twin contoured anodized side cheek plates (joues de poulie)
  const cheekShape = new THREE.Shape();
  cheekShape.absarc(0, 0, r * 1.12, Math.PI, Math.PI * 2, false);
  cheekShape.lineTo(r * 0.68, r * 1.38);
  cheekShape.quadraticCurveTo(0, r * 1.66, -r * 0.68, r * 1.38);
  cheekShape.closePath();

  const cheekGeo = track(
    new THREE.ExtrudeGeometry(cheekShape, {
      depth: r * 0.16,
      bevelEnabled: true,
      bevelThickness: r * 0.04,
      bevelSize: r * 0.04,
      bevelSegments: 2,
    }),
  );
  cheekGeo.rotateY(Math.PI / 2);
  cheekGeo.translate(-r * 0.08, 0, 0);

  for (const side of [-1, 1] as const) {
    const cheek = new THREE.Mesh(cheekGeo, materials.cheekMat);
    cheek.position.x = side * r * 0.44;
    cheek.castShadow = !isGhost;
    group.add(cheek);
  }

  // Stainless swivel head & D-shackle (manille inox) at top (+Y)
  const swivelCollarGeo = track(new THREE.CylinderGeometry(r * 0.24, r * 0.3, r * 0.36, 10));
  const swivelCollar = new THREE.Mesh(swivelCollarGeo, materials.alloyMat);
  swivelCollar.position.y = r * 1.56;
  group.add(swivelCollar);

  const shackleGeo = track(new THREE.TorusGeometry(r * 0.42, r * 0.1, 8, 16, Math.PI * 1.35));
  const shackle = new THREE.Mesh(shackleGeo, materials.alloyMat);
  shackle.position.y = r * 1.94;
  shackle.rotation.z = -Math.PI * 0.175;
  group.add(shackle);

  // Optional Becket loop (ringot de poulie) at bottom (-Y) for dead-end rope knot
  const becketAnchor = new THREE.Object3D();
  becketAnchor.position.set(0, -r * 1.25, 0);
  group.add(becketAnchor);

  if (hasBecket) {
    const becketLoopGeo = track(new THREE.TorusGeometry(r * 0.34, r * 0.09, 8, 14));
    becketLoopGeo.rotateY(Math.PI / 2);
    const becketLoop = new THREE.Mesh(becketLoopGeo, materials.alloyMat);
    becketLoop.position.y = -r * 1.18;
    group.add(becketLoop);

    // Tied stopper knot collar on becket
    const knotGeo = track(new THREE.SphereGeometry(r * 0.3, 10, 8));
    const knot = new THREE.Mesh(knotGeo, materials.accentMat);
    knot.position.y = -r * 1.46;
    group.add(knot);
  }

  // Optional Twin-Jaw Cam Cleat (taquet coinceur) + Stainless Fairlead Bridge on Cockpit Turret
  if (hasCamCleat) {
    const basePlateGeo = track(new THREE.BoxGeometry(r * 1.75, r * 0.24, r * 1.45));
    const basePlate = new THREE.Mesh(basePlateGeo, materials.alloyMat);
    basePlate.position.set(0, -r * 0.62, r * 1.48);
    basePlate.rotation.x = 0.24;
    group.add(basePlate);

    // Twin serrated cam jaws (mâchoires du taquet coinceur)
    const jawGeo = track(new THREE.CylinderGeometry(r * 0.42, r * 0.44, r * 0.46, 12));
    for (const side of [-1, 1] as const) {
      const jaw = new THREE.Mesh(jawGeo, materials.cheekMat);
      jaw.position.set(side * r * 0.46, -r * 0.32, r * 1.56);
      jaw.scale.set(0.85, 1, 1.35);
      group.add(jaw);

      const cap = new THREE.Mesh(
        track(new THREE.CylinderGeometry(r * 0.18, r * 0.18, r * 0.52, 8)),
        materials.accentMat,
      );
      cap.position.set(side * r * 0.46, -r * 0.3, r * 1.56);
      group.add(cap);
    }

    // Stainless wire fairlead arch (pontet guide-écoute)
    const fairleadGeo = track(new THREE.TorusGeometry(r * 0.56, r * 0.08, 8, 14, Math.PI));
    const fairlead = new THREE.Mesh(fairleadGeo, materials.alloyMat);
    fairlead.position.set(0, -r * 0.46, r * 2.1);
    group.add(fairlead);
  }

  const sheaveAnchor = new THREE.Object3D();
  sheaveAnchor.position.set(0, 0, 0);
  group.add(sheaveAnchor);

  return { group, sheave, becketAnchor, sheaveAnchor };
}

type RopeClearanceMode = 'none' | 'overhead' | 'cockpit_hand' | 'cockpit_tail';

function applyRopeChassisClearance(
  pt: THREE.Vector3,
  t: number,
  mode: RopeClearanceMode,
  passSide: number,
  bodyLiftY: number,
): void {
  if (mode === 'none') return;
  // Blend clearance smoothly to 0 at endpoints so the rope meets pulley sheaves & hands cleanly
  const env = Math.sin(t * Math.PI);
  if (env <= 0.001) return;

  if (mode === 'cockpit_tail') {
    // Keep coiled tail resting cleanly on top of the bucket seat cushion, never poking beneath the hull
    const minTailY = 0.455 + bodyLiftY;
    if (pt.y < minTailY) pt.y = minTailY;
    return;
  }

  if (mode === 'cockpit_hand') {
    const minHandY = 0.445 + bodyLiftY;
    if (pt.y < minHandY) pt.y = minHandY;
    return;
  }

  // Overhead purchase spans (Clew <-> Mast-Foot / Cockpit Turret):
  // Guarantee full clearance above the fiberglass seat, side rails, pilot & rear roll hoop at every boom angle!
  const z = pt.z;
  const absX = Math.abs(pt.x);

  // 1) Never dip below the cockpit floor / side rails / rear axle anywhere along the hull length
  if (z > -0.32 && z < 1.05 && absX < 0.56) {
    const zRampFront = THREE.MathUtils.smoothstep(z, -0.32, -0.05);
    const zRampBack = 1 - THREE.MathUtils.smoothstep(z, 0.88, 1.05);
    const xBelt = 1 - THREE.MathUtils.smoothstep(absX, 0.34, 0.56);
    const railClearY = 0.44 + bodyLiftY + 0.1 * zRampFront * zRampBack * xBelt;
    if (pt.y < railClearY) {
      pt.y = THREE.MathUtils.lerp(pt.y, railClearY, env);
    }
  }

  // 2) Clear the reclined backrest, pilot's helmet/shoulders, and rear safety roll hoop (z in [0.12, 0.96])
  if (z > 0.12 && z < 0.96 && absX < 0.36) {
    const zHead =
      THREE.MathUtils.smoothstep(z, 0.12, 0.46) * (1 - THREE.MathUtils.smoothstep(z, 0.84, 0.96));
    const xCenter = 1 - THREE.MathUtils.smoothstep(absX, 0.16, 0.36);

    // If the sail is centered (e.g. parked head-to-wind at rest), deflect smoothly past the leeward side of the helmet
    if (pt.y < 1.04 + bodyLiftY && absX < 0.24) {
      const targetSideX = passSide * (0.24 + 0.03 * zHead);
      const sideBlend = zHead * env * (1 - THREE.MathUtils.smoothstep(absX, 0.12, 0.24));
      pt.x = THREE.MathUtils.lerp(pt.x, targetSideX, sideBlend);
    }

    // And lift clear above backrest / roll hoop crest when crossing near the centerline
    const targetOverY = (0.56 + 0.48 * zHead) + bodyLiftY;
    const overBlend = zHead * xCenter * env;
    if (pt.y < targetOverY && overBlend > 0.01) {
      pt.y = THREE.MathUtils.lerp(pt.y, targetOverY, overBlend);
    }
  }
}

function orientCatenarySpan(
  segments: THREE.Mesh[],
  start: THREE.Vector3,
  end: THREE.Vector3,
  sagM: number,
  flutterAmp: number,
  timeSec: number,
  phaseOffset: number,
  radiusScale = 1.0,
  clearanceMode: RopeClearanceMode = 'none',
  passSide = 1,
  bodyLiftY = 0,
): void {
  const n = segments.length;
  if (n === 0) return;
  for (let i = 0; i < n; i++) {
    const t0 = i / n;
    const t1 = (i + 1) / n;

    const w0 = 4 * t0 * (1 - t0);
    const w1 = 4 * t1 * (1 - t1);

    _tmpPtA.lerpVectors(start, end, t0);
    _tmpPtA.y -= sagM * w0;
    if (flutterAmp > 0.001) {
      _tmpPtA.x += Math.sin(timeSec * 14 + t0 * 5 + phaseOffset) * flutterAmp * w0;
    }
    applyRopeChassisClearance(_tmpPtA, t0, clearanceMode, passSide, bodyLiftY);

    _tmpPtB.lerpVectors(start, end, t1);
    _tmpPtB.y -= sagM * w1;
    if (flutterAmp > 0.001) {
      _tmpPtB.x += Math.sin(timeSec * 14 + t1 * 5 + phaseOffset) * flutterAmp * w1;
    }
    applyRopeChassisClearance(_tmpPtB, t1, clearanceMode, passSide, bodyLiftY);

    orientCylinderBetween(segments[i], _tmpPtA, _tmpPtB, radiusScale);
  }
}

function buildF50WingElementGeometry(
  height: number,
  chordRoot: number,
  chordTip: number,
  thickness: number,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(thickness, chordRoot * 0.28, 0, chordRoot);
  shape.quadraticCurveTo(-thickness, chordRoot * 0.28, 0, 0);

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    steps: 10,
    bevelEnabled: false,
  });
  geom.rotateX(-Math.PI / 2);

  const pos = geom.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = THREE.MathUtils.clamp(y / Math.max(0.1, height), 0, 1);
    const scaleChord = THREE.MathUtils.lerp(1.0, chordTip / Math.max(0.1, chordRoot), t);
    const scaleThick = THREE.MathUtils.lerp(1.0, 0.52, t);
    pos.setX(i, pos.getX(i) * scaleThick);
    pos.setZ(i, pos.getZ(i) * scaleChord);
  }
  geom.computeVertexNormals();
  return geom;
}

export function buildLandYachtMesh(
  spec: YachtSpec,
  chassisId: ChassisId,
  seatColor: string,
  sailPrimaryColor: string,
  sailAccentColor: string,
  sailNumber: string,
  tireTreadMap: THREE.CanvasTexture,
  contactShadowMap: THREE.CanvasTexture,
  maxAnisotropy: number,
  isGhost = false,
  customHullColor?: string,
  overrideMastHeightM?: number,
  overrideBoomLengthM?: number,
  tireTreadNormalMap?: THREE.DataTexture,
  carbonWeaveMap?: THREE.CanvasTexture,
  carbonNormalMap?: THREE.DataTexture,
): YachtRigHandles {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const chassis = CHASSIS_SPECS[chassisId];
  const root = new THREE.Group();
  const heelPivot = new THREE.Group();
  const bodyGroup = new THREE.Group();
  heelPivot.add(bodyGroup);
  root.add(heelPivot);

  const halfAxle = spec.axleWidthM * 0.5;
  const wheelRadius = spec.narrowTires ? 0.23 : 0.255;
  const wheelWidth = spec.narrowTires ? 0.11 : 0.195;
  const bodyLiftY = chassis.clearanceBonusM;
  const hullLen = spec.hullLengthM;
  const mastHeightM = overrideMastHeightM ?? spec.mastHeightM;
  const boomLengthM = overrideBoomLengthM ?? spec.boomLengthM;
  const isLudicAluRig = spec.sailKind === 'ecole' || spec.sailKind === 'perf';

  // Materials — Seagull Ludic molded composite gelcoat, brushed marine 316L stainless steel,
  // anodized aluminum mast/boom, fiberglass rear axle, Seagull nylon rims & sandy rubber tires
  const hullMat = track(
    new THREE.MeshPhysicalMaterial({
      color: isGhost ? '#38bdf8' : customHullColor || spec.hullColor,
      roughness: isGhost ? 0.25 : 0.2,
      metalness: isGhost ? 0.1 : 0.06,
      clearcoat: isGhost ? 0.2 : 0.95,
      clearcoatRoughness: 0.1,
      reflectivity: 0.88,
      transparent: isGhost,
      opacity: isGhost ? 0.36 : 1,
      depthWrite: !isGhost,
    }),
  );

  const carbonMat = track(
    new THREE.MeshPhysicalMaterial({
      map: isGhost ? null : (carbonWeaveMap ?? null),
      normalMap: isGhost ? null : (carbonNormalMap ?? null),
      normalScale: new THREE.Vector2(0.45, 0.45),
      color: isGhost ? '#7dd3fc' : '#232c38',
      roughness: 0.38,
      metalness: 0.24,
      clearcoat: 0.55,
      clearcoatRoughness: 0.2,
      transparent: isGhost,
      opacity: isGhost ? 0.32 : 1,
      depthWrite: !isGhost,
    }),
  );

  const fiberAxleMat = track(
    new THREE.MeshPhysicalMaterial({
      map: isGhost ? null : (carbonWeaveMap ?? null),
      color: isGhost ? '#7dd3fc' : '#1b222c',
      roughness: 0.34,
      metalness: 0.16,
      clearcoat: 0.62,
      clearcoatRoughness: 0.22,
      transparent: isGhost,
      opacity: isGhost ? 0.32 : 1,
      depthWrite: !isGhost,
    }),
  );

  // Brushed 316L Marine Stainless Steel (Inox) for Ludic tubular chassis, fork & palonnier
  const alloyMat = track(
    new THREE.MeshPhysicalMaterial({
      color: isGhost ? '#bae6fd' : '#e2e8f0',
      roughness: 0.2,
      metalness: 0.92,
      clearcoat: 0.35,
      transparent: isGhost,
      opacity: isGhost ? 0.32 : 1,
      depthWrite: !isGhost,
    }),
  );

  // Anodized Satin Aluminum (Alu 6082) for Ludic demountable mast & boom
  const aluMastMat = track(
    new THREE.MeshPhysicalMaterial({
      color: isGhost ? '#bae6fd' : '#cbd5e1',
      roughness: 0.3,
      metalness: 0.8,
      clearcoat: 0.25,
      transparent: isGhost,
      opacity: isGhost ? 0.32 : 1,
      depthWrite: !isGhost,
    }),
  );

  // Seagull molded black/graphite nylon composite 5-spoke wheel rims
  const nylonRimMat = track(
    new THREE.MeshStandardMaterial({
      color: isGhost ? '#7dd3fc' : '#1e242d',
      roughness: 0.56,
      metalness: 0.08,
      transparent: isGhost,
      opacity: isGhost ? 0.3 : 1,
      depthWrite: !isGhost,
    }),
  );

  const seatMat = track(
    new THREE.MeshPhysicalMaterial({
      color: isGhost ? '#38bdf8' : seatColor,
      roughness: 0.78,
      metalness: 0.03,
      sheen: 0.3,
      sheenRoughness: 0.68,
      transparent: isGhost,
      opacity: isGhost ? 0.28 : 1,
      depthWrite: !isGhost,
    }),
  );

  const tireMat = track(
    new THREE.MeshStandardMaterial({
      map: isGhost ? null : tireTreadMap,
      normalMap: isGhost ? null : (tireTreadNormalMap ?? null),
      normalScale: new THREE.Vector2(0.85, 0.85),
      color: isGhost ? '#38bdf8' : '#262b33',
      roughness: 0.88,
      metalness: 0.04,
      transparent: isGhost,
      opacity: isGhost ? 0.3 : 1,
      depthWrite: !isGhost,
    }),
  );

  const pantsMat = track(
    new THREE.MeshStandardMaterial({
      color: isGhost ? '#7dd3fc' : '#1e293b',
      roughness: 0.82,
      metalness: 0.04,
      transparent: isGhost,
      opacity: isGhost ? 0.28 : 1,
      depthWrite: !isGhost,
    }),
  );

  const bootMat = track(
    new THREE.MeshStandardMaterial({
      color: isGhost ? '#7dd3fc' : '#0f172a',
      roughness: 0.65,
      metalness: 0.12,
      transparent: isGhost,
      opacity: isGhost ? 0.28 : 1,
      depthWrite: !isGhost,
    }),
  );

  const axleZCenter = chassisId === '10PEM' ? 0.82 : 0.76;
  const axleZWheel = chassisId === '10PEM' ? 0.88 : 0.84;
  const axleArchY = chassisId === '10PEM' ? 0.075 : 0.095;
  const frontHubZ = -hullLen * 0.44; // ~ -1.17 m for Ludic

  // =========================================================================
  // 1. SEAGULL LUDIC OPEN TUBULAR STAINLESS STEEL CHASSIS ("Châssis Inox")
  // =========================================================================

  // Square brushed-aluminum / galvanized central front beam ("poutre avant carrée Ludic" seen in real photo)
  const frontBeamGeo = track(new THREE.BoxGeometry(0.088, 0.082, 1.38));
  const frontBeamMesh = new THREE.Mesh(frontBeamGeo, aluMastMat);
  frontBeamMesh.position.set(0, 0.305 + bodyLiftY, -0.45);
  frontBeamMesh.castShadow = !isGhost;
  bodyGroup.add(frontBeamMesh);

  // Rear structural spine under the bucket seat to axle cradle
  const mainSpineCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.31 + bodyLiftY, axleZCenter + 0.08),
    new THREE.Vector3(0, 0.3 + bodyLiftY, 0.25),
  ]);
  const mainSpineGeo = track(new THREE.TubeGeometry(mainSpineCurve, 10, 0.032, 12, false));
  const mainSpine = new THREE.Mesh(mainSpineGeo, alloyMat);
  mainSpine.castShadow = !isGhost;
  bodyGroup.add(mainSpine);

  // Mast-step clamping collar plate on the square aluminum front beam
  const clampGeo = track(new THREE.BoxGeometry(0.102, 0.092, 0.11));
  const clampMesh = new THREE.Mesh(clampGeo, carbonMat);
  clampMesh.position.set(0, 0.308 + bodyLiftY, -0.44);
  bodyGroup.add(clampMesh);

  // Twin curved stainless side chassis rails framing the open bucket seat (kart-à-voile signature!)
  for (const side of [-1, 1] as const) {
    const railCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.04, 0.31 + bodyLiftY, -0.42),
      new THREE.Vector3(side * 0.26, 0.34 + bodyLiftY, -0.1),
      new THREE.Vector3(side * 0.35, 0.4 + bodyLiftY, 0.22),
      new THREE.Vector3(side * 0.34, 0.43 + bodyLiftY, 0.58),
      new THREE.Vector3(side * 0.3, 0.34 + bodyLiftY, axleZCenter + 0.01),
    ]);
    const railGeo = track(new THREE.TubeGeometry(railCurve, 22, 0.018, 10, false));
    const railMesh = new THREE.Mesh(railGeo, alloyMat);
    railMesh.castShadow = !isGhost;
    bodyGroup.add(railMesh);

    // Lower diagonal stainless seat-support strut down to rear axle cradle
    const braceCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.28, 0.33 + bodyLiftY, 0.36),
      new THREE.Vector3(side * 0.3, 0.33 + bodyLiftY, axleZCenter),
    ]);
    const braceGeo = track(new THREE.TubeGeometry(braceCurve, 6, 0.015, 8, false));
    bodyGroup.add(new THREE.Mesh(braceGeo, alloyMat));
  }

  // Stainless rear axle clamping cradle box ("boîtier d'essieu inox") + 4 clamping bolts
  const axleCradleGeo = track(new THREE.BoxGeometry(0.68, 0.088, 0.13));
  const axleCradle = new THREE.Mesh(axleCradleGeo, alloyMat);
  axleCradle.position.set(0, wheelRadius + axleArchY + bodyLiftY, axleZCenter);
  axleCradle.castShadow = !isGhost;
  bodyGroup.add(axleCradle);

  const boltGeo = track(new THREE.CylinderGeometry(0.011, 0.011, 0.105, 8));
  for (const bx of [-0.26, -0.1, 0.1, 0.26]) {
    const bolt = new THREE.Mesh(boltGeo, carbonMat);
    bolt.position.set(bx, wheelRadius + axleArchY + 0.006 + bodyLiftY, axleZCenter);
    bodyGroup.add(bolt);
  }

  // Compact Stainless Rear Safety Roll Hoop rising cleanly behind the reclined Ludic seat back
  const arceauCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.28, 0.36 + bodyLiftY, axleZCenter + 0.02),
    new THREE.Vector3(-0.26, 0.74 + bodyLiftY, 0.84),
    new THREE.Vector3(0, 0.96 + bodyLiftY, 0.85),
    new THREE.Vector3(0.26, 0.74 + bodyLiftY, 0.84),
    new THREE.Vector3(0.28, 0.36 + bodyLiftY, axleZCenter + 0.02),
  ]);
  const arceauGeo = track(new THREE.TubeGeometry(arceauCurve, 22, 0.018, 10, false));
  const arceauMesh = new THREE.Mesh(arceauGeo, alloyMat);
  arceauMesh.castShadow = !isGhost;
  bodyGroup.add(arceauMesh);

  // Front protective stainless bumper loop around steering column base
  const bumperCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.18, 0.31 + bodyLiftY, frontHubZ + 0.24),
    new THREE.Vector3(-0.22, 0.32 + bodyLiftY, frontHubZ + 0.02),
    new THREE.Vector3(0, 0.33 + bodyLiftY, frontHubZ - 0.14),
    new THREE.Vector3(0.22, 0.32 + bodyLiftY, frontHubZ + 0.02),
    new THREE.Vector3(0.18, 0.31 + bodyLiftY, frontHubZ + 0.24),
  ]);
  const bumperGeo = track(new THREE.TubeGeometry(bumperCurve, 18, 0.014, 8, false));
  const bumperMesh = new THREE.Mesh(bumperGeo, alloyMat);
  bumperMesh.castShadow = !isGhost;
  bodyGroup.add(bumperMesh);

  // =========================================================================
  // 2. MOLDED ERGONOMIC COMPOSITE BUCKET SEAT ("Siège Coque Ludic")
  // Note: Front = -Z, Rear = +Z, Up = +Y. Positive rotation.x leans BACK (+Z)!
  // =========================================================================
  const seatReclineRad = 0.84; // ~48° reclined land-yacht bucket posture

  // Molded composite seat pan (low curved fiberglass tub, open front edge for pilot legs)
  const panShape = new THREE.Shape();
  panShape.moveTo(-0.22, -0.06);
  panShape.bezierCurveTo(-0.32, 0.08, -0.34, 0.32, -0.3, 0.56);
  panShape.quadraticCurveTo(0, 0.62, 0.3, 0.56);
  panShape.bezierCurveTo(0.34, 0.32, 0.32, 0.08, 0.22, -0.06);
  panShape.quadraticCurveTo(0, -0.1, -0.22, -0.06);

  const panGeom = track(
    new THREE.ExtrudeGeometry(panShape, {
      depth: 0.055,
      bevelEnabled: true,
      bevelThickness: 0.026,
      bevelSize: 0.024,
      bevelSegments: 3,
    }),
  );
  panGeom.rotateX(Math.PI / 2);
  const seatShellPan = new THREE.Mesh(panGeom, hullMat);
  seatShellPan.position.set(0, 0.375 + bodyLiftY, -0.02);
  seatShellPan.castShadow = !isGhost;
  seatShellPan.receiveShadow = !isGhost;
  bodyGroup.add(seatShellPan);

  // Low-profile reclined molded composite backrest shell (tilted BACKWARD toward +Z!)
  const backShellShape = new THREE.Shape();
  backShellShape.moveTo(-0.28, 0);
  backShellShape.bezierCurveTo(-0.31, 0.14, -0.28, 0.32, -0.2, 0.43);
  backShellShape.quadraticCurveTo(0, 0.49, 0.2, 0.43);
  backShellShape.bezierCurveTo(0.28, 0.32, 0.31, 0.14, 0.28, 0);
  backShellShape.quadraticCurveTo(0, -0.04, -0.28, 0);

  const backShellGeom = track(
    new THREE.ExtrudeGeometry(backShellShape, {
      depth: 0.044,
      bevelEnabled: true,
      bevelThickness: 0.022,
      bevelSize: 0.022,
      bevelSegments: 3,
    }),
  );
  const seatShellBack = new THREE.Mesh(backShellGeom, hullMat);
  seatShellBack.position.set(0, 0.345 + bodyLiftY, 0.45);
  seatShellBack.rotation.x = seatReclineRad;
  seatShellBack.castShadow = !isGhost;
  seatShellBack.receiveShadow = !isGhost;
  bodyGroup.add(seatShellBack);

  // Continuous U-shaped sculpted composite coaming rim wrapping smoothly around hips & backrest crest
  const coamingCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.22, 0.385 + bodyLiftY, -0.04),
    new THREE.Vector3(-0.315, 0.435 + bodyLiftY, 0.22),
    new THREE.Vector3(-0.3, 0.495 + bodyLiftY, 0.49),
    new THREE.Vector3(-0.21, 0.62 + bodyLiftY, 0.74),
    new THREE.Vector3(0, 0.665 + bodyLiftY, 0.795),
    new THREE.Vector3(0.21, 0.62 + bodyLiftY, 0.74),
    new THREE.Vector3(0.3, 0.495 + bodyLiftY, 0.49),
    new THREE.Vector3(0.315, 0.435 + bodyLiftY, 0.22),
    new THREE.Vector3(0.22, 0.385 + bodyLiftY, -0.04),
  ]);
  const coamingGeo = track(new THREE.TubeGeometry(coamingCurve, 36, 0.044, 12, false));
  const coamingMesh = new THREE.Mesh(coamingGeo, hullMat);
  coamingMesh.castShadow = !isGhost;
  coamingMesh.receiveShadow = !isGhost;
  bodyGroup.add(coamingMesh);

  // Smooth rounded front rim caps so the coaming tube never shows open cut ends
  const coamingCapGeo = track(new THREE.SphereGeometry(0.044, 10, 8));
  for (const side of [-1, 1] as const) {
    const cap = new THREE.Mesh(coamingCapGeo, hullMat);
    cap.position.set(side * 0.22, 0.385 + bodyLiftY, -0.04);
    bodyGroup.add(cap);
  }

  // Molded lower coaming skirts carrying the iconic white "LUDIC by SEAGULL" side branding
  let ludicDecalMat: THREE.MeshBasicMaterial | null = null;
  if (!isGhost) {
    const dCanvas = document.createElement('canvas');
    dCanvas.width = 512;
    dCanvas.height = 112;
    const dCtx = dCanvas.getContext('2d');
    if (dCtx) {
      dCtx.clearRect(0, 0, 512, 112);
      dCtx.fillStyle = '#ffffff';
      dCtx.font = '800 72px "Oxanium", "Plus Jakarta Sans", sans-serif';
      dCtx.textBaseline = 'middle';
      dCtx.textAlign = 'left';
      dCtx.fillText('LUDIC', 22, 58);
      dCtx.font = '600 26px "Plus Jakarta Sans", sans-serif';
      dCtx.fillStyle = 'rgba(255,255,255,0.9)';
      dCtx.fillText('by SEAGULL', 274, 68);
    }
    const decalTex = track(new THREE.CanvasTexture(dCanvas));
    decalTex.colorSpace = THREE.SRGBColorSpace;
    decalTex.anisotropy = maxAnisotropy;
    ludicDecalMat = track(
      new THREE.MeshBasicMaterial({
        map: decalTex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    );
  }
  const sideSkirtGeo = track(new THREE.BoxGeometry(0.055, 0.145, 0.68));
  const decalPlaneGeo = track(new THREE.PlaneGeometry(0.62, 0.132));

  for (const side of [-1, 1] as const) {
    const skirt = new THREE.Mesh(sideSkirtGeo, hullMat);
    skirt.position.set(side * 0.315, 0.36 + bodyLiftY, 0.25);
    skirt.castShadow = !isGhost;
    bodyGroup.add(skirt);

    if (ludicDecalMat) {
      const decal = new THREE.Mesh(decalPlaneGeo, ludicDecalMat);
      decal.position.set(side * 0.346, 0.36 + bodyLiftY, 0.25);
      decal.rotation.y = side === 1 ? Math.PI / 2 : -Math.PI / 2;
      bodyGroup.add(decal);
    }
  }

  // Dark non-slip ergonomic inner seat cushion & lumbar pad nestled ON the front face of the bucket
  const seatBackGeom = track(new THREE.CapsuleGeometry(0.175, 0.21, 6, 12));
  seatBackGeom.scale(1.12, 1, 0.22);
  const seatBack = new THREE.Mesh(seatBackGeom, seatMat);
  seatBack.position.set(0, 0.495 + bodyLiftY, 0.58);
  seatBack.rotation.x = seatReclineRad;
  seatBack.castShadow = !isGhost;
  bodyGroup.add(seatBack);

  const seatCushionGeom = track(new THREE.CapsuleGeometry(0.175, 0.28, 4, 10));
  seatCushionGeom.rotateX(Math.PI / 2);
  seatCushionGeom.scale(1.14, 0.22, 1);
  const seatCushion = new THREE.Mesh(seatCushionGeom, seatMat);
  seatCushion.position.set(0, 0.388 + bodyLiftY, 0.24);
  bodyGroup.add(seatCushion);

  // =========================================================================
  // 3. PILOT FIGURE (Semi-Reclined Posture inside Bucket + Bent Knees + Arms)
  // =========================================================================
  const pilotJacketMat = track(
    new THREE.MeshStandardMaterial({
      color: isGhost ? '#7dd3fc' : '#1e293b',
      roughness: 0.62,
      metalness: 0.08,
      transparent: isGhost,
      opacity: isGhost ? 0.32 : 1,
      depthWrite: !isGhost,
    }),
  );

  // Seated pelvis / hips nestled deep in the bucket pan (seamless junction between torso & thighs)
  const pelvisGeo = track(new THREE.CapsuleGeometry(0.135, 0.14, 6, 12));
  pelvisGeo.rotateZ(Math.PI / 2);
  pelvisGeo.scale(1, 0.72, 0.92);
  const pilotPelvis = new THREE.Mesh(pelvisGeo, pantsMat);
  pilotPelvis.position.set(0, 0.425 + bodyLiftY, 0.31);
  pilotPelvis.castShadow = !isGhost;
  bodyGroup.add(pilotPelvis);

  // Reclined torso leaning BACKWARD (+seatReclineRad) snugly against the lumbar cushion!
  const pilotTorsoGeom = track(new THREE.CapsuleGeometry(0.136, 0.29, 6, 12));
  pilotTorsoGeom.scale(1.14, 1, 0.74);
  const pilotTorso = new THREE.Mesh(pilotTorsoGeom, pilotJacketMat);
  pilotTorso.position.set(0, 0.555 + bodyLiftY, 0.468);
  pilotTorso.rotation.x = seatReclineRad;
  pilotTorso.castShadow = !isGhost;
  bodyGroup.add(pilotTorso);

  const vestGeo = track(new THREE.CapsuleGeometry(0.142, 0.16, 4, 10));
  vestGeo.scale(1.16, 1, 0.8);
  const vestMat = track(
    new THREE.MeshStandardMaterial({
      color: isGhost ? '#38bdf8' : '#0284c7',
      roughness: 0.55,
      transparent: isGhost,
      opacity: isGhost ? 0.3 : 1,
      depthWrite: !isGhost,
    }),
  );
  const vest = new THREE.Mesh(vestGeo, vestMat);
  vest.position.set(0, 0.568 + bodyLiftY, 0.455);
  vest.rotation.x = seatReclineRad;
  bodyGroup.add(vest);

  // Pilot neck collar connecting reclined shoulders to forward-looking helmet
  const neckGeo = track(new THREE.CylinderGeometry(0.056, 0.07, 0.12, 12));
  const pilotNeck = new THREE.Mesh(neckGeo, pilotJacketMat);
  pilotNeck.position.set(0, 0.72 + bodyLiftY, 0.61);
  pilotNeck.rotation.x = 0.22;
  bodyGroup.add(pilotNeck);

  // Pilot Legs & Boots with natural bent knees reaching smoothly from hips to the Palonnier pedals!
  const thighGeo = track(new THREE.CapsuleGeometry(0.064, 0.3, 4, 8));
  thighGeo.rotateX(Math.PI / 2);
  const kneeGeo = track(new THREE.SphereGeometry(0.06, 10, 8));
  const shinGeo = track(new THREE.CapsuleGeometry(0.052, 0.34, 4, 8));
  shinGeo.rotateX(Math.PI / 2);
  const bootGeo = track(new THREE.CapsuleGeometry(0.05, 0.125, 4, 8));
  const soleGeo = track(new THREE.BoxGeometry(0.092, 0.18, 0.03));
  const gloveMat = track(
    new THREE.MeshStandardMaterial({
      color: isGhost ? '#38bdf8' : '#0f172a',
      roughness: 0.72,
      metalness: 0.05,
      transparent: isGhost,
      opacity: isGhost ? 0.28 : 1,
      depthWrite: !isGhost,
    }),
  );
  const bootAccentMat = track(
    new THREE.MeshStandardMaterial({
      color: isGhost ? '#7dd3fc' : '#f97316',
      roughness: 0.55,
      transparent: isGhost,
      opacity: isGhost ? 0.28 : 1,
      depthWrite: !isGhost,
    }),
  );

  const makeLegGroup = (side: -1 | 1): THREE.Group => {
    const grp = new THREE.Group();
    grp.position.set(side * 0.135, 0.425 + bodyLiftY, 0.26);

    // Upper thigh rising slightly from hip to knee
    const thigh = new THREE.Mesh(thighGeo, pantsMat);
    thigh.position.set(0, 0.032, -0.18);
    thigh.rotation.x = 0.18;
    thigh.castShadow = !isGhost;
    grp.add(thigh);

    // Slightly flexed knee
    const knee = new THREE.Mesh(kneeGeo, pantsMat);
    knee.position.set(side * 0.015, 0.068, -0.37);
    grp.add(knee);

    // Lower shin extending gently forward-down to pedal
    const shin = new THREE.Mesh(shinGeo, pantsMat);
    shin.position.set(side * 0.035, 0.038, -0.58);
    shin.rotation.x = -0.13;
    shin.castShadow = !isGhost;
    grp.add(shin);

    const boot = new THREE.Mesh(bootGeo, bootMat);
    boot.position.set(side * 0.055, 0.035, -0.8);
    boot.rotation.x = -0.32;
    grp.add(boot);

    const sole = new THREE.Mesh(soleGeo, bootAccentMat);
    sole.position.set(side * 0.055, 0.025, -0.845);
    sole.rotation.x = -0.26;
    grp.add(sole);

    bodyGroup.add(grp);
    return grp;
  };
  const leftLegGroup = makeLegGroup(-1);
  const rightLegGroup = makeLegGroup(1);

  // Pilot Arms & Gloved Hands reaching forward from reclined shoulders to the central sheet rope
  const upperArmGeo = track(new THREE.CapsuleGeometry(0.044, 0.2, 4, 8));
  upperArmGeo.rotateX(Math.PI / 2);
  const forearmGeo = track(new THREE.CapsuleGeometry(0.038, 0.22, 4, 8));
  forearmGeo.rotateX(Math.PI / 2);
  const handGeo = track(new THREE.SphereGeometry(0.048, 10, 8));

  const leftArmGroup = new THREE.Group();
  leftArmGroup.position.set(-0.185, 0.635 + bodyLiftY, 0.54);
  const leftUpper = new THREE.Mesh(upperArmGeo, pilotJacketMat);
  leftUpper.position.set(0.01, -0.045, -0.12);
  leftUpper.rotation.x = -0.32;
  leftUpper.rotation.y = -0.14;
  const leftForearm = new THREE.Mesh(forearmGeo, pilotJacketMat);
  leftForearm.position.set(0.09, -0.085, -0.33);
  leftForearm.rotation.x = -0.08;
  leftForearm.rotation.y = -0.36;
  const leftGlove = new THREE.Mesh(handGeo, gloveMat);
  leftGlove.position.set(0.16, -0.09, -0.45);
  leftArmGroup.add(leftUpper, leftForearm, leftGlove);
  bodyGroup.add(leftArmGroup);

  const rightArmGroup = new THREE.Group();
  rightArmGroup.position.set(0.185, 0.635 + bodyLiftY, 0.54);
  const rightUpper = new THREE.Mesh(upperArmGeo, pilotJacketMat);
  rightUpper.position.set(-0.01, -0.045, -0.12);
  rightUpper.rotation.x = -0.32;
  rightUpper.rotation.y = 0.14;
  const rightForearm = new THREE.Mesh(forearmGeo, pilotJacketMat);
  rightForearm.position.set(-0.09, -0.085, -0.33);
  rightForearm.rotation.x = -0.08;
  rightForearm.rotation.y = 0.36;
  const rightGlove = new THREE.Mesh(handGeo, gloveMat);
  rightGlove.position.set(-0.16, -0.09, -0.45);
  rightArmGroup.add(rightUpper, rightForearm, rightGlove);
  bodyGroup.add(rightArmGroup);

  const pilotHandAnchor = new THREE.Object3D();
  pilotHandAnchor.position.set(0.015, 0.545 + bodyLiftY, 0.09);
  bodyGroup.add(pilotHandAnchor);

  // Marine pulley hardware materials (anodized CNC aluminum sheaves, bronze bearings, carbon cheeks)
  const pulleySheaveMat = track(
    new THREE.MeshPhysicalMaterial({
      color: isGhost ? '#7dd3fc' : '#f59e0b',
      roughness: 0.24,
      metalness: 0.68,
      clearcoat: 0.45,
      transparent: isGhost,
      opacity: isGhost ? 0.28 : 1,
      depthWrite: !isGhost,
    }),
  );
  const pulleyBrassMat = track(
    new THREE.MeshStandardMaterial({
      color: isGhost ? '#bae6fd' : '#b45309',
      roughness: 0.32,
      metalness: 0.78,
      transparent: isGhost,
      opacity: isGhost ? 0.28 : 1,
      depthWrite: !isGhost,
    }),
  );
  const pulleyAccentMat = track(
    new THREE.MeshStandardMaterial({
      color: isGhost ? '#38bdf8' : '#ea580c',
      roughness: 0.42,
      metalness: 0.14,
      transparent: isGhost,
      opacity: isGhost ? 0.28 : 1,
      depthWrite: !isGhost,
    }),
  );
  const pulleyMats = {
    cheekMat: carbonMat,
    sheaveMat: pulleySheaveMat,
    alloyMat,
    brassMat: pulleyBrassMat,
    accentMat: pulleyAccentMat,
  };

  // 1. Cockpit Ratchet Swivel Turret Block + Twin-Jaw Cam Cleat mounted between pilot's knees!
  const cockpitPulleyAnchor = new THREE.Object3D();
  cockpitPulleyAnchor.position.set(0, 0.445 + bodyLiftY, -0.17);
  bodyGroup.add(cockpitPulleyAnchor);

  const turretBaseGeo = track(new THREE.CylinderGeometry(0.036, 0.044, 0.072, 14));
  const turretBase = new THREE.Mesh(turretBaseGeo, alloyMat);
  turretBase.position.set(0, 0.362 + bodyLiftY, -0.17);
  bodyGroup.add(turretBase);

  // Rubber stand-up spring boot holding the ratchet block upright on the turret
  const springBootGeo = track(new THREE.CylinderGeometry(0.022, 0.028, 0.055, 10));
  const springBoot = new THREE.Mesh(springBootGeo, bootMat);
  springBoot.position.set(0, 0.412 + bodyLiftY, -0.17);
  bodyGroup.add(springBoot);

  const cockpitPulleyBuilt = buildMarinePulleyBlock(track, pulleyMats, {
    sheaveRadius: 0.044,
    hasCamCleat: true,
    isGhost,
  });
  const cockpitTurretGroup = cockpitPulleyBuilt.group;
  cockpitTurretGroup.position.copy(cockpitPulleyAnchor.position);
  bodyGroup.add(cockpitTurretGroup);
  const cockpitSheave = cockpitPulleyBuilt.sheave;

  // 2. Forward Mast-Foot Swivel Pulley Block bolted on stainless U-padeye behind the mast step
  // (Creates the unmistakable diagonal forward mainsheet purchase triangle visible in the real photo!)
  const mastFootPadeyeGeo = track(new THREE.TorusGeometry(0.028, 0.007, 8, 14, Math.PI));
  const mastFootPadeye = new THREE.Mesh(mastFootPadeyeGeo, alloyMat);
  mastFootPadeye.position.set(0, 0.35 + bodyLiftY, -0.355);
  bodyGroup.add(mastFootPadeye);

  const mastFootBuilt = buildMarinePulleyBlock(track, pulleyMats, {
    sheaveRadius: 0.036,
    isGhost,
  });
  const mastFootBlockGroup = mastFootBuilt.group;
  mastFootBlockGroup.position.set(0, 0.415 + bodyLiftY, -0.355);
  // Flip so the D-shackle sits down at the padeye and the grooved sheave rises upward toward the clew!
  mastFootBlockGroup.rotation.x = Math.PI;
  bodyGroup.add(mastFootBlockGroup);
  const mastFootSheave = mastFootBuilt.sheave;
  const mastFootAnchor = mastFootBuilt.sheaveAnchor;

  // Pilot Head Group positioned cleanly above reclined shoulders & backrest crest (hidden in Pilote camera)
  const pilotHeadGroup = new THREE.Group();
  pilotHeadGroup.position.set(0, 0.835 + bodyLiftY, 0.615);
  bodyGroup.add(pilotHeadGroup);

  const helmetGeom = track(new THREE.SphereGeometry(0.14, 20, 16));
  helmetGeom.scale(0.95, 0.98, 1.08);
  const helmetMat = track(
    new THREE.MeshPhysicalMaterial({
      color: isGhost ? '#e0f2fe' : '#f8fafc',
      roughness: 0.14,
      metalness: 0.12,
      clearcoat: 0.96,
      clearcoatRoughness: 0.08,
      transparent: isGhost,
      opacity: isGhost ? 0.35 : 1,
      depthWrite: !isGhost,
    }),
  );
  const helmet = new THREE.Mesh(helmetGeom, helmetMat);
  helmet.castShadow = !isGhost;
  pilotHeadGroup.add(helmet);

  const visorMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#0f172a',
      roughness: 0.08,
      metalness: 0.72,
      clearcoat: 1.0,
      transparent: isGhost,
      opacity: isGhost ? 0.3 : 1,
      depthWrite: !isGhost,
    }),
  );
  const visorGeom = track(
    new THREE.SphereGeometry(0.147, 16, 10, -Math.PI * 0.78, Math.PI * 0.56, 0.7, 0.52),
  );
  visorGeom.scale(0.95, 0.98, 1.08);
  const visor = new THREE.Mesh(visorGeom, visorMat);
  pilotHeadGroup.add(visor);

  // =========================================================================
  // 4. SEAGULL COMPOSITE FIBERGLASS REAR AXLE ("Essieu fibre 750mm × 2")
  // =========================================================================
  const axleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-halfAxle + 0.08, wheelRadius, axleZWheel),
    new THREE.Vector3(
      -halfAxle * 0.5,
      wheelRadius + axleArchY * 0.72 + bodyLiftY,
      (axleZCenter + axleZWheel) * 0.5,
    ),
    new THREE.Vector3(0, wheelRadius + axleArchY + bodyLiftY, axleZCenter),
    new THREE.Vector3(
      halfAxle * 0.5,
      wheelRadius + axleArchY * 0.72 + bodyLiftY,
      (axleZCenter + axleZWheel) * 0.5,
    ),
    new THREE.Vector3(halfAxle - 0.08, wheelRadius, axleZWheel),
  ]);
  const axleGeom = track(new THREE.TubeGeometry(axleCurve, 28, 0.036, 10, false));
  // Flatten slightly vertically to match the Seagull flat-oval composite leaf axle profile
  axleGeom.scale(1, 0.78, 1.18);
  const axleBasePositions = new Float32Array(
    (axleGeom.attributes.position as THREE.BufferAttribute).array as Float32Array,
  );
  const axleMesh = new THREE.Mesh(axleGeom, fiberAxleMat);
  axleMesh.castShadow = !isGhost;
  bodyGroup.add(axleMesh);

  // Stainless wheel stub-axles ("fusées inox") & authentic chunky domed black Ludic rear mudguards
  const stubGeo = track(new THREE.CylinderGeometry(0.018, 0.018, 0.22, 10));
  stubGeo.rotateZ(Math.PI / 2);
  const blackFenderMat = track(
    new THREE.MeshPhysicalMaterial({
      color: isGhost ? '#7dd3fc' : '#14171d',
      roughness: 0.32,
      metalness: 0.08,
      clearcoat: 0.65,
      clearcoatRoughness: 0.22,
      side: THREE.DoubleSide,
      transparent: isGhost,
      opacity: isGhost ? 0.32 : 1,
      depthWrite: !isGhost,
    }),
  );
  const rearFenderGeo = track(
    new THREE.CylinderGeometry(
      wheelRadius * 1.16,
      wheelRadius * 1.16,
      wheelWidth * 1.14,
      20,
      1,
      true,
      Math.PI * 0.08,
      Math.PI * 0.84,
    ),
  );
  rearFenderGeo.rotateZ(Math.PI / 2);

  for (const side of [-1, 1] as const) {
    const stub = new THREE.Mesh(stubGeo, alloyMat);
    stub.position.set(side * (halfAxle - 0.06), wheelRadius, axleZWheel);
    bodyGroup.add(stub);

    // Chunky glossy-black domed Ludic rear mudguards hugging the TOP of BOTH rear wheels
    const rearFender = new THREE.Mesh(rearFenderGeo, blackFenderMat);
    rearFender.position.set(side * halfAxle, wheelRadius, axleZWheel);
    rearFender.castShadow = !isGhost;
    bodyGroup.add(rearFender);
  }

  // =========================================================================
  // 5. THREE CHUNKY 4.00×8 BALLOON BEACH WHEELS (Seagull Nylon 5-Spoke Rims)
  // =========================================================================
  const hw = wheelWidth * 0.5;
  const rimR = wheelRadius * 0.52;
  const tireProfile: THREE.Vector2[] = [
    new THREE.Vector2(rimR * 0.96, -hw * 0.76),
    new THREE.Vector2(wheelRadius * 0.78, -hw * 0.98),
    new THREE.Vector2(wheelRadius * 0.94, -hw * 0.94),
    new THREE.Vector2(wheelRadius * 0.995, -hw * 0.6),
    new THREE.Vector2(wheelRadius, -hw * 0.24),
    new THREE.Vector2(wheelRadius, hw * 0.24),
    new THREE.Vector2(wheelRadius * 0.995, hw * 0.6),
    new THREE.Vector2(wheelRadius * 0.94, hw * 0.94),
    new THREE.Vector2(wheelRadius * 0.78, hw * 0.98),
    new THREE.Vector2(rimR * 0.96, hw * 0.76),
  ];
  const wheelGeom = track(new THREE.LatheGeometry(tireProfile, 30));
  wheelGeom.rotateZ(Math.PI / 2);

  const rimGeom = track(new THREE.CylinderGeometry(rimR, rimR, wheelWidth * 0.7, 20));
  rimGeom.rotateZ(Math.PI / 2);
  const rimDishGeom = track(new THREE.TorusGeometry(rimR * 0.9, 0.013, 8, 22));
  rimDishGeom.rotateY(Math.PI / 2);
  const spokeGeom = track(new THREE.BoxGeometry(wheelWidth * 0.56, rimR * 1.66, 0.026));
  const hubGeom = track(
    new THREE.CylinderGeometry(wheelRadius * 0.16, wheelRadius * 0.18, wheelWidth * 0.88, 14),
  );
  hubGeom.rotateZ(Math.PI / 2);

  const makeWheel = (rimMaterial: THREE.Material = nylonRimMat): THREE.Mesh => {
    const tire = new THREE.Mesh(wheelGeom, tireMat);
    const rim = new THREE.Mesh(rimGeom, rimMaterial);
    const hub = new THREE.Mesh(hubGeom, alloyMat);
    const outerLip = new THREE.Mesh(rimDishGeom, rimMaterial);
    outerLip.position.x = hw * 0.62;
    const innerLip = new THREE.Mesh(rimDishGeom, rimMaterial);
    innerLip.position.x = -hw * 0.62;
    tire.add(rim, hub, outerLip, innerLip);
    for (let s = 0; s < 5; s++) {
      const spoke = new THREE.Mesh(spokeGeom, rimMaterial);
      spoke.rotation.x = (s * Math.PI) / 5;
      tire.add(spoke);
    }
    tire.castShadow = !isGhost;
    tire.receiveShadow = !isGhost;
    return tire;
  };

  const leftRearWheel = makeWheel(nylonRimMat);
  leftRearWheel.position.set(-halfAxle, wheelRadius, axleZWheel);
  bodyGroup.add(leftRearWheel);

  const rightRearWheel = makeWheel(nylonRimMat);
  rightRearWheel.position.set(halfAxle, wheelRadius, axleZWheel);
  bodyGroup.add(rightRearWheel);

  // =========================================================================
  // 6. STAINLESS TRIPLE-TREE FRONT FORK + FRONT MUDGUARD + ARTICULATED PALONNIER
  // =========================================================================
  const casterRad = THREE.MathUtils.degToRad(chassis.casterAngleDeg);
  const frontSteerAxis = new THREE.Group();
  frontSteerAxis.position.set(0, wheelRadius, frontHubZ);
  frontSteerAxis.rotation.x = -(Math.PI / 2 - casterRad);
  bodyGroup.add(frontSteerAxis);

  // Welded stainless steering head tube with upper & lower Delrin headset bearing cups
  const headTubeGeo = track(new THREE.CylinderGeometry(0.036, 0.036, 0.23, 14));
  const headTube = new THREE.Mesh(headTubeGeo, alloyMat);
  headTube.position.set(0, 0.275, 0);
  frontSteerAxis.add(headTube);

  const bearingCupGeo = track(new THREE.CylinderGeometry(0.045, 0.045, 0.026, 14));
  for (const by of [0.165, 0.385]) {
    const cup = new THREE.Mesh(bearingCupGeo, carbonMat);
    cup.position.set(0, by, 0);
    frontSteerAxis.add(cup);
  }

  const frontFork = new THREE.Group();
  frontSteerAxis.add(frontFork);

  // Twin stainless fork blades with lower axle dropouts & lock-nuts
  const forkTubeGeom = track(new THREE.CylinderGeometry(0.02, 0.017, 0.38, 12));
  const dropoutGeo = track(new THREE.BoxGeometry(0.022, 0.068, 0.052));
  const axleNutGeo = track(new THREE.CylinderGeometry(0.016, 0.016, 0.018, 6));
  axleNutGeo.rotateZ(Math.PI / 2);
  for (const side of [-1, 1] as const) {
    const leg = new THREE.Mesh(forkTubeGeom, alloyMat);
    leg.position.set(side * 0.118, 0.155, 0);
    leg.castShadow = !isGhost;
    frontFork.add(leg);

    const dropout = new THREE.Mesh(dropoutGeo, alloyMat);
    dropout.position.set(side * 0.118, 0.0, 0);
    frontFork.add(dropout);

    const nut = new THREE.Mesh(axleNutGeo, carbonMat);
    nut.position.set(side * 0.136, 0.0, 0);
    frontFork.add(nut);
  }

  // Triple-tree fork crown + steering yoke horns (guignols de fourche) where tie-rods attach!
  const crownGeo = track(new THREE.BoxGeometry(0.285, 0.036, 0.072));
  const crown = new THREE.Mesh(crownGeo, alloyMat);
  crown.position.set(0, 0.335, 0);
  frontFork.add(crown);

  const topNutGeo = track(new THREE.CylinderGeometry(0.022, 0.022, 0.024, 6));
  const topNut = new THREE.Mesh(topNutGeo, carbonMat);
  topNut.position.set(0, 0.365, 0);
  frontFork.add(topNut);

  const forkHornGeo = track(new THREE.BoxGeometry(0.022, 0.018, 0.11));
  for (const side of [-1, 1] as const) {
    const horn = new THREE.Mesh(forkHornGeo, alloyMat);
    horn.position.set(side * 0.135, 0.335, 0.065);
    frontFork.add(horn);
  }

  // Authentic Articulated Seagull Ludic Stainless Palonnier (Foot Steering Bar)
  const palonnierGroup = new THREE.Group();
  palonnierGroup.position.set(0, 0.44 + bodyLiftY, -0.6);
  bodyGroup.add(palonnierGroup);

  // Signature Seagull Ludic curved rotomolded front foot-guard / palonnier shield wings
  // matching the royal-blue curved front guard in Jérôme's real beach photo!
  if (isLudicAluRig) {
    const guardCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.34, 0.33 + bodyLiftY, -0.58),
      new THREE.Vector3(-0.22, 0.34 + bodyLiftY, -0.78),
      new THREE.Vector3(0, 0.34 + bodyLiftY, -0.84),
      new THREE.Vector3(0.22, 0.34 + bodyLiftY, -0.78),
      new THREE.Vector3(0.34, 0.33 + bodyLiftY, -0.58),
    ]);
    const guardArchGeo = track(new THREE.TubeGeometry(guardCurve, 24, 0.036, 10, false));
    guardArchGeo.scale(1, 1.38, 1);
    const guardArch = new THREE.Mesh(guardArchGeo, hullMat);
    guardArch.castShadow = !isGhost;
    guardArch.receiveShadow = !isGhost;
    bodyGroup.add(guardArch);

    // Lower molded apron connecting the curved front guard cleanly to the stainless spine
    const apronGeo = track(new THREE.BoxGeometry(0.18, 0.06, 0.14));
    const apron = new THREE.Mesh(apronGeo, hullMat);
    apron.position.set(0, 0.31 + bodyLiftY, -0.8);
    apron.castShadow = !isGhost;
    bodyGroup.add(apron);
  }

  // Machined pivot housing + bronze/Delrin collar + top locking bolt on central square beam
  const palonnierPivotGeo = track(new THREE.CylinderGeometry(0.028, 0.034, 0.16, 14));
  const palonnierPivot = new THREE.Mesh(palonnierPivotGeo, alloyMat);
  palonnierPivot.position.set(0, -0.062, 0);
  palonnierGroup.add(palonnierPivot);

  const palBushingGeo = track(new THREE.CylinderGeometry(0.038, 0.038, 0.024, 14));
  const palBushing = new THREE.Mesh(palBushingGeo, carbonMat);
  palBushing.position.set(0, 0.022, 0);
  palonnierGroup.add(palBushing);

  const palBoltGeo = track(new THREE.CylinderGeometry(0.014, 0.014, 0.022, 6));
  const palBolt = new THREE.Mesh(palBoltGeo, alloyMat);
  palBolt.position.set(0, 0.04, 0);
  palonnierGroup.add(palBolt);

  // Gently swept stainless tubular palonnier footbar
  const palBarCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.31, 0.0, 0.03),
    new THREE.Vector3(-0.16, 0.0, 0.005),
    new THREE.Vector3(0, 0.0, 0),
    new THREE.Vector3(0.16, 0.0, 0.005),
    new THREE.Vector3(0.31, 0.0, 0.03),
  ]);
  const palonnierGeom = track(new THREE.TubeGeometry(palBarCurve, 18, 0.018, 12, false));
  const palonnierBar = new THREE.Mesh(palonnierGeom, alloyMat);
  palonnierBar.castShadow = !isGhost;
  palonnierGroup.add(palonnierBar);

  // Black knurled rubber bar-end caps, ribbed non-slip foot pedals (cale-pieds), heel cups & straps!
  const gripEndGeo = track(new THREE.CylinderGeometry(0.023, 0.023, 0.075, 12));
  gripEndGeo.rotateZ(Math.PI / 2);
  const pedalPlateGeo = track(new THREE.BoxGeometry(0.106, 0.152, 0.014));
  const pedalPadGeo = track(new THREE.BoxGeometry(0.092, 0.132, 0.012));
  const pedalRibGeo = track(new THREE.BoxGeometry(0.088, 0.009, 0.008));
  const heelCupGeo = track(new THREE.BoxGeometry(0.106, 0.016, 0.056));
  const pedalStrapGeo = track(new THREE.TorusGeometry(0.052, 0.012, 8, 14, Math.PI));
  const hornTabGeo = track(new THREE.BoxGeometry(0.018, 0.026, 0.075));

  const pedalAccentMat = track(
    new THREE.MeshStandardMaterial({
      color: isGhost ? '#7dd3fc' : '#f59e0b',
      roughness: 0.42,
      metalness: 0.18,
      transparent: isGhost,
      opacity: isGhost ? 0.3 : 1,
      depthWrite: !isGhost,
    }),
  );

  for (const side of [-1, 1] as const) {
    // Black rubber bar end-cap
    const gripEnd = new THREE.Mesh(gripEndGeo, bootMat);
    gripEnd.position.set(side * 0.31, 0.0, 0.03);
    palonnierGroup.add(gripEnd);

    // Stainless pedal backing plate
    const plate = new THREE.Mesh(pedalPlateGeo, alloyMat);
    plate.position.set(side * 0.225, 0.042, 0.018);
    plate.rotation.x = -0.24;
    plate.castShadow = !isGhost;
    palonnierGroup.add(plate);

    // Non-slip black rubber grip pad with horizontal traction ribs
    const pad = new THREE.Mesh(pedalPadGeo, bootMat);
    pad.position.set(side * 0.225, 0.044, 0.027);
    pad.rotation.x = -0.24;
    palonnierGroup.add(pad);

    for (const ry of [-0.04, -0.013, 0.014, 0.041]) {
      const rib = new THREE.Mesh(pedalRibGeo, pedalAccentMat);
      rib.position.set(side * 0.225, 0.044 + ry, 0.034 - ry * 0.24);
      rib.rotation.x = -0.24;
      palonnierGroup.add(rib);
    }

    // Lower stainless heel cup keeping the pilot's boot planted on bumps
    const heelCup = new THREE.Mesh(heelCupGeo, alloyMat);
    heelCup.position.set(side * 0.225, -0.028, 0.042);
    palonnierGroup.add(heelCup);

    // Arching nylon foot-retention strap
    const strap = new THREE.Mesh(pedalStrapGeo, carbonMat);
    strap.position.set(side * 0.225, 0.056, 0.032);
    strap.rotation.x = Math.PI * 0.35;
    palonnierGroup.add(strap);

    // Welded forward steering clevis horn on underside of palonnier bar
    const hornTab = new THREE.Mesh(hornTabGeo, alloyMat);
    hornTab.position.set(side * 0.21, -0.012, -0.032);
    palonnierGroup.add(hornTab);
  }

  // Twin adjustable stainless steering tie-rods (biellettes) with 4 gleaming Uniball rod-end ball joints!
  const tieRodGeo = track(new THREE.CylinderGeometry(0.0085, 0.0085, 1.0, 10));
  const tieRodLeft = new THREE.Mesh(tieRodGeo, alloyMat);
  const tieRodRight = new THREE.Mesh(tieRodGeo, alloyMat);
  tieRodLeft.castShadow = !isGhost;
  tieRodRight.castShadow = !isGhost;
  bodyGroup.add(tieRodLeft, tieRodRight);

  const jointGeo = track(new THREE.SphereGeometry(0.017, 10, 8));
  const tieRodJoints: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const jMesh = new THREE.Mesh(jointGeo, i % 2 === 0 ? pulleyBrassMat : alloyMat);
    jMesh.visible = !isGhost;
    bodyGroup.add(jMesh);
    tieRodJoints.push(jMesh);
  }

  // Bow apparent-wind telltale ribbon mounted at the front timon nose (clear in Cockpit view!)
  const bowPostGeo = track(new THREE.CylinderGeometry(0.0065, 0.0085, 0.34, 8));
  const bowPost = new THREE.Mesh(bowPostGeo, alloyMat);
  bowPost.position.set(0, 0.54 + bodyLiftY, frontHubZ + 0.16);
  bodyGroup.add(bowPost);

  const bowTelltalePivot = new THREE.Group();
  bowTelltalePivot.position.set(0, 0.7 + bodyLiftY, frontHubZ + 0.16);
  bodyGroup.add(bowTelltalePivot);

  const bowRibbonMat = track(
    new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#ef4444',
      emissiveIntensity: 0.32,
      roughness: 0.45,
      side: THREE.DoubleSide,
    }),
  );
  const bowRibbonGeo = track(new THREE.PlaneGeometry(0.038, 0.28));
  bowRibbonGeo.rotateX(Math.PI / 2);
  bowRibbonGeo.translate(0, 0, 0.14);
  const bowRibbonMesh = new THREE.Mesh(bowRibbonGeo, bowRibbonMat);
  if (!isGhost) bowTelltalePivot.add(bowRibbonMesh);

  // Front Wheel Holder + Sleek Black Curved Front Mudguard (garde-boue avant anti-projections!)
  const frontWheelHolder = new THREE.Group();
  frontWheelHolder.rotation.x = Math.PI / 2 - casterRad;
  frontFork.add(frontWheelHolder);

  const frontWheel = makeWheel(alloyMat);
  frontWheel.scale.set(0.9, 0.94, 0.94);
  frontWheelHolder.add(frontWheel);

  const frontFenderGeo = track(
    new THREE.CylinderGeometry(
      wheelRadius * 1.07,
      wheelRadius * 1.07,
      wheelWidth * 0.98,
      18,
      1,
      true,
      Math.PI * 0.14,
      Math.PI * 0.68,
    ),
  );
  frontFenderGeo.rotateZ(Math.PI / 2);
  const frontFender = new THREE.Mesh(frontFenderGeo, blackFenderMat);
  frontFender.rotation.x = 0.22;
  frontFender.castShadow = !isGhost;
  frontWheelHolder.add(frontFender);

  // =========================================================================
  // 7. TAPERED MULTI-SECTION MAST + WELDED MAST-STEP + 6-BATTEN SWEPT-FOOT SAIL
  //    + CLEW PULLEY BLOCK + CUNNINGHAM DOWNHAUL + BRAIDED CATENARY MAINSHEET
  // =========================================================================
  const isSweptFootRig = spec.sailKind !== 'wing_f50';
  const mastPivot = new THREE.Group();
  mastPivot.position.set(0, 0.33 + bodyLiftY, -0.44);
  bodyGroup.add(mastPivot);

  // Welded stainless mast-step socket ("pied de mât inox") with triangular reinforcement gusset & locking pin
  const mastStepGeom = track(new THREE.CylinderGeometry(0.041, 0.047, 0.26, 16));
  const mastStep = new THREE.Mesh(mastStepGeom, alloyMat);
  mastStep.position.y = 0.1;
  mastStep.castShadow = !isGhost;
  mastPivot.add(mastStep);

  const gussetGeo = track(new THREE.BoxGeometry(0.018, 0.16, 0.12));
  const gusset = new THREE.Mesh(gussetGeo, alloyMat);
  gusset.position.set(0, 0.075, 0.06);
  gusset.rotation.x = 0.42;
  mastPivot.add(gusset);

  const mastCollarGeo = track(new THREE.CylinderGeometry(0.052, 0.052, 0.036, 16));
  const mastCollar = new THREE.Mesh(mastCollarGeo, carbonMat);
  mastCollar.position.y = 0.23;
  mastPivot.add(mastCollar);

  // Stainless retention pin & tack cunningham cleat on the mast step
  const stepCleatGeo = track(new THREE.BoxGeometry(0.022, 0.052, 0.038));
  const stepCleat = new THREE.Mesh(stepCleatGeo, carbonMat);
  stepCleat.position.set(0.042, 0.16, 0.03);
  mastPivot.add(stepCleat);

  const mastCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, mastHeightM * 0.34, 0.02),
    new THREE.Vector3(0, mastHeightM * 0.72, 0.09),
    new THREE.Vector3(0, mastHeightM, 0.21),
  ]);
  const mastGeom = track(buildTaperedMastGeometry(mastCurve, 28, 0.033, 0.014, 12));
  const mastBasePositions = new Float32Array(
    (mastGeom.attributes.position as THREE.BufferAttribute).array as Float32Array,
  );
  const mastMesh = new THREE.Mesh(mastGeom, isLudicAluRig ? aluMastMat : carbonMat);
  mastMesh.castShadow = !isGhost;
  mastPivot.add(mastMesh);

  // Machined black composite section ferrules (manchons d'emboîtement) along the 4-section demountable mast
  if (isLudicAluRig && !isGhost) {
    for (const [frac, rad] of [
      [0.26, 0.031],
      [0.54, 0.026],
      [0.78, 0.021],
    ] as const) {
      const ferruleGeo = track(new THREE.CylinderGeometry(rad, rad * 1.03, 0.052, 12));
      const pt = mastCurve.getPoint(frac);
      const ferrule = new THREE.Mesh(ferruleGeo, carbonMat);
      ferrule.position.copy(pt);
      mastPivot.add(ferrule);
    }
  }

  // Masthead wind vane ("girouette de tête de mât" with stainless rod, counterweight & red tail fin)
  const telltalePivot = new THREE.Group();
  telltalePivot.position.set(0, mastHeightM + 0.05, 0.21);
  mastPivot.add(telltalePivot);

  const vanePinGeo = track(new THREE.CylinderGeometry(0.005, 0.006, 0.12, 8));
  const vanePin = new THREE.Mesh(vanePinGeo, alloyMat);
  vanePin.position.y = -0.02;
  telltalePivot.add(vanePin);

  const vaneRodGeo = track(new THREE.CylinderGeometry(0.004, 0.004, 0.42, 8));
  vaneRodGeo.rotateX(Math.PI / 2);
  const vaneRod = new THREE.Mesh(vaneRodGeo, alloyMat);
  vaneRod.position.set(0, 0.03, 0.09);
  telltalePivot.add(vaneRod);

  const telltaleMat = track(
    new THREE.MeshStandardMaterial({
      color: '#ef4444',
      roughness: 0.38,
      emissive: '#ef4444',
      emissiveIntensity: 0.26,
      side: THREE.DoubleSide,
    }),
  );
  const telltaleGeom = track(new THREE.PlaneGeometry(0.075, 0.24));
  telltaleGeom.rotateY(Math.PI / 2);
  const telltaleMesh = new THREE.Mesh(telltaleGeom, telltaleMat);
  telltaleMesh.position.set(0, 0.045, 0.22);
  telltalePivot.add(telltaleMesh);

  // Sail Pivot Group (mounts cleanly on the exposed lower mast tube, matching the real Seagull Ludic photo!)
  const boomPivot = new THREE.Group();
  boomPivot.position.set(0, 0.56, 0.015);
  mastPivot.add(boomPivot);

  // Molded tack collar & cunningham tack hook at the bottom of the luff sleeve
  const tackCollarGeo = track(new THREE.CylinderGeometry(0.039, 0.039, 0.068, 14));
  const tackCollar = new THREE.Mesh(tackCollarGeo, carbonMat);
  tackCollar.position.set(0, 0.02, 0.01);
  boomPivot.add(tackCollar);

  // Cunningham / Tack Downhaul cord (étarqueur de point d'amure) tying sail tack to mast-step cleat!
  const cunninghamGeo = track(new THREE.CylinderGeometry(0.0055, 0.0055, 1.0, 8));
  const cunninghamMat = track(
    new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.68,
      metalness: 0.06,
    }),
  );
  const cunninghamRope = new THREE.Mesh(cunninghamGeo, cunninghamMat);
  cunninghamRope.visible = !isGhost && isSweptFootRig;
  mastPivot.add(cunninghamRope);

  // For F50 rigid wing only, retain horizontal structural wishbone; for Seagull Ludic, authentic boomless swept foot!
  if (!isSweptFootRig) {
    const boomGeom = track(new THREE.CylinderGeometry(0.023, 0.021, boomLengthM + 0.16, 10));
    boomGeom.rotateX(Math.PI / 2);
    boomGeom.translate(0, 0, (boomLengthM + 0.16) * 0.5);
    const boomMesh = new THREE.Mesh(boomGeom, alloyMat);
    boomMesh.castShadow = !isGhost;
    boomPivot.add(boomMesh);
  }

  // Clew Pulley Block (Poulie violon / émerillon de point d'écoute) shackled directly to the sail's clew!
  const restClew = computeSailPointRest(1, 0, mastHeightM, boomLengthM, isSweptFootRig);
  const clewBuilt = buildMarinePulleyBlock(track, pulleyMats, {
    sheaveRadius: 0.044,
    hasBecket: true,
    isGhost,
  });
  const clewBlockGroup = clewBuilt.group;
  clewBlockGroup.position.set(0, restClew.y - 0.06, restClew.z - 0.04);
  boomPivot.add(clewBlockGroup);
  const clewSheave = clewBuilt.sheave;
  const clewBecketAnchor = clewBuilt.becketAnchor;
  const clewSheaveAnchor = clewBuilt.sheaveAnchor;

  // Backward-compatible tackle anchor alias pointing to clew sheave
  const boomTackleAnchor = clewSheaveAnchor;

  const sailTex = isGhost
    ? null
    : track(
        createSailTexture(sailPrimaryColor, sailAccentColor, sailNumber, maxAnisotropy),
      );

  const sailGeom = track(buildSailGeometry(mastHeightM, boomLengthM, isSweptFootRig));
  const sailBasePositions = new Float32Array(
    (sailGeom.attributes.position as THREE.BufferAttribute).array as Float32Array,
  );

  const sailMat = track(
    new THREE.MeshPhysicalMaterial({
      map: sailTex,
      color: isGhost ? '#38bdf8' : '#ffffff',
      roughness: 0.3,
      metalness: 0.03,
      clearcoat: 0.34,
      clearcoatRoughness: 0.2,
      sheen: isGhost ? 0 : 0.48,
      sheenRoughness: 0.44,
      sheenColor: new THREE.Color('#fff9ee'),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: isGhost ? 0.34 : 0.98,
      alphaTest: isGhost ? 0.0 : 0.04,
      depthWrite: !isGhost,
    }),
  );

  const sailMesh = new THREE.Mesh(sailGeom, sailMat);
  sailMesh.castShadow = !isGhost;
  sailMesh.receiveShadow = !isGhost;
  let wingFlapPivot: THREE.Group | null = null;

  // 6 Real 3D Fiberglass Batten Ribs & Protruding Black Leech Tensioner Tips (visible on real photo!)
  const battenRodMeshes: THREE.Mesh[] = [];
  const battenTipMeshes: THREE.Mesh[] = [];
  const battenRodGeo = track(new THREE.CylinderGeometry(0.008, 0.006, 1.0, 6));
  const battenTipGeo = track(new THREE.CylinderGeometry(0.011, 0.007, 0.11, 8));
  battenTipGeo.rotateX(Math.PI / 2);

  if (spec.sailKind === 'wing_f50') {
    sailMesh.visible = false;
    const wingHeight = spec.mastHeightM - 0.54;
    const mainElemGeo = track(
      buildF50WingElementGeometry(wingHeight, spec.boomLengthM * 0.58, 0.58, 0.13),
    );
    const mainElemMat = track(
      new THREE.MeshPhysicalMaterial({
        color: isGhost ? '#38bdf8' : '#0f172a',
        roughness: 0.22,
        metalness: 0.45,
        clearcoat: 0.9,
        transparent: isGhost,
        opacity: isGhost ? 0.34 : 1,
        depthWrite: !isGhost,
      }),
    );
    const mainElem = new THREE.Mesh(mainElemGeo, mainElemMat);
    mainElem.castShadow = !isGhost;
    boomPivot.add(mainElem);

    const stripeGeo = track(new THREE.BoxGeometry(0.15, 0.55, spec.boomLengthM * 0.48));
    const stripeMat = track(
      new THREE.MeshStandardMaterial({
        color: isGhost ? '#7dd3fc' : '#f59e0b',
        roughness: 0.28,
        metalness: 0.2,
        transparent: isGhost,
        opacity: isGhost ? 0.32 : 1,
      }),
    );
    const stripe = new THREE.Mesh(stripeGeo, stripeMat);
    stripe.position.set(0, wingHeight * 0.55, spec.boomLengthM * 0.28);
    boomPivot.add(stripe);

    wingFlapPivot = new THREE.Group();
    wingFlapPivot.position.set(0, 0, spec.boomLengthM * 0.56);
    boomPivot.add(wingFlapPivot);

    const flapGeo = track(
      buildF50WingElementGeometry(wingHeight * 0.96, spec.boomLengthM * 0.46, 0.36, 0.06),
    );
    const flapMat = track(
      new THREE.MeshPhysicalMaterial({
        color: isGhost ? '#7dd3fc' : '#f59e0b',
        roughness: 0.28,
        metalness: 0.18,
        clearcoat: 0.65,
        transparent: isGhost,
        opacity: isGhost ? 0.32 : 1,
        depthWrite: !isGhost,
      }),
    );
    const flapMesh = new THREE.Mesh(flapGeo, flapMat);
    flapMesh.castShadow = !isGhost;
    wingFlapPivot.add(flapMesh);
  } else {
    boomPivot.add(sailMesh);

    if (!isGhost) {
      for (let bi = 0; bi < BATTEN_V_STATIONS.length; bi++) {
        // Subtle 3D fiberglass batten spine & protruding black leech tensioner cap (exact match to photo!)
        const rod = new THREE.Mesh(battenRodGeo, carbonMat);
        boomPivot.add(rod);
        battenRodMeshes.push(rod);

        const tip = new THREE.Mesh(battenTipGeo, bootMat);
        tip.castShadow = true;
        boomPivot.add(tip);
        battenTipMeshes.push(tip);
      }
    }
  }

  // Dual-Tier Animated Wool Telltales (Penons haut & bas — Red Port / Green Starboard)
  const penonGeo = track(new THREE.PlaneGeometry(0.032, 0.28));
  penonGeo.rotateX(Math.PI / 2);
  penonGeo.translate(0, 0, 0.14);
  const penonLeftMat = track(
    new THREE.MeshBasicMaterial({ color: '#ef4444', side: THREE.DoubleSide }),
  );
  const penonRightMat = track(
    new THREE.MeshBasicMaterial({ color: '#10b981', side: THREE.DoubleSide }),
  );
  const sailPenonLeft = new THREE.Mesh(penonGeo, penonLeftMat);
  sailPenonLeft.position.set(-0.075, mastHeightM * 0.34, boomLengthM * 0.3);
  const sailPenonRight = new THREE.Mesh(penonGeo, penonRightMat);
  sailPenonRight.position.set(0.075, mastHeightM * 0.34, boomLengthM * 0.3);

  const sailPenonUpperLeft = new THREE.Mesh(penonGeo, penonLeftMat);
  sailPenonUpperLeft.position.set(-0.065, mastHeightM * 0.6, boomLengthM * 0.24);
  const sailPenonUpperRight = new THREE.Mesh(penonGeo, penonRightMat);
  sailPenonUpperRight.position.set(0.065, mastHeightM * 0.6, boomLengthM * 0.24);

  if (!isGhost) {
    boomPivot.add(sailPenonLeft, sailPenonRight, sailPenonUpperLeft, sailPenonUpperRight);
  }

  // Ultra-Realistic Textured Braided Volumetric 3D Mainsheet Rope (3:1 Purchase + Live Cockpit Tail!)
  const ropeTexture = isGhost ? null : track(createBraidedRopeTexture(maxAnisotropy));
  const ropeSegGeo = track(new THREE.CylinderGeometry(0.0115, 0.0115, 1.0, 10));
  const ropeMat = track(
    new THREE.MeshStandardMaterial({
      map: ropeTexture,
      color: ropeTexture ? '#ffffff' : '#f97316',
      roughness: 0.62,
      metalness: 0.03,
    }),
  );

  const makeRopeSpan = (count: number): THREE.Mesh[] => {
    const arr: THREE.Mesh[] = [];
    for (let i = 0; i < count; i++) {
      const seg = new THREE.Mesh(ropeSegGeo, ropeMat);
      seg.visible = !isGhost;
      seg.castShadow = !isGhost;
      bodyGroup.add(seg);
      arr.push(seg);
    }
    return arr;
  };

  // Span A: Clew Becket -> Forward Mast-Foot Swivel Block (iconic diagonal line from real photo!)
  const sheetSpanA = makeRopeSpan(5);
  // Span B: Forward Mast-Foot Swivel Block -> Clew Pulley Sheave (2:1 return leg)
  const sheetSpanB = makeRopeSpan(5);
  // Span C: Clew Pulley Sheave -> Cockpit Ratchet Turret Block (3:1 working haul leg)
  const sheetSpanC = makeRopeSpan(5);
  // Span D: Cockpit Ratchet Cam Cleat -> Pilot's Gloved Hands
  const sheetSpanD = makeRopeSpan(4);
  // Tail: Pilot's Hands -> Coiled/Draped Slack Tail inside Blue Bucket Seat
  const sheetTailSegs = makeRopeSpan(3);
  const sheetRopeSegments: THREE.Mesh[] = [
    ...sheetSpanA,
    ...sheetSpanB,
    ...sheetSpanC,
    ...sheetSpanD,
    ...sheetTailSegs,
  ];

  // Keep lightweight reference line hidden (replaced by volumetric braided 3D catenary rope spans)
  const sheetRopeGeo = track(new THREE.BufferGeometry());
  sheetRopeGeo.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array(2 * 3), 3),
  );
  const sheetRopeMat = track(new THREE.LineBasicMaterial({ visible: false }));
  const sheetRopeLine = new THREE.Line(sheetRopeGeo, sheetRopeMat);
  sheetRopeLine.visible = false;
  bodyGroup.add(sheetRopeLine);

  // 7. NELLY Auto-Largueur Safety Module:
  // On boomless swept-foot rigs (Seagull Ludic), mount compact housing bolted cleanly onto the central chassis beam
  // between the mast-foot block and cockpit turret so it never floats in mid-air on the side!
  const autoBoxGroup = new THREE.Group();
  if (isSweptFootRig) {
    autoBoxGroup.position.set(0, 0.348 + bodyLiftY, -0.262);
    autoBoxGroup.scale.setScalar(0.58);
    bodyGroup.add(autoBoxGroup);
  } else {
    autoBoxGroup.position.set(0, -0.06, boomLengthM * 0.55);
    boomPivot.add(autoBoxGroup);
  }

  const autoBodyGeom = track(new THREE.BoxGeometry(0.11, 0.075, 0.16));
  const autoBodyMat = track(
    new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.35,
      metalness: 0.6,
    }),
  );
  autoBoxGroup.add(new THREE.Mesh(autoBodyGeom, autoBodyMat));

  const servoArmGeom = track(new THREE.BoxGeometry(0.024, 0.09, 0.024));
  servoArmGeom.translate(0, -0.04, 0);
  const servoArmMat = track(
    new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      roughness: 0.3,
      metalness: 0.5,
    }),
  );
  const autoReleaseServoArm = new THREE.Mesh(servoArmGeom, servoArmMat);
  autoReleaseServoArm.position.set(0, isSweptFootRig ? 0.04 : -0.02, 0.04);
  autoBoxGroup.add(autoReleaseServoArm);

  const ledGeom = track(new THREE.SphereGeometry(0.016, 10, 10));
  const ledGreenMat = track(
    new THREE.MeshStandardMaterial({
      color: '#10b981',
      emissive: '#10b981',
      emissiveIntensity: 1.4,
      roughness: 0.2,
    }),
  );
  const ledRedMat = track(
    new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#ef4444',
      emissiveIntensity: 0,
      roughness: 0.2,
    }),
  );

  const ledGreen = new THREE.Mesh(ledGeom, ledGreenMat);
  ledGreen.position.set(isSweptFootRig ? -0.025 : -0.06, isSweptFootRig ? 0.042 : 0.01, -0.03);
  autoBoxGroup.add(ledGreen);

  const ledRed = new THREE.Mesh(ledGeom, ledRedMat);
  ledRed.position.set(isSweptFootRig ? 0.025 : -0.06, isSweptFootRig ? 0.042 : 0.01, -0.03);
  autoBoxGroup.add(ledRed);

  autoBoxGroup.visible = false;

  // 8. Grounded Contact Shadow plane
  const shadowGeom = track(
    new THREE.PlaneGeometry(spec.axleWidthM * 1.48, spec.hullLengthM * 1.38),
  );
  shadowGeom.rotateX(-Math.PI / 2);
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: isGhost ? 0 : 0.46,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const contactShadow = new THREE.Mesh(shadowGeom, shadowMat);
  contactShadow.position.set(0, 0.025, 0.2);
  root.add(contactShadow);

  // 9. Pedagogical 3-Arrow Sail Wind Vectors attached directly to boomPivot
  //    (stays 100% locked onto the sail through heel, mast rake, mast bend & boom swing!):
  //    3 compact arrows at 27% / 51% / 74% sail height arriving from the exact apparent wind
  //    direction and colored dynamically by sail trim efficiency:
  //    Sky blue = luffing (Border) | Emerald green = optimal | Orange = stalled (Choquer)
  const vectorsGroup = new THREE.Group();
  vectorsGroup.visible = false;
  boomPivot.add(vectorsGroup);

  const sleekShaftGeom = track(buildSleekShaftGeometry());
  const sleekHeadGeom = track(buildSleekHeadGeometry());
  const pinGeo = track(new THREE.SphereGeometry(0.032, 10, 8));
  const pinMat = track(
    new THREE.MeshBasicMaterial({ color: '#f8fafc', transparent: true, opacity: 0.92 }),
  );

  const sailWindArrows: SleekVectorArrow3D[] = [];
  const sailArrowPins: THREE.Mesh[] = [];
  for (let i = 0; i < SAIL_ARROW_TIERS.length; i++) {
    const mat = track(
      new THREE.MeshBasicMaterial({
        color: '#22c55e',
        transparent: true,
        opacity: 0.96,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const group = new THREE.Group();
    const shaft = new THREE.Mesh(sleekShaftGeom, mat);
    const head = new THREE.Mesh(sleekHeadGeom, mat);
    shaft.renderOrder = 10;
    head.renderOrder = 10;
    group.add(shaft, head);
    vectorsGroup.add(group);
    sailWindArrows.push({ group, shaft, head, mat });

    const pin = new THREE.Mesh(pinGeo, pinMat);
    pin.renderOrder = 11;
    vectorsGroup.add(pin);
    sailArrowPins.push(pin);
  }

  // High-visibility 3D Wind Triangle Vectors right near the yacht bow:
  // Vent réel (Sky Blue) + Vent vitesse (Amber Gold) = Vent apparent (Crimson Rose)
  const windTriangleGroup = new THREE.Group();
  windTriangleGroup.visible = false;
  root.add(windTriangleGroup);

  const makeTriangleArrow = (hex: string): SleekVectorArrow3D => {
    const mat = track(
      new THREE.MeshBasicMaterial({
        color: hex,
        transparent: true,
        opacity: 0.96,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const group = new THREE.Group();
    const shaft = new THREE.Mesh(sleekShaftGeom, mat);
    const head = new THREE.Mesh(sleekHeadGeom, mat);
    shaft.renderOrder = 16;
    head.renderOrder = 16;
    group.add(shaft, head);
    windTriangleGroup.add(group);
    return { group, shaft, head, mat };
  };

  const triOriginDotGeo = track(new THREE.SphereGeometry(0.085, 14, 10));
  const triOriginDotMat = track(
    new THREE.MeshBasicMaterial({ color: '#ffffff', depthWrite: false }),
  );
  const triOriginDot = new THREE.Mesh(triOriginDotGeo, triOriginDotMat);
  triOriginDot.position.set(0, 0.56, -2.05);
  triOriginDot.renderOrder = 17;
  windTriangleGroup.add(triOriginDot);

  const trueWindVecArrow = makeTriangleArrow('#38bdf8');
  const speedWindVecArrow = makeTriangleArrow('#fbbf24');
  const apparentWindVecArrow = makeTriangleArrow('#fb7185');

  const trueWindLabel = createWindVectorLabelSprite(
    'Vent réel',
    'rgba(2, 132, 199, 0.92)',
    '#bae6fd',
    track,
  );
  const speedWindLabel = createWindVectorLabelSprite(
    'Vent vitesse',
    'rgba(217, 119, 6, 0.92)',
    '#fde68a',
    track,
  );
  const apparentWindLabel = createWindVectorLabelSprite(
    'Vent apparent',
    'rgba(225, 29, 72, 0.94)',
    '#fecdd3',
    track,
  );
  windTriangleGroup.add(trueWindLabel, speedWindLabel, apparentWindLabel);

  return {
    root,
    heelPivot,
    bodyGroup,
    pilotHeadGroup,
    hullMat,
    seatMat,
    axleMesh,
    axleBasePositions,
    frontSteerAxis,
    frontFork,
    frontWheel,
    leftRearWheel,
    rightRearWheel,
    palonnierGroup,
    palonnierBar,
    tieRodLeft,
    tieRodRight,
    tieRodJoints,
    leftLegGroup,
    rightLegGroup,
    rightArmGroup,
    leftArmGroup,
    bowTelltalePivot,
    mastPivot,
    mastMesh,
    mastBasePositions,
    boomPivot,
    sailMesh,
    sailBasePositions,
    battenTipMeshes,
    battenRodMeshes,
    wingFlapPivot,
    telltalePivot,
    sailPenonLeft,
    sailPenonRight,
    sailPenonUpperLeft,
    sailPenonUpperRight,
    clewBlockGroup,
    clewSheave,
    clewBecketAnchor,
    clewSheaveAnchor,
    mastFootBlockGroup,
    mastFootSheave,
    mastFootAnchor,
    cockpitTurretGroup,
    cockpitSheave,
    cockpitPulleyAnchor,
    cunninghamRope,
    sheetSpanA,
    sheetSpanB,
    sheetSpanC,
    sheetSpanD,
    sheetTailSegs,
    sheetRopeSegments,
    sheetRopeLine,
    ropeTexture,
    boomTackleAnchor,
    pilotHandAnchor,
    autoReleaseServoArm,
    ledGreenMat,
    ledRedMat,
    contactShadow,
    sailWindArrows,
    sailArrowPins,
    windTriangleGroup,
    trueWindVecArrow,
    speedWindVecArrow,
    apparentWindVecArrow,
    trueWindLabel,
    speedWindLabel,
    apparentWindLabel,
    sailMastHeightM: mastHeightM,
    sailBoomLengthM: boomLengthM,
    isSweptFootRig,
    prevSheetTrim: 0.3,
    sheaveSpinRad: 0,
    vectorsGroup,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

export function updateYachtRigAnimation(
  handles: YachtRigHandles,
  spec: YachtSpec,
  params: {
    x: number;
    z: number;
    headingRad: number;
    heelRad: number;
    pitchRad?: number;
    suspensionY?: number;
    surfaceRollRad?: number;
    axleFlexDeg: number;
    mastBendRatio: number;
    effectiveSheetTrim: number;
    steerRad: number;
    wheelSpinRad: number;
    boomAngleRad: number;
    mastRakeDeg: number;
    sailCamber: number;
    luffing: boolean;
    sailFlow?: SailFlowState;
    trueWindRelRad: number;
    trueWindKts: number;
    speedMs?: number;
    apparentWindRelRad: number;
    apparentWindKts: number;
    driveForceN: number;
    lateralForceN: number;
    autoRelease: AutoReleaseState;
    autoReleaseEnabled: boolean;
    timeSec: number;
    showVectors: boolean;
    hidePilotHead: boolean;
    mastHeightOverrideM?: number;
  },
): void {
  handles.root.position.set(params.x, 0, params.z);
  handles.root.rotation.y = -params.headingRad;
  handles.pilotHeadGroup.visible = !params.hidePilotHead;

  // Pivot around leeward rear wheel with live suspension heave, longitudinal pitch & sand micro-roll
  const halfAxle = spec.axleWidthM * 0.5;
  const pivotSide = params.heelRad >= 0 ? 1 : -1;
  const pivotX = pivotSide * halfAxle;
  const suspY = params.suspensionY ?? 0;
  const pitchRad = params.pitchRad ?? 0;
  const surfaceRollRad = params.surfaceRollRad ?? 0;
  handles.heelPivot.position.set(pivotX, suspY, 0);
  handles.bodyGroup.position.set(-pivotX, 0, 0);
  handles.heelPivot.rotation.set(pitchRad, 0, -(params.heelRad + surfaceRollRad));

  // Keep grounded contact shadow subtly reactive to wheel-lift height
  const liftScale = 1 + Math.min(0.22, Math.abs(params.heelRad) * 0.28);
  handles.contactShadow.scale.set(liftScale, 1, 1);

  // 47.5° Caster steering fork + Palonnier footbar yaw + Pilot feet pushing pedals + Uniball Tie-rods!
  handles.frontFork.rotation.y = -params.steerRad;
  const palYaw = -params.steerRad * 0.92;
  handles.palonnierGroup.rotation.y = palYaw;

  // Feet & legs visibly extend/retract with the exposed stainless palonnier bar + subtle ankle pitch
  const pedalPushZ = Math.sin(palYaw) * 0.22;
  handles.leftLegGroup.position.z = 0.26 + pedalPushZ;
  handles.rightLegGroup.position.z = 0.26 - pedalPushZ;
  handles.leftLegGroup.rotation.x = pedalPushZ * 0.24;
  handles.rightLegGroup.rotation.x = -pedalPushZ * 0.24;

  // Pilot arms & hand pull aft when sheeting in (border) and reach forward when easing (choquer)
  const pullZ = (params.effectiveSheetTrim - 0.5) * 0.24;
  handles.rightArmGroup.position.z = 0.54 + pullZ;
  handles.leftArmGroup.position.z = 0.54 + pullZ * 0.72;
  handles.rightArmGroup.rotation.x = -pullZ * 0.4;
  handles.leftArmGroup.rotation.x = -pullZ * 0.26;
  handles.pilotHandAnchor.position.set(0.015, 0.545, 0.09 + pullZ);

  // Bow telltale aligns with apparent wind right in front of the pilot!
  handles.bowTelltalePivot.rotation.y =
    -params.apparentWindRelRad + Math.sin(params.timeSec * 12) * 0.06;

  handles.frontWheel.rotation.x = -params.wheelSpinRad;
  handles.leftRearWheel.rotation.x = -params.wheelSpinRad;
  handles.rightRearWheel.rotation.x = -params.wheelSpinRad;

  // Real-time fiberglass rear axle flex under lateral load & wheel lift!
  const axleAttr = handles.axleMesh.geometry.attributes.position as THREE.BufferAttribute;
  const axleArr = axleAttr.array as Float32Array;
  const axleBase = handles.axleBasePositions;
  const flexY = THREE.MathUtils.clamp(params.axleFlexDeg * 0.0095, -0.065, 0.065);
  for (let i = 0; i < axleAttr.count; i++) {
    const idx = i * 3;
    const bx = axleBase[idx];
    const normX = bx / Math.max(0.2, halfAxle);
    axleArr[idx + 1] = axleBase[idx + 1] - flexY * normX * Math.abs(normX);
  }
  axleAttr.needsUpdate = true;

  // Live 2-Axis Composite Mast Flex:
  // 1) Aft compression curve ("poulie dans poulie" from sheet load)
  // 2) Lateral downwind tip flex from real aerodynamic side force & gusts!
  const sideSign = params.boomAngleRad >= 0 ? 1 : -1;
  handles.mastPivot.rotation.x = THREE.MathUtils.degToRad(params.mastRakeDeg);
  const mastAttr = handles.mastMesh.geometry.attributes.position as THREE.BufferAttribute;
  const mastArr = mastAttr.array as Float32Array;
  const mastBase = handles.mastBasePositions;
  const effectiveMastH = params.mastHeightOverrideM ?? spec.mastHeightM;
  const aeroLoadNorm = THREE.MathUtils.clamp(Math.abs(params.lateralForceN) / 520, 0, 1.25);
  const aftBendMag = params.mastBendRatio * 0.28 + aeroLoadNorm * 0.08;
  const latBendMag = sideSign * aeroLoadNorm * 0.22 * (params.luffing ? 0.2 : 1.0);
  for (let i = 0; i < mastAttr.count; i++) {
    const idx = i * 3;
    const by = mastBase[idx + 1];
    const v = THREE.MathUtils.clamp(by / Math.max(0.5, effectiveMastH), 0, 1);
    const v2 = v * v;
    mastArr[idx] = mastBase[idx] + v2 * latBendMag;
    mastArr[idx + 2] = mastBase[idx + 2] + v2 * aftBendMag;
  }
  mastAttr.needsUpdate = true;
  handles.telltalePivot.position.set(latBendMag, effectiveMastH + 0.05, 0.21 + aftBendMag);

  handles.boomPivot.rotation.y = params.boomAngleRad;
  handles.telltalePivot.rotation.y = -params.apparentWindRelRad;

  // Live Cunningham / Tack Downhaul cord connecting sail tack collar straight down to mast step!
  if (handles.cunninghamRope.visible) {
    _tmpV0.set(0.036, 0.16, 0.03);
    _tmpV1.set(0.024, 0.56, 0.025);
    orientCylinderBetween(handles.cunninghamRope, _tmpV0, _tmpV1, 1.0);
  }

  // Dual-tier wool sail telltales (Penons) reacting realistically to laminar/luffing/stalled airflow!
  const flowState: SailFlowState =
    params.sailFlow ?? (params.luffing ? 'faseye' : 'optimal');
  const flutterL =
    flowState === 'faseye'
      ? Math.sin(params.timeSec * 25) * 0.68
      : flowState === 'decroche' && sideSign < 0
        ? Math.sin(params.timeSec * 19 + 1.1) * 0.45
        : Math.sin(params.timeSec * 5.2) * 0.07;
  const flutterR =
    flowState === 'faseye'
      ? -Math.sin(params.timeSec * 23 + 0.7) * 0.68
      : flowState === 'decroche' && sideSign > 0
        ? Math.sin(params.timeSec * 18 + 2.2) * 0.45
        : -Math.sin(params.timeSec * 5.2 + 0.4) * 0.07;

  handles.sailPenonLeft.rotation.y = flutterL;
  handles.sailPenonRight.rotation.y = flutterR;
  handles.sailPenonUpperLeft.rotation.y = flutterL * 1.12;
  handles.sailPenonUpperRight.rotation.y = flutterR * 1.12;

  const billowAmp = params.sailCamber * 0.37 * (1 - params.mastBendRatio * 0.15);
  // Real aerodynamic leech twist ("vrillage de chute"): opens subtly at head when eased or loaded in gusts
  const twistAmp =
    sideSign * (0.12 * (1 - params.effectiveSheetTrim * 0.65) + aeroLoadNorm * 0.09);

  if (handles.wingFlapPivot) {
    const targetFlap = params.luffing ? 0 : sideSign * params.sailCamber * 0.42;
    handles.wingFlapPivot.rotation.y = targetFlap;
  } else {
    // Dynamic 6-batten sail camber + leech twist + 2-axis mast bend + realistic luff-to-leech flutter wave!
    const posAttr = handles.sailMesh.geometry.attributes.position as THREE.BufferAttribute;
    const base = handles.sailBasePositions;
    const arr = posAttr.array as Float32Array;

    const row = SAIL_SEGS_U + 1;
    const cosB = Math.cos(-params.boomAngleRad);
    const sinB = Math.sin(-params.boomAngleRad);
    const mastLatInSailX = latBendMag * cosB;
    const mastLatInSailZ = -latBendMag * sinB;

    for (let iv = 0; iv <= SAIL_SEGS_V; iv++) {
      const v = iv / SAIL_SEGS_V;
      const verticalEnv = Math.sin(v * Math.PI * 0.9 + 0.14);
      const v2 = v * v;
      const luffBendZ = v2 * aftBendMag + v2 * mastLatInSailZ;
      const luffBendX = v2 * mastLatInSailX;
      const twistX = v2 * twistAmp;

      for (let iu = 0; iu <= SAIL_SEGS_U; iu++) {
        const u = iu / SAIL_SEGS_U;
        const idx = (iv * row + iu) * 3;
        // Asymmetric NACA airfoil draft (peak camber at ~36% chord!)
        const chordEnv = Math.sin(Math.pow(u, 0.84) * Math.PI) * (1 - u * 0.18);
        let xOff =
          luffBendX * (1 - u * 0.35) +
          sideSign * billowAmp * chordEnv * verticalEnv +
          u * twistX;

        if (params.luffing && u > 0.1) {
          // Traveling fabric ripple wave propagating from luff to leech!
          const wave = Math.sin(params.timeSec * 24 - u * 9.5 + v * 3.4);
          xOff += wave * 0.095 * Math.pow(u, 0.85);
        }
        arr[idx] = base[idx] + xOff;
        arr[idx + 2] = base[idx + 2] + luffBendZ * (1 - u * 0.42);
      }
    }
    posAttr.needsUpdate = true;
    handles.sailMesh.geometry.computeVertexNormals();

    // Keep all 6 3D fiberglass batten ribs & protruding black leech tips locked to the live sail surface!
    for (let bi = 0; bi < handles.battenTipMeshes.length; bi++) {
      const bV = BATTEN_V_STATIONS[bi];
      const iv = Math.round(bV * SAIL_SEGS_V);
      const luffIdx = (iv * row + 1) * 3;
      const midIdx = (iv * row + Math.round(SAIL_SEGS_U * 0.5)) * 3;
      const leechIdx = (iv * row + SAIL_SEGS_U) * 3;
      const preLeechIdx = (iv * row + SAIL_SEGS_U - 1) * 3;

      _tmpV0.set(arr[luffIdx], arr[luffIdx + 1], arr[luffIdx + 2]);
      _tmpV1.set(arr[leechIdx], arr[leechIdx + 1], arr[leechIdx + 2]);
      const rod = handles.battenRodMeshes[bi];
      if (rod) {
        _tmpV2.set(arr[midIdx], arr[midIdx + 1], arr[midIdx + 2]);
        orientCylinderBetween(rod, _tmpV0, _tmpV1, 0.85);
        rod.position.x = (_tmpV0.x + _tmpV1.x) * 0.35 + _tmpV2.x * 0.3;
      }

      const tip = handles.battenTipMeshes[bi];
      if (tip) {
        _tmpV3.set(arr[preLeechIdx], arr[preLeechIdx + 1], arr[preLeechIdx + 2]);
        _tmpLook.subVectors(_tmpV1, _tmpV3).normalize();
        tip.position.copy(_tmpV1).addScaledVector(_tmpLook, 0.035);
        _tmpQuat.setFromUnitVectors(_fwdAxis, _tmpLook);
        tip.quaternion.copy(_tmpQuat);
      }
    }

    // Lock Clew Pulley Block directly onto the live animated clew corner (iv = 0, iu = SAIL_SEGS_U)!
    const clewIdx = SAIL_SEGS_U * 3;
    handles.clewBlockGroup.position.set(
      arr[clewIdx],
      arr[clewIdx + 1] - 0.075,
      arr[clewIdx + 2] - 0.045,
    );
  }

  // =========================================================================
  // LIVE KINEMATICS: UNIBALL TIE-RODS, 3 SWIVEL PULLEY BLOCKS, SPINNING SHEAVES,
  // & TENSION-DRIVEN BRAIDED CATENARY MAINSHEET ROPE WITH LIVE COCKPIT TAIL!
  // =========================================================================
  if (handles.sheetRopeSegments.length > 0 && handles.sheetRopeSegments[0].castShadow) {
    handles.root.updateMatrixWorld(true);
    const liveBodyLiftY = handles.cockpitPulleyAnchor.position.y - 0.445;
    handles.pilotHandAnchor.position.y = 0.545 + liveBodyLiftY;

    // 1. Steering tie-rods + 4 gleaming Uniball rod-end ball joints
    const palY = handles.palonnierGroup.position.y - 0.012;
    const palZ = handles.palonnierGroup.position.z;
    const cosP = Math.cos(palYaw);
    const sinP = Math.sin(palYaw);
    const forkZ = handles.frontSteerAxis.position.z + 0.145;
    const forkY = palY - 0.015;

    // Left tie-rod (palonnier left horn -> front fork left horn)
    _tmpV0.set(-0.21 * cosP - 0.03 * sinP, palY, palZ + 0.21 * sinP - 0.03 * cosP);
    _tmpV1.set(-0.135 * cosP, forkY, forkZ + 0.135 * sinP);
    orientCylinderBetween(handles.tieRodLeft, _tmpV0, _tmpV1, 1);
    if (handles.tieRodJoints.length >= 4) {
      handles.tieRodJoints[0].position.copy(_tmpV0);
      handles.tieRodJoints[1].position.copy(_tmpV1);
    }

    // Right tie-rod (palonnier right horn -> front fork right horn)
    _tmpV2.set(0.21 * cosP - 0.03 * sinP, palY, palZ - 0.21 * sinP - 0.03 * cosP);
    _tmpV3.set(0.135 * cosP, forkY, forkZ - 0.135 * sinP);
    orientCylinderBetween(handles.tieRodRight, _tmpV2, _tmpV3, 1);
    if (handles.tieRodJoints.length >= 4) {
      handles.tieRodJoints[2].position.copy(_tmpV2);
      handles.tieRodJoints[3].position.copy(_tmpV3);
    }

    // 2. Spin all 3 pulley sheaves proportionally to live sheet haul/ease travel + scroll braided rope texture!
    const deltaTrim = params.effectiveSheetTrim - handles.prevSheetTrim;
    handles.prevSheetTrim = params.effectiveSheetTrim;
    handles.sheaveSpinRad += deltaTrim * 22.0;
    handles.clewSheave.rotation.x = handles.sheaveSpinRad * 1.15;
    handles.mastFootSheave.rotation.x = -handles.sheaveSpinRad * 0.95;
    handles.cockpitSheave.rotation.x = handles.sheaveSpinRad * 1.35;
    if (handles.ropeTexture) {
      handles.ropeTexture.offset.y = -params.effectiveSheetTrim * 2.6;
    }

    // 3. Extract live anchor coordinates in bodyGroup local space for all 3 blocks + pilot hands
    handles.clewBecketAnchor.getWorldPosition(_tmpV0);
    handles.bodyGroup.worldToLocal(_tmpV0); // P0 = Clew becket (dead-end knot)

    handles.clewSheaveAnchor.getWorldPosition(_tmpV1);
    handles.bodyGroup.worldToLocal(_tmpV1); // P1 = Clew pulley sheave

    handles.mastFootAnchor.getWorldPosition(_tmpV2);
    handles.bodyGroup.worldToLocal(_tmpV2); // P2 = Forward mast-foot swivel block

    _tmpV3.copy(handles.cockpitPulleyAnchor.position); // P3 = Cockpit ratchet turret block
    _tmpV4.copy(handles.pilotHandAnchor.position); // P4 = Pilot's gloved hands

    // 4. Dynamically swivel the 3 pulley blocks to track exact real-time rope angles!
    // Cockpit turret block yaws toward the sail clew
    const dxTurret = _tmpV1.x - _tmpV3.x;
    const dzTurret = _tmpV1.z - _tmpV3.z;
    handles.cockpitTurretGroup.rotation.y = Math.atan2(dxTurret, dzTurret);

    // Forward mast-foot swivel block aims toward the clew
    _tmpLook.subVectors(_tmpV1, _tmpV2);
    if (_tmpLook.lengthSq() > 1e-4) {
      _tmpLook.normalize();
      _tmpQuat.setFromUnitVectors(_downAxis, _tmpLook);
      handles.mastFootBlockGroup.quaternion.copy(_tmpQuat);
    }

    // Clew swivel block tilts naturally toward the midpoint of the two deck blocks
    _tmpMid.addVectors(_tmpV2, _tmpV3).multiplyScalar(0.5);
    _tmpAxis.subVectors(_tmpMid, _tmpV1);
    if (_tmpAxis.lengthSq() > 1e-4) {
      const localDownAngle = Math.atan2(_tmpAxis.x, Math.max(0.25, -_tmpAxis.y));
      handles.clewBlockGroup.rotation.z = THREE.MathUtils.clamp(localDownAngle * 0.45, -0.55, 0.55);
    }

    // 5. Compute physical mainsheet tension -> drives realistic catenary sag & wind flutter!
    const windLoadFactor = THREE.MathUtils.clamp(params.apparentWindKts / 14, 0, 1.35);
    const tension = params.luffing
      ? 0.14
      : THREE.MathUtils.clamp(
          params.effectiveSheetTrim * 0.72 + windLoadFactor * 0.42 + aeroLoadNorm * 0.25,
          0.14,
          1.0,
        );
    const slackFactor = Math.pow(1 - tension, 1.45);
    // Natural realistic marine rope catenary (0.6 cm taut -> max ~8.5 cm when slack at rest, never plunging through chassis!)
    const mainSag = 0.006 + slackFactor * 0.082;
    const flutterAmp = slackFactor * (params.luffing ? 0.02 : 0.01);
    const ropePassSide = _tmpV1.x >= 0 ? 1 : -1;

    // Slight lateral separation between outgoing & return tackle strands so both legs read cleanly!
    const legSep = 0.022;
    _tmpMid.copy(_tmpV2);
    _tmpMid.x -= legSep;
    // Span A: Clew Becket -> Forward Mast-Foot Block
    orientCatenarySpan(
      handles.sheetSpanA,
      _tmpV0,
      _tmpMid,
      mainSag * 0.88,
      flutterAmp,
      params.timeSec,
      0.0,
      0.92,
      'overhead',
      ropePassSide,
      liveBodyLiftY,
    );

    // Span B: Forward Mast-Foot Block -> Clew Sheave
    _tmpMid.copy(_tmpV2);
    _tmpMid.x += legSep;
    orientCatenarySpan(
      handles.sheetSpanB,
      _tmpMid,
      _tmpV1,
      mainSag * 0.94,
      flutterAmp,
      params.timeSec,
      1.6,
      0.95,
      'overhead',
      ropePassSide,
      liveBodyLiftY,
    );

    // Span C: Clew Sheave -> Cockpit Ratchet Turret Block
    orientCatenarySpan(
      handles.sheetSpanC,
      _tmpV1,
      _tmpV3,
      mainSag,
      flutterAmp * 1.05,
      params.timeSec,
      3.1,
      1.02,
      'overhead',
      ropePassSide,
      liveBodyLiftY,
    );

    // Span D: Cockpit Ratchet Block / Cam Cleat -> Pilot's Gloved Hands
    orientCatenarySpan(
      handles.sheetSpanD,
      _tmpV3,
      _tmpV4,
      0.004 + slackFactor * 0.024,
      flutterAmp * 0.25,
      params.timeSec,
      4.4,
      1.08,
      'cockpit_hand',
      ropePassSide,
      liveBodyLiftY,
    );

    // Live Coiled / Draped Mainsheet Tail resting cleanly on top of the Cockpit Bucket Cushion (grows longer as you border!)
    const tailLen = 0.14 + params.effectiveSheetTrim * 0.26;
    _tmpMid.set(
      _tmpV4.x + 0.105,
      Math.max(0.475 + liveBodyLiftY, _tmpV4.y - 0.065),
      _tmpV4.z + tailLen * 0.56,
    );
    orientCatenarySpan(
      handles.sheetTailSegs,
      _tmpV4,
      _tmpMid,
      0.018 + params.effectiveSheetTrim * 0.012,
      0.002,
      params.timeSec,
      5.5,
      1.02,
      'cockpit_tail',
      ropePassSide,
      liveBodyLiftY,
    );
  }

  // NELLY Auto-releaser servo & LEDs (only visible if enabled)
  if (handles.autoReleaseServoArm.parent) {
    handles.autoReleaseServoArm.parent.visible = params.autoReleaseEnabled;
  }
  handles.autoReleaseServoArm.rotation.x = THREE.MathUtils.degToRad(
    params.autoRelease.servoAngleDeg,
  );
  handles.ledGreenMat.emissiveIntensity =
    params.autoReleaseEnabled && params.autoRelease.ledGreenOn ? 1.8 : 0.05;
  handles.ledRedMat.emissiveIntensity =
    params.autoReleaseEnabled && params.autoRelease.ledRedOn ? 2.4 : 0.05;

  // 3 compact pedagogical wind-flow arrows locked directly onto the sail (inside boomPivot)
  handles.vectorsGroup.visible = params.showVectors;
  if (params.showVectors) {
    if (flowState === 'optimal') {
      _sailArrowColor.set('#22c55e');
    } else if (flowState === 'faseye') {
      _sailArrowColor.set('#38bdf8');
    } else {
      _sailArrowColor.set('#f97316');
    }

    const awBlowX = -Math.sin(params.apparentWindRelRad);
    const awBlowZ = Math.cos(params.apparentWindRelRad);

    const rakeRad = THREE.MathUtils.degToRad(params.mastRakeDeg);
    const mastLocalX = awBlowX;
    const mastLocalY = awBlowZ * Math.sin(rakeRad);
    const mastLocalZ = awBlowZ * Math.cos(rakeRad);

    const cosB = Math.cos(params.boomAngleRad);
    const sinB = Math.sin(params.boomAngleRad);
    const baseDirX = mastLocalX * cosB - mastLocalZ * sinB;
    const baseDirY = mastLocalY;
    const baseDirZ = mastLocalX * sinB + mastLocalZ * cosB;

    const mastH = handles.sailMastHeightM;
    const boomL = handles.sailBoomLengthM;
    const baseLen = THREE.MathUtils.clamp(0.54 + params.apparentWindKts * 0.022, 0.56, 1.02);
    const uAnchor = 0.28;
    const chordEnv = Math.sin(Math.pow(uAnchor, 0.84) * Math.PI) * (1 - uAnchor * 0.18);

    for (let i = 0; i < SAIL_ARROW_TIERS.length; i++) {
      const tier = SAIL_ARROW_TIERS[i];
      const arrow = handles.sailWindArrows[i];
      const pin = handles.sailArrowPins[i];
      if (!arrow || !pin) continue;

      arrow.mat.color.copy(_sailArrowColor);

      const v = tier.v;
      const restPt = computeSailPointRest(uAnchor, v, mastH, boomL, handles.isSweptFootRig);
      const v2 = v * v;
      const verticalEnv = Math.sin(v * Math.PI * 0.9 + 0.14);

      const sailX = sideSign * billowAmp * chordEnv * verticalEnv + uAnchor * v2 * twistAmp;
      const sailY = restPt.y;
      const sailZ = restPt.z + v2 * aftBendMag * (1 - uAnchor * 0.42);
      pin.position.set(sailX, sailY, sailZ);

      let dx = baseDirX;
      const dy = baseDirY;
      const dz = baseDirZ;
      if (flowState === 'faseye') {
        dx += Math.sin(params.timeSec * 15 + tier.phase) * 0.16;
      } else if (flowState === 'decroche') {
        dx += Math.sin(params.timeSec * 19 + tier.phase) * 0.09;
      }

      const dMag = Math.hypot(dx, dy, dz) || 1;
      const ndx = dx / dMag;
      const ndy = dy / dMag;
      const ndz = dz / dMag;

      const arrowLen = baseLen * tier.lenScale;
      const glide = Math.sin(params.timeSec * 4.2 - tier.phase) * 0.032;
      const backOffset = arrowLen * 0.56 - glide;

      updateSleekVectorArrow(
        arrow,
        sailX - ndx * backOffset,
        sailY - ndy * backOffset,
        sailZ - ndz * backOffset,
        ndx,
        ndy,
        ndz,
        arrowLen,
        0.78,
      );
    }
  }

  // Live 3D Wind Triangle right ahead of the bow:
  // True Wind (Blue) + Speed Wind (Amber, head-to-tail) = Apparent Wind (Rose)
  const showTriangle = params.showVectors && params.trueWindKts > 0.5 && !params.hidePilotHead;
  handles.windTriangleGroup.visible = showTriangle;
  if (showTriangle) {
    const ox = 0;
    const oy = 0.56;
    const oz = -2.05;
    const speedKts = Math.max(0, (params.speedMs ?? 0) * 1.943844);
    const scalePerKt = 0.088;

    // Direction the true wind BLOWS in yacht-local XZ (bow is -Z, starboard is +X)
    const twBlowX = -Math.sin(params.trueWindRelRad);
    const twBlowZ = Math.cos(params.trueWindRelRad);
    const twLen = THREE.MathUtils.clamp(params.trueWindKts * scalePerKt, 0.72, 2.2);
    const twEndX = ox + twBlowX * twLen;
    const twEndZ = oz + twBlowZ * twLen;

    // 1. Vent réel arrow (origin -> twEnd)
    updateSleekVectorArrow(
      handles.trueWindVecArrow,
      ox,
      oy,
      oz,
      twBlowX,
      0,
      twBlowZ,
      twLen,
      1.35,
    );
    handles.trueWindLabel.position.set(
      ox + twBlowX * (twLen * 0.55),
      oy + 0.34,
      oz + twBlowZ * (twLen * 0.55),
    );

    // 2. Vent vitesse arrow (head-to-tail from twEnd along +Z, blowing from bow to stern!)
    const svLen = speedKts > 1.2 ? THREE.MathUtils.clamp(speedKts * scalePerKt, 0.45, 2.35) : 0;
    const hasSpeedWind = svLen > 0.1;
    handles.speedWindVecArrow.group.visible = hasSpeedWind;
    handles.speedWindLabel.visible = hasSpeedWind;
    const awEndX = twEndX;
    const awEndZ = twEndZ + svLen;

    if (hasSpeedWind) {
      updateSleekVectorArrow(
        handles.speedWindVecArrow,
        twEndX,
        oy + 0.02,
        twEndZ,
        0,
        0,
        1,
        svLen,
        1.35,
      );
      handles.speedWindLabel.position.set(
        twEndX + (twBlowX >= 0 ? 0.36 : -0.36),
        oy + 0.38,
        twEndZ + svLen * 0.5,
      );
    }

    // 3. Vent apparent resultant arrow (origin -> awEnd = Vent réel + Vent vitesse!)
    const awDx = awEndX - ox;
    const awDz = awEndZ - oz;
    const awLen = Math.hypot(awDx, awDz);
    if (awLen > 0.2) {
      const nAwX = awDx / awLen;
      const nAwZ = awDz / awLen;
      updateSleekVectorArrow(
        handles.apparentWindVecArrow,
        ox,
        oy + 0.05,
        oz,
        nAwX,
        0,
        nAwZ,
        awLen,
        1.52,
      );
      handles.apparentWindVecArrow.group.visible = true;
      handles.apparentWindLabel.visible = true;
      handles.apparentWindLabel.position.set(
        ox + nAwX * (awLen * 0.62),
        oy + 0.62,
        oz + nAwZ * (awLen * 0.62),
      );
    } else {
      handles.apparentWindVecArrow.group.visible = false;
      handles.apparentWindLabel.visible = false;
    }
  }
}
