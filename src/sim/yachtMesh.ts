import * as THREE from 'three';
import { CHASSIS_SPECS } from './catalog';
import { createBraidedRopeTexture, createSailTexture } from './textures';
import type { ChassisId, SailFlowState, YachtSpec } from './types';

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
  leechRibbonLower: THREE.Mesh;
  leechRibbonUpper: THREE.Mesh;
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
  contactShadow: THREE.Mesh;
  sailWindArrows: SleekVectorArrow3D[];
  sailArrowPins: THREE.Mesh[];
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

  // Compact authentic Seagull Ludic proportions (matching Jérôme's real beach photo!)
  const axleZCenter = chassisId === '10PEM' ? 0.56 : 0.50;
  const axleZWheel = chassisId === '10PEM' ? 0.60 : 0.54;
  const axleArchY = chassisId === '10PEM' ? 0.045 : 0.055;
  const frontHubZ = -0.94;

  // =========================================================================
  // 1. MINIMAL SEAGULL LUDIC STAINLESS FRONT TUBE (NO BULKY EXTERNAL FRAME!)
  // =========================================================================
  // Short clean round stainless spine connecting front steering head directly into the blue monocoque nose
  const frontSpineCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.305 + bodyLiftY, frontHubZ + 0.04),
    new THREE.Vector3(0, 0.305 + bodyLiftY, -0.42),
  ]);
  const frontSpineGeo = track(new THREE.TubeGeometry(frontSpineCurve, 10, 0.025, 12, false));
  const frontSpine = new THREE.Mesh(frontSpineGeo, alloyMat);
  frontSpine.castShadow = !isGhost;
  bodyGroup.add(frontSpine);

  // Subtle internal keel bar linking the nose tube under the blue bucket to the rear axle
  const underKeelGeo = track(new THREE.CylinderGeometry(0.02, 0.02, axleZCenter + 0.44, 10));
  underKeelGeo.rotateX(Math.PI / 2);
  const underKeel = new THREE.Mesh(underKeelGeo, alloyMat);
  underKeel.position.set(0, 0.22 + bodyLiftY, (axleZCenter - 0.44) * 0.5);
  bodyGroup.add(underKeel);

  // =========================================================================
  // 2. AUTHENTIC SEAGULL LUDIC ROTOMOLDED MONOCOQUE BUCKET HULL (COQUE BLEUE)
  //    Single seamless sculpted royal-blue polyethylene clamshell — short, plump,
  //    rounded nose with top deck pulley, high curved bucket walls, bulbous rear!
  // =========================================================================
  const seatReclineRad = 0.78; // Compact sporty reclined Ludic posture

  // Build continuous lofted 3D rotomolded monocoque shell from nose (z=-0.46) to rounded tail (z=+0.68)
  const buildLudicHullGeometry = (): THREE.BufferGeometry => {
    interface HullStation {
      z: number;
      halfW: number;
      yBot: number;
      yTop: number;
      openFrac: number; // 0 = closed rounded foredeck/tail, 1 = open cockpit rim
    }
    const stations: HullStation[] = [
      { z: -0.47, halfW: 0.055, yBot: 0.26, yTop: 0.36, openFrac: 0.0 },
      { z: -0.43, halfW: 0.145, yBot: 0.22, yTop: 0.42, openFrac: 0.0 },
      { z: -0.34, halfW: 0.225, yBot: 0.185, yTop: 0.455, openFrac: 0.0 },
      { z: -0.22, halfW: 0.275, yBot: 0.165, yTop: 0.46, openFrac: 0.15 },
      { z: -0.06, halfW: 0.315, yBot: 0.155, yTop: 0.465, openFrac: 0.65 },
      { z: 0.14, halfW: 0.345, yBot: 0.155, yTop: 0.505, openFrac: 0.85 },
      { z: 0.34, halfW: 0.345, yBot: 0.17, yTop: 0.575, openFrac: 0.82 },
      { z: 0.50, halfW: 0.305, yBot: 0.20, yTop: 0.645, openFrac: 0.45 },
      { z: 0.61, halfW: 0.22, yBot: 0.26, yTop: 0.665, openFrac: 0.0 },
      { z: 0.67, halfW: 0.105, yBot: 0.36, yTop: 0.62, openFrac: 0.0 },
      { z: 0.695, halfW: 0.012, yBot: 0.47, yTop: 0.52, openFrac: 0.0 },
    ];
    const segs = 24;
    const positions: number[] = [];
    const indices: number[] = [];

    for (let si = 0; si < stations.length; si++) {
      const st = stations[si];
      const yMid = (st.yBot + st.yTop) * 0.5;
      const halfH = Math.max(0.01, (st.yTop - st.yBot) * 0.5);
      for (let j = 0; j <= segs; j++) {
        // Angle theta goes around cross-section: 0 = top-center, PI/2 = right flank, PI = bottom keel, 3PI/2 = left flank
        const theta = (j / segs) * Math.PI * 2;
        const sinT = Math.sin(theta);
        const cosT = Math.cos(theta);

        // Superellipse-like plump rotomolded cross-section (flat-ish rounded bottom + plump sides)
        const x = st.halfW * Math.sign(sinT) * Math.pow(Math.abs(sinT), 0.82);
        let y = yMid + halfH * Math.sign(cosT) * Math.pow(Math.abs(cosT), 0.86);

        // Scoop the top opening cleanly inside the cockpit region while keeping rounded thickened rim flanks!
        if (st.openFrac > 0 && cosT > 0.28) {
          const topFocus = Math.pow((cosT - 0.28) / 0.72, 1.35);
          const scoopDepth = (st.yTop - (st.yBot + 0.09)) * st.openFrac * 0.82;
          y -= scoopDepth * topFocus;
        }
        positions.push(x, y + bodyLiftY, st.z);
      }
    }

    const ringStride = segs + 1;
    for (let si = 0; si < stations.length - 1; si++) {
      for (let j = 0; j < segs; j++) {
        const a = si * ringStride + j;
        const b = a + 1;
        const c = (si + 1) * ringStride + j;
        const d = c + 1;
        indices.push(a, c, b);
        indices.push(b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  };

  const ludicHullGeo = track(buildLudicHullGeometry());
  const ludicHullMesh = new THREE.Mesh(ludicHullGeo, hullMat);
  ludicHullMesh.castShadow = !isGhost;
  ludicHullMesh.receiveShadow = !isGhost;
  bodyGroup.add(ludicHullMesh);

  // Subtle molded backrest crest lip & dark inner seat cushion nestled inside the scooped blue bucket
  const seatBackGeom = track(new THREE.CapsuleGeometry(0.165, 0.20, 6, 12));
  seatBackGeom.scale(1.08, 1, 0.22);
  const seatBack = new THREE.Mesh(seatBackGeom, seatMat);
  seatBack.position.set(0, 0.44 + bodyLiftY, 0.42);
  seatBack.rotation.x = seatReclineRad;
  seatBack.castShadow = !isGhost;
  bodyGroup.add(seatBack);

  const seatCushionGeom = track(new THREE.CapsuleGeometry(0.165, 0.24, 4, 10));
  seatCushionGeom.rotateX(Math.PI / 2);
  seatCushionGeom.scale(1.1, 0.20, 1);
  const seatCushion = new THREE.Mesh(seatCushionGeom, seatMat);
  seatCushion.position.set(0, 0.285 + bodyLiftY, 0.14);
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

  // Seated pelvis / hips nestled low in the compact Ludic rotomolded bucket
  const pelvisGeo = track(new THREE.CapsuleGeometry(0.132, 0.13, 6, 12));
  pelvisGeo.rotateZ(Math.PI / 2);
  pelvisGeo.scale(1, 0.72, 0.92);
  const pilotPelvis = new THREE.Mesh(pelvisGeo, pantsMat);
  pilotPelvis.position.set(0, 0.345 + bodyLiftY, 0.16);
  pilotPelvis.castShadow = !isGhost;
  bodyGroup.add(pilotPelvis);

  // Reclined torso leaning BACKWARD snugly against the compact bucket back wall
  const pilotTorsoGeom = track(new THREE.CapsuleGeometry(0.134, 0.27, 6, 12));
  pilotTorsoGeom.scale(1.12, 1, 0.74);
  const pilotTorso = new THREE.Mesh(pilotTorsoGeom, pilotJacketMat);
  pilotTorso.position.set(0, 0.485 + bodyLiftY, 0.315);
  pilotTorso.rotation.x = seatReclineRad;
  pilotTorso.castShadow = !isGhost;
  bodyGroup.add(pilotTorso);

  const vestGeo = track(new THREE.CapsuleGeometry(0.14, 0.15, 4, 10));
  vestGeo.scale(1.14, 1, 0.8);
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
  vest.position.set(0, 0.498 + bodyLiftY, 0.305);
  vest.rotation.x = seatReclineRad;
  bodyGroup.add(vest);

  // Pilot neck collar connecting reclined shoulders to forward-looking helmet
  const neckGeo = track(new THREE.CylinderGeometry(0.054, 0.068, 0.11, 12));
  const pilotNeck = new THREE.Mesh(neckGeo, pilotJacketMat);
  pilotNeck.position.set(0, 0.655 + bodyLiftY, 0.445);
  pilotNeck.rotation.x = 0.20;
  bodyGroup.add(pilotNeck);

  // Pilot Legs & Boots with natural bent knees reaching smoothly from bucket to the blue wing palonnier!
  const thighGeo = track(new THREE.CapsuleGeometry(0.062, 0.26, 4, 8));
  thighGeo.rotateX(Math.PI / 2);
  const kneeGeo = track(new THREE.SphereGeometry(0.058, 10, 8));
  const shinGeo = track(new THREE.CapsuleGeometry(0.050, 0.32, 4, 8));
  shinGeo.rotateX(Math.PI / 2);
  const bootGeo = track(new THREE.CapsuleGeometry(0.048, 0.12, 4, 8));
  const soleGeo = track(new THREE.BoxGeometry(0.09, 0.17, 0.028));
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
    grp.position.set(side * 0.135, 0.36 + bodyLiftY, 0.10);

    // Upper thigh rising slightly from hip to knee over the rounded nose
    const thigh = new THREE.Mesh(thighGeo, pantsMat);
    thigh.position.set(0, 0.06, -0.17);
    thigh.rotation.x = 0.22;
    thigh.castShadow = !isGhost;
    grp.add(thigh);

    // Slightly flexed knee
    const knee = new THREE.Mesh(kneeGeo, pantsMat);
    knee.position.set(side * 0.02, 0.105, -0.34);
    grp.add(knee);

    // Lower shin extending forward-down to the royal-blue wing palonnier
    const shin = new THREE.Mesh(shinGeo, pantsMat);
    shin.position.set(side * 0.045, 0.055, -0.55);
    shin.rotation.x = -0.19;
    shin.castShadow = !isGhost;
    grp.add(shin);

    const boot = new THREE.Mesh(bootGeo, bootMat);
    boot.position.set(side * 0.075, 0.035, -0.76);
    boot.rotation.x = -0.32;
    grp.add(boot);

    const sole = new THREE.Mesh(soleGeo, bootAccentMat);
    sole.position.set(side * 0.075, 0.025, -0.80);
    sole.rotation.x = -0.26;
    grp.add(sole);

    bodyGroup.add(grp);
    return grp;
  };
  const leftLegGroup = makeLegGroup(-1);
  const rightLegGroup = makeLegGroup(1);

  // Pilot Arms & Gloved Hands reaching forward from reclined shoulders to the central sheet rope
  const upperArmGeo = track(new THREE.CapsuleGeometry(0.043, 0.19, 4, 8));
  upperArmGeo.rotateX(Math.PI / 2);
  const forearmGeo = track(new THREE.CapsuleGeometry(0.037, 0.21, 4, 8));
  forearmGeo.rotateX(Math.PI / 2);
  const handGeo = track(new THREE.SphereGeometry(0.046, 10, 8));

  const leftArmGroup = new THREE.Group();
  leftArmGroup.position.set(-0.18, 0.565 + bodyLiftY, 0.38);
  const leftUpper = new THREE.Mesh(upperArmGeo, pilotJacketMat);
  leftUpper.position.set(0.01, -0.04, -0.11);
  leftUpper.rotation.x = -0.28;
  leftUpper.rotation.y = -0.14;
  const leftForearm = new THREE.Mesh(forearmGeo, pilotJacketMat);
  leftForearm.position.set(0.09, -0.075, -0.31);
  leftForearm.rotation.x = -0.06;
  leftForearm.rotation.y = -0.36;
  const leftGlove = new THREE.Mesh(handGeo, gloveMat);
  leftGlove.position.set(0.16, -0.08, -0.43);
  leftArmGroup.add(leftUpper, leftForearm, leftGlove);
  bodyGroup.add(leftArmGroup);

  const rightArmGroup = new THREE.Group();
  rightArmGroup.position.set(0.18, 0.565 + bodyLiftY, 0.38);
  const rightUpper = new THREE.Mesh(upperArmGeo, pilotJacketMat);
  rightUpper.position.set(-0.01, -0.04, -0.11);
  rightUpper.rotation.x = -0.28;
  rightUpper.rotation.y = 0.14;
  const rightForearm = new THREE.Mesh(forearmGeo, pilotJacketMat);
  rightForearm.position.set(-0.09, -0.075, -0.31);
  rightForearm.rotation.x = -0.06;
  rightForearm.rotation.y = 0.36;
  const rightGlove = new THREE.Mesh(handGeo, gloveMat);
  rightGlove.position.set(-0.16, -0.08, -0.43);
  rightArmGroup.add(rightUpper, rightForearm, rightGlove);
  bodyGroup.add(rightArmGroup);

  const pilotHandAnchor = new THREE.Object3D();
  pilotHandAnchor.position.set(0.015, 0.485 + bodyLiftY, -0.05);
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

  // 1. Cockpit Ratchet Swivel Turret Block mounted directly on top of the rounded blue foredeck (matching Jérôme's photo!)
  const cockpitPulleyAnchor = new THREE.Object3D();
  cockpitPulleyAnchor.position.set(0, 0.505 + bodyLiftY, -0.26);
  bodyGroup.add(cockpitPulleyAnchor);

  const turretBaseGeo = track(new THREE.CylinderGeometry(0.032, 0.038, 0.055, 14));
  const turretBase = new THREE.Mesh(turretBaseGeo, carbonMat);
  turretBase.position.set(0, 0.455 + bodyLiftY, -0.26);
  bodyGroup.add(turretBase);

  const cockpitPulleyBuilt = buildMarinePulleyBlock(track, pulleyMats, {
    sheaveRadius: 0.04,
    hasCamCleat: true,
    isGhost,
  });
  const cockpitTurretGroup = cockpitPulleyBuilt.group;
  cockpitTurretGroup.position.copy(cockpitPulleyAnchor.position);
  bodyGroup.add(cockpitTurretGroup);
  const cockpitSheave = cockpitPulleyBuilt.sheave;

  // 2. Forward Mast-Foot Swivel Pulley Block bolted right behind the mast socket
  const mastFootPadeyeGeo = track(new THREE.TorusGeometry(0.024, 0.006, 8, 14, Math.PI));
  const mastFootPadeye = new THREE.Mesh(mastFootPadeyeGeo, alloyMat);
  mastFootPadeye.position.set(0, 0.34 + bodyLiftY, -0.49);
  bodyGroup.add(mastFootPadeye);

  const mastFootBuilt = buildMarinePulleyBlock(track, pulleyMats, {
    sheaveRadius: 0.034,
    isGhost,
  });
  const mastFootBlockGroup = mastFootBuilt.group;
  mastFootBlockGroup.position.set(0, 0.40 + bodyLiftY, -0.49);
  mastFootBlockGroup.rotation.x = Math.PI;
  bodyGroup.add(mastFootBlockGroup);
  const mastFootSheave = mastFootBuilt.sheave;
  const mastFootAnchor = mastFootBuilt.sheaveAnchor;

  // Pilot Head Group positioned cleanly above reclined shoulders & backrest crest (hidden in Pilote camera)
  const pilotHeadGroup = new THREE.Group();
  pilotHeadGroup.position.set(0, 0.77 + bodyLiftY, 0.455);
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

  // Clean stainless wheel stub-axles ("fusées inox") — NO rear mudguards, matching Jérôme's real Ludic photo!
  const stubGeo = track(new THREE.CylinderGeometry(0.017, 0.017, 0.22, 10));
  stubGeo.rotateZ(Math.PI / 2);

  for (const side of [-1, 1] as const) {
    const stub = new THREE.Mesh(stubGeo, alloyMat);
    stub.position.set(side * (halfAxle - 0.06), wheelRadius, axleZWheel);
    bodyGroup.add(stub);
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

  // Authentic Seagull Ludic Molded Royal-Blue Wing Palonnier (Footbar) right behind the front wheel!
  // Matches the iconic boomerang/gull-wing blue footbar in Jérôme's photo.
  const palonnierGroup = new THREE.Group();
  palonnierGroup.position.set(0, 0.34 + bodyLiftY, -0.74);
  bodyGroup.add(palonnierGroup);

  const palonnierPivotGeo = track(new THREE.CylinderGeometry(0.025, 0.030, 0.14, 14));
  const palonnierPivot = new THREE.Mesh(palonnierPivotGeo, alloyMat);
  palonnierPivot.position.set(0, -0.04, 0);
  palonnierGroup.add(palonnierPivot);

  // Sculpted rotomolded gull-wing boomerang footbar (hullMat = royal blue on Ludic!)
  const wingCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.34, 0.08, 0.055),
    new THREE.Vector3(-0.20, 0.015, 0.012),
    new THREE.Vector3(0, -0.005, -0.025),
    new THREE.Vector3(0.20, 0.015, 0.012),
    new THREE.Vector3(0.34, 0.08, 0.055),
  ]);
  const palonnierGeom = track(new THREE.TubeGeometry(wingCurve, 26, 0.032, 12, false));
  palonnierGeom.scale(1, 1.55, 0.85);
  const palonnierBar = new THREE.Mesh(palonnierGeom, hullMat);
  palonnierBar.castShadow = !isGhost;
  palonnierBar.receiveShadow = !isGhost;
  palonnierGroup.add(palonnierBar);

  // Rounded outer wingtips + non-slip molded heel pads on the back face of the blue wing bar
  const wingTipGeo = track(new THREE.SphereGeometry(0.034, 12, 10));
  wingTipGeo.scale(1, 1.45, 0.85);
  const heelPadGeo = track(new THREE.BoxGeometry(0.095, 0.075, 0.016));
  const hornTabGeo = track(new THREE.BoxGeometry(0.018, 0.024, 0.068));

  for (const side of [-1, 1] as const) {
    const tip = new THREE.Mesh(wingTipGeo, hullMat);
    tip.position.set(side * 0.34, 0.12, 0.055);
    palonnierGroup.add(tip);

    const pad = new THREE.Mesh(heelPadGeo, bootMat);
    pad.position.set(side * 0.21, 0.032, 0.042);
    pad.rotation.y = side * -0.18;
    palonnierGroup.add(pad);

    const hornTab = new THREE.Mesh(hornTabGeo, alloyMat);
    hornTab.position.set(side * 0.19, -0.018, -0.032);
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

  // Bow Windex girouette mounted on the front nose post (clearly legible from both Cockpit and Chase views!)
  const bowPostGeo = track(new THREE.CylinderGeometry(0.007, 0.0095, 0.44, 8));
  const bowPost = new THREE.Mesh(bowPostGeo, alloyMat);
  bowPost.position.set(0, 0.59 + bodyLiftY, frontHubZ + 0.16);
  bodyGroup.add(bowPost);

  const bowTelltalePivot = new THREE.Group();
  bowTelltalePivot.position.set(0, 0.80 + bodyLiftY, frontHubZ + 0.16);
  bodyGroup.add(bowTelltalePivot);

  const bowGirouetteMat = track(
    new THREE.MeshStandardMaterial({
      color: '#ff3b1f',
      emissive: '#ef4444',
      emissiveIntensity: 0.42,
      roughness: 0.34,
      side: THREE.DoubleSide,
    }),
  );
  const bowGirouetteTailMat = track(
    new THREE.MeshStandardMaterial({
      color: '#f97316',
      emissive: '#ea580c',
      emissiveIntensity: 0.32,
      roughness: 0.38,
      side: THREE.DoubleSide,
    }),
  );
  if (!isGhost) {
    const bowArmGeo = track(new THREE.CylinderGeometry(0.0045, 0.0045, 0.42, 8));
    bowArmGeo.rotateX(Math.PI / 2);
    const bowArm = new THREE.Mesh(bowArmGeo, alloyMat);
    bowArm.position.set(0, 0, 0.02);
    bowTelltalePivot.add(bowArm);

    const bowHubGeo = track(new THREE.SphereGeometry(0.018, 10, 8));
    const bowHub = new THREE.Mesh(bowHubGeo, bowGirouetteMat);
    bowTelltalePivot.add(bowHub);

    // Arrowhead pointing INTO the apparent wind (-Z)
    const bowTipGeo = track(new THREE.ConeGeometry(0.036, 0.11, 4));
    bowTipGeo.rotateX(-Math.PI / 2);
    const bowTip = new THREE.Mesh(bowTipGeo, bowGirouetteMat);
    bowTip.position.set(0, 0, -0.19);
    bowTelltalePivot.add(bowTip);

    // High-contrast vertical tail fin trailing downwind (+Z)
    const bowTailShape = new THREE.Shape();
    bowTailShape.moveTo(0, -0.024);
    bowTailShape.lineTo(0.16, -0.055);
    bowTailShape.lineTo(0.13, 0);
    bowTailShape.lineTo(0.16, 0.055);
    bowTailShape.lineTo(0, 0.024);
    bowTailShape.closePath();
    const bowTailGeo = track(new THREE.ShapeGeometry(bowTailShape));
    bowTailGeo.rotateY(-Math.PI / 2);
    const bowTailMesh = new THREE.Mesh(bowTailGeo, bowGirouetteTailMat);
    bowTailMesh.position.set(0, 0, 0.09);
    bowTelltalePivot.add(bowTailMesh);
  }

  // Clean exposed front balloon wheel with black 5-spoke nylon rim (NO front mudguard, matching Jérôme's photo!)
  const frontWheelHolder = new THREE.Group();
  frontWheelHolder.rotation.x = Math.PI / 2 - casterRad;
  frontFork.add(frontWheelHolder);

  const frontWheel = makeWheel(nylonRimMat);
  frontWheel.scale.set(0.92, 0.95, 0.95);
  frontWheelHolder.add(frontWheel);

  // =========================================================================
  // 7. TAPERED MULTI-SECTION MAST + WELDED MAST-STEP + 4-BATTEN LUDIC SAIL
  //    + SLIM STRAIGHT ALUMINUM BOOM + CLEW PULLEY BLOCK + BRAIDED MAINSHEET
  // =========================================================================
  const isSweptFootRig = spec.sailKind !== 'wing_f50';
  const mastPivot = new THREE.Group();
  mastPivot.position.set(0, 0.31 + bodyLiftY, -0.56);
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

  // Masthead Windex wind vane ("girouette de tête de mât" with stainless rod, high-vis arrowhead & notched tail fin)
  const telltalePivot = new THREE.Group();
  telltalePivot.position.set(0, mastHeightM + 0.08, 0.21);
  mastPivot.add(telltalePivot);

  const vanePinGeo = track(new THREE.CylinderGeometry(0.007, 0.0085, 0.22, 8));
  const vanePin = new THREE.Mesh(vanePinGeo, alloyMat);
  vanePin.position.y = -0.05;
  telltalePivot.add(vanePin);

  const vaneRodGeo = track(new THREE.CylinderGeometry(0.006, 0.006, 0.72, 8));
  vaneRodGeo.rotateX(Math.PI / 2);
  const vaneRod = new THREE.Mesh(vaneRodGeo, alloyMat);
  vaneRod.position.set(0, 0.045, 0.04);
  telltalePivot.add(vaneRod);

  const telltaleMat = track(
    new THREE.MeshStandardMaterial({
      color: '#ff3b1f',
      roughness: 0.32,
      emissive: '#ef4444',
      emissiveIntensity: 0.44,
      side: THREE.DoubleSide,
    }),
  );
  const telltaleTipGeo = track(new THREE.ConeGeometry(0.068, 0.20, 4));
  telltaleTipGeo.rotateX(-Math.PI / 2);
  const telltaleTip = new THREE.Mesh(telltaleTipGeo, telltaleMat);
  telltaleTip.position.set(0, 0.045, -0.34);
  telltalePivot.add(telltaleTip);

  const tailShape = new THREE.Shape();
  tailShape.moveTo(0, -0.036);
  tailShape.lineTo(0.28, -0.095);
  tailShape.lineTo(0.22, 0);
  tailShape.lineTo(0.28, 0.095);
  tailShape.lineTo(0, 0.036);
  tailShape.closePath();
  const telltaleGeom = track(new THREE.ShapeGeometry(tailShape));
  telltaleGeom.rotateY(-Math.PI / 2);
  const telltaleMesh = new THREE.Mesh(telltaleGeom, telltaleMat);
  telltaleMesh.position.set(0, 0.045, 0.16);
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

  // Clew Pulley Block (Poulie violon / émerillon de point d'écoute) shackled directly to the sail's clew!
  const restClew = computeSailPointRest(1, 0, mastHeightM, boomLengthM, isSweptFootRig);

  // Authentic slim straight brushed-aluminum boom tube running along the lower foot of the Ludic sail
  // (clearly visible in Jérôme's photo from the lower mast collar out to the clew pulley!)
  if (!isSweptFootRig) {
    const boomGeom = track(new THREE.CylinderGeometry(0.023, 0.021, boomLengthM + 0.16, 10));
    boomGeom.rotateX(Math.PI / 2);
    boomGeom.translate(0, 0, (boomLengthM + 0.16) * 0.5);
    const boomMesh = new THREE.Mesh(boomGeom, alloyMat);
    boomMesh.castShadow = !isGhost;
    boomPivot.add(boomMesh);
  } else {
    const boomStart = new THREE.Vector3(0, 0.01, 0.02);
    const boomEnd = new THREE.Vector3(0, restClew.y - 0.03, restClew.z + 0.04);
    const boomLen3D = boomStart.distanceTo(boomEnd);
    const ludicBoomGeo = track(new THREE.CylinderGeometry(0.016, 0.018, boomLen3D, 10));
    const ludicBoom = new THREE.Mesh(ludicBoomGeo, aluMastMat);
    orientCylinderBetween(ludicBoom, boomStart, boomEnd, 1.0);
    ludicBoom.castShadow = !isGhost;
    boomPivot.add(ludicBoom);
  }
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

  // Dual-Tier High-Visibility 3D Crossed Wool Telltales (Penons haut & bas — Red Port / Green Starboard)
  const penonGeoV = track(new THREE.PlaneGeometry(0.044, 0.38));
  penonGeoV.rotateY(Math.PI / 2);
  penonGeoV.rotateX(Math.PI / 2);
  penonGeoV.translate(0, 0, 0.19);
  const penonGeoH = track(new THREE.PlaneGeometry(0.044, 0.38));
  penonGeoH.rotateX(Math.PI / 2);
  penonGeoH.translate(0, 0, 0.19);
  const penonLeftMat = track(
    new THREE.MeshBasicMaterial({ color: '#ef4444', side: THREE.DoubleSide }),
  );
  const penonRightMat = track(
    new THREE.MeshBasicMaterial({ color: '#10b981', side: THREE.DoubleSide }),
  );
  const makeCrossedPenon = (mat: THREE.MeshBasicMaterial): THREE.Mesh => {
    const main = new THREE.Mesh(penonGeoV, mat);
    const cross = new THREE.Mesh(penonGeoH, mat);
    main.add(cross);
    return main;
  };
  const sailPenonLeft = makeCrossedPenon(penonLeftMat);
  sailPenonLeft.position.set(-0.085, mastHeightM * 0.34, boomLengthM * 0.3);
  const sailPenonRight = makeCrossedPenon(penonRightMat);
  sailPenonRight.position.set(0.085, mastHeightM * 0.34, boomLengthM * 0.3);

  const sailPenonUpperLeft = makeCrossedPenon(penonLeftMat);
  sailPenonUpperLeft.position.set(-0.075, mastHeightM * 0.6, boomLengthM * 0.24);
  const sailPenonUpperRight = makeCrossedPenon(penonRightMat);
  sailPenonUpperRight.position.set(0.075, mastHeightM * 0.6, boomLengthM * 0.24);

  // Two High-Visibility Fluorescent Orange-Red Leech Ribbons ("Faveurs de chute") streaming off the trailing edge
  const leechRibbonGeoV = track(new THREE.PlaneGeometry(0.056, 0.56));
  leechRibbonGeoV.rotateY(Math.PI / 2);
  leechRibbonGeoV.rotateX(Math.PI / 2);
  leechRibbonGeoV.translate(0, 0, 0.28);
  const leechRibbonGeoH = track(new THREE.PlaneGeometry(0.036, 0.56));
  leechRibbonGeoH.rotateX(Math.PI / 2);
  leechRibbonGeoH.translate(0, 0, 0.28);
  const leechRibbonMat = track(
    new THREE.MeshBasicMaterial({ color: '#ff4500', side: THREE.DoubleSide }),
  );
  const makeLeechRibbon = (): THREE.Mesh => {
    const main = new THREE.Mesh(leechRibbonGeoV, leechRibbonMat);
    const cross = new THREE.Mesh(leechRibbonGeoH, leechRibbonMat);
    main.add(cross);
    return main;
  };
  const leechRibbonLower = makeLeechRibbon();
  const leechRibbonUpper = makeLeechRibbon();
  leechRibbonLower.visible = !isGhost && spec.sailKind !== 'wing_f50';
  leechRibbonUpper.visible = !isGhost && spec.sailKind !== 'wing_f50';

  if (!isGhost) {
    boomPivot.add(
      sailPenonLeft,
      sailPenonRight,
      sailPenonUpperLeft,
      sailPenonUpperRight,
      leechRibbonLower,
      leechRibbonUpper,
    );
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

  // 7. Grounded Contact Shadow plane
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
    leechRibbonLower,
    leechRibbonUpper,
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
    contactShadow,
    sailWindArrows,
    sailArrowPins,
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

  // Feet & legs visibly extend/retract with the royal-blue gull-wing palonnier + subtle ankle pitch
  const pedalPushZ = Math.sin(palYaw) * 0.19;
  handles.leftLegGroup.position.z = 0.10 + pedalPushZ;
  handles.rightLegGroup.position.z = 0.10 - pedalPushZ;
  handles.leftLegGroup.rotation.x = pedalPushZ * 0.22;
  handles.rightLegGroup.rotation.x = -pedalPushZ * 0.22;

  // Pilot arms & hand pull aft when sheeting in (border) and reach forward when easing (choquer)
  const pullZ = (params.effectiveSheetTrim - 0.5) * 0.22;
  handles.rightArmGroup.position.z = 0.38 + pullZ;
  handles.leftArmGroup.position.z = 0.38 + pullZ * 0.72;
  handles.rightArmGroup.rotation.x = -pullZ * 0.4;
  handles.leftArmGroup.rotation.x = -pullZ * 0.26;
  handles.pilotHandAnchor.position.set(0.015, 0.485, -0.05 + pullZ);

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

    // Lock & animate the 2 high-visibility leech ribbons ("faveurs de chute") on the live trailing edge
    const updateLeechRibbon = (ribbon: THREE.Mesh, vFrac: number, phaseOffset: number) => {
      if (!ribbon.visible) return;
      const iv = Math.round(vFrac * SAIL_SEGS_V);
      const leechIdx = (iv * row + SAIL_SEGS_U) * 3;
      ribbon.position.set(arr[leechIdx], arr[leechIdx + 1], arr[leechIdx + 2] + 0.02);

      // Smooth aft stream when optimal, rapid whip when luffing, curled leeward when stalled (over-sheeted)
      const windSpeedFactor = THREE.MathUtils.clamp(params.apparentWindKts / 14, 0.35, 1.8);
      if (flowState === 'faseye') {
        ribbon.rotation.y =
          Math.sin(params.timeSec * 24 + phaseOffset) * 0.72;
        ribbon.rotation.x = Math.cos(params.timeSec * 19 + phaseOffset) * 0.25;
      } else if (flowState === 'decroche') {
        // Curls sharply toward the leeward/back side of the sail to warn of stall!
        ribbon.rotation.y =
          sideSign * (0.95 + Math.sin(params.timeSec * 15 + phaseOffset) * 0.34);
        ribbon.rotation.x = -0.22 + Math.sin(params.timeSec * 11 + phaseOffset) * 0.14;
      } else {
        // Clean laminar stream straight off the leech with crisp high-frequency breeze shimmer
        ribbon.rotation.y =
          Math.sin(params.timeSec * (8.5 * windSpeedFactor) + phaseOffset) * 0.085;
        ribbon.rotation.x =
          (1 - Math.min(1, params.apparentWindKts / 10)) * 0.18 +
          Math.sin(params.timeSec * 6.2 + phaseOffset) * 0.035;
      }
    };
    updateLeechRibbon(handles.leechRibbonLower, 0.36, 0.0);
    updateLeechRibbon(handles.leechRibbonUpper, 0.68, 1.9);
  }

  // =========================================================================
  // LIVE KINEMATICS: UNIBALL TIE-RODS, 3 SWIVEL PULLEY BLOCKS, SPINNING SHEAVES,
  // & TENSION-DRIVEN BRAIDED CATENARY MAINSHEET ROPE WITH LIVE COCKPIT TAIL!
  // =========================================================================
  if (handles.sheetRopeSegments.length > 0 && handles.sheetRopeSegments[0].castShadow) {
    handles.root.updateMatrixWorld(true);
    const liveBodyLiftY = handles.cockpitPulleyAnchor.position.y - 0.505;
    handles.pilotHandAnchor.position.y = 0.485 + liveBodyLiftY;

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

  // Keep 3D wind vector arrows hidden in favor of the crisp 3D + cockpit Windex girouette
  handles.vectorsGroup.visible = false;
  void updateSleekVectorArrow;
  void _sailArrowColor;
  void SAIL_ARROW_TIERS;
}
