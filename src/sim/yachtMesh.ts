import * as THREE from 'three';
import { CHASSIS_SPECS } from './catalog';
import { createSailTexture } from './textures';
import type { AutoReleaseState, ChassisId, SailFlowState, YachtSpec } from './types';

export interface SleekVectorArrow3D {
  group: THREE.Group;
  shaft: THREE.Mesh;
  head: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  label?: THREE.Sprite;
}

export interface SailStreamlinesHandle {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  mastHeightM: number;
  boomLengthM: number;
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
  wingFlapPivot: THREE.Group | null;
  telltalePivot: THREE.Group;
  sailPenonLeft: THREE.Mesh;
  sailPenonRight: THREE.Mesh;
  sheetRopeSegments: THREE.Mesh[];
  sheetRopeLine: THREE.Line;
  boomTackleAnchor: THREE.Object3D;
  cockpitPulleyAnchor: THREE.Object3D;
  pilotHandAnchor: THREE.Object3D;
  autoReleaseServoArm: THREE.Mesh;
  ledGreenMat: THREE.MeshStandardMaterial;
  ledRedMat: THREE.MeshStandardMaterial;
  contactShadow: THREE.Mesh;
  arrowTrueWind: SleekVectorArrow3D;
  arrowApparentWind: SleekVectorArrow3D;
  arrowDriveForce: SleekVectorArrow3D;
  arrowLateralForce: SleekVectorArrow3D;
  sailStreamlines: SailStreamlinesHandle;
  vectorsGroup: THREE.Group;
  dispose: () => void;
}

const _upAxis = new THREE.Vector3(0, 1, 0);
const _segDir = new THREE.Vector3();
const _segMid = new THREE.Vector3();
const _segQuat = new THREE.Quaternion();
const _vecDir = new THREE.Vector3();
const _vecQuat = new THREE.Quaternion();
const _flowColorMain = new THREE.Color('#10b981');
const _flowColorCore = new THREE.Color('#a7f3d0');

const STREAM_V_TIERS = [0.22, 0.44, 0.66, 0.85] as const;
const STREAM_SEGS_U = 20;

const SAIL_STREAMLINE_VERT = /* glsl */ `
  attribute float aSide;
  varying vec2 vUv;
  varying float vSide;
  void main() {
    vUv = uv;
    vSide = aSide;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SAIL_STREAMLINE_FRAG = /* glsl */ `
  uniform float uPhase;
  uniform float uFlowMode;
  uniform vec3 uColorMain;
  uniform vec3 uColorCore;
  varying vec2 vUv;
  varying float vSide;

  void main() {
    // Soft entry before mast and clean trail fade past the leech
    float endFade = smoothstep(0.0, 0.14, vUv.x) * (1.0 - smoothstep(0.84, 1.0, vUv.x));

    // Crisp tapered aerodynamic chevron-ribbon streaks gliding along the sail curve
    float speedMul = mix(0.92, 1.18, vSide);
    float ribbonCoord = fract(vUv.x * 2.4 - uPhase * speedMul + vSide * 0.25);

    // Arrowhead-like pointed leading tip + smooth tapered airflow tail
    float widthFromCenter = abs(vUv.y - 0.5) * 2.0;
    float headTaper = 1.0 - smoothstep(0.70, 0.96, ribbonCoord);
    float tailTaper = smoothstep(0.08, 0.68, ribbonCoord);
    float streakMask = tailTaper * headTaper;

    // Pointed chevron profile across ribbon height
    float halfWidth = mix(0.28, 0.96, smoothstep(0.45, 0.80, ribbonCoord)) * (1.0 - smoothstep(0.80, 0.96, ribbonCoord));
    float crossProfile = 1.0 - smoothstep(max(0.02, halfWidth - 0.18), max(0.06, halfWidth), widthFromCenter);

    // Subtle continuous thin guide line so the curved path around the sail always reads cleanly
    float thinThread = (1.0 - smoothstep(0.06, 0.26, widthFromCenter)) * 0.26;

    // Slight turbulent break-up on leeward side when stalled (uFlowMode > 1.5)
    float stallRipple = uFlowMode > 1.5 ? (0.72 + 0.28 * sin(vUv.x * 26.0 - uPhase * 12.0)) : 1.0;

    float alpha = (thinThread + streakMask * crossProfile * 0.88) * endFade * stallRipple;
    if (alpha < 0.02) discard;

    float coreMix = smoothstep(0.55, 0.86, ribbonCoord) * (1.0 - widthFromCenter);
    vec3 col = mix(uColorMain, uColorCore, coreMix * 0.72);
    // Slightly brighten leeward extrados suction streamlines
    col *= mix(0.9, 1.12, vSide);

    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.94));
  }
`;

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

  const wTail = 0.018;
  const wNeck = 0.036;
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
  const wingW = 0.145;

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

function createVectorTagSprite(
  text: string,
  accentHex: string,
  track: <T extends { dispose: () => void }>(item: T) => T,
): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 64);
    ctx.font = '800 28px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(7, 13, 24, 0.92)';
    ctx.strokeText(text, 128, 34);
    ctx.fillStyle = accentHex;
    ctx.fillText(text, 128, 34);
  }
  const tex = track(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  const mat = track(
    new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      depthTest: false,
    }),
  );
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.95, 0.24, 1);
  sprite.renderOrder = 12;
  return sprite;
}

function buildSailStreamlinesGeometry(): THREE.BufferGeometry {
  const ribbonCount = STREAM_V_TIERS.length * 2; // 4 heights × (windward + leeward)
  const vertsPerRibbon = (STREAM_SEGS_U + 1) * 2;
  const totalVerts = ribbonCount * vertsPerRibbon;

  const positions = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const sides = new Float32Array(totalVerts);
  const indices: number[] = [];

  let vOffset = 0;
  for (let t = 0; t < STREAM_V_TIERS.length; t++) {
    for (let s = 0; s < 2; s++) {
      const sideVal = s; // 0 = windward intrados, 1 = leeward extrados
      for (let iu = 0; iu <= STREAM_SEGS_U; iu++) {
        const uNorm = iu / STREAM_SEGS_U;
        const idx0 = vOffset + iu * 2;
        const idx1 = idx0 + 1;
        uvs[idx0 * 2] = uNorm;
        uvs[idx0 * 2 + 1] = 0;
        uvs[idx1 * 2] = uNorm;
        uvs[idx1 * 2 + 1] = 1;
        sides[idx0] = sideVal;
        sides[idx1] = sideVal;
      }
      for (let iu = 0; iu < STREAM_SEGS_U; iu++) {
        const a = vOffset + iu * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, c, b, b, c, d);
      }
      vOffset += vertsPerRibbon;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('aSide', new THREE.BufferAttribute(sides, 1));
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
  widthScale = 1,
  labelOffsetY = 0.24,
): void {
  const mag = Math.hypot(dx, dy, dz);
  if (mag < 1e-4 || length < 0.25) {
    arrow.group.visible = false;
    if (arrow.label) arrow.label.visible = false;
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

  const headLen = Math.min(0.38 * widthScale, length * 0.42);
  const headScale = headLen / 0.38;
  const shaftLen = Math.max(0.08, length - headLen + 0.05 * headScale);

  arrow.shaft.scale.set(widthScale, shaftLen, widthScale);
  arrow.shaft.position.set(0, 0, 0);
  arrow.head.scale.set(headScale, headScale, headScale);
  arrow.head.position.set(0, shaftLen - 0.05 * headScale, 0);

  if (arrow.label) {
    arrow.label.visible = true;
    // Position label cleanly slightly past the midpoint/tip in vectorsGroup local space
    arrow.label.position.set(
      ox + nx * (length * 0.62),
      oy + ny * (length * 0.62) + labelOffsetY,
      oz + nz * (length * 0.62),
    );
  }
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

const SAIL_SEGS_U = 12;
const SAIL_SEGS_V = 18;

const _tmpV0 = new THREE.Vector3();
const _tmpV1 = new THREE.Vector3();
const _tmpV2 = new THREE.Vector3();
const _tmpMid = new THREE.Vector3();
const _tmpA2 = new THREE.Vector3();
const _tmpM2 = new THREE.Vector3();
const _tmpB2 = new THREE.Vector3();
const _tmpHandMid = new THREE.Vector3();

function buildSailGeometry(mastHeight: number, boomLength: number): THREE.BufferGeometry {
  const geom = new THREE.BufferGeometry();
  const vertCount = (SAIL_SEGS_U + 1) * (SAIL_SEGS_V + 1);
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);

  let pIdx = 0;
  let uvIdx = 0;
  for (let iv = 0; iv <= SAIL_SEGS_V; iv++) {
    const v = iv / SAIL_SEGS_V;
    const y = v * (mastHeight - 0.46);
    // Authentic full-battened land-yacht sail with sleek aerodynamic roach & racing head
    const taper = Math.pow(1 - v * 0.82, 0.64);
    const roach = Math.sin(v * Math.PI) * 0.14 * boomLength;
    const chord = boomLength * taper + roach + 0.18;
    const luffZ = Math.pow(v, 2.05) * 0.28;

    for (let iu = 0; iu <= SAIL_SEGS_U; iu++) {
      const u = iu / SAIL_SEGS_U;
      const z = luffZ + u * chord;
      positions[pIdx++] = 0;
      positions[pIdx++] = y;
      positions[pIdx++] = z;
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

  // Central Ludic sheet-block turret mounted cleanly on the stainless main spine between pilot's knees
  const cockpitPulleyAnchor = new THREE.Object3D();
  cockpitPulleyAnchor.position.set(0, 0.44 + bodyLiftY, -0.22);
  bodyGroup.add(cockpitPulleyAnchor);

  const pulleyPostGeo = track(new THREE.CylinderGeometry(0.02, 0.028, 0.12, 10));
  const pulleyPost = new THREE.Mesh(pulleyPostGeo, alloyMat);
  pulleyPost.position.set(0, 0.37 + bodyLiftY, -0.22);
  bodyGroup.add(pulleyPost);

  const pulleySheaveMat = track(
    new THREE.MeshStandardMaterial({
      color: isGhost ? '#7dd3fc' : '#f59e0b',
      roughness: 0.32,
      metalness: 0.25,
      transparent: isGhost,
      opacity: isGhost ? 0.28 : 1,
      depthWrite: !isGhost,
    }),
  );
  const deckBlockGeo = track(new THREE.CylinderGeometry(0.048, 0.048, 0.04, 16));
  deckBlockGeo.rotateZ(Math.PI / 2);
  const deckBlock = new THREE.Mesh(deckBlockGeo, pulleySheaveMat);
  deckBlock.position.copy(cockpitPulleyAnchor.position);
  bodyGroup.add(deckBlock);

  const deckCheekGeo = track(new THREE.BoxGeometry(0.052, 0.105, 0.085));
  const deckCheek = new THREE.Mesh(deckCheekGeo, carbonMat);
  deckCheek.position.set(0, 0.44 + bodyLiftY, -0.22);
  bodyGroup.add(deckCheek);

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
  // 6. STAINLESS FRONT FORK + CURVED LUDIC FRONT MUDGUARD + PALONNIER
  // =========================================================================
  const casterRad = THREE.MathUtils.degToRad(chassis.casterAngleDeg);
  const frontSteerAxis = new THREE.Group();
  frontSteerAxis.position.set(0, wheelRadius, frontHubZ);
  frontSteerAxis.rotation.x = -(Math.PI / 2 - casterRad);
  bodyGroup.add(frontSteerAxis);

  const headTubeGeo = track(new THREE.CylinderGeometry(0.036, 0.036, 0.22, 12));
  const headTube = new THREE.Mesh(headTubeGeo, alloyMat);
  headTube.position.set(0, 0.27, 0);
  frontSteerAxis.add(headTube);

  const frontFork = new THREE.Group();
  frontSteerAxis.add(frontFork);

  const forkTubeGeom = track(new THREE.CylinderGeometry(0.02, 0.02, 0.39, 10));
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(forkTubeGeom, alloyMat);
    leg.position.set(side * 0.115, 0.145, 0);
    frontFork.add(leg);
  }
  const crownGeo = track(new THREE.BoxGeometry(0.27, 0.038, 0.064));
  const crown = new THREE.Mesh(crownGeo, alloyMat);
  crown.position.set(0, 0.32, 0);
  frontFork.add(crown);

  // Exposed Stainless Tubular Palonnier (Footbar) with High-Grip Pedals & Tie-Rods
  const palonnierGroup = new THREE.Group();
  palonnierGroup.position.set(0, 0.44 + bodyLiftY, -0.6);
  bodyGroup.add(palonnierGroup);

  const palonnierPivotGeo = track(new THREE.CylinderGeometry(0.024, 0.03, 0.16, 10));
  const palonnierPivot = new THREE.Mesh(palonnierPivotGeo, alloyMat);
  palonnierPivot.position.set(0, -0.06, 0);
  palonnierGroup.add(palonnierPivot);

  const palonnierGeom = track(new THREE.CylinderGeometry(0.019, 0.019, 0.58, 12));
  palonnierGeom.rotateZ(Math.PI / 2);
  const palonnierBar = new THREE.Mesh(palonnierGeom, alloyMat);
  palonnierBar.castShadow = !isGhost;
  palonnierGroup.add(palonnierBar);

  const pedalMat = track(
    new THREE.MeshStandardMaterial({
      color: isGhost ? '#7dd3fc' : '#f59e0b',
      roughness: 0.44,
      metalness: 0.14,
      transparent: isGhost,
      opacity: isGhost ? 0.3 : 1,
      depthWrite: !isGhost,
    }),
  );
  const pedalGeo = track(new THREE.BoxGeometry(0.105, 0.145, 0.026));
  const pedalStrapGeo = track(new THREE.BoxGeometry(0.115, 0.038, 0.052));
  for (const side of [-1, 1]) {
    const pedal = new THREE.Mesh(pedalGeo, pedalMat);
    pedal.position.set(side * 0.23, 0.04, 0.015);
    pedal.rotation.x = -0.22;
    palonnierGroup.add(pedal);

    const strap = new THREE.Mesh(pedalStrapGeo, carbonMat);
    strap.position.set(side * 0.23, 0.058, 0.035);
    palonnierGroup.add(strap);
  }

  // Dual stainless steering tie-rods connecting palonnier directly to front fork crown
  const tieRodGeo = track(new THREE.CylinderGeometry(0.01, 0.01, 1.0, 8));
  const tieRodLeft = new THREE.Mesh(tieRodGeo, alloyMat);
  const tieRodRight = new THREE.Mesh(tieRodGeo, alloyMat);
  bodyGroup.add(tieRodLeft, tieRodRight);

  // Bow apparent-wind telltale ribbon mounted at the front timon nose (clear in Cockpit view!)
  const bowPostGeo = track(new THREE.CylinderGeometry(0.007, 0.009, 0.34, 8));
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
      emissiveIntensity: 0.35,
      roughness: 0.45,
      side: THREE.DoubleSide,
    }),
  );
  const bowRibbonGeo = track(new THREE.PlaneGeometry(0.04, 0.28));
  bowRibbonGeo.rotateX(Math.PI / 2);
  bowRibbonGeo.translate(0, 0, 0.14);
  const bowRibbonMesh = new THREE.Mesh(bowRibbonGeo, bowRibbonMat);
  if (!isGhost) bowTelltalePivot.add(bowRibbonMesh);

  // Front Wheel Holder (counter-rotated for vertical tire stance — open silver-alloy front wheel like the real Ludic photo!)
  const frontWheelHolder = new THREE.Group();
  frontWheelHolder.rotation.x = Math.PI / 2 - casterRad;
  frontFork.add(frontWheelHolder);

  const frontWheel = makeWheel(alloyMat);
  frontWheel.scale.set(0.9, 0.94, 0.94);
  frontWheelHolder.add(frontWheel);

  // =========================================================================
  // 7. DEMOUNTABLE ANODIZED ALUMINUM MAST & BOOM ("Mât Alu Ludic")
  // =========================================================================
  const mastPivot = new THREE.Group();
  mastPivot.position.set(0, 0.33 + bodyLiftY, -0.44);
  bodyGroup.add(mastPivot);

  // Welded stainless mast-step socket ("pied de mât inox") on the central timon
  const mastStepGeom = track(new THREE.CylinderGeometry(0.042, 0.048, 0.24, 14));
  const mastStep = new THREE.Mesh(mastStepGeom, alloyMat);
  mastStep.position.y = 0.09;
  mastPivot.add(mastStep);

  const mastCollarGeo = track(new THREE.CylinderGeometry(0.052, 0.052, 0.036, 14));
  const mastCollar = new THREE.Mesh(mastCollarGeo, carbonMat);
  mastCollar.position.y = 0.21;
  mastPivot.add(mastCollar);

  const mastCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, mastHeightM * 0.35, 0.025),
    new THREE.Vector3(0, mastHeightM * 0.72, 0.095),
    new THREE.Vector3(0, mastHeightM, 0.22),
  ]);
  const mastGeom = track(new THREE.TubeGeometry(mastCurve, 24, 0.029, 10, false));
  const mastBasePositions = new Float32Array(
    (mastGeom.attributes.position as THREE.BufferAttribute).array as Float32Array,
  );
  const mastMesh = new THREE.Mesh(mastGeom, isLudicAluRig ? aluMastMat : carbonMat);
  mastMesh.castShadow = !isGhost;
  mastPivot.add(mastMesh);

  // Subtle black sleeve ferrules on the multi-section demountable Ludic anodized aluminum mast
  if (isLudicAluRig && !isGhost) {
    const ferruleGeo = track(new THREE.CylinderGeometry(0.033, 0.033, 0.05, 12));
    for (const frac of [0.28, 0.56, 0.8]) {
      const pt = mastCurve.getPoint(frac);
      const ferrule = new THREE.Mesh(ferruleGeo, carbonMat);
      ferrule.position.copy(pt);
      mastPivot.add(ferrule);
    }
  }

  // Masthead wind telltale (girouette)
  const telltalePivot = new THREE.Group();
  telltalePivot.position.set(0, mastHeightM + 0.04, 0.22);
  mastPivot.add(telltalePivot);

  const telltaleMat = track(
    new THREE.MeshStandardMaterial({
      color: '#ef4444',
      roughness: 0.4,
      emissive: '#ef4444',
      emissiveIntensity: 0.3,
      side: THREE.DoubleSide,
    }),
  );
  const telltaleGeom = track(new THREE.PlaneGeometry(0.075, 0.42));
  telltaleGeom.rotateX(Math.PI / 2);
  telltaleGeom.translate(0, 0, 0.21);
  const telltaleMesh = new THREE.Mesh(telltaleGeom, telltaleMat);
  telltalePivot.add(telltaleMesh);

  // Anodized Aluminum Boom & Sail (raised slightly on exposed bare lower aluminum mast like the real Ludic!)
  const boomPivot = new THREE.Group();
  boomPivot.position.set(0, 0.68, 0.03);
  mastPivot.add(boomPivot);

  const boomGeom = track(new THREE.CylinderGeometry(0.023, 0.021, boomLengthM + 0.16, 10));
  boomGeom.rotateX(Math.PI / 2);
  boomGeom.translate(0, 0, (boomLengthM + 0.16) * 0.5);
  const boomMesh = new THREE.Mesh(boomGeom, isLudicAluRig ? aluMastMat : alloyMat);
  boomMesh.castShadow = !isGhost;
  boomPivot.add(boomMesh);

  // Molded gooseneck & boom pulley block hardware
  const gooseGeo = track(new THREE.BoxGeometry(0.064, 0.07, 0.1));
  const gooseMesh = new THREE.Mesh(gooseGeo, carbonMat);
  gooseMesh.position.set(0, 0, 0.04);
  boomPivot.add(gooseMesh);

  // Boom tackle anchor & oversized visible double pulley block for 3D Sheet Rope
  const boomTackleAnchor = new THREE.Object3D();
  boomTackleAnchor.position.set(0, -0.068, boomLengthM * 0.48);
  boomPivot.add(boomTackleAnchor);

  const boomBlockGeo = track(new THREE.CylinderGeometry(0.048, 0.048, 0.042, 16));
  boomBlockGeo.rotateZ(Math.PI / 2);
  const boomBlockMesh = new THREE.Mesh(boomBlockGeo, pulleySheaveMat);
  boomBlockMesh.position.copy(boomTackleAnchor.position);
  boomPivot.add(boomBlockMesh);

  const boomCheekGeo = track(new THREE.BoxGeometry(0.054, 0.105, 0.085));
  const boomCheekMesh = new THREE.Mesh(boomCheekGeo, carbonMat);
  boomCheekMesh.position.copy(boomTackleAnchor.position);
  boomPivot.add(boomCheekMesh);

  const sailTex = isGhost
    ? null
    : track(
        createSailTexture(sailPrimaryColor, sailAccentColor, sailNumber, maxAnisotropy),
      );

  const sailGeom = track(buildSailGeometry(mastHeightM, boomLengthM));
  const sailBasePositions = new Float32Array(
    (sailGeom.attributes.position as THREE.BufferAttribute).array as Float32Array,
  );

  const sailMat = track(
    new THREE.MeshPhysicalMaterial({
      map: sailTex,
      color: isGhost ? '#38bdf8' : '#ffffff',
      roughness: 0.34,
      metalness: 0.04,
      clearcoat: 0.28,
      clearcoatRoughness: 0.22,
      sheen: isGhost ? 0 : 0.42,
      sheenRoughness: 0.48,
      sheenColor: new THREE.Color('#fff7e6'),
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
  }

  // Animated Dual-Side Sail Penons (Red Port / Green Starboard)
  const penonGeo = track(new THREE.PlaneGeometry(0.036, 0.32));
  penonGeo.rotateX(Math.PI / 2);
  penonGeo.translate(0, 0, 0.16);
  const penonLeftMat = track(
    new THREE.MeshBasicMaterial({ color: '#ef4444', side: THREE.DoubleSide }),
  );
  const penonRightMat = track(
    new THREE.MeshBasicMaterial({ color: '#10b981', side: THREE.DoubleSide }),
  );
  const sailPenonLeft = new THREE.Mesh(penonGeo, penonLeftMat);
  sailPenonLeft.position.set(-0.08, mastHeightM * 0.36, boomLengthM * 0.28);
  const sailPenonRight = new THREE.Mesh(penonGeo, penonRightMat);
  sailPenonRight.position.set(0.08, mastHeightM * 0.36, boomLengthM * 0.28);
  if (!isGhost) {
    boomPivot.add(sailPenonLeft, sailPenonRight);
  }

  // Volumetric 3D Bright Orange Braided Sheet Rope (matching the real orange écoute in the Ludic bucket!)
  const ropeSegGeo = track(new THREE.CylinderGeometry(0.013, 0.013, 1.0, 8));
  const ropeMat = track(
    new THREE.MeshStandardMaterial({
      color: '#f97316',
      emissive: '#7c2d12',
      emissiveIntensity: 0.18,
      roughness: 0.52,
      metalness: 0.04,
    }),
  );
  const sheetRopeSegments: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const seg = new THREE.Mesh(ropeSegGeo, ropeMat);
    seg.visible = !isGhost;
    seg.castShadow = !isGhost;
    bodyGroup.add(seg);
    sheetRopeSegments.push(seg);
  }

  // Keep lightweight reference line hidden (replaced by volumetric 3D rope segments)
  const sheetRopeGeo = track(new THREE.BufferGeometry());
  sheetRopeGeo.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array(2 * 3), 3),
  );
  const sheetRopeMat = track(new THREE.LineBasicMaterial({ visible: false }));
  const sheetRopeLine = new THREE.Line(sheetRopeGeo, sheetRopeMat);
  sheetRopeLine.visible = false;
  bodyGroup.add(sheetRopeLine);

  // 7. NELLY Auto-Largueur Safety Module mounted under boom tackle
  const autoBoxGroup = new THREE.Group();
  autoBoxGroup.position.set(0, -0.06, boomLengthM * 0.55);
  boomPivot.add(autoBoxGroup);

  const autoBodyGeom = track(new THREE.BoxGeometry(0.11, 0.08, 0.18));
  const autoBodyMat = track(
    new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.35,
      metalness: 0.6,
    }),
  );
  autoBoxGroup.add(new THREE.Mesh(autoBodyGeom, autoBodyMat));

  const servoArmGeom = track(new THREE.BoxGeometry(0.025, 0.11, 0.025));
  servoArmGeom.translate(0, -0.05, 0);
  const servoArmMat = track(
    new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      roughness: 0.3,
      metalness: 0.5,
    }),
  );
  const autoReleaseServoArm = new THREE.Mesh(servoArmGeom, servoArmMat);
  autoReleaseServoArm.position.set(0, -0.02, 0.05);
  autoBoxGroup.add(autoReleaseServoArm);

  const ledGeom = track(new THREE.SphereGeometry(0.018, 10, 10));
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
  ledGreen.position.set(-0.06, 0.01, -0.03);
  autoBoxGroup.add(ledGreen);

  const ledRed = new THREE.Mesh(ledGeom, ledRedMat);
  ledRed.position.set(-0.06, 0.01, 0.03);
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

  // 9. Sleek Aerodynamic Wind & Force Vectors + Curved Sail Flow Streamlines ("Filets d'air")
  const vectorsGroup = new THREE.Group();
  vectorsGroup.visible = false;
  root.add(vectorsGroup);

  const sleekShaftGeom = track(buildSleekShaftGeometry());
  const sleekHeadGeom = track(buildSleekHeadGeometry());

  const makeSleekVectorArrow = (
    colorHex: string,
    labelText?: string,
  ): SleekVectorArrow3D => {
    const mat = track(
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const group = new THREE.Group();
    const shaft = new THREE.Mesh(sleekShaftGeom, mat);
    const head = new THREE.Mesh(sleekHeadGeom, mat);
    shaft.renderOrder = 8;
    head.renderOrder = 8;
    group.add(shaft, head);
    vectorsGroup.add(group);

    let label: THREE.Sprite | undefined;
    if (labelText && !isGhost) {
      label = createVectorTagSprite(labelText, colorHex, track);
      vectorsGroup.add(label);
    }
    return { group, shaft, head, mat, label };
  };

  // True Wind (Blue above masthead), Apparent Wind (Cyan into sail luff), Thrust (Emerald), Lateral (Amber)
  const arrowTrueWind = makeSleekVectorArrow('#60a5fa', 'Vent réel');
  const arrowApparentWind = makeSleekVectorArrow('#22d3ee', 'Vent apparent');
  const arrowDriveForce = makeSleekVectorArrow('#34d399', 'Poussée');
  const arrowLateralForce = makeSleekVectorArrow('#fbbf24');

  // Curved Aerodynamic Streamlines ("filets d'air") attached directly to boomPivot so they hug the sail!
  const streamlinesGeom = track(buildSailStreamlinesGeometry());
  const streamlinesMat = track(
    new THREE.ShaderMaterial({
      vertexShader: SAIL_STREAMLINE_VERT,
      fragmentShader: SAIL_STREAMLINE_FRAG,
      uniforms: {
        uPhase: { value: 0 },
        uFlowMode: { value: 0 },
        uColorMain: { value: new THREE.Color('#10b981') },
        uColorCore: { value: new THREE.Color('#a7f3d0') },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const streamlinesMesh = new THREE.Mesh(streamlinesGeom, streamlinesMat);
  streamlinesMesh.visible = false;
  streamlinesMesh.renderOrder = 7;
  streamlinesMesh.frustumCulled = false;
  if (!isGhost) {
    boomPivot.add(streamlinesMesh);
  }
  const sailStreamlines: SailStreamlinesHandle = {
    mesh: streamlinesMesh,
    mat: streamlinesMat,
    mastHeightM,
    boomLengthM,
  };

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
    wingFlapPivot,
    telltalePivot,
    sailPenonLeft,
    sailPenonRight,
    sheetRopeSegments,
    sheetRopeLine,
    boomTackleAnchor,
    cockpitPulleyAnchor,
    pilotHandAnchor,
    autoReleaseServoArm,
    ledGreenMat,
    ledRedMat,
    contactShadow,
    arrowTrueWind,
    arrowApparentWind,
    arrowDriveForce,
    arrowLateralForce,
    sailStreamlines,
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

  // 47.5° Caster steering fork + Palonnier footbar yaw + Pilot feet pushing pedals + Tie-rods!
  handles.frontFork.rotation.y = -params.steerRad;
  const palYaw = -params.steerRad * 0.92;
  handles.palonnierGroup.rotation.y = palYaw;

  // Feet & legs visibly extend/retract with the exposed stainless palonnier bar
  const pedalPushZ = Math.sin(palYaw) * 0.21;
  handles.leftLegGroup.position.z = 0.26 + pedalPushZ;
  handles.rightLegGroup.position.z = 0.26 - pedalPushZ;

  // Pilot arms & hand pull aft when sheeting in (border) and reach forward when easing (choquer)
  const pullZ = (params.effectiveSheetTrim - 0.5) * 0.2;
  handles.rightArmGroup.position.z = 0.54 + pullZ;
  handles.leftArmGroup.position.z = 0.54 + pullZ * 0.65;
  handles.pilotHandAnchor.position.set(0.015, 0.545, 0.09 + pullZ);

  // Bow telltale aligns with apparent wind right in front of the pilot!
  handles.bowTelltalePivot.rotation.y = -params.apparentWindRelRad + Math.sin(params.timeSec * 12) * 0.06;

  handles.frontWheel.rotation.x = -params.wheelSpinRad;
  handles.leftRearWheel.rotation.x = -params.wheelSpinRad;
  handles.rightRearWheel.rotation.x = -params.wheelSpinRad;

  // Subtle real-time fiberglass rear axle flex under load!
  const axleAttr = handles.axleMesh.geometry.attributes.position as THREE.BufferAttribute;
  const axleArr = axleAttr.array as Float32Array;
  const axleBase = handles.axleBasePositions;
  const flexY = THREE.MathUtils.clamp(params.axleFlexDeg * 0.0085, -0.055, 0.055);
  for (let i = 0; i < axleAttr.count; i++) {
    const idx = i * 3;
    const bx = axleBase[idx];
    const normX = bx / Math.max(0.2, halfAxle); // -1..+1
    // Asymmetric leeward compression & windward rebound
    axleArr[idx + 1] = axleBase[idx + 1] - flexY * normX * Math.abs(normX);
  }
  axleAttr.needsUpdate = true;

  // Mast rake + live mechanical mast bend ("poulie dans poulie" curves mast top aft!)
  handles.mastPivot.rotation.x = THREE.MathUtils.degToRad(params.mastRakeDeg);
  const mastAttr = handles.mastMesh.geometry.attributes.position as THREE.BufferAttribute;
  const mastArr = mastAttr.array as Float32Array;
  const mastBase = handles.mastBasePositions;
  const bendMag = params.mastBendRatio * 0.24;
  const effectiveMastH = params.mastHeightOverrideM ?? spec.mastHeightM;
  for (let i = 0; i < mastAttr.count; i++) {
    const idx = i * 3;
    const by = mastBase[idx + 1];
    const v = THREE.MathUtils.clamp(by / Math.max(0.5, effectiveMastH), 0, 1);
    mastArr[idx + 2] = mastBase[idx + 2] + v * v * bendMag;
  }
  mastAttr.needsUpdate = true;
  handles.telltalePivot.position.z = 0.22 + bendMag;

  handles.boomPivot.rotation.y = params.boomAngleRad;
  handles.telltalePivot.rotation.y = -params.apparentWindRelRad;

  // Sail telltales (penons)
  const flutter = params.luffing
    ? Math.sin(params.timeSec * 24) * 0.65
    : Math.sin(params.timeSec * 5) * 0.08;
  handles.sailPenonLeft.rotation.y = flutter;
  handles.sailPenonRight.rotation.y = -flutter;

  const sideSign = params.boomAngleRad >= 0 ? 1 : -1;

  if (handles.wingFlapPivot) {
    const targetFlap = params.luffing ? 0 : sideSign * params.sailCamber * 0.42;
    handles.wingFlapPivot.rotation.y = targetFlap;
  } else {
    // Dynamic soft sail camber + mast-bend luff curve + luffing flutter
    const posAttr = handles.sailMesh.geometry.attributes.position as THREE.BufferAttribute;
    const base = handles.sailBasePositions;
    const arr = posAttr.array as Float32Array;
    const billowAmp = params.sailCamber * 0.36 * (1 - params.mastBendRatio * 0.16);

    const row = SAIL_SEGS_U + 1;
    for (let iv = 0; iv <= SAIL_SEGS_V; iv++) {
      const v = iv / SAIL_SEGS_V;
      const verticalEnv = Math.sin(v * Math.PI * 0.92 + 0.12);
      const luffBendZ = v * v * bendMag;
      for (let iu = 0; iu <= SAIL_SEGS_U; iu++) {
        const u = iu / SAIL_SEGS_U;
        const idx = (iv * row + iu) * 3;
        const chordEnv = Math.sin(u * Math.PI) * (1 - u * 0.25);
        let xOff = sideSign * billowAmp * chordEnv * verticalEnv;
        if (params.luffing && u > 0.14) {
          xOff += Math.sin(params.timeSec * 22 - u * 8 + v * 3) * 0.085 * u;
        }
        arr[idx] = base[idx] + xOff;
        arr[idx + 2] = base[idx + 2] + luffBendZ * (1 - u * 0.45);
      }
    }
    posAttr.needsUpdate = true;
    handles.sailMesh.geometry.computeVertexNormals();
  }

  // Update Volumetric 3D Sheet Rope (3-pass Palan + active hand sheet) & Steering Tie-Rods
  if (handles.sheetRopeSegments.length >= 6 && handles.sheetRopeSegments[0].castShadow) {
    handles.bodyGroup.updateMatrixWorld(true);

    // Steering tie-rods connecting palonnier ends to front fork steering arms
    const palY = handles.palonnierGroup.position.y;
    const palZ = handles.palonnierGroup.position.z;
    const cosP = Math.cos(palYaw);
    const sinP = Math.sin(palYaw);
    const forkZ = handles.frontSteerAxis.position.z + 0.16;
    const forkY = palY - 0.02;

    _tmpV0.set(-0.22 * cosP, palY, palZ + 0.22 * sinP);
    _tmpV1.set(-0.13 * cosP, forkY, forkZ + 0.13 * sinP);
    orientCylinderBetween(handles.tieRodLeft, _tmpV0, _tmpV1, 1);

    _tmpV0.set(0.22 * cosP, palY, palZ - 0.22 * sinP);
    _tmpV1.set(0.13 * cosP, forkY, forkZ - 0.13 * sinP);
    orientCylinderBetween(handles.tieRodRight, _tmpV0, _tmpV1, 1);

    // Volumetric 3D sheet tackle (boom double-block <-> deck pulley <-> pilot's gloved hand)
    handles.boomTackleAnchor.getWorldPosition(_tmpV0);
    handles.bodyGroup.worldToLocal(_tmpV0);
    _tmpV1.copy(handles.cockpitPulleyAnchor.position);
    _tmpV2.copy(handles.pilotHandAnchor.position);

    const slack = Math.max(0, 1 - params.effectiveSheetTrim) * 0.18;
    _tmpMid.lerpVectors(_tmpV0, _tmpV1, 0.5);
    _tmpMid.y -= slack;

    // Pass 1 (upper half + lower half with realistic catenary sag when eased)
    orientCylinderBetween(handles.sheetRopeSegments[0], _tmpV0, _tmpMid, 1.0);
    orientCylinderBetween(handles.sheetRopeSegments[1], _tmpMid, _tmpV1, 1.0);

    // Pass 2 (parallel tackle return strand offset slightly laterally so the 2:1/3:1 tackle reads clearly!)
    const offset = 0.036;
    _tmpA2.set(_tmpV0.x + offset, _tmpV0.y, _tmpV0.z + 0.04);
    _tmpM2.set(_tmpMid.x + offset * 0.7, _tmpMid.y - 0.015, _tmpMid.z + 0.02);
    _tmpB2.set(_tmpV1.x + offset * 0.65, _tmpV1.y, _tmpV1.z);
    orientCylinderBetween(handles.sheetRopeSegments[2], _tmpA2, _tmpM2, 0.92);
    orientCylinderBetween(handles.sheetRopeSegments[3], _tmpM2, _tmpB2, 0.92);

    // Pass 3: Active sheet tail from deck pulley block straight into pilot's gloved hands!
    _tmpHandMid.set(
      (_tmpV1.x + _tmpV2.x) * 0.5,
      (_tmpV1.y + _tmpV2.y) * 0.5 - slack * 0.28,
      (_tmpV1.z + _tmpV2.z) * 0.5,
    );
    orientCylinderBetween(handles.sheetRopeSegments[4], _tmpV1, _tmpHandMid, 1.08);
    orientCylinderBetween(handles.sheetRopeSegments[5], _tmpHandMid, _tmpV2, 1.08);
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

  // Sleek 3D Aerodynamic Vectors & Curved Sail Flow Streamlines (zero GC)
  handles.vectorsGroup.visible = params.showVectors;
  handles.sailStreamlines.mesh.visible = params.showVectors;
  if (params.showVectors) {
    // 1. True Wind (Blue) — floating cleanly ABOVE the masthead so it never clashes with the sail
    const twDirX = -Math.sin(params.trueWindRelRad);
    const twDirZ = Math.cos(params.trueWindRelRad);
    const twLen = THREE.MathUtils.clamp(0.95 + params.trueWindKts * 0.085, 1.05, 2.55);
    const mastTopY = effectiveMastH + 0.92;
    updateSleekVectorArrow(
      handles.arrowTrueWind,
      -twDirX * twLen * 0.5,
      mastTopY,
      -0.22 - twDirZ * twLen * 0.5,
      twDirX,
      0,
      twDirZ,
      twLen,
      1.05,
      0.24,
    );

    // 2. Apparent Wind (Bright Cyan) — arrives cleanly from windward straight to the sail leading edge (luff)!
    const awDirX = -Math.sin(params.apparentWindRelRad);
    const awDirZ = Math.cos(params.apparentWindRelRad);
    const awLen = THREE.MathUtils.clamp(1.0 + params.apparentWindKts * 0.085, 1.1, 2.95);
    // Tip stops 0.24 m windward of the mast so it visibly pushes into the sail without piercing the cloth
    const luffAnchorX = -awDirX * 0.24;
    const luffAnchorZ = -0.36 - awDirZ * 0.24;
    updateSleekVectorArrow(
      handles.arrowApparentWind,
      luffAnchorX - awDirX * awLen,
      2.28,
      luffAnchorZ - awDirZ * awLen,
      awDirX,
      0,
      awDirZ,
      awLen,
      1.15,
      0.26,
    );

    // 3. Forward Propulsion Thrust (Emerald) — clean forward arrow from the mast/boom drive axis (-Z)
    const driveMag = Math.abs(params.driveForceN);
    const driveLen = driveMag > 20 ? THREE.MathUtils.clamp(0.55 + driveMag / 170, 0.65, 2.9) : 0;
    const forceOriginY = 1.24;
    const forceOriginZ = -0.62;
    updateSleekVectorArrow(
      handles.arrowDriveForce,
      0,
      forceOriginY,
      forceOriginZ,
      0,
      0,
      params.driveForceN >= 0 ? -1 : 1,
      driveLen,
      1.12,
      0.24,
    );

    // 4. Lateral / Heeling Force (Amber) — orthogonal sideways vector ONLY when load is meaningful
    const latMag = Math.abs(params.lateralForceN);
    const latLen = latMag > 110 ? THREE.MathUtils.clamp((latMag - 70) / 280, 0.45, 1.9) : 0;
    updateSleekVectorArrow(
      handles.arrowLateralForce,
      0,
      forceOriginY,
      forceOriginZ,
      params.lateralForceN >= 0 ? 1 : -1,
      0,
      0,
      latLen,
      0.88,
      0.22,
    );

    // 5. Curved Aerodynamic Sail Streamlines ("filets d'air") hugging BOTH sides of the live sail camber!
    const flowState: SailFlowState =
      params.sailFlow ?? (params.luffing ? 'faseye' : 'optimal');
    let flowModeNum = 0;
    if (flowState === 'optimal') {
      _flowColorMain.set('#10b981');
      _flowColorCore.set('#a7f3d0');
      flowModeNum = 0;
    } else if (flowState === 'faseye') {
      _flowColorMain.set('#38bdf8');
      _flowColorCore.set('#e0f2fe');
      flowModeNum = 1;
    } else {
      _flowColorMain.set('#f97316');
      _flowColorCore.set('#fde68a');
      flowModeNum = 2;
    }

    const sl = handles.sailStreamlines;
    const flowRate = THREE.MathUtils.clamp(0.65 + params.apparentWindKts * 0.055, 0.7, 2.4);
    sl.mat.uniforms.uPhase.value = (params.timeSec * flowRate) % 1000;
    sl.mat.uniforms.uFlowMode.value = flowModeNum;
    (sl.mat.uniforms.uColorMain.value as THREE.Color).copy(_flowColorMain);
    (sl.mat.uniforms.uColorCore.value as THREE.Color).copy(_flowColorCore);

    const posAttr = sl.mesh.geometry.attributes.position as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const mastH = sl.mastHeightM;
    const boomL = sl.boomLengthM;
    const billowAmp = params.sailCamber * 0.36 * (1 - params.mastBendRatio * 0.16);
    const ribbonHalfH = 0.052;
    const vertsPerRibbon = (STREAM_SEGS_U + 1) * 2;
    const stallSep = flowState === 'decroche' ? 0.38 : 0;
    const luffWave = flowState === 'faseye' ? 0.075 : 0;

    let vOffset = 0;
    for (let ti = 0; ti < STREAM_V_TIERS.length; ti++) {
      const v = STREAM_V_TIERS[ti];
      const baseY = v * (mastH - 0.46);
      const taper = Math.pow(1 - v * 0.82, 0.64);
      const roach = Math.sin(v * Math.PI) * 0.14 * boomL;
      const chord = boomL * taper + roach + 0.18;
      const luffZ = Math.pow(v, 2.05) * 0.28;
      const luffBendZ = v * v * bendMag;
      const verticalEnv = Math.sin(v * Math.PI * 0.92 + 0.12);

      for (let sideIdx = 0; sideIdx < 2; sideIdx++) {
        // sideIdx 0 = windward (-sideSign), sideIdx 1 = leeward (+sideSign, convex suction side)
        const isLeeward = sideIdx === 1;
        const sideOffset = (isLeeward ? 1 : -1) * sideSign * 0.068;

        for (let iu = 0; iu <= STREAM_SEGS_U; iu++) {
          const uNorm = iu / STREAM_SEGS_U;
          // Extend streamlines smoothly from slightly ahead of the mast (-0.12) past the leech (1.18)
          const u = -0.12 + uNorm * 1.3;
          const uClamped = THREE.MathUtils.clamp(u, 0, 1);
          const chordEnv = Math.sin(uClamped * Math.PI) * (1 - uClamped * 0.25);

          let x = sideSign * billowAmp * chordEnv * verticalEnv + sideOffset;

          // Smooth aerodynamic entry ahead of luff & exit curl past leech
          if (u < 0) {
            x += -sideSign * (-u) * 0.18;
          } else if (u > 1) {
            x += sideSign * (u - 1) * 0.06;
          }

          // When stalled (decroche), leeward streamlines visibly separate/curl outward from mid-chord
          if (isLeeward && stallSep > 0 && u > 0.35) {
            const sepT = Math.min(1, (u - 0.35) / 0.85);
            x +=
              sideSign *
              (sepT * sepT * stallSep +
                Math.sin(params.timeSec * 14 - u * 10 + ti * 1.7) * 0.055 * sepT);
          }

          // When luffing (faseye), streamlines flutter softly along the cloth
          if (luffWave > 0 && u > 0.05) {
            x += Math.sin(params.timeSec * 20 - u * 8.5 + ti * 2.1) * luffWave * uClamped;
          }

          const z = luffZ + u * chord + luffBendZ * (1 - uClamped * 0.45);
          const idx0 = (vOffset + iu * 2) * 3;
          const idx1 = idx0 + 3;

          arr[idx0] = x;
          arr[idx0 + 1] = baseY - ribbonHalfH;
          arr[idx0 + 2] = z;

          arr[idx1] = x;
          arr[idx1 + 1] = baseY + ribbonHalfH;
          arr[idx1 + 2] = z;
        }
        vOffset += vertsPerRibbon;
      }
    }
    posAttr.needsUpdate = true;
  }
}
