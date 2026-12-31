import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BEACH_BOUNDS,
  computeOrangeZoneGeometry,
  KARTING_TRACK,
  SAIL_SIZE_PRESETS,
  WATER_POOLS_BY_TERRAIN,
  WEATHER_SCENARIOS,
  YACHT_SPECS,
} from './catalog';
import { getWindSpeedRgb, LandYachtSimulation, sampleWindFieldAt } from './physics';
import {
  createProceduralTextures,
  type ProceduralTextureSet,
} from './textures';
import {
  buildSpotLandscape,
  type SpotLandscapeHandle,
} from './spotScenery';
import type {
  AppMode,
  AtmosphereKind,
  CameraMode,
  ChassisId,
  CourseMark,
  SailSizeId,
  SandType,
  SimTelemetry,
  SpotId,
  StopZoneConfig,
  TerrainId,
  WeatherScenarioId,
  YachtClassId,
} from './types';
import {
  buildLandYachtMesh,
  updateYachtRigAnimation,
  type YachtRigHandles,
} from './yachtMesh';
import {
  getGridSlotLocalCoords,
  type RaceKinematicsPayload,
  type RacePlayerState,
  type RaceRoomPhase,
} from './multiplayerTypes';

export interface StartGridSlotOccupant {
  slot: number;
  hullColor: string;
  name: string;
}

export interface StartGridConfig {
  roomCode: string;
  startX: number;
  startZ: number;
  nextX: number;
  nextZ: number;
  slotCount: number;
  localSlot: number | null;
  occupants: StartGridSlotOccupant[];
  phase: RaceRoomPhase;
}

function isMobileGpuDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod|Android|Mobile/i.test(ua)) return true;
  // iPadOS Safari reports Macintosh with touch points
  return /Macintosh/i.test(ua) && (navigator.maxTouchPoints || 0) > 1;
}

function detectSoftwareGl(): boolean {
  // Never spawn & immediately lose a temporary WebGL2 context on iOS/Android mobile:
  // phones always have hardware GPUs, and iOS WebKit can destabilize main WebGL contexts after loseContext().
  if (isMobileGpuDevice()) return false;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export interface BeachSceneOptions {
  container: HTMLElement;
  simulation: LandYachtSimulation;
  onTelemetry: (t: SimTelemetry) => void;
  onBeachClick?: (x: number, z: number) => void;
  onAudioStep?: (t: SimTelemetry, dt: number) => void;
  onDragSteer?: (steer: number | null) => void;
}

const _camTargetPos = new THREE.Vector3();
const _camLookTarget = new THREE.Vector3();
const _camCurLook = new THREE.Vector3(0, 1.8, 100);
const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _hitPoint = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

interface SprayParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  isWater: boolean;
}

interface WindArrowParticle {
  x: number;
  y: number;
  z: number;
  age: number;
  maxLife: number;
  heightNorm: number;
  sizeJitter: number;
}

interface GullAgent {
  group: THREE.Group;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
  angle: number;
  radius: number;
  height: number;
  speed: number;
  centerX: number;
  centerZ: number;
  phase: number;
}

const OCEAN_VERTEX_SHADER = `
  uniform float uTime;
  varying vec3 vWorldPos;
  varying float vWaveH;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    float shoreFactor = smoothstep(-102.0, -155.0, worldPosition.x);
    float w1 = sin(worldPosition.x * 0.085 + uTime * 1.85) * 0.24;
    float w2 = cos(worldPosition.z * 0.042 + uTime * 1.18) * 0.16;
    float w3 = sin((worldPosition.x * 0.14 - worldPosition.z * 0.09) + uTime * 2.4) * 0.08;
    float h = (w1 + w2 + w3) * (0.24 + 0.76 * shoreFactor);
    worldPosition.y += h;
    vWaveH = h;
    vWorldPos = worldPosition.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const OCEAN_FRAGMENT_SHADER = `
  uniform float uTime;
  uniform vec3 uDeepColor;
  uniform vec3 uShallowColor;
  uniform vec3 uFoamColor;
  uniform vec3 uSunDir;
  uniform vec3 uFogColor;
  uniform float uFogDensity;

  varying vec3 vWorldPos;
  varying float vWaveH;
  varying vec2 vUv;

  void main() {
    float distToShore = max(0.0, -102.0 - vWorldPos.x);
    float shallowMix = exp(-distToShore * 0.035);
    vec3 waterCol = mix(uDeepColor, uShallowColor, shallowMix);

    // Procedural normal perturbation for crisp sun glitter ripples
    float nx = cos(vWorldPos.x * 0.22 + uTime * 2.1) * 0.12 + sin(vWorldPos.z * 0.31 - uTime * 1.7) * 0.06;
    float nz = sin(vWorldPos.z * 0.18 + uTime * 1.6) * 0.10 + cos(vWorldPos.x * 0.29 + uTime * 2.3) * 0.05;
    vec3 N = normalize(vec3(nx, 1.0, nz));
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);
    vec3 H = normalize(L + V);

    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);
    float spec = pow(max(dot(N, H), 0.0), 96.0) * 1.25;

    // Sky reflection + sun specular glitter
    waterCol = mix(waterCol, vec3(0.76, 0.89, 0.98), fresnel * 0.42);
    waterCol += vec3(1.0, 0.94, 0.80) * spec;

    // Animated shoreline surf bands & wave crest whitecaps right along seaEdgeX = -102
    float surfWave1 = sin(distToShore * 0.46 - uTime * 2.3 + sin(vWorldPos.z * 0.035) * 1.8);
    float surfBand = smoothstep(0.64, 0.94, surfWave1) * smoothstep(26.0, 1.5, distToShore);
    float edgeWash = smoothstep(3.8, 0.05, distToShore);
    float crestFoam = smoothstep(0.24, 0.42, vWaveH) * 0.45;
    float foam = clamp(surfBand * 0.85 + edgeWash * 0.95 + crestFoam, 0.0, 1.0);
    waterCol = mix(waterCol, uFoamColor, foam);

    // Match scene FogExp2 seamlessly
    float camDist = length(cameraPosition - vWorldPos);
    float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * camDist * camDist);
    waterCol = mix(waterCol, uFogColor, clamp(fogFactor, 0.0, 1.0));

    gl_FragColor = vec4(waterCol, 1.0);
  }
`;

const GUST_CORRIDOR_VERTEX_SHADER = `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const GUST_CORRIDOR_FRAGMENT_SHADER = `
  uniform float uTime;
  uniform float uWindSpeedKts;
  uniform float uWindFromRad;
  uniform float uTurbulence;
  uniform vec3 uCamPos;
  varying vec3 vWorldPos;

  void main() {
    vec2 uDir = vec2(-sin(uWindFromRad), cos(uWindFromRad));
    vec2 cDir = vec2(uDir.y, -uDir.x);

    float sDown = dot(vWorldPos.xz, uDir);
    float sCross = dot(vWorldPos.xz, cDir);
    float advect = max(4.5, uWindSpeedKts * 0.42);
    float p = sDown - uTime * advect;

    // Exact match to sampleWindFieldAt() in physics.ts so players catch REAL gusts!
    float band1 = sin(p * 0.026 + sin(sCross * 0.021) * 1.45);
    float band2 = cos(sCross * 0.034 + p * 0.015 - uTime * 0.14);
    float band3 = sin(p * 0.048 - sCross * 0.024 + 0.7);
    float combinedWave = band1 * 0.54 + band2 * 0.31 + band3 * 0.15;

    // Smooth gust corridor mask (only highlight real stronger-air veins!)
    float gustStrength = smoothstep(0.08, 0.78, combinedWave);
    if (gustStrength < 0.02) discard;

    // Sleek animated wind-ripple flow lines drifting downwind inside each gust corridor
    float flowLines = sin(sCross * 0.85 + sin(p * 0.07) * 1.8) * 0.5 + 0.5;
    float fastDash = sin(sDown * 0.22 - uTime * (advect * 0.52) + sCross * 0.14) * 0.5 + 0.5;
    float streakPattern = smoothstep(0.45, 0.92, flowLines) * (0.45 + 0.55 * fastDash);

    // Distance fade so horizon remains clean and natural
    float camDist = length(uCamPos.xz - vWorldPos.xz);
    float distFade = 1.0 - smoothstep(135.0, 320.0, camDist);

    // Soft beach-edge fade (keep strictly on sand between sea edge and dunes)
    float edgeFade = smoothstep(-101.0, -86.0, vWorldPos.x) * smoothstep(111.0, 88.0, vWorldPos.x);

    // Tactical color: marine cyan/emerald for catchy risées, warm amber for strong gusts
    float strongGust = smoothstep(16.5, 23.0, uWindSpeedKts + combinedWave * uWindSpeedKts * (0.28 + uTurbulence * 0.48));
    vec3 colCyan = vec3(0.05, 0.58, 0.72);
    vec3 colEmerald = vec3(0.06, 0.72, 0.51);
    vec3 colAmber = vec3(0.96, 0.62, 0.08);
    vec3 col = mix(colCyan, colEmerald, smoothstep(0.25, 0.75, gustStrength));
    col = mix(col, colAmber, strongGust);
    col = mix(col, vec3(0.92, 0.99, 1.0), streakPattern * 0.42);

    // Subtle natural wind-ripple shimmer on sand so real gust corridors read cleanly without looking painted
    float alpha = (gustStrength * 0.085 + gustStrength * streakPattern * 0.115) * distFade * edgeFade;
    if (alpha < 0.008) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

function buildWindArrowGeometry(): THREE.BufferGeometry {
  // Bold, unmistakable 3D volumetric wind arrow (+Z = sharp wide 3D pyramid arrowhead, -Z = slim fading tail)
  // Vertex-colored top/bottom facets + bright head / cooler shaded tail give immediate directional depth
  // from EVERY camera angle (Pilot eye-level, Chase, Haute & Top-Down) against BOTH sunny sand AND bright sky!
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const pushTri = (
    ax: number, ay: number, az: number, ca: [number, number, number],
    bx: number, by: number, bz: number, cb: [number, number, number],
    cx: number, cy: number, cz: number, cc: [number, number, number],
  ) => {
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    const base = positions.length / 3;
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    colors.push(ca[0], ca[1], ca[2], cb[0], cb[1], cb[2], cc[0], cc[1], cc[2]);
    indices.push(base, base + 1, base + 2);
  };

  // Chunky, bold proportions (~2.75 m total, giant 1.15 m wide flared 3D arrowhead!)
  const tipZ = 1.40;
  const wingZ = 0.22;
  const notchZ = 0.42;
  const tailZ = -1.35;
  const wingW = 0.58;
  const headTopY = 0.22;
  const headBotY = -0.22;
  const neckW = 0.14;
  const neckH = 0.11;
  const tailW = 0.025;
  const tailH = 0.02;

  // Vertex tint multipliers (multiplied with instanceColor): bright vivid head top, deep contrast underside, sleek faded tail
  const cTip: [number, number, number] = [1.0, 1.0, 1.0];
  const cTopWing: [number, number, number] = [0.92, 0.96, 1.0];
  const cTopSpine: [number, number, number] = [1.0, 1.0, 1.0];
  const cBotWing: [number, number, number] = [0.36, 0.44, 0.58];
  const cBotSpine: [number, number, number] = [0.28, 0.36, 0.50];
  const cBackCap: [number, number, number] = [0.24, 0.32, 0.46];
  const cNeckTop: [number, number, number] = [0.78, 0.84, 0.92];
  const cNeckBot: [number, number, number] = [0.34, 0.40, 0.52];
  const cTail: [number, number, number] = [0.46, 0.54, 0.66];

  // 1. Solid 3D Diamond-Pyramid Arrowhead (reads bold from top AND from eye-level side/rear!)
  // Upper-left & upper-right sloped faces (bright sunlight catch)
  pushTri(0, 0, tipZ, cTip, -wingW, 0, wingZ, cTopWing, 0, headTopY, notchZ, cTopSpine);
  pushTri(0, 0, tipZ, cTip, 0, headTopY, notchZ, cTopSpine, wingW, 0, wingZ, cTopWing);
  // Lower-left & lower-right underside faces (dark shaded contrast so arrow pops against light sky & sand!)
  pushTri(0, 0, tipZ, cTip, 0, headBotY, notchZ, cBotSpine, -wingW, 0, wingZ, cBotWing);
  pushTri(0, 0, tipZ, cTip, wingW, 0, wingZ, cBotWing, 0, headBotY, notchZ, cBotSpine);
  // Swept-back barb rear faces (deep dark navy-tinted cap making the arrowhead notch crystal clear from behind!)
  pushTri(-wingW, 0, wingZ, cBackCap, 0, headBotY, notchZ, cBackCap, 0, headTopY, notchZ, cBackCap);
  pushTri(wingW, 0, wingZ, cBackCap, 0, headTopY, notchZ, cBackCap, 0, headBotY, notchZ, cBackCap);

  // 2. Tapered 3D Diamond Shaft (flows cleanly back from the arrowhead notch to a razor tail)
  // Upper-left & upper-right shaft faces
  pushTri(0, neckH, notchZ, cNeckTop, -neckW, 0, notchZ, cNeckTop, -tailW, 0, tailZ, cTail);
  pushTri(0, neckH, notchZ, cNeckTop, -tailW, 0, tailZ, cTail, 0, tailH, tailZ, cTail);
  pushTri(0, neckH, notchZ, cNeckTop, 0, tailH, tailZ, cTail, tailW, 0, tailZ, cTail);
  pushTri(0, neckH, notchZ, cNeckTop, tailW, 0, tailZ, cTail, neckW, 0, notchZ, cNeckTop);
  // Lower-left & lower-right shaft faces
  pushTri(0, -neckH, notchZ, cNeckBot, -tailW, 0, tailZ, cTail, -neckW, 0, notchZ, cNeckBot);
  pushTri(0, -neckH, notchZ, cNeckBot, 0, -tailH, tailZ, cTail, -tailW, 0, tailZ, cTail);
  pushTri(0, -neckH, notchZ, cNeckBot, tailW, 0, tailZ, cTail, 0, -tailH, tailZ, cTail);
  pushTri(0, -neckH, notchZ, cNeckBot, neckW, 0, notchZ, cNeckBot, tailW, 0, tailZ, cTail);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  return geo;
}

function buildWindLineGeometry(): THREE.BufferGeometry {
  // Asymmetric Directional Comet-Arrow Wind Streak (+Z = wide bright leading V-head, -Z = long slender tapering tail)
  // Eliminates all symmetric double-pointed needle ambiguity: EVERY wind particle in the air points ONE clear way!
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const pushTri = (
    ax: number, ay: number, az: number, ca: [number, number, number],
    bx: number, by: number, bz: number, cb: [number, number, number],
    cx: number, cy: number, cz: number, cc: [number, number, number],
    nx: number, ny: number, nz: number,
  ) => {
    const base = positions.length / 3;
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    colors.push(ca[0], ca[1], ca[2], cb[0], cb[1], cb[2], cc[0], cc[1], cc[2]);
    indices.push(base, base + 1, base + 2);
  };

  const tipZ = 2.05;
  const wingZ = 1.25;
  const neckZ = 1.42;
  const tailZ = -2.15;
  const wingW = 0.28;
  const neckW = 0.065;
  const tailW = 0.008;
  const wingH = 0.20;
  const neckH = 0.05;
  const tailH = 0.008;

  const cHead: [number, number, number] = [1.0, 1.0, 1.0];
  const cMid: [number, number, number] = [0.76, 0.84, 0.94];
  const cTail: [number, number, number] = [0.42, 0.50, 0.62];

  // Horizontal comet chevron head + long tapered tail
  pushTri(0, 0, tipZ, cHead, -wingW, 0, wingZ, cHead, 0, 0, neckZ, cHead, 0, 1, 0);
  pushTri(0, 0, tipZ, cHead, 0, 0, neckZ, cHead, wingW, 0, wingZ, cHead, 0, 1, 0);
  pushTri(-neckW, 0, neckZ, cMid, -tailW, 0, tailZ, cTail, tailW, 0, tailZ, cTail, 0, 1, 0);
  pushTri(-neckW, 0, neckZ, cMid, tailW, 0, tailZ, cTail, neckW, 0, neckZ, cMid, 0, 1, 0);

  // Vertical crossed fin (legible at low Pilote / Chase eye-level)
  pushTri(0, 0, tipZ, cHead, 0, wingH, wingZ, cHead, 0, 0, neckZ, cHead, 1, 0, 0);
  pushTri(0, 0, tipZ, cHead, 0, 0, neckZ, cHead, 0, -wingH, wingZ, cHead, 1, 0, 0);
  pushTri(0, neckH, neckZ, cMid, 0, tailH, tailZ, cTail, 0, -tailH, tailZ, cTail, 1, 0, 0);
  pushTri(0, neckH, neckZ, cMid, 0, -tailH, tailZ, cTail, 0, -neckH, neckZ, cMid, 1, 0, 0);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  return geo;
}

function buildMarramTussockGeometry(): THREE.BufferGeometry {
  // Realistic multi-blade fanning marram grass (oyats) tussock instead of a solid cone
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const bladeCount = 7;

  for (let b = 0; b < bladeCount; b++) {
    const angle = (b / bladeCount) * Math.PI * 2 + (b % 2) * 0.28;
    const tilt = 0.26 + (b % 3) * 0.14;
    const h = 0.72 + (b % 3) * 0.22;
    const w = 0.055;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const px = -sinA * w;
    const pz = cosA * w;

    const baseIdx = positions.length / 3;
    // 4-vertex curved tapered grass blade (base L, base R, mid, tip)
    const bx = cosA * 0.08;
    const bz = sinA * 0.08;
    const mx = cosA * (0.08 + tilt * 0.45);
    const mz = sinA * (0.08 + tilt * 0.45);
    const tx = cosA * (0.08 + tilt * 1.15);
    const tz = sinA * (0.08 + tilt * 1.15);

    positions.push(
      bx - px, 0, bz - pz,
      bx + px, 0, bz + pz,
      mx - px * 0.55, h * 0.54, mz - pz * 0.55,
      mx + px * 0.55, h * 0.54, mz + pz * 0.55,
      tx, h, tz,
    );
    for (let k = 0; k < 5; k++) {
      normals.push(cosA * 0.35, 0.92, sinA * 0.35);
    }
    indices.push(
      baseIdx, baseIdx + 1, baseIdx + 2,
      baseIdx + 1, baseIdx + 3, baseIdx + 2,
      baseIdx + 2, baseIdx + 3, baseIdx + 4,
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);
  return geo;
}

export class BeachSceneController {
  private container: HTMLElement;
  private sim: LandYachtSimulation;
  private onTelemetry: (t: SimTelemetry) => void;
  private onBeachClick?: (x: number, z: number) => void;
  private onAudioStep?: (t: SimTelemetry, dt: number) => void;
  private onDragSteer?: (steer: number | null) => void;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextureSet;
  private envRT: THREE.WebGLRenderTarget;

  private yachtHandles: YachtRigHandles;
  private currentYachtClass: YachtClassId;
  private currentChassis: ChassisId;
  private currentSailSize: SailSizeId;
  private currentHullColor: string;
  private currentSailPrimary: string;
  private currentSailAccent: string;
  private currentSailNumber: string;
  private currentTerrain: TerrainId;
  private currentSandType: SandType;
  private currentAtmosphere: AtmosphereKind;
  private ghostHandles: YachtRigHandles;
  private remoteRacers = new Map<
    string,
    {
      handles: YachtRigHandles;
      nameSprite: THREE.Sprite;
      nameTex: THREE.CanvasTexture;
      nameMat: THREE.SpriteMaterial;
      appearanceKey: string;
      curX: number;
      curZ: number;
      curHeading: number;
      curHeel: number;
      curBoom: number;
      curSteer: number;
      wheelSpin: number;
      tx: number;
      tz: number;
      vx: number;
      vz: number;
      tHeading: number;
      tHeel: number;
      tBoom: number;
      tSteer: number;
      speedKmh: number;
      sheetTrim: number;
      luffing: boolean;
      mastHeightM: number;
      lastPacketMs: number;
    }
  >();

  private hemiLight!: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private sceneFog: THREE.FogExp2;
  private skyDome!: THREE.Mesh;
  private skyMat!: THREE.MeshBasicMaterial;
  private defaultSkyTex!: THREE.CanvasTexture;
  private customSkyTex: THREE.Texture | null = null;
  private panoramaYOffset = 0;
  private hide3dReliefs = false;
  private panoramaLoadToken = 0;
  private currentSpotId: SpotId = 'lestrevet';
  private spotLandscapeHandle: SpotLandscapeHandle | null = null;
  private beachSandMat!: THREE.MeshPhysicalMaterial;
  private wetStripMesh!: THREE.Mesh;

  // World groups
  private beachGroup = new THREE.Group();
  private poolsGroup = new THREE.Group();
  private stBrevinGroup = new THREE.Group();
  private kartingGroup = new THREE.Group();

  private oceanMat!: THREE.ShaderMaterial;
  private windSocks: Array<{ pivot: THREE.Group; cone: THREE.Mesh; phase: number }> = [];
  private gulls: GullAgent[] = [];

  // Clean, evenly spaced 3D Wind Arrows (single legible layer, zero clutter!) & Rain
  private windArrowMesh!: THREE.InstancedMesh;
  private windFlowArrows: WindArrowParticle[] = [];
  private windFlowCount = 96;
  private windLineMesh!: THREE.InstancedMesh;
  private windFlowLines: WindArrowParticle[] = [];
  private windLineCount = 1;
  private gustCorridorMesh!: THREE.Mesh;
  private gustCorridorMat!: THREE.ShaderMaterial;
  private rainMesh!: THREE.InstancedMesh;
  private rainData: Array<{ x: number; y: number; z: number; speed: number }> = [];

  // Tire tracks & spray
  private trackMesh!: THREE.InstancedMesh;
  private trackCursor = 0;
  private trackDistAccum = 0;
  private lastTrackX = 0;
  private lastTrackZ = 110;

  private sprayMesh!: THREE.InstancedMesh;
  private sprayParticles: SprayParticle[] = [];
  private spraySpawnTimer = 0;

  private marksGroup = new THREE.Group();
  private markTiltPivots: Array<{ key: string; pivot: THREE.Group }> = [];
  private markFlagPivots: Array<{ mesh: THREE.Object3D; phase: number }> = [];
  private stopZoneGroup = new THREE.Group();
  private hazardZoneGroup = new THREE.Group();
  private startGridGroup = new THREE.Group();
  private startGridSig = '';
  private startGridPhase: RaceRoomPhase = 'lobby';
  private startGridLampMats: THREE.MeshStandardMaterial[] = [];
  private startGridTextures: THREE.Texture[] = [];
  private pedagogicalRoseGroup = new THREE.Group();
  private pedagogicalRoseDisc!: THREE.Mesh;
  private pedagogicalRoseTex: THREE.CanvasTexture | null = null;
  private apparentWindChevron!: THREE.Group;
  private headingNeedle!: THREE.Mesh;
  private yachtWindCueGroup = new THREE.Group();
  private yachtWindTrueGroup = new THREE.Group();
  private yachtWindAppGroup = new THREE.Group();
  private yachtWindStreamChevrons: Array<{
    group: THREE.Group;
    outerMat: THREE.MeshBasicMaterial;
    innerMat: THREE.MeshBasicMaterial;
    laneX: number;
    phase: number;
  }> = [];
  private yachtWindFlowPhase = 0;

  // Public interactive state
  public cameraMode: CameraMode = 'haute';
  public appMode: AppMode = 'pilotage';
  public forceMapView = false;
  public showVectors = true;
  public showWindField = true;
  public showWindRose = false;
  public simTimeScale = 1;
  public glanceAtSail = false;
  public welcomeOrbit = false;

  // Camera gesture state
  private pointerDown = false;
  private activePointerId: number | null = null;
  private pointerButton = 0;
  private dragStartX = 0;
  private dragStartY = 0;
  private orbitYaw = 0.72;
  private orbitPitch = 0.28;
  private orbitDist = 6.0;
  private satYaw = 0.35;
  private satPitch = 1.05;
  private satDist = 210;
  private topHeightM = 68;
  private cockpitFreeYaw = 0;
  private cockpitFreePitch = 0;
  private pedPitch = 0;
  private camSideOffset = 0;
  private camSwayLat = 0;
  private camAccelLag = 0;
  private camLookAheadYaw = 0;

  // Atmosphere lerp targets
  private targetBgColor = new THREE.Color('#dceaf4');
  private targetFogDensity = 0.00118;
  private targetSunIntensity = 2.15;

  private frameId = 0;
  private disposed = false;
  private lastPerfMs = 0;
  private uiThrottleMs = 0;
  private resizeObserver: ResizeObserver;
  private resizeTimers: number[] = [];
  private maxPixelRatio = 1.75;

  constructor(opts: BeachSceneOptions) {
    this.container = opts.container;
    this.sim = opts.simulation;
    this.onTelemetry = opts.onTelemetry;
    this.onBeachClick = opts.onBeachClick;
    this.onAudioStep = opts.onAudioStep;
    this.onDragSteer = opts.onDragSteer;

    const mobileGpu = isMobileGpuDevice();
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: mobileGpu ? 'default' : 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl
        ? 1
        : Math.min(window.devicePixelRatio || 1, mobileGpu ? 1.5 : 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = mobileGpu ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;

    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h);
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const horizonHex = '#dceaf4';
    this.scene.background = new THREE.Color(horizonHex);
    this.sceneFog = new THREE.FogExp2(horizonHex, 0.00118);
    this.scene.fog = this.sceneFog;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(56, w / h, 0.15, 1600);
    this.camera.position.set(10, 9.5, 128);

    this.hemiLight = new THREE.HemisphereLight(0xcde7ff, 0xcfae84, 0.94);
    this.hemiLight.position.set(0, 90, 0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffe7c2, 2.15);
    this.sunLight.position.set(-75, 58, -55);
    this.sunLight.castShadow = !this.isSoftwareGl;
    const shadowSize = mobileGpu ? 1024 : 2048;
    this.sunLight.shadow.mapSize.width = shadowSize;
    this.sunLight.shadow.mapSize.height = shadowSize;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 260;
    const d = 52;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const rimLight = new THREE.DirectionalLight(0x8bc9f5, 0.55);
    rimLight.position.set(70, 32, 60);
    this.scene.add(rimLight);

    const maxAniso = Math.min(
      mobileGpu ? 4 : 16,
      this.renderer.capabilities.getMaxAnisotropy(),
    );
    this.textures = createProceduralTextures(maxAniso);

    this.buildSkyDome();
    this.buildBeachWorld();
    this.buildCoastalLandmarks();
    this.buildStBrevinLandmark();
    this.buildKartingWorld();
    this.buildWindStreaks();
    this.buildRainParticles();
    this.buildTireTracksAndSpray();
    this.buildSeagulls();
    this.buildPedagogicalWindRose(maxAniso);
    this.buildYachtWindCue();

    this.scene.add(this.beachGroup);
    this.scene.add(this.poolsGroup);
    this.scene.add(this.stBrevinGroup);
    this.scene.add(this.kartingGroup);
    this.scene.add(this.marksGroup);
    this.scene.add(this.stopZoneGroup);
    this.scene.add(this.hazardZoneGroup);
    this.scene.add(this.startGridGroup);
    this.scene.add(this.pedagogicalRoseGroup);
    this.scene.add(this.yachtWindCueGroup);

    this.currentTerrain = this.sim.terrainId;
    this.currentSandType = this.sim.sandType;
    this.currentAtmosphere = this.sim.wind.atmosphere;
    this.syncTerrain(this.currentTerrain);
    this.syncSandType(this.currentSandType);
    this.syncAtmosphere(this.currentAtmosphere);
    this.syncSpotLandscape(this.currentSpotId);

    this.currentYachtClass = this.sim.yachtId;
    this.currentChassis = this.sim.tuning.chassis;
    this.currentSailSize = this.sim.tuning.sailSizeId;
    this.currentHullColor = this.sim.tuning.hullColor;
    this.currentSailPrimary = this.sim.tuning.sailPrimaryColor;
    this.currentSailAccent = this.sim.tuning.sailAccentColor;
    this.currentSailNumber = this.sim.tuning.pilotSailNumber;

    const sailPreset = SAIL_SIZE_PRESETS[this.currentSailSize];
    this.yachtHandles = buildLandYachtMesh(
      YACHT_SPECS[this.currentYachtClass],
      this.currentChassis,
      this.sim.tuning.seatColor,
      this.currentSailPrimary,
      this.currentSailAccent,
      this.currentSailNumber,
      this.textures.tireTreadMap,
      this.textures.contactShadowMap,
      maxAniso,
      false,
      this.currentHullColor,
      sailPreset.mastHeightM,
      sailPreset.boomLengthM,
      this.textures.tireTreadNormalMap,
      this.textures.carbonWeaveMap,
      this.textures.carbonNormalMap,
    );
    this.scene.add(this.yachtHandles.root);

    this.ghostHandles = buildLandYachtMesh(
      YACHT_SPECS[this.currentYachtClass],
      this.currentChassis,
      this.sim.tuning.seatColor,
      this.currentSailPrimary,
      this.currentSailAccent,
      this.currentSailNumber,
      this.textures.tireTreadMap,
      this.textures.contactShadowMap,
      maxAniso,
      true,
      this.currentHullColor,
      sailPreset.mastHeightM,
      sailPreset.boomLengthM,
      this.textures.tireTreadNormalMap,
      this.textures.carbonWeaveMap,
      this.textures.carbonNormalMap,
    );
    this.ghostHandles.root.visible = false;
    this.scene.add(this.ghostHandles.root);

    if (!this.isSoftwareGl && !mobileGpu) {
      this.renderer.compile(this.scene, this.camera);
    }

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('contextmenu', this.handleContextMenu);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    dom.addEventListener('webglcontextlost', this.handleContextLost);
    dom.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.maxPixelRatio = this.isSoftwareGl ? 1 : mobileGpu ? 1.5 : 1.75;

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
    window.addEventListener('resize', this.handleViewportShift);
    window.addEventListener('orientationchange', this.handleViewportShift);
    window.screen?.orientation?.addEventListener?.('change', this.handleViewportShift);
    window.visualViewport?.addEventListener('resize', this.handleViewportShift);

    this.lastPerfMs = performance.now();
    this.tick();
  }

  private buildSkyDome(): void {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;

    // Deep Finistère Atlantic blue sky fading cleanly to crisp silver-blue horizon (matching Lestrevet photo)
    const skyGrad = ctx.createLinearGradient(0, 0, 0, 512);
    skyGrad.addColorStop(0.0, '#2a5692');
    skyGrad.addColorStop(0.22, '#4b7ab3');
    skyGrad.addColorStop(0.41, '#9bb6d2');
    skyGrad.addColorStop(0.485, '#cfdce8');
    skyGrad.addColorStop(0.52, '#d9e4ee');
    skyGrad.addColorStop(1.0, '#9a9486');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, 1024, 512);

    // Subtle wispy diagonal high-altitude cirrus streaks like the real Breton sky
    ctx.save();
    ctx.strokeStyle = 'rgba(248, 251, 255, 0.22)';
    for (let i = 0; i < 16; i++) {
      const sx = (i * 83) % 1024;
      const sy = 58 + (i % 5) * 26;
      ctx.lineWidth = 6 + (i % 4) * 5;
      ctx.beginPath();
      ctx.moveTo(sx - 90, sy - 26);
      ctx.quadraticCurveTo(sx + 20, sy + 4, sx + 140, sy + 28);
      ctx.stroke();
    }
    ctx.restore();

    // Warm sunlit coastal glow
    const sunX = 275;
    const sunY = 198;
    const sunGlow = ctx.createRadialGradient(sunX, sunY, 5, sunX, sunY, 175);
    sunGlow.addColorStop(0.0, 'rgba(255, 254, 246, 0.96)');
    sunGlow.addColorStop(0.12, 'rgba(255, 245, 220, 0.78)');
    sunGlow.addColorStop(0.36, 'rgba(255, 236, 200, 0.24)');
    sunGlow.addColorStop(1.0, 'rgba(255, 236, 200, 0.0)');
    ctx.fillStyle = sunGlow;
    ctx.fillRect(sunX - 180, sunY - 180, 360, 360);

    // Soft low coastal horizon cumulus layer
    for (let i = 0; i < 34; i++) {
      const cx = (i * 97 + Math.random() * 64) % 1024;
      const cy = 176 + Math.random() * 64;
      const rw = 65 + Math.random() * 135;
      const rh = 7 + Math.random() * 14;
      const cg = ctx.createRadialGradient(cx, cy, rh * 0.15, cx, cy, rw);
      cg.addColorStop(0, 'rgba(248, 251, 255, 0.48)');
      cg.addColorStop(0.55, 'rgba(232, 240, 248, 0.22)');
      cg.addColorStop(1, 'rgba(232, 240, 248, 0)');
      ctx.fillStyle = cg;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, rh / rw);
      ctx.beginPath();
      ctx.arc(0, 0, rw, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const skyTex = new THREE.CanvasTexture(canvas);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    this.defaultSkyTex = skyTex;
    const skyGeo = new THREE.SphereGeometry(1400, 48, 28);
    this.skyMat = new THREE.MeshBasicMaterial({
      map: skyTex,
      color: '#ffffff',
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    this.skyDome = new THREE.Mesh(skyGeo, this.skyMat);
    this.scene.add(this.skyDome);
  }

  private buildBeachWorld(): void {
    // Single seamless coastal beach + gentle dune terrain mesh (ZERO harsh plane seams!)
    // Spans x in [-112, +308] (width 420 centered at +98), z in [-1200, +1200] (length 2400)
    const terrainGeo = new THREE.PlaneGeometry(420, 2400, 84, 140);
    terrainGeo.rotateX(-Math.PI / 2);

    const pos = terrainGeo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const cWet = new THREE.Color('#8e785a');
    const cHard = new THREE.Color('#c2aa86');
    const cDry = new THREE.Color('#d6c09c');
    const cDune = new THREE.Color('#cbb38a');
    const cTmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const lz = pos.getZ(i);
      const wx = lx + 98; // world X in [-112, +308]

      // Gentle flat foreshore (-112..+112) rising organically into soft coastal dunes (> +112)
      let y = 0;
      if (wx < BEACH_BOUNDS.seaEdgeX) {
        y = (wx - BEACH_BOUNDS.seaEdgeX) * 0.04;
      } else if (wx > BEACH_BOUNDS.duneEdgeX) {
        const dt = THREE.MathUtils.clamp((wx - BEACH_BOUNDS.duneEdgeX) / 170, 0, 1);
        y =
          Math.pow(dt, 1.38) * 14.5 +
          Math.sin(lz * 0.011 + wx * 0.028) * 2.1 * dt +
          Math.cos(lz * 0.029) * 0.9 * dt;
      }
      pos.setY(i, y);

      // Seamless natural vertex-color coastal transition
      if (wx < BEACH_BOUNDS.seaEdgeX + 26) {
        const f = THREE.MathUtils.smoothstep(wx, BEACH_BOUNDS.seaEdgeX - 2, BEACH_BOUNDS.seaEdgeX + 26);
        cTmp.copy(cWet).lerp(cHard, f);
      } else if (wx < BEACH_BOUNDS.softSandStartX) {
        cTmp.copy(cHard);
      } else if (wx < BEACH_BOUNDS.duneEdgeX) {
        const f = THREE.MathUtils.smoothstep(wx, BEACH_BOUNDS.softSandStartX, BEACH_BOUNDS.duneEdgeX);
        cTmp.copy(cHard).lerp(cDry, f);
      } else {
        const f = THREE.MathUtils.smoothstep(wx, BEACH_BOUNDS.duneEdgeX, BEACH_BOUNDS.duneEdgeX + 75);
        cTmp.copy(cDry).lerp(cDune, f);
      }
      colors[i * 3] = cTmp.r;
      colors[i * 3 + 1] = cTmp.g;
      colors[i * 3 + 2] = cTmp.b;
    }

    terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    terrainGeo.computeVertexNormals();

    this.beachSandMat = new THREE.MeshPhysicalMaterial({
      map: this.textures.hardSandMap,
      normalMap: this.textures.hardSandNormalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      vertexColors: true,
      color: '#ffffff',
      roughness: 0.64,
      metalness: 0.03,
      clearcoat: 0.06,
      clearcoatRoughness: 0.28,
    });
    const beachTerrain = new THREE.Mesh(terrainGeo, this.beachSandMat);
    beachTerrain.position.set(98, 0, 0);
    beachTerrain.receiveShadow = true;
    this.beachGroup.add(beachTerrain);

    // Subtle mirror-sheen wet tide film along the water's edge with soft seamless alpha fade
    const wetAlphaCanvas = document.createElement('canvas');
    wetAlphaCanvas.width = 128;
    wetAlphaCanvas.height = 8;
    const waCtx = wetAlphaCanvas.getContext('2d')!;
    const waGrad = waCtx.createLinearGradient(0, 0, 128, 0);
    waGrad.addColorStop(0.0, '#ffffff');
    waGrad.addColorStop(0.42, '#c0c0c0');
    waGrad.addColorStop(0.78, '#404040');
    waGrad.addColorStop(1.0, '#000000');
    waCtx.fillStyle = waGrad;
    waCtx.fillRect(0, 0, 128, 8);
    const wetAlphaTex = new THREE.CanvasTexture(wetAlphaCanvas);

    const wetStripGeo = new THREE.PlaneGeometry(34, 2400);
    wetStripGeo.rotateX(-Math.PI / 2);
    const wetStripMat = new THREE.MeshPhysicalMaterial({
      color: '#867861',
      normalMap: this.textures.wetSandNormalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughness: 0.07,
      metalness: 0.14,
      clearcoat: 0.98,
      clearcoatRoughness: 0.05,
      alphaMap: wetAlphaTex,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.wetStripMesh = new THREE.Mesh(wetStripGeo, wetStripMat);
    this.wetStripMesh.position.set(BEACH_BOUNDS.seaEdgeX + 17, 0.012, 0);
    this.wetStripMesh.receiveShadow = true;
    this.beachGroup.add(this.wetStripMesh);

    // Realistic multi-blade fanning marram grass tussocks (oyats) along the coastal dunes
    const grassCount = 540;
    const grassGeo = buildMarramTussockGeometry();
    const grassMat = new THREE.MeshStandardMaterial({
      color: '#6e8458',
      roughness: 0.92,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
    for (let i = 0; i < grassCount; i++) {
      const gx = BEACH_BOUNDS.duneEdgeX + 8 + Math.random() * 98;
      const gz = (Math.random() - 0.5) * 1650;
      const dt = THREE.MathUtils.clamp((gx - BEACH_BOUNDS.duneEdgeX) / 170, 0, 1);
      const gy =
        Math.pow(dt, 1.38) * 14.5 +
        Math.sin(gz * 0.011 + gx * 0.028) * 2.1 * dt +
        Math.cos(gz * 0.029) * 0.9 * dt;
      _dummy.position.set(gx, gy - 0.06, gz);
      _dummy.rotation.set(
        (Math.random() - 0.5) * 0.22,
        Math.random() * Math.PI * 2,
        (Math.random() - 0.5) * 0.22,
      );
      const sc = 0.85 + Math.random() * 0.85;
      _dummy.scale.set(sc, sc * (0.85 + Math.random() * 0.45), sc);
      _dummy.updateMatrix();
      grassInst.setMatrixAt(i, _dummy.matrix);
      _color.setHSL(0.24 + (Math.random() - 0.5) * 0.05, 0.22 + Math.random() * 0.1, 0.36 + Math.random() * 0.12);
      grassInst.setColorAt(i, _color);
    }
    grassInst.instanceMatrix.needsUpdate = true;
    if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
    grassInst.computeBoundingSphere();
    this.beachGroup.add(grassInst);

    // Coastal Brittany granite outcrops nestled along the dune base (authentic Finistère touch)
    const rockGeo = new THREE.DodecahedronGeometry(1.0, 1);
    const rockPos = rockGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < rockPos.count; i++) {
      const rx = rockPos.getX(i);
      const ry = rockPos.getY(i);
      const rz = rockPos.getZ(i);
      const n = 0.82 + 0.28 * Math.sin(rx * 3.1 + ry * 2.7 + rz * 4.3);
      rockPos.setXYZ(i, rx * n * 1.25, ry * n * 0.68, rz * n * 1.15);
    }
    rockGeo.computeVertexNormals();
    const rockMat = new THREE.MeshStandardMaterial({
      color: '#6b6d6b',
      roughness: 0.92,
      metalness: 0.04,
      flatShading: true,
    });
    const rockCount = 46;
    const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    for (let i = 0; i < rockCount; i++) {
      const rx = BEACH_BOUNDS.duneEdgeX + 4 + Math.random() * 24;
      const rz = -780 + (i / rockCount) * 1560 + (Math.random() - 0.5) * 28;
      const dt = THREE.MathUtils.clamp((rx - BEACH_BOUNDS.duneEdgeX) / 170, 0, 1);
      const ry = Math.pow(dt, 1.38) * 14.5;
      const sc = 0.8 + Math.random() * 1.6;
      _dummy.position.set(rx, ry + sc * 0.18, rz);
      _dummy.rotation.set(Math.random() * 0.3, Math.random() * Math.PI * 2, Math.random() * 0.3);
      _dummy.scale.set(sc * (0.9 + Math.random() * 0.5), sc * 0.72, sc * (0.9 + Math.random() * 0.6));
      _dummy.updateMatrix();
      rockInst.setMatrixAt(i, _dummy.matrix);
      _color.setHSL(0.08 + Math.random() * 0.04, 0.06, 0.36 + Math.random() * 0.14);
      rockInst.setColorAt(i, _color);
    }
    rockInst.instanceMatrix.needsUpdate = true;
    if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
    rockInst.computeBoundingSphere();
    this.beachGroup.add(rockInst);

    // Custom GLSL Animated Atlantic Ocean Shader (swells + sun glitter + organic shoreline surf!)
    const seaGeo = new THREE.PlaneGeometry(680, 2400, 48, 96);
    seaGeo.rotateX(-Math.PI / 2);
    this.oceanMat = new THREE.ShaderMaterial({
      vertexShader: OCEAN_VERTEX_SHADER,
      fragmentShader: OCEAN_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uDeepColor: { value: new THREE.Color('#0c4f78') },
        uShallowColor: { value: new THREE.Color('#2894aa') },
        uFoamColor: { value: new THREE.Color('#f7fcff') },
        uSunDir: { value: new THREE.Vector3(-0.68, 0.52, -0.51).normalize() },
        uFogColor: { value: new THREE.Color('#dceaf4') },
        uFogDensity: { value: 0.00118 },
      },
    });
    const seaMesh = new THREE.Mesh(seaGeo, this.oceanMat);
    seaMesh.position.set(BEACH_BOUNDS.seaEdgeX - 340, 0.07, 0);
    this.beachGroup.add(seaMesh);
  }

  private buildCoastalLandmarks(): void {
    // Per-spot coastal mountains, headlands, piers, lighthouses & pines are dynamically built via syncSpotLandscape().
    // Live Windsock near the dune edge (instant real-world wind reference!)
    // 4 High-Visibility Red & White Windsocks ("manches à air") distributed along the beach so one is always in sight!
    const sockGeo = new THREE.CylinderGeometry(0.16, 0.44, 2.9, 12, 1, true);
    sockGeo.rotateX(Math.PI / 2);
    sockGeo.translate(0, 0, 1.45);
    const sockCanvas = document.createElement('canvas');
    sockCanvas.width = 64;
    sockCanvas.height = 128;
    const sCtx = sockCanvas.getContext('2d')!;
    ['#ef4444', '#ffffff', '#ef4444', '#ffffff', '#ef4444'].forEach((c, i) => {
      sCtx.fillStyle = c;
      sCtx.fillRect(0, (i * 128) / 5, 64, 128 / 5 + 1);
    });
    const sockTex = new THREE.CanvasTexture(sockCanvas);
    sockTex.colorSpace = THREE.SRGBColorSpace;
    const sockMat = new THREE.MeshStandardMaterial({
      map: sockTex,
      roughness: 0.52,
      side: THREE.DoubleSide,
    });
    const sockPoleMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      metalness: 0.72,
      roughness: 0.28,
    });

    const windSockSpecs = [
      { x: 64, z: 120, height: 8.6, phase: 0.0 },
      { x: 66, z: 18, height: 9.2, phase: 1.4 },
      { x: 64, z: -96, height: 8.8, phase: 2.7 },
      { x: -74, z: -26, height: 7.4, phase: 4.1 },
    ];
    this.windSocks = [];
    for (const ws of windSockSpecs) {
      const sockGroup = new THREE.Group();
      sockGroup.position.set(ws.x, 0, ws.z);
      const sockPole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.068, 0.095, ws.height, 10),
        sockPoleMat,
      );
      sockPole.position.y = ws.height * 0.5;
      sockGroup.add(sockPole);

      const pivot = new THREE.Group();
      pivot.position.y = ws.height - 0.25;
      sockGroup.add(pivot);

      const cone = new THREE.Mesh(sockGeo, sockMat);
      pivot.add(cone);
      this.scene.add(sockGroup);
      this.windSocks.push({ pivot, cone, phase: ws.phase });
    }

    // Clean weathered wooden dune fence posts (ganivelles)
    const woodMat = new THREE.MeshStandardMaterial({ color: '#9c8365', roughness: 0.92 });
    const postCount = 110;
    const postGeo = new THREE.CylinderGeometry(0.07, 0.08, 1.25, 6);
    postGeo.translate(0, 0.6, 0);
    const postInst = new THREE.InstancedMesh(postGeo, woodMat, postCount);
    for (let i = 0; i < postCount; i++) {
      const pz = -820 + i * 15;
      const px = BEACH_BOUNDS.duneEdgeX + 1.5 + Math.sin(i * 0.35) * 1.1;
      _dummy.position.set(px, 0.02, pz);
      _dummy.rotation.set(0, 0, (Math.random() - 0.5) * 0.08);
      _dummy.scale.set(1, 0.9 + Math.random() * 0.18, 1);
      _dummy.updateMatrix();
      postInst.setMatrixAt(i, _dummy.matrix);
    }
    postInst.instanceMatrix.needsUpdate = true;
    postInst.computeBoundingSphere();
    this.beachGroup.add(postInst);
  }

  private buildStBrevinLandmark(): void {
    const woodMat = new THREE.MeshStandardMaterial({ color: '#6b533b', roughness: 0.9 });
    for (let g = 0; g < 3; g++) {
      const gz = -240 + g * 240;
      for (let p = 0; p < 12; p++) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 1.8, 8), woodMat);
        post.position.set(-108 - p * 4.5, 0.85, gz);
        this.stBrevinGroup.add(post);
      }
    }
    const tower = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 0.65, 9, 10),
      new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.45 }),
    );
    tower.position.set(-138, 4.5, -40);
    this.stBrevinGroup.add(tower);
    this.stBrevinGroup.visible = false;
  }

  private buildKartingWorld(): void {
    const grassGeo = new THREE.PlaneGeometry(900, 900);
    grassGeo.rotateX(-Math.PI / 2);
    const grassMat = new THREE.MeshStandardMaterial({
      color: '#3c6731',
      roughness: 0.94,
      metalness: 0.01,
    });
    const grass = new THREE.Mesh(grassGeo, grassMat);
    grass.receiveShadow = true;
    this.kartingGroup.add(grass);

    // Asphalt Oval Ring with procedural grain texture!
    const shape = new THREE.Shape();
    shape.absellipse(0, 0, KARTING_TRACK.rxOuter, KARTING_TRACK.rzOuter, 0, Math.PI * 2, false, 0);
    const hole = new THREE.Path();
    hole.absellipse(0, 0, KARTING_TRACK.rxInner, KARTING_TRACK.rzInner, 0, Math.PI * 2, true, 0);
    shape.holes.push(hole);

    const asphaltGeo = new THREE.ShapeGeometry(shape, 64);
    asphaltGeo.rotateX(-Math.PI / 2);
    const asphaltMat = new THREE.MeshStandardMaterial({
      map: this.textures.asphaltMap,
      roughness: 0.74,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const asphalt = new THREE.Mesh(asphaltGeo, asphaltMat);
    asphalt.position.y = 0.02;
    asphalt.receiveShadow = true;
    this.kartingGroup.add(asphalt);

    const pitGeo = new THREE.PlaneGeometry(22, 184);
    pitGeo.rotateX(-Math.PI / 2);
    const pit = new THREE.Mesh(pitGeo, asphaltMat);
    pit.position.set(-47, 0.022, 0);
    pit.receiveShadow = true;
    this.kartingGroup.add(pit);

    // Red/White racing kerbs
    const kerbRed = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.55 });
    const kerbWhite = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.55 });
    const kerbGeo = new THREE.BoxGeometry(2.6, 0.1, 6.2);
    for (let i = 0; i < 48; i++) {
      const ang = (i / 48) * Math.PI * 2;
      const mat = i % 2 === 0 ? kerbRed : kerbWhite;

      const kxOut = Math.cos(ang) * (KARTING_TRACK.rxOuter + 1.2);
      const kzOut = Math.sin(ang) * (KARTING_TRACK.rzOuter + 1.2);
      const outMesh = new THREE.Mesh(kerbGeo, mat);
      outMesh.position.set(kxOut, 0.05, kzOut);
      outMesh.rotation.y = -ang;
      this.kartingGroup.add(outMesh);

      const kxIn = Math.cos(ang) * (KARTING_TRACK.rxInner - 1.2);
      const kzIn = Math.sin(ang) * (KARTING_TRACK.rzInner - 1.2);
      const inMesh = new THREE.Mesh(kerbGeo, mat);
      inMesh.position.set(kxIn, 0.05, kzIn);
      inMesh.rotation.y = -ang;
      this.kartingGroup.add(inMesh);
    }

    const towerMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.45 });
    const accentMat = new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.4 });
    const paddock = new THREE.Mesh(new THREE.BoxGeometry(10, 7.5, 22), towerMat);
    paddock.position.set(-76, 3.75, 20);
    paddock.castShadow = !this.isSoftwareGl;
    this.kartingGroup.add(paddock);

    const roofBanner = new THREE.Mesh(new THREE.BoxGeometry(10.6, 1.4, 22.6), accentMat);
    roofBanner.position.set(-76, 8.0, 20);
    this.kartingGroup.add(roofBanner);

    this.kartingGroup.visible = false;
  }

  private buildSeagulls(): void {
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.6 });
    const wingGeo = new THREE.BoxGeometry(0.95, 0.05, 0.28);
    wingGeo.translate(0.47, 0, 0);
    const bodyGeo = new THREE.CapsuleGeometry(0.1, 0.35, 4, 6);
    bodyGeo.rotateX(Math.PI / 2);

    for (let i = 0; i < 7; i++) {
      const group = new THREE.Group();
      group.add(new THREE.Mesh(bodyGeo, bodyMat));

      const rightWing = new THREE.Mesh(wingGeo, bodyMat);
      const leftWing = new THREE.Mesh(wingGeo, bodyMat);
      leftWing.scale.x = -1;
      group.add(rightWing, leftWing);

      this.beachGroup.add(group);
      this.gulls.push({
        group,
        leftWing,
        rightWing,
        angle: Math.random() * Math.PI * 2,
        radius: 38 + Math.random() * 55,
        height: 18 + Math.random() * 18,
        speed: 0.22 + Math.random() * 0.18,
        centerX: -70 + Math.random() * 60,
        centerZ: -160 + i * 55,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  private buildWindStreaks(): void {
    // Keep gustCorridorMesh unused/hidden so the natural beach sand stays photorealistic & clean
    const gustGeo = new THREE.PlaneGeometry(1, 1);
    this.gustCorridorMat = new THREE.ShaderMaterial({
      vertexShader: GUST_CORRIDOR_VERTEX_SHADER,
      fragmentShader: GUST_CORRIDOR_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uWindSpeedKts: { value: 14 },
        uWindFromRad: { value: THREE.MathUtils.degToRad(265) },
        uTurbulence: { value: 0.36 },
        uCamPos: { value: new THREE.Vector3() },
      },
    });
    this.gustCorridorMesh = new THREE.Mesh(gustGeo, this.gustCorridorMat);
    this.gustCorridorMesh.visible = false;

    // 1. Organic Flowing Streamlined 3D Wind Arrows (color-coded by wind force, matching side legend!)
    const count = this.windFlowCount;
    const arrowGeo = buildWindArrowGeometry();

    const arrowMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      vertexColors: true,
      transparent: true,
      opacity: 0.80,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
    });
    this.windArrowMesh = new THREE.InstancedMesh(arrowGeo, arrowMat, count);
    this.windArrowMesh.frustumCulled = false;

    this.windFlowArrows = [];
    for (let i = 0; i < count; i++) {
      const maxLife = 3.2 + Math.random() * 2.8;
      const heightNorm = Math.random();
      this.windFlowArrows.push({
        x: -104 + Math.random() * 214,
        y: 0.5 + heightNorm * 3.2,
        z: this.sim.z + (Math.random() - 0.5) * 250,
        age: Math.random() * maxLife,
        maxLife,
        heightNorm,
        sizeJitter: 0.84 + Math.random() * 0.36,
      });
      _dummy.position.set(0, -10, 0);
      _dummy.scale.set(0, 0, 0);
      _dummy.updateMatrix();
      this.windArrowMesh.setMatrixAt(i, _dummy.matrix);
      this.windArrowMesh.setColorAt(i, _color.set('#0284c7'));
    }

    this.windArrowMesh.instanceMatrix.needsUpdate = true;
    if (this.windArrowMesh.instanceColor) this.windArrowMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.windArrowMesh);

    // 2. Directional Comet-Arrow Wind Streaks sweeping across the beach alongside the 3D arrows!
    const lineCount = this.windLineCount;
    const lineGeo = buildWindLineGeometry();
    const lineMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      vertexColors: true,
      transparent: true,
      opacity: 0.64,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
    });
    this.windLineMesh = new THREE.InstancedMesh(lineGeo, lineMat, lineCount);
    this.windLineMesh.frustumCulled = false;

    this.windFlowLines = [];
    for (let i = 0; i < lineCount; i++) {
      const maxLife = 2.4 + Math.random() * 2.4;
      const heightNorm = Math.random();
      this.windFlowLines.push({
        x: -104 + Math.random() * 214,
        y: 0.42 + heightNorm * 3.5,
        z: this.sim.z + (Math.random() - 0.5) * 240,
        age: Math.random() * maxLife,
        maxLife,
        heightNorm,
        sizeJitter: 0.8 + Math.random() * 0.65,
      });
      _dummy.position.set(0, -10, 0);
      _dummy.scale.set(0, 0, 0);
      _dummy.updateMatrix();
      this.windLineMesh.setMatrixAt(i, _dummy.matrix);
      this.windLineMesh.setColorAt(i, _color.set('#38bdf8'));
    }

    this.windLineMesh.instanceMatrix.needsUpdate = true;
    if (this.windLineMesh.instanceColor) this.windLineMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.windLineMesh);
  }

  private buildRainParticles(): void {
    const count = 300;
    const rainGeo = new THREE.BoxGeometry(0.025, 1.35, 0.025);
    const rainMat = new THREE.MeshBasicMaterial({
      color: '#cfe8ff',
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    this.rainMesh = new THREE.InstancedMesh(rainGeo, rainMat, count);
    this.rainMesh.frustumCulled = false;
    this.rainMesh.visible = false;

    for (let i = 0; i < count; i++) {
      this.rainData.push({
        x: (Math.random() - 0.5) * 90,
        y: Math.random() * 28,
        z: (Math.random() - 0.5) * 90,
        speed: 22 + Math.random() * 10,
      });
    }
    this.scene.add(this.rainMesh);
  }

  private buildTireTracksAndSpray(): void {
    const trackCount = 320;
    const trackGeo = new THREE.PlaneGeometry(0.24, 1.15);
    trackGeo.rotateX(-Math.PI / 2);
    const trackMat = new THREE.MeshBasicMaterial({
      color: '#8a7352',
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.trackMesh = new THREE.InstancedMesh(trackGeo, trackMat, trackCount);
    this.trackMesh.frustumCulled = false;
    _dummy.scale.set(0, 0, 0);
    _dummy.updateMatrix();
    for (let i = 0; i < trackCount; i++) {
      this.trackMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.trackMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.trackMesh);

    const sprayCount = 110;
    const sprayGeo = new THREE.DodecahedronGeometry(0.14, 0);
    const sprayMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.85,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    this.sprayMesh = new THREE.InstancedMesh(sprayGeo, sprayMat, sprayCount);
    this.sprayMesh.frustumCulled = false;
    for (let i = 0; i < sprayCount; i++) {
      this.sprayParticles.push({
        x: 0,
        y: -10,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.5,
        isWater: false,
      });
      this.sprayMesh.setMatrixAt(i, _dummy.matrix);
      this.sprayMesh.setColorAt(i, _color.set('#e5d2b0'));
    }
    this.sprayMesh.instanceMatrix.needsUpdate = true;
    if (this.sprayMesh.instanceColor) this.sprayMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.sprayMesh);
  }

  public syncTerrain(terrainId: TerrainId): void {
    this.currentTerrain = terrainId;
    const isKarting = terrainId === 'karting';
    this.beachGroup.visible = !isKarting;
    this.poolsGroup.visible = !isKarting;
    this.stBrevinGroup.visible = terrainId === 'st_brevin';
    this.kartingGroup.visible = isKarting;

    while (this.poolsGroup.children.length > 0) {
      const child = this.poolsGroup.children[0] as THREE.Mesh;
      this.poolsGroup.remove(child);
      child.geometry.dispose();
    }

    if (!isKarting) {
      const poolMat = new THREE.MeshPhysicalMaterial({
        color: '#227496',
        roughness: 0.06,
        metalness: 0.28,
        clearcoat: 0.96,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const rimMat = new THREE.MeshStandardMaterial({
        color: '#9a8462',
        roughness: 0.35,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      for (const pool of WATER_POOLS_BY_TERRAIN[terrainId]) {
        // Damp wet-sand rim around each bâche
        const rimGeo = new THREE.CircleGeometry(1, 32);
        rimGeo.rotateX(-Math.PI / 2);
        const rim = new THREE.Mesh(rimGeo, rimMat);
        rim.position.set(pool.x, 0.022, pool.z);
        rim.scale.set(pool.rx * 1.18, 1, pool.rz * 1.12);
        this.poolsGroup.add(rim);

        const g = new THREE.CircleGeometry(1, 32);
        g.rotateX(-Math.PI / 2);
        const m = new THREE.Mesh(g, poolMat);
        m.position.set(pool.x, 0.036, pool.z);
        m.scale.set(pool.rx, 1, pool.rz);
        this.poolsGroup.add(m);
      }
    }

    _dummy.scale.set(0, 0, 0);
    _dummy.updateMatrix();
    for (let i = 0; i < this.trackMesh.count; i++) {
      this.trackMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.trackMesh.instanceMatrix.needsUpdate = true;
  }

  public syncSandType(sandType: SandType): void {
    this.currentSandType = sandType;
    if (sandType === 'mouille') {
      this.beachSandMat.map = this.textures.wetSandMap;
      this.beachSandMat.normalMap = this.textures.wetSandNormalMap;
      this.beachSandMat.normalScale.set(0.3, 0.3);
      this.beachSandMat.color.set('#d7dce0');
      this.beachSandMat.roughness = 0.14;
      this.beachSandMat.metalness = 0.16;
      this.beachSandMat.clearcoat = 0.94;
      this.beachSandMat.clearcoatRoughness = 0.1;
      this.wetStripMesh.visible = true;
    } else if (sandType === 'ridins') {
      this.beachSandMat.map = this.textures.ridinsSandMap;
      this.beachSandMat.normalMap = this.textures.ridinsSandNormalMap;
      this.beachSandMat.normalScale.set(1.15, 1.15);
      this.beachSandMat.color.set('#ffffff');
      this.beachSandMat.roughness = 0.78;
      this.beachSandMat.metalness = 0.03;
      this.beachSandMat.clearcoat = 0.04;
      this.wetStripMesh.visible = true;
    } else if (sandType === 'mou') {
      this.beachSandMat.map = this.textures.softSandMap;
      this.beachSandMat.normalMap = this.textures.softSandNormalMap;
      this.beachSandMat.normalScale.set(0.85, 0.85);
      this.beachSandMat.color.set('#fff9ec');
      this.beachSandMat.roughness = 0.96;
      this.beachSandMat.metalness = 0.0;
      this.beachSandMat.clearcoat = 0.0;
      this.wetStripMesh.visible = false;
    } else {
      this.beachSandMat.map = this.textures.hardSandMap;
      this.beachSandMat.normalMap = this.textures.hardSandNormalMap;
      this.beachSandMat.normalScale.set(0.55, 0.55);
      this.beachSandMat.color.set('#ffffff');
      this.beachSandMat.roughness = 0.62;
      this.beachSandMat.metalness = 0.04;
      this.beachSandMat.clearcoat = 0.08;
      this.wetStripMesh.visible = true;
    }
    this.beachSandMat.needsUpdate = true;

    // Refresh foreshore puddles according to sand wetness
    while (this.poolsGroup.children.length > 0) {
      const child = this.poolsGroup.children[0] as THREE.Mesh;
      this.poolsGroup.remove(child);
      child.geometry.dispose();
    }
    const pools =
      sandType === 'mouille'
        ? WATER_POOLS_BY_TERRAIN.beach_baches
        : sandType === 'lisse'
          ? WATER_POOLS_BY_TERRAIN.beach_smooth
          : [];
    if (pools.length > 0 && this.currentTerrain !== 'karting') {
      const poolMat = new THREE.MeshPhysicalMaterial({
        color: '#227496',
        roughness: 0.06,
        metalness: 0.28,
        clearcoat: 0.96,
        transparent: true,
        opacity: sandType === 'mouille' ? 0.76 : 0.62,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const rimMat = new THREE.MeshStandardMaterial({
        color: '#9a8462',
        roughness: 0.35,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      for (const pool of pools) {
        const rimGeo = new THREE.CircleGeometry(1, 32);
        rimGeo.rotateX(-Math.PI / 2);
        const rim = new THREE.Mesh(rimGeo, rimMat);
        rim.position.set(pool.x, 0.022, pool.z);
        rim.scale.set(pool.rx * 1.18, 1, pool.rz * 1.12);
        this.poolsGroup.add(rim);

        const g = new THREE.CircleGeometry(1, 32);
        g.rotateX(-Math.PI / 2);
        const m = new THREE.Mesh(g, poolMat);
        m.position.set(pool.x, 0.036, pool.z);
        m.scale.set(pool.rx, 1, pool.rz);
        this.poolsGroup.add(m);
      }
    }
  }

  public syncAtmosphere(atmo: AtmosphereKind): void {
    this.currentAtmosphere = atmo;
    const hasCustomPano = this.customSkyTex !== null;
    if (atmo === 'squall_rain') {
      this.targetBgColor.set('#64748b');
      this.targetFogDensity = 0.0034;
      this.targetSunIntensity = 1.1;
      this.skyMat.color.set(hasCustomPano ? '#c4ced9' : '#7a8b9e');
      this.oceanMat.uniforms.uDeepColor.value.set('#1e3a4c');
      this.oceanMat.uniforms.uShallowColor.value.set('#385f70');
      this.rainMesh.visible = true;
    } else if (atmo === 'hazy') {
      this.targetBgColor.set('#c4d8e8');
      this.targetFogDensity = 0.0021;
      this.targetSunIntensity = 1.75;
      this.skyMat.color.set(hasCustomPano ? '#ffffff' : '#eef4f9');
      this.oceanMat.uniforms.uDeepColor.value.set('#125478');
      this.oceanMat.uniforms.uShallowColor.value.set('#2b879e');
      this.rainMesh.visible = false;
    } else {
      this.targetBgColor.set('#dceaf4');
      this.targetFogDensity = 0.00118;
      this.targetSunIntensity = 2.18;
      this.skyMat.color.set('#ffffff');
      this.oceanMat.uniforms.uDeepColor.value.set('#0c4f78');
      this.oceanMat.uniforms.uShallowColor.value.set('#2894aa');
      this.rainMesh.visible = false;
    }
  }

  public syncWeather(weatherId: WeatherScenarioId): void {
    this.syncAtmosphere(WEATHER_SCENARIOS[weatherId].config.atmosphere);
  }

  public syncSpotLandscape(spotId: SpotId): void {
    if (this.spotLandscapeHandle) {
      this.beachGroup.remove(this.spotLandscapeHandle.group);
      this.spotLandscapeHandle.dispose();
      this.spotLandscapeHandle = null;
    }
    this.currentSpotId = spotId;
    const handle = buildSpotLandscape(spotId);
    handle.group.visible = !this.hide3dReliefs;
    this.spotLandscapeHandle = handle;
    this.beachGroup.add(handle.group);
  }

  public updateCustomPanoramaTransform(opts: {
    rotationDeg: number;
    horizonOffsetDeg: number;
    hide3dReliefs: boolean;
  }): void {
    this.skyDome.rotation.y = THREE.MathUtils.degToRad(opts.rotationDeg);
    this.panoramaYOffset = Math.sin(THREE.MathUtils.degToRad(opts.horizonOffsetDeg)) * 1400;
    this.hide3dReliefs = this.customSkyTex !== null && opts.hide3dReliefs;
    if (this.spotLandscapeHandle) {
      this.spotLandscapeHandle.group.visible = !this.hide3dReliefs;
    }
  }

  public setCustomPanorama(
    dataUrl: string | null,
    opts?: {
      rotationDeg?: number;
      horizonOffsetDeg?: number;
      hide3dReliefs?: boolean;
    },
  ): void {
    const token = ++this.panoramaLoadToken;

    if (!dataUrl) {
      if (this.customSkyTex) {
        this.customSkyTex.dispose();
        this.customSkyTex = null;
      }
      this.skyMat.map = this.defaultSkyTex;
      this.skyMat.needsUpdate = true;
      this.skyDome.rotation.y = 0;
      this.panoramaYOffset = 0;
      this.hide3dReliefs = false;
      if (this.spotLandscapeHandle) {
        this.spotLandscapeHandle.group.visible = true;
      }
      this.syncAtmosphere(this.currentAtmosphere);
      return;
    }

    const img = new Image();
    img.onload = () => {
      if (this.disposed || token !== this.panoramaLoadToken) return;

      // Project onto a clean 2048x1024 equirectangular canvas so both true 2:1 360° photos
      // and wider smartphone panoramas wrap smoothly around the horizon with zero pole artifacts.
      const outW = 2048;
      const outH = 1024;
      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d')!;

      // Coastal sky & lower earth base fill (visible above/below wide smartphone panos)
      const bgGrad = ctx.createLinearGradient(0, 0, 0, outH);
      bgGrad.addColorStop(0.0, '#2a6cb0');
      bgGrad.addColorStop(0.24, '#6aa9db');
      bgGrad.addColorStop(0.46, '#cfe3f3');
      bgGrad.addColorStop(0.54, '#c7bda8');
      bgGrad.addColorStop(1.0, '#7c8d94');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, outW, outH);

      const srcW = img.naturalWidth || img.width;
      const srcH = img.naturalHeight || img.height;
      const aspect = srcW / Math.max(1, srcH);

      if (aspect >= 1.75 && aspect <= 2.25) {
        // Full 360° equirectangular sphere (Insta360 / Photo Sphere / Street View)
        ctx.drawImage(img, 0, 0, outW, outH);
      } else {
        // Smartphone horizontal panorama or wide coastal photo: place centered on the horizon band
        // and softly feather top & bottom edges into sky/ground tones
        const bandH = Math.round(
          THREE.MathUtils.clamp(outW / Math.max(1.2, aspect), outH * 0.24, outH * 0.78),
        );
        const topY = Math.round((outH - bandH) * 0.5);

        // Sample average top & bottom sky/ground colors from the uploaded photo for natural blending
        const sampleCanvas = document.createElement('canvas');
        sampleCanvas.width = 16;
        sampleCanvas.height = 16;
        const sCtx = sampleCanvas.getContext('2d');
        if (sCtx) {
          sCtx.drawImage(img, 0, 0, 16, 16);
          const topData = sCtx.getImageData(0, 1, 16, 1).data;
          const botData = sCtx.getImageData(0, 14, 16, 1).data;
          let tr = 0, tg = 0, tb = 0, br = 0, bg = 0, bb = 0;
          for (let i = 0; i < 16; i++) {
            tr += topData[i * 4];
            tg += topData[i * 4 + 1];
            tb += topData[i * 4 + 2];
            br += botData[i * 4];
            bg += botData[i * 4 + 1];
            bb += botData[i * 4 + 2];
          }
          const topRgb = `rgb(${Math.round(tr / 16)}, ${Math.round(tg / 16)}, ${Math.round(tb / 16)})`;
          const botRgb = `rgb(${Math.round(br / 16)}, ${Math.round(bg / 16)}, ${Math.round(bb / 16)})`;

          const topFill = ctx.createLinearGradient(0, 0, 0, topY + 20);
          topFill.addColorStop(0, '#225e9e');
          topFill.addColorStop(1, topRgb);
          ctx.fillStyle = topFill;
          ctx.fillRect(0, 0, outW, topY + 20);

          const botFill = ctx.createLinearGradient(0, topY + bandH - 20, 0, outH);
          botFill.addColorStop(0, botRgb);
          botFill.addColorStop(1, '#7a8a90');
          ctx.fillStyle = botFill;
          ctx.fillRect(0, topY + bandH - 20, outW, outH - (topY + bandH - 20));

          ctx.drawImage(img, 0, topY, outW, bandH);

          // Soft vertical edge feather so the sky transition is invisible
          const featherH = Math.min(64, Math.round(bandH * 0.16));
          const topFeather = ctx.createLinearGradient(0, topY, 0, topY + featherH);
          topFeather.addColorStop(0, topRgb);
          topFeather.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = topFeather;
          ctx.fillRect(0, topY, outW, featherH);

          const botFeather = ctx.createLinearGradient(0, topY + bandH - featherH, 0, topY + bandH);
          botFeather.addColorStop(0, 'rgba(255,255,255,0)');
          botFeather.addColorStop(1, botRgb);
          ctx.fillStyle = botFeather;
          ctx.fillRect(0, topY + bandH - featherH, outW, featherH);
        } else {
          ctx.drawImage(img, 0, topY, outW, bandH);
        }
      }

      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.needsUpdate = true;

      if (this.customSkyTex) {
        this.customSkyTex.dispose();
      }
      this.customSkyTex = tex;
      this.skyMat.map = tex;
      this.skyMat.needsUpdate = true;

      this.updateCustomPanoramaTransform({
        rotationDeg: opts?.rotationDeg ?? 0,
        horizonOffsetDeg: opts?.horizonOffsetDeg ?? 0,
        hide3dReliefs: opts?.hide3dReliefs ?? true,
      });
      this.syncAtmosphere(this.currentAtmosphere);
    };
    img.src = dataUrl;
  }

  public adjustCameraZoom(deltaY: number): boolean {
    if (this.cameraMode === 'atelier') {
      this.orbitDist = THREE.MathUtils.clamp(this.orbitDist + deltaY * 0.007, 3.0, 15.0);
      return true;
    }
    if (this.cameraMode === 'satellite') {
      this.satDist = THREE.MathUtils.clamp(this.satDist + deltaY * 0.18, 70, 520);
      return true;
    }
    if (this.cameraMode === 'dessus') {
      this.topHeightM = THREE.MathUtils.clamp(this.topHeightM + deltaY * 0.08, 18, 175);
      return true;
    }
    return false;
  }

  public syncCourseMarks(marks: CourseMark[], activeIndex: number): void {
    // Keep physics buoy/post contact obstacles 100% synced with the visible course marks!
    this.sim.setObstacleMarks(marks);
    this.markTiltPivots = [];
    this.markFlagPivots = [];

    // Dispose previous mark geometries and materials to avoid GPU memory leaks on course switches
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    this.marksGroup.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh || (obj as THREE.Line).isLine) {
        const renderObj = obj as THREE.Mesh | THREE.Line;
        if (renderObj.geometry && !disposedGeos.has(renderObj.geometry)) {
          renderObj.geometry.dispose();
          disposedGeos.add(renderObj.geometry);
        }
        const mat = renderObj.material;
        if (Array.isArray(mat)) {
          mat.forEach((m) => {
            if (m && !disposedMats.has(m)) {
              m.dispose();
              disposedMats.add(m);
            }
          });
        } else if (mat && !disposedMats.has(mat)) {
          mat.dispose();
          disposedMats.add(mat);
        }
      }
    });

    while (this.marksGroup.children.length > 0) {
      this.marksGroup.remove(this.marksGroup.children[0]);
    }

    const poleGeo = new THREE.CylinderGeometry(0.038, 0.054, 3.8, 10);
    const ballastGeo = new THREE.CylinderGeometry(0.56, 0.66, 0.16, 16);
    const coneGeo = new THREE.CylinderGeometry(0.18, 0.48, 0.88, 16);
    const stripeGeo = new THREE.CylinderGeometry(0.28, 0.34, 0.17, 16);
    const flagGeo = new THREE.PlaneGeometry(1.5, 0.72);
    flagGeo.translate(0.75, 0, 0);

    // Shared geometries/materials for ISRR-2019 Orange Zones (Art. 3.7 & 2.8)
    const ozPoleGeo = new THREE.CylinderGeometry(0.03, 0.042, 3.1, 8);
    const ozOuterPoleGeo = new THREE.CylinderGeometry(0.026, 0.036, 2.4, 8);
    const ozFlagGeo = new THREE.PlaneGeometry(1.25, 0.58);
    ozFlagGeo.translate(0.625, 0, 0);
    const ozConeGeo = new THREE.CylinderGeometry(0.12, 0.32, 0.62, 12);

    const ballastMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.78,
      metalness: 0.08,
    });
    const whiteMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.3,
      metalness: 0.28,
    });
    const ozOrangeMat = new THREE.MeshStandardMaterial({
      color: '#f97316',
      roughness: 0.38,
      side: THREE.DoubleSide,
    });
    const ozBlueMat = new THREE.MeshStandardMaterial({
      color: '#2563eb',
      roughness: 0.4,
      side: THREE.DoubleSide,
    });

    marks.forEach((mark, idx) => {
      const isTarget = idx === activeIndex;
      const g = new THREE.Group();
      g.position.set(mark.x, 0, mark.z);

      if (mark.kind === 'start') {
        const gateMat = new THREE.MeshStandardMaterial({
          color: isTarget ? '#10b981' : '#f8fafc',
          roughness: 0.35,
          metalness: 0.2,
        });
        const flagMat = new THREE.MeshStandardMaterial({
          color: isTarget ? '#10b981' : '#0284c7',
          roughness: 0.45,
          side: THREE.DoubleSide,
        });

        for (const side of [-1, 1]) {
          const postPivot = new THREE.Group();
          postPivot.position.set(side * 12, 0, 0);
          g.add(postPivot);
          this.markTiltPivots.push({
            key: side < 0 ? `${mark.id}_L` : `${mark.id}_R`,
            pivot: postPivot,
          });

          const ballast = new THREE.Mesh(ballastGeo, ballastMat);
          ballast.position.y = 0.08;
          postPivot.add(ballast);

          const post = new THREE.Mesh(poleGeo, gateMat);
          post.position.y = 1.9;
          post.castShadow = !this.isSoftwareGl;
          postPivot.add(post);

          const flag = new THREE.Mesh(flagGeo, flagMat);
          flag.position.set(0, 3.4, 0);
          postPivot.add(flag);
          this.markFlagPivots.push({ mesh: flag, phase: idx * 1.3 + (side < 0 ? 0.2 : 1.1) });
        }

        const lineGeo = new THREE.PlaneGeometry(24, 0.55);
        lineGeo.rotateX(-Math.PI / 2);
        const lineMat = new THREE.MeshBasicMaterial({
          color: isTarget ? '#10b981' : '#f8fafc',
          transparent: true,
          opacity: 0.68,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        });
        const lineMesh = new THREE.Mesh(lineGeo, lineMat);
        lineMesh.position.y = 0.04;
        g.add(lineMesh);
      } else {
        const accentColor =
          mark.kind === 'plot'
            ? '#f97316'
            : mark.orangeZone
              ? isTarget
                ? '#10b981'
                : '#f97316'
              : isTarget
                ? '#10b981'
                : '#f59e0b';
        const accentMat = new THREE.MeshStandardMaterial({
          color: accentColor,
          roughness: 0.42,
        });

        // Weighted PVC beach pylon + flexible fiberglass whip pole inside tiltPivot for live impact rebound!
        const tiltPivot = new THREE.Group();
        g.add(tiltPivot);
        this.markTiltPivots.push({ key: mark.id, pivot: tiltPivot });

        const ballast = new THREE.Mesh(ballastGeo, ballastMat);
        ballast.position.y = 0.08;
        ballast.castShadow = !this.isSoftwareGl;
        tiltPivot.add(ballast);

        const cone = new THREE.Mesh(coneGeo, accentMat);
        cone.position.y = 0.56;
        cone.castShadow = !this.isSoftwareGl;
        tiltPivot.add(cone);

        const stripe = new THREE.Mesh(stripeGeo, whiteMat);
        stripe.position.y = 0.66;
        tiltPivot.add(stripe);

        const pole = new THREE.Mesh(poleGeo, whiteMat);
        pole.position.y = 2.05;
        pole.castShadow = !this.isSoftwareGl;
        tiltPivot.add(pole);

        const flag = new THREE.Mesh(
          flagGeo,
          new THREE.MeshStandardMaterial({
            color: accentColor,
            roughness: 0.4,
            side: THREE.DoubleSide,
          }),
        );
        flag.position.set(0, 3.55, 0);
        tiltPivot.add(flag);
        this.markFlagPivots.push({ mesh: flag, phase: idx * 1.7 + 0.4 });

        // ISRR-2019 Art. 3.5: turning marks feature a second visible indicator pennant flying in the wind
        if (mark.orangeZone) {
          const secondFlag = new THREE.Mesh(ozFlagGeo, ozOrangeMat);
          secondFlag.position.set(0, 2.55, 0);
          tiltPivot.add(secondFlag);
          this.markFlagPivots.push({ mesh: secondFlag, phase: idx * 1.7 + 1.8 });
        }

        if (isTarget) {
          // Compact, realistic 5 m apex ring (replaces oversized misleading 24 m ring!)
          const ringGeo = new THREE.RingGeometry(4.65, 5.05, 40);
          ringGeo.rotateX(-Math.PI / 2);
          const ringMat = new THREE.MeshBasicMaterial({
            color: '#10b981',
            transparent: true,
            opacity: 0.52,
            side: THREE.DoubleSide,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -2,
            polygonOffsetUnits: -2,
          });
          const ring = new THREE.Mesh(ringGeo, ringMat);
          ring.position.y = 0.04;
          g.add(ring);

          // Subtle curved rounding arc on the far/apex side of the buoy showing clean outside-in carving
          const prevIdx = (idx - 1 + marks.length) % marks.length;
          const prevMark = marks[prevIdx];
          let legYaw = 0;
          if (prevMark && prevMark.id !== mark.id) {
            legYaw = Math.atan2(mark.x - prevMark.x, -(mark.z - prevMark.z));
          }
          const arcGeo = new THREE.RingGeometry(6.6, 7.25, 28, 1, -Math.PI * 0.12, Math.PI * 1.24);
          arcGeo.rotateX(-Math.PI / 2);
          const arcMat = new THREE.MeshBasicMaterial({
            color: '#34d399',
            transparent: true,
            opacity: 0.42,
            side: THREE.DoubleSide,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -2,
            polygonOffsetUnits: -2,
          });
          const arc = new THREE.Mesh(arcGeo, arcMat);
          arc.position.y = 0.045;
          arc.rotation.y = -legYaw;
          g.add(arc);
        }

        // ISRR-2019 Art. 3.7: 3D Orange Zone (Right Trapezoid + IM/OM flags + Impassable Line [IM, TM])
        const oz = computeOrangeZoneGeometry(marks, idx);
        if (oz) {
          const ozGroup = new THREE.Group();

          // 1. Semi-transparent orange right-trapezoid sand fill [IM, OM, outerOm, outerIm]
          const verts = new Float32Array([
            oz.im.x, 0.032, oz.im.z,
            oz.om.x, 0.032, oz.om.z,
            oz.outerOm.x, 0.032, oz.outerOm.z,
            oz.im.x, 0.032, oz.im.z,
            oz.outerOm.x, 0.032, oz.outerOm.z,
            oz.outerIm.x, 0.032, oz.outerIm.z,
          ]);
          const trapGeo = new THREE.BufferGeometry();
          trapGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
          trapGeo.computeVertexNormals();
          const trapMat = new THREE.MeshBasicMaterial({
            color: '#f97316',
            transparent: true,
            opacity: isTarget ? 0.2 : 0.13,
            side: THREE.DoubleSide,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -2,
            polygonOffsetUnits: -2,
          });
          ozGroup.add(new THREE.Mesh(trapGeo, trapMat));

          // 2. Crisp perimeter ribbon around trapezoid edges
          const perimPts = [
            new THREE.Vector3(oz.im.x, 0.046, oz.im.z),
            new THREE.Vector3(oz.om.x, 0.046, oz.om.z),
            new THREE.Vector3(oz.outerOm.x, 0.046, oz.outerOm.z),
            new THREE.Vector3(oz.outerIm.x, 0.046, oz.outerIm.z),
          ];
          const perimGeo = new THREE.BufferGeometry().setFromPoints(perimPts);
          const perimMat = new THREE.LineBasicMaterial({
            color: '#fb923c',
            transparent: true,
            opacity: isTarget ? 0.92 : 0.68,
          });
          ozGroup.add(new THREE.LineLoop(perimGeo, perimMat));

          // 3. Impassable Line [IM, TM] — alternating orange & blue ground segments + 5 cones!
          const segCount = 6;
          const lineLen = Math.hypot(oz.tm.x - oz.im.x, oz.tm.z - oz.im.z);
          const lineYaw = Math.atan2(oz.tm.x - oz.im.x, oz.tm.z - oz.im.z);
          const dashLen = (lineLen / segCount) * 0.88;
          const dashGeo = new THREE.PlaneGeometry(0.62, dashLen);
          dashGeo.rotateX(-Math.PI / 2);

          const dashOrangeMat = new THREE.MeshBasicMaterial({
            color: '#f97316',
            transparent: true,
            opacity: 0.9,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -3,
            polygonOffsetUnits: -3,
          });
          const dashBlueMat = new THREE.MeshBasicMaterial({
            color: '#2563eb',
            transparent: true,
            opacity: 0.9,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -3,
            polygonOffsetUnits: -3,
          });

          for (let s = 0; s < segCount; s++) {
            const tMid = (s + 0.5) / segCount;
            const sx = oz.im.x + (oz.tm.x - oz.im.x) * tMid;
            const sz = oz.im.z + (oz.tm.z - oz.im.z) * tMid;
            const dash = new THREE.Mesh(dashGeo, s % 2 === 0 ? dashOrangeMat : dashBlueMat);
            dash.position.set(sx, 0.052, sz);
            dash.rotation.y = lineYaw;
            ozGroup.add(dash);
          }

          // 5 alternating orange/blue cones along [IM, TM]
          const coneSteps = 5;
          for (let c = 1; c <= coneSteps; c++) {
            const t = c / (coneSteps + 1);
            const cx = oz.im.x + (oz.tm.x - oz.im.x) * t;
            const cz = oz.im.z + (oz.tm.z - oz.im.z) * t;
            const ozCone = new THREE.Mesh(ozConeGeo, c % 2 === 1 ? ozOrangeMat : ozBlueMat);
            ozCone.position.set(cx, 0.31, cz);
            ozCone.castShadow = !this.isSoftwareGl;
            ozGroup.add(ozCone);
          }

          // 4. IM, OM, and outer trapezoid corner orange flags
          const flagPosts: Array<{ x: number; z: number; major: boolean }> = [
            { x: oz.im.x, z: oz.im.z, major: true },
            { x: oz.om.x, z: oz.om.z, major: true },
            { x: oz.outerOm.x, z: oz.outerOm.z, major: false },
            { x: oz.outerIm.x, z: oz.outerIm.z, major: false },
          ];
          for (const fp of flagPosts) {
            const postG = new THREE.Group();
            postG.position.set(fp.x, 0, fp.z);

            const baseCone = new THREE.Mesh(ozConeGeo, ozOrangeMat);
            baseCone.position.y = 0.31;
            postG.add(baseCone);

            const postMesh = new THREE.Mesh(fp.major ? ozPoleGeo : ozOuterPoleGeo, whiteMat);
            postMesh.position.y = fp.major ? 1.55 : 1.2;
            postMesh.castShadow = !this.isSoftwareGl;
            postG.add(postMesh);

            const pennant = new THREE.Mesh(ozFlagGeo, ozOrangeMat);
            pennant.position.set(0, fp.major ? 2.85 : 2.15, 0);
            postG.add(pennant);
            this.markFlagPivots.push({ mesh: pennant, phase: fp.x * 0.11 + fp.z * 0.07 });

            ozGroup.add(postG);
          }

          this.marksGroup.add(ozGroup);
        }
      }

      this.marksGroup.add(g);
    });
  }

  private buildPedagogicalWindRose(maxAniso: number): void {
    const size = 1024;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const cx = size / 2;
      const cy = size / 2;
      const rOuter = 456;
      const rInner = 278;

      ctx.clearRect(0, 0, size, size);

      // Helper: draw sector relative to TOP (-Math.PI / 2 = into true wind = 0°)
      const drawSector = (
        startDeg: number,
        endDeg: number,
        fill: string,
        stroke: string,
      ) => {
        const a0 = -Math.PI / 2 + (startDeg * Math.PI) / 180;
        const a1 = -Math.PI / 2 + (endDeg * Math.PI) / 180;
        ctx.beginPath();
        ctx.arc(cx, cy, rOuter, a0, a1);
        ctx.arc(cx, cy, rInner, a1, a0, true);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 3;
        ctx.stroke();
      };

      // Dead zone (Bout au vent ±38°): coral-red stop zone
      drawSector(-38, 38, 'rgba(225, 29, 72, 0.24)', 'rgba(225, 29, 72, 0.72)');
      // Close-hauled (Près 38°..74° both sides): azure blue
      drawSector(38, 74, 'rgba(2, 132, 199, 0.16)', 'rgba(56, 189, 248, 0.55)');
      drawSector(-74, -38, 'rgba(2, 132, 199, 0.16)', 'rgba(56, 189, 248, 0.55)');
      // Beam reach (Travers 74°..108° both sides): emerald ideal school zone
      drawSector(74, 108, 'rgba(5, 150, 105, 0.24)', 'rgba(52, 211, 153, 0.78)');
      drawSector(-108, -74, 'rgba(5, 150, 105, 0.24)', 'rgba(52, 211, 153, 0.78)');
      // Broad reach (Largue 108°..152° both sides): warm amber
      drawSector(108, 152, 'rgba(217, 119, 6, 0.16)', 'rgba(251, 191, 36, 0.55)');
      drawSector(-152, -108, 'rgba(217, 119, 6, 0.16)', 'rgba(251, 191, 36, 0.55)');
      // Running (Vent arrière 152°..208°): subtle slate
      drawSector(152, 208, 'rgba(100, 116, 139, 0.15)', 'rgba(148, 163, 184, 0.45)');

      // Crisp hairline reference rings
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, rOuter, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, rInner, 0, Math.PI * 2);
      ctx.stroke();

      // True wind origin arrow at top (-Z = into true wind)
      ctx.save();
      ctx.translate(cx, cy - rOuter - 26);
      ctx.fillStyle = '#0ea5e9';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, 32);
      ctx.lineTo(-22, -10);
      ctx.lineTo(0, 0);
      ctx.lineTo(22, -10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Clean radial typography along the ring
      const drawArcLabel = (deg: number, text: string, color: string) => {
        const rad = -Math.PI / 2 + (deg * Math.PI) / 180;
        const rText = (rOuter + rInner) * 0.5;
        ctx.save();
        ctx.translate(cx + Math.cos(rad) * rText, cy + Math.sin(rad) * rText);
        let rot = rad + Math.PI / 2;
        if (deg > 105 || deg < -105) rot += Math.PI;
        ctx.rotate(rot);
        ctx.font = '700 28px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(12, 23, 38, 0.78)';
        ctx.fillText(text, 0, 2);
        ctx.fillStyle = color;
        ctx.fillText(text, 0, 0);
        ctx.restore();
      };

      drawArcLabel(0, 'ZONE ARRÊT', '#ffe4e6');
      drawArcLabel(56, 'PRÈS', '#e0f2fe');
      drawArcLabel(-56, 'PRÈS', '#e0f2fe');
      drawArcLabel(91, 'TRAVERS', '#d1fae5');
      drawArcLabel(-91, 'TRAVERS', '#d1fae5');
      drawArcLabel(130, 'LARGUE', '#fef3c7');
      drawArcLabel(-130, 'LARGUE', '#fef3c7');
      drawArcLabel(180, 'EMPANNAGE', '#f1f5f9');
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    tex.needsUpdate = true;
    this.pedagogicalRoseTex = tex;

    const discGeo = new THREE.PlaneGeometry(15.5, 15.5);
    discGeo.rotateX(-Math.PI / 2);
    const discMat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.pedagogicalRoseDisc = new THREE.Mesh(discGeo, discMat);
    this.pedagogicalRoseDisc.position.y = 0.045;
    this.pedagogicalRoseDisc.renderOrder = 3;
    this.pedagogicalRoseGroup.add(this.pedagogicalRoseDisc);

    // Subtle yacht heading ray on the ground so students read their angle on the rose
    const needleGeo = new THREE.PlaneGeometry(0.18, 6.9);
    needleGeo.translate(0, 3.45, 0);
    needleGeo.rotateX(-Math.PI / 2);
    const needleMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    this.headingNeedle = new THREE.Mesh(needleGeo, needleMat);
    this.headingNeedle.position.y = 0.06;
    this.headingNeedle.renderOrder = 4;
    this.pedagogicalRoseGroup.add(this.headingNeedle);

    // Golden Apparent Wind chevron orbiting the outer ring so students see apparent wind shift forward with speed!
    this.apparentWindChevron = new THREE.Group();
    const chevMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.45,
      roughness: 0.25,
      metalness: 0.2,
    });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.05, 4), chevMat);
    cone.rotation.x = Math.PI / 2;
    cone.position.set(0, 0.22, -7.25);
    this.apparentWindChevron.add(cone);
    this.pedagogicalRoseGroup.add(this.apparentWindChevron);

    this.pedagogicalRoseGroup.visible = false;
  }

  private updatePedagogicalWindRose(): void {
    this.pedagogicalRoseGroup.visible = this.showWindRose;
    if (!this.showWindRose) return;
    this.pedagogicalRoseGroup.position.set(this.sim.x, 0, this.sim.z);

    // True wind rose rotates to align TOP (-Z) with true wind origin
    this.pedagogicalRoseDisc.rotation.y = -THREE.MathUtils.degToRad(this.sim.currentWindFromDeg);

    // Heading ray points in yacht's forward direction
    this.headingNeedle.rotation.y = -this.sim.headingRad;

    // Apparent wind chevron points from world apparent wind origin toward yacht
    const headingDeg = (this.sim.headingRad * 180) / Math.PI;
    const apparentFromWorldDeg = headingDeg + this.sim.lastApparentWindRelDeg;
    this.apparentWindChevron.rotation.y = -THREE.MathUtils.degToRad(apparentFromWorldDeg);
    const speedFactor = THREE.MathUtils.clamp(this.sim.speedMs / 10, 0.35, 1.35);
    this.apparentWindChevron.scale.setScalar(0.85 + speedFactor * 0.25);
  }

  private buildYachtWindCue(): void {
    // Ultra-clean, minimalist ground wind guide around the yacht (zero visual clutter!)
    // Subtle reference ring + upwind blue arc + 2 clean flanking arrows gliding alongside the yacht
    // in the exact wind-flow direction + crisp orange apparent-wind marker on the ring.
    const ringGeo = new THREE.RingGeometry(3.32, 3.42, 56);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.04;
    ring.renderOrder = 2;
    this.yachtWindCueGroup.add(ring);

    // Crisp deep sky-blue upwind origin arc (±26° on upwind -Z rim)
    const arcSpan = THREE.MathUtils.degToRad(52);
    const upwindArcGeo = new THREE.RingGeometry(3.22, 3.50, 24, 1, Math.PI * 0.5 - arcSpan * 0.5, arcSpan);
    upwindArcGeo.rotateX(-Math.PI / 2);
    const upwindArcMat = new THREE.MeshBasicMaterial({
      color: 0x0284c7,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    const upwindArc = new THREE.Mesh(upwindArcGeo, upwindArcMat);
    upwindArc.position.y = 0.048;
    upwindArc.renderOrder = 3;
    this.yachtWindTrueGroup.add(upwindArc);

    // Sleek, crisp two-tone full-arrow shape (pointing +Z = downwind)
    const makeArrowShape = (scale: number) => {
      const s = new THREE.Shape();
      s.moveTo(0, 0.68 * scale);
      s.lineTo(-0.52 * scale, 0.02 * scale);
      s.lineTo(-0.18 * scale, 0.02 * scale);
      s.lineTo(-0.14 * scale, -0.52 * scale);
      s.lineTo(0.14 * scale, -0.52 * scale);
      s.lineTo(0.18 * scale, 0.02 * scale);
      s.lineTo(0.52 * scale, 0.02 * scale);
      s.closePath();
      return s;
    };

    const outerArrowGeo = new THREE.ShapeGeometry(makeArrowShape(1.06));
    outerArrowGeo.rotateX(Math.PI / 2);
    const innerArrowGeo = new THREE.ShapeGeometry(makeArrowShape(0.76));
    innerArrowGeo.rotateX(Math.PI / 2);

    // 2 clean flanking lanes outside the hull (left & right, 2 calm arrows per lane = 4 total)
    this.yachtWindStreamChevrons = [];
    const lanes = [
      { laneX: -3.55, phaseOffset: 0.0 },
      { laneX: 3.55, phaseOffset: 0.25 },
    ];
    for (const lane of lanes) {
      for (let k = 0; k < 2; k++) {
        const grp = new THREE.Group();
        const outerMat = new THREE.MeshBasicMaterial({
          color: 0x0369a1,
          transparent: true,
          opacity: 0.78,
          side: THREE.DoubleSide,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -3,
          polygonOffsetUnits: -3,
        });
        const innerMat = new THREE.MeshBasicMaterial({
          color: 0xe0f2fe,
          transparent: true,
          opacity: 0.90,
          side: THREE.DoubleSide,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -4,
          polygonOffsetUnits: -4,
        });
        const outerMesh = new THREE.Mesh(outerArrowGeo, outerMat);
        outerMesh.position.y = 0.052;
        outerMesh.renderOrder = 3;
        const innerMesh = new THREE.Mesh(innerArrowGeo, innerMat);
        innerMesh.position.y = 0.058;
        innerMesh.renderOrder = 4;
        grp.add(outerMesh, innerMesh);

        grp.position.set(lane.laneX, 0, 0);
        grp.scale.set(0.84, 1, 0.84);
        this.yachtWindTrueGroup.add(grp);
        this.yachtWindStreamChevrons.push({
          group: grp,
          outerMat,
          innerMat,
          laneX: lane.laneX,
          phase: (k / 2 + lane.phaseOffset) % 1,
        });
      }
    }
    this.yachtWindCueGroup.add(this.yachtWindTrueGroup);

    // Apparent Wind bright orange-red arrow orbiting on the ring so pilots watch apparent wind shift forward with speed!
    const appOuterMat = new THREE.MeshBasicMaterial({
      color: 0x9a3412,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    const appInnerMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.98,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -5,
      polygonOffsetUnits: -5,
    });
    const appOuter = new THREE.Mesh(outerArrowGeo, appOuterMat);
    appOuter.position.set(0, 0.062, -3.34);
    appOuter.scale.set(0.76, 1, 0.82);
    appOuter.renderOrder = 5;
    const appInner = new THREE.Mesh(innerArrowGeo, appInnerMat);
    appInner.position.set(0, 0.068, -3.34);
    appInner.scale.set(0.76, 1, 0.82);
    appInner.renderOrder = 6;
    this.yachtWindAppGroup.add(appOuter, appInner);
    this.yachtWindCueGroup.add(this.yachtWindAppGroup);

    this.yachtWindCueGroup.visible = false;
  }

  private updateYachtWindCue(dt: number): void {
    const visible = this.showWindField && !this.showWindRose && !this.welcomeOrbit;
    this.yachtWindCueGroup.visible = visible;
    if (!visible) return;

    this.yachtWindCueGroup.position.set(this.sim.x, 0, this.sim.z);
    // True wind corridor aligns with world wind origin (-Z rotated to fromDeg -> flows straight toward downwind +Z)
    this.yachtWindTrueGroup.rotation.y = -THREE.MathUtils.degToRad(this.sim.currentWindFromDeg);

    // Smooth, deliberate gliding ground arrows so every user tracks the flow direction effortlessly
    const cyclesPerSec = THREE.MathUtils.clamp(this.sim.currentWindKts * 0.032, 0.18, 0.78);
    this.yachtWindFlowPhase = (this.yachtWindFlowPhase + dt * cyclesPerSec) % 1;

    const halfSpan = 6.8;
    for (let i = 0; i < this.yachtWindStreamChevrons.length; i++) {
      const item = this.yachtWindStreamChevrons[i];
      const frac = (this.yachtWindFlowPhase + item.phase) % 1;
      const zPos = -halfSpan + frac * (halfSpan * 2);
      item.group.position.z = zPos;

      const fadeIn = THREE.MathUtils.smoothstep(frac, 0.0, 0.16);
      const fadeOut = 1 - THREE.MathUtils.smoothstep(frac, 0.82, 1.0);
      const underHull =
        item.laneX === 0 ? 1 - 0.72 * (1 - THREE.MathUtils.smoothstep(Math.abs(zPos), 0.8, 2.3)) : 1;
      const env = fadeIn * fadeOut * underHull;
      item.outerMat.opacity = (item.laneX === 0 ? 0.86 : 0.72) * env;
      item.innerMat.opacity = (item.laneX === 0 ? 0.95 : 0.84) * env;
    }

    // Apparent wind arrow sits on the apparent-wind origin side and points inward
    const headingDeg = (this.sim.headingRad * 180) / Math.PI;
    const apparentFromWorldDeg = headingDeg + this.sim.lastApparentWindRelDeg;
    this.yachtWindAppGroup.rotation.y = -THREE.MathUtils.degToRad(apparentFromWorldDeg);
  }

  public syncStopZone(stopZone: StopZoneConfig | null): void {
    while (this.stopZoneGroup.children.length > 0) {
      const child = this.stopZoneGroup.children[0];
      child.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material?.dispose();
          }
        }
      });
      this.stopZoneGroup.remove(child);
    }
    if (!stopZone) return;

    const g = new THREE.Group();
    g.position.set(stopZone.x, 0, stopZone.z);
    g.rotation.y = -THREE.MathUtils.degToRad(stopZone.headingDeg);

    const boxW = 16;
    const boxL = 20;
    const halfW = boxW * 0.5;
    const halfL = boxL * 0.5;

    const boxGeo = new THREE.PlaneGeometry(boxW, boxL);
    boxGeo.rotateX(-Math.PI / 2);
    const box = new THREE.Mesh(
      boxGeo,
      new THREE.MeshBasicMaterial({
        color: '#10b981',
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    box.position.y = 0.04;
    g.add(box);

    // Crisp white perimeter sand border lines so the 4-cone "garage" reads from 100m away
    const borderMat = new THREE.MeshBasicMaterial({
      color: '#f8fafc',
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    const borderEdges: Array<[number, number, number, number]> = [
      [0, -halfL, boxW, 0.36],
      [0, halfL, boxW, 0.36],
      [-halfW, 0, 0.36, boxL],
      [halfW, 0, 0.36, boxL],
    ];
    for (const [ex, ez, ew, el] of borderEdges) {
      const eGeo = new THREE.PlaneGeometry(ew, el);
      eGeo.rotateX(-Math.PI / 2);
      const eMesh = new THREE.Mesh(eGeo, borderMat);
      eMesh.position.set(ex, 0.05, ez);
      g.add(eMesh);
    }

    const coneBaseGeo = new THREE.BoxGeometry(0.92, 0.12, 0.92);
    const coneBodyGeo = new THREE.ConeGeometry(0.38, 1.05, 14);
    const coneStripeGeo = new THREE.CylinderGeometry(0.18, 0.27, 0.26, 14, 1, true);
    const poleGeo = new THREE.CylinderGeometry(0.045, 0.055, 2.8, 8);
    const flagGeo = new THREE.PlaneGeometry(0.95, 0.52);
    flagGeo.translate(0.47, 0, 0);

    const coneOrangeMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.4 });
    const coneWhiteMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.3,
      side: THREE.DoubleSide,
    });
    const poleMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 });

    const corners: Array<[number, number, string]> = [
      [-halfW, -halfL, '#10b981'],
      [halfW, -halfL, '#10b981'],
      [-halfW, halfL, '#f97316'],
      [halfW, halfL, '#f97316'],
    ];

    for (const [cx, cz, hex] of corners) {
      // High-visibility school traffic cone ("plot d'école")
      const cBase = new THREE.Mesh(coneBaseGeo, coneOrangeMat);
      cBase.position.set(cx, 0.06, cz);
      g.add(cBase);

      const cBody = new THREE.Mesh(coneBodyGeo, coneOrangeMat);
      cBody.position.set(cx, 0.58, cz);
      cBody.castShadow = !this.isSoftwareGl;
      g.add(cBody);

      const cStripe = new THREE.Mesh(coneStripeGeo, coneWhiteMat);
      cStripe.position.set(cx, 0.62, cz);
      g.add(cStripe);

      // Tall corner flag post for long-range approach visibility
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(cx, 1.4, cz);
      g.add(pole);

      const flag = new THREE.Mesh(
        flagGeo,
        new THREE.MeshStandardMaterial({ color: hex, roughness: 0.4, side: THREE.DoubleSide }),
      );
      flag.position.set(cx, 2.5, cz);
      g.add(flag);
    }

    // Ground upwind parking arrow indicating the nose direction to stop face au vent
    const arrow = new THREE.ArrowHelper(
      new THREE.Vector3(0, 0, -1),
      new THREE.Vector3(0, 0.25, 5.5),
      10.5,
      0x10b981,
      2.3,
      1.7,
    );
    g.add(arrow);

    this.stopZoneGroup.add(g);
  }

  public syncHazardZones(
    zones: Array<{
      id: string;
      kind: 'pedestrians' | 'water_pool' | 'soft_sand';
      label: string;
      x: number;
      z: number;
      radiusM: number;
    }>,
  ): void {
    while (this.hazardZoneGroup.children.length > 0) {
      const child = this.hazardZoneGroup.children[0];
      child.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material?.dispose();
          }
        }
      });
      this.hazardZoneGroup.remove(child);
    }
    if (!zones || zones.length === 0) return;

    for (const hz of zones) {
      const g = new THREE.Group();
      g.position.set(hz.x, 0.05, hz.z);

      const colorHex =
        hz.kind === 'pedestrians'
          ? 0xe11d48
          : hz.kind === 'water_pool'
            ? 0x0284c7
            : 0xd97706;

      // Ground disc & crisp warning ring
      const disc = new THREE.Mesh(
        new THREE.CircleGeometry(hz.radiusM, 36),
        new THREE.MeshStandardMaterial({
          color: colorHex,
          transparent: true,
          opacity: hz.kind === 'water_pool' ? 0.52 : 0.24,
          roughness: hz.kind === 'water_pool' ? 0.12 : 0.85,
          metalness: hz.kind === 'water_pool' ? 0.35 : 0.0,
        }),
      );
      disc.rotation.x = -Math.PI / 2;
      g.add(disc);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(hz.radiusM - 0.55, hz.radiusM, 40),
        new THREE.MeshBasicMaterial({
          color: colorHex,
          side: THREE.DoubleSide,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.03;
      g.add(ring);

      if (hz.kind === 'pedestrians') {
        // 3 stylized walker figures + safety cones around perimeter
        const walkerOffsets = [
          [-2.4, -1.2],
          [1.8, 0.8],
          [0.2, 2.8],
        ];
        const bodyGeo = new THREE.CylinderGeometry(0.28, 0.35, 1.35, 10);
        const headGeo = new THREE.SphereGeometry(0.24, 10, 10);
        const walkerColors = [0x1e293b, 0x0f766e, 0xb91c1c];
        walkerOffsets.forEach(([ox, oz], idx) => {
          const body = new THREE.Mesh(
            bodyGeo,
            new THREE.MeshStandardMaterial({ color: walkerColors[idx % walkerColors.length], roughness: 0.7 }),
          );
          body.position.set(ox, 0.72, oz);
          g.add(body);
          const head = new THREE.Mesh(
            headGeo,
            new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.6 }),
          );
          head.position.set(ox, 1.62, oz);
          g.add(head);
        });
      }

      // Perimeter marker cones (4 cardinal points)
      const coneGeo = new THREE.ConeGeometry(0.45, 1.15, 10);
      const coneMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.45 });
      for (let i = 0; i < 4; i++) {
        const ang = (i * Math.PI) / 2 + Math.PI / 4;
        const cone = new THREE.Mesh(coneGeo, coneMat);
        cone.position.set(Math.cos(ang) * (hz.radiusM - 0.5), 0.58, Math.sin(ang) * (hz.radiusM - 0.5));
        g.add(cone);
      }

      this.hazardZoneGroup.add(g);
    }
  }

  private clearStartGrid(): void {
    while (this.startGridGroup.children.length > 0) {
      const child = this.startGridGroup.children[0];
      child.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material?.dispose();
          }
        }
      });
      this.startGridGroup.remove(child);
    }
    for (const tex of this.startGridTextures) {
      tex.dispose();
    }
    this.startGridTextures = [];
    this.startGridLampMats = [];
    this.startGridSig = '';
  }

  private createStartBannerTexture(roomCode: string): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 192;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#0b121e';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Top & bottom checkered race trim
      const sq = 24;
      for (let x = 0; x < canvas.width; x += sq) {
        const even = Math.floor(x / sq) % 2 === 0;
        ctx.fillStyle = even ? '#f8fafc' : '#0f172a';
        ctx.fillRect(x, 0, sq, 18);
        ctx.fillStyle = even ? '#0f172a' : '#f8fafc';
        ctx.fillRect(x, canvas.height - 18, sq, 18);
      }

      // Accent side chevrons
      ctx.fillStyle = '#10b981';
      ctx.fillRect(0, 18, 22, canvas.height - 36);
      ctx.fillRect(canvas.width - 22, 18, 22, canvas.height - 36);

      ctx.fillStyle = '#38bdf8';
      ctx.font = '800 32px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('CVBM · GRILLE DE DÉPART', canvas.width / 2, 70);

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 44px "JetBrains Mono", monospace';
      ctx.fillText(`SALON ${roomCode}`, canvas.width / 2, 128);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.startGridTextures.push(tex);
    return tex;
  }

  private createCheckeredLineTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const cols = 32;
      const rows = 2;
      const cw = canvas.width / cols;
      const ch = canvas.height / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          ctx.fillStyle = (r + c) % 2 === 0 ? 'rgba(248, 250, 252, 0.92)' : 'rgba(15, 23, 42, 0.85)';
          ctx.fillRect(c * cw, r * ch, cw, ch);
        }
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.startGridTextures.push(tex);
    return tex;
  }

  private createGridSlotLabelTexture(
    slotNumber: number,
    isLocal: boolean,
    occupantName?: string,
    accentHex?: string,
  ): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Subtle painted sand circle behind slot number
      ctx.fillStyle = isLocal
        ? 'rgba(16, 185, 129, 0.88)'
        : occupantName
          ? 'rgba(15, 23, 42, 0.78)'
          : 'rgba(248, 250, 252, 0.28)';
      ctx.beginPath();
      ctx.arc(128, 108, 66, 0, Math.PI * 2);
      ctx.fill();

      ctx.lineWidth = 8;
      ctx.strokeStyle = isLocal ? '#ecfdf5' : accentHex || 'rgba(248, 250, 252, 0.88)';
      ctx.stroke();

      ctx.fillStyle = isLocal ? '#052e16' : '#ffffff';
      ctx.font = '900 84px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(slotNumber), 128, 112);

      const footer = isLocal
        ? 'TA PLACE'
        : occupantName
          ? occupantName.toUpperCase().slice(0, 12)
          : 'LIBRE';
      ctx.fillStyle = isLocal
        ? '#10b981'
        : occupantName
          ? 'rgba(15, 23, 42, 0.85)'
          : 'rgba(15, 23, 42, 0.55)';
      ctx.beginPath();
      ctx.roundRect(22, 190, 212, 48, 14);
      ctx.fill();

      ctx.fillStyle = isLocal ? '#052e16' : '#f8fafc';
      ctx.font = '800 24px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(footer, 128, 215);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.startGridTextures.push(tex);
    return tex;
  }

  public syncStartGrid(config: StartGridConfig | null): void {
    if (!config) {
      if (this.startGridGroup.children.length > 0) {
        this.clearStartGrid();
      }
      return;
    }

    this.startGridPhase = config.phase;

    const occSig = config.occupants
      .map((o) => `${o.slot}:${o.hullColor}:${o.name}`)
      .sort()
      .join('|');
    const nextSig = `${config.roomCode}|${config.startX.toFixed(1)}|${config.startZ.toFixed(1)}|${config.nextX.toFixed(1)}|${config.nextZ.toFixed(1)}|${config.slotCount}|${config.localSlot ?? -1}|${occSig}`;

    if (nextSig === this.startGridSig && this.startGridGroup.children.length > 0) {
      this.updateStartGridLights();
      return;
    }

    this.clearStartGrid();
    this.startGridSig = nextSig;

    const dx = config.nextX - config.startX;
    const dz = config.nextZ - config.startZ;
    const headingRad = Math.atan2(dx, -dz);

    const root = new THREE.Group();
    root.position.set(config.startX, 0, config.startZ);
    root.rotation.y = -headingRad;

    // 1. Checkered painted sand start line (26.4m x 1.15m)
    const startLineGeo = new THREE.PlaneGeometry(26.4, 1.15);
    startLineGeo.rotateX(-Math.PI / 2);
    const startLineMat = new THREE.MeshBasicMaterial({
      map: this.createCheckeredLineTexture(),
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    const startLineMesh = new THREE.Mesh(startLineGeo, startLineMat);
    startLineMesh.position.set(0, 0.045, 0);
    root.add(startLineMesh);

    // 2. Overhead CVBM Start Gantry ("Portique de Départ") with 5 live start lights
    const gantryHalfSpan = 13.4;
    const towerHeight = 6.2;
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      metalness: 0.65,
      roughness: 0.3,
    });
    const darkFrameMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      metalness: 0.35,
      roughness: 0.5,
    });
    const accentStripeMat = new THREE.MeshStandardMaterial({
      color: '#0284c7',
      roughness: 0.4,
      metalness: 0.15,
    });
    const plinthMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.82,
      metalness: 0.1,
    });

    const plinthGeo = new THREE.BoxGeometry(1.15, 0.36, 1.15);
    const towerPostGeo = new THREE.CylinderGeometry(0.11, 0.13, towerHeight, 10);
    const towerBraceGeo = new THREE.BoxGeometry(0.68, 0.12, 0.12);

    for (const side of [-1, 1]) {
      const tx = side * gantryHalfSpan;
      const plinth = new THREE.Mesh(plinthGeo, plinthMat);
      plinth.position.set(tx, 0.18, 0);
      plinth.castShadow = !this.isSoftwareGl;
      root.add(plinth);

      for (const dzOff of [-0.26, 0.26]) {
        const post = new THREE.Mesh(towerPostGeo, steelMat);
        post.position.set(tx, towerHeight * 0.5, dzOff);
        post.castShadow = !this.isSoftwareGl;
        root.add(post);
      }

      for (let h = 1.1; h <= 5.2; h += 1.35) {
        const brace = new THREE.Mesh(towerBraceGeo, accentStripeMat);
        brace.position.set(tx, h, 0);
        brace.rotation.y = Math.PI / 2;
        root.add(brace);
      }
    }

    // Overhead main beam + double-sided CVBM banner
    const topBeamGeo = new THREE.BoxGeometry(gantryHalfSpan * 2 + 0.6, 0.24, 0.44);
    const topBeam = new THREE.Mesh(topBeamGeo, darkFrameMat);
    topBeam.position.set(0, towerHeight - 0.1, 0);
    root.add(topBeam);

    const bannerTex = this.createStartBannerTexture(config.roomCode);
    const bannerGeo = new THREE.BoxGeometry(11.4, 1.45, 0.22);
    const bannerFaceMat = new THREE.MeshStandardMaterial({
      map: bannerTex,
      roughness: 0.42,
      metalness: 0.08,
    });
    const bannerMesh = new THREE.Mesh(bannerGeo, [
      darkFrameMat,
      darkFrameMat,
      darkFrameMat,
      darkFrameMat,
      bannerFaceMat,
      bannerFaceMat,
    ]);
    bannerMesh.position.set(0, towerHeight - 0.85, 0);
    root.add(bannerMesh);

    // 5-Lamp Race Start Light Bar hung cleanly beneath the banner
    const lightBarGeo = new THREE.BoxGeometry(4.4, 0.72, 0.46);
    const lightBar = new THREE.Mesh(lightBarGeo, darkFrameMat);
    lightBar.position.set(0, towerHeight - 1.92, 0);
    root.add(lightBar);

    const hoodGeo = new THREE.CylinderGeometry(0.24, 0.26, 0.28, 14, 1, true);
    hoodGeo.rotateX(Math.PI / 2);
    const lensGeo = new THREE.CircleGeometry(0.21, 16);

    for (let i = 0; i < 5; i++) {
      const lx = (i - 2) * 0.82;
      const ly = towerHeight - 1.92;

      const hood = new THREE.Mesh(hoodGeo, darkFrameMat);
      hood.position.set(lx, ly, 0.28);
      root.add(hood);

      const lampMat = new THREE.MeshStandardMaterial({
        color: '#1e293b',
        emissive: new THREE.Color('#0f172a'),
        emissiveIntensity: 0.2,
        roughness: 0.2,
        metalness: 0.1,
        side: THREE.DoubleSide,
      });
      this.startGridLampMats.push(lampMat);

      const lensBack = new THREE.Mesh(lensGeo, lampMat);
      lensBack.position.set(lx, ly, 0.25);
      root.add(lensBack);

      const lensFront = new THREE.Mesh(lensGeo, lampMat);
      lensFront.rotation.y = Math.PI;
      lensFront.position.set(lx, ly, -0.25);
      root.add(lensFront);
    }

    // 3. Numbered Painted Sand Starting Boxes (2 rows x 6 lanes max)
    const occBySlot = new Map<number, StartGridSlotOccupant>();
    for (const o of config.occupants) {
      occBySlot.set(o.slot, o);
    }

    const totalSlots = Math.max(6, Math.min(12, config.slotCount > 6 ? 12 : 6));
    const boxW = 3.2;
    const boxL = 4.4;
    const halfW = boxW * 0.5;
    const frontOffset = -2.15;

    const frontBarGeo = new THREE.PlaneGeometry(boxW, 0.34);
    frontBarGeo.rotateX(-Math.PI / 2);
    const sideBarGeo = new THREE.PlaneGeometry(0.22, 2.75);
    sideBarGeo.rotateX(-Math.PI / 2);
    const fillGeo = new THREE.PlaneGeometry(boxW - 0.28, boxL - 0.34);
    fillGeo.rotateX(-Math.PI / 2);
    const labelGeo = new THREE.PlaneGeometry(2.1, 2.1);
    labelGeo.rotateX(-Math.PI / 2);

    const whiteLineMat = new THREE.MeshBasicMaterial({
      color: '#f8fafc',
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    const localLineMat = new THREE.MeshBasicMaterial({
      color: '#10b981',
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    const localFillMat = new THREE.MeshBasicMaterial({
      color: '#10b981',
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const occupiedFillMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.11,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    let maxRowBack = 5.2;

    for (let s = 0; s < totalSlots; s++) {
      const { lateralM, backM } = getGridSlotLocalCoords(s);
      if (backM > maxRowBack) maxRowBack = backM;
      const isLocal = config.localSlot === s;
      const occupant = occBySlot.get(s);

      const lineMat = isLocal
        ? localLineMat
        : occupant
          ? new THREE.MeshBasicMaterial({
              color: occupant.hullColor || '#f8fafc',
              transparent: true,
              opacity: 0.9,
              depthWrite: false,
              polygonOffset: true,
              polygonOffsetFactor: -3,
              polygonOffsetUnits: -3,
            })
          : whiteLineMat;

      // Front stop bar
      const fBar = new THREE.Mesh(frontBarGeo, lineMat);
      fBar.position.set(lateralM, 0.048, backM + frontOffset);
      root.add(fBar);

      // Left & right side brackets
      const lBar = new THREE.Mesh(sideBarGeo, isLocal ? localLineMat : whiteLineMat);
      lBar.position.set(lateralM - halfW + 0.11, 0.046, backM + frontOffset + 1.38);
      root.add(lBar);

      const rBar = new THREE.Mesh(sideBarGeo, isLocal ? localLineMat : whiteLineMat);
      rBar.position.set(lateralM + halfW - 0.11, 0.046, backM + frontOffset + 1.38);
      root.add(rBar);

      // Translucent highlight inside local or occupied box
      if (isLocal || occupant) {
        const fill = new THREE.Mesh(fillGeo, isLocal ? localFillMat : occupiedFillMat);
        fill.position.set(lateralM, 0.04, backM + 0.05);
        root.add(fill);
      }

      // Sand-painted slot number plaque
      const labelTex = this.createGridSlotLabelTexture(
        s + 1,
        isLocal,
        occupant?.name,
        occupant?.hullColor,
      );
      const labelMat = new THREE.MeshBasicMaterial({
        map: labelTex,
        transparent: true,
        opacity: isLocal ? 0.98 : occupant ? 0.92 : 0.72,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      });
      const labelMesh = new THREE.Mesh(labelGeo, labelMat);
      labelMesh.position.set(lateralM, 0.05, backM + 0.4);
      root.add(labelMesh);
    }

    // 4. Beach slalom cones framing the back corners of the starting grid
    const coneBaseGeo = new THREE.BoxGeometry(0.75, 0.1, 0.75);
    const coneBodyGeo = new THREE.ConeGeometry(0.3, 0.88, 12);
    const coneStripeGeo = new THREE.CylinderGeometry(0.14, 0.21, 0.2, 12, 1, true);
    const coneOrangeMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.42 });
    const coneWhiteMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.3,
      side: THREE.DoubleSide,
    });

    const gridBackZ = maxRowBack + 2.8;
    const conePositions: Array<[number, number]> = [
      [-13.2, 2.8],
      [13.2, 2.8],
      [-13.2, gridBackZ],
      [13.2, gridBackZ],
    ];
    for (const [cx, cz] of conePositions) {
      const cBase = new THREE.Mesh(coneBaseGeo, coneOrangeMat);
      cBase.position.set(cx, 0.05, cz);
      root.add(cBase);
      const cBody = new THREE.Mesh(coneBodyGeo, coneOrangeMat);
      cBody.position.set(cx, 0.49, cz);
      cBody.castShadow = !this.isSoftwareGl;
      root.add(cBody);
      const cStripe = new THREE.Mesh(coneStripeGeo, coneWhiteMat);
      cStripe.position.set(cx, 0.54, cz);
      root.add(cStripe);
    }

    this.startGridGroup.add(root);
    this.updateStartGridLights();
  }

  private updateStartGridLights(): void {
    if (this.startGridLampMats.length !== 5) return;

    const isCountdown =
      this.startGridPhase === 'countdown' || this.sim.race.phase === 'countdown';
    const isRunning = this.startGridPhase === 'running' || this.sim.race.phase === 'running';

    if (isCountdown) {
      // Progressive 5-red-lights sequence: 5s -> 1 lit, 4s -> 2 lit ... 1s -> all 5 red!
      const rem = Math.max(0, this.sim.race.countdownSec);
      const litCount = Math.max(1, Math.min(5, 6 - Math.ceil(rem)));
      for (let i = 0; i < 5; i++) {
        const mat = this.startGridLampMats[i];
        if (i < litCount) {
          mat.color.set('#ef4444');
          mat.emissive.set('#dc2626');
          mat.emissiveIntensity = 2.4;
        } else {
          mat.color.set('#1e293b');
          mat.emissive.set('#0f172a');
          mat.emissiveIntensity = 0.15;
        }
      }
      return;
    }

    if (isRunning) {
      // All 5 blaze emerald green on TOP DÉPART!
      for (let i = 0; i < 5; i++) {
        const mat = this.startGridLampMats[i];
        mat.color.set('#10b981');
        mat.emissive.set('#059669');
        mat.emissiveIntensity = 2.2;
      }
      return;
    }

    // Lobby / waiting on the beach: steady amber standby on outer pair, dim center
    for (let i = 0; i < 5; i++) {
      const mat = this.startGridLampMats[i];
      if (i === 0 || i === 4) {
        mat.color.set('#f59e0b');
        mat.emissive.set('#d97706');
        mat.emissiveIntensity = 1.4;
      } else {
        mat.color.set('#1e293b');
        mat.emissive.set('#0f172a');
        mat.emissiveIntensity = 0.15;
      }
    }
  }

  public syncYachtModel(
    yachtId: YachtClassId,
    chassisId: ChassisId,
    hullColor: string,
    seatColor: string,
    sailSizeId: SailSizeId,
    sailPrimaryColor: string,
    sailAccentColor: string,
    sailNumber: string,
  ): void {
    const needsRebuild =
      yachtId !== this.currentYachtClass ||
      chassisId !== this.currentChassis ||
      sailSizeId !== this.currentSailSize ||
      sailPrimaryColor !== this.currentSailPrimary ||
      sailAccentColor !== this.currentSailAccent ||
      sailNumber !== this.currentSailNumber;

    if (!needsRebuild) {
      this.currentHullColor = hullColor;
      this.yachtHandles.hullMat.color.set(hullColor);
      this.yachtHandles.seatMat.color.set(seatColor);
      return;
    }

    this.currentYachtClass = yachtId;
    this.currentChassis = chassisId;
    this.currentHullColor = hullColor;
    this.currentSailSize = sailSizeId;
    this.currentSailPrimary = sailPrimaryColor;
    this.currentSailAccent = sailAccentColor;
    this.currentSailNumber = sailNumber;

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const sailPreset = SAIL_SIZE_PRESETS[sailSizeId];

    this.scene.remove(this.yachtHandles.root);
    this.yachtHandles.dispose();
    this.yachtHandles = buildLandYachtMesh(
      YACHT_SPECS[yachtId],
      chassisId,
      seatColor,
      sailPrimaryColor,
      sailAccentColor,
      sailNumber,
      this.textures.tireTreadMap,
      this.textures.contactShadowMap,
      maxAniso,
      false,
      hullColor,
      sailPreset.mastHeightM,
      sailPreset.boomLengthM,
      this.textures.tireTreadNormalMap,
      this.textures.carbonWeaveMap,
      this.textures.carbonNormalMap,
    );
    this.scene.add(this.yachtHandles.root);

    this.scene.remove(this.ghostHandles.root);
    this.ghostHandles.dispose();
    this.ghostHandles = buildLandYachtMesh(
      YACHT_SPECS[yachtId],
      chassisId,
      seatColor,
      sailPrimaryColor,
      sailAccentColor,
      sailNumber,
      this.textures.tireTreadMap,
      this.textures.contactShadowMap,
      maxAniso,
      true,
      hullColor,
      sailPreset.mastHeightM,
      sailPreset.boomLengthM,
      this.textures.tireTreadNormalMap,
      this.textures.carbonWeaveMap,
      this.textures.carbonNormalMap,
    );
    this.ghostHandles.root.visible = false;
    this.scene.add(this.ghostHandles.root);
  }

  private createRacerBadgeTexture(
    name: string,
    hullColor: string,
    sailNumber: string,
    rank: number | null,
  ): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 384;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Dark high-contrast pill badge readable over bright Breton sky
      const r = 24;
      ctx.fillStyle = 'rgba(11, 18, 30, 0.88)';
      ctx.beginPath();
      ctx.roundRect(12, 16, canvas.width - 24, 64, r);
      ctx.fill();

      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.stroke();

      // Hull color dot
      ctx.fillStyle = hullColor || '#1162c7';
      ctx.beginPath();
      ctx.arc(46, 48, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      // Pilot name + optional rank
      const prefix = rank !== null ? `#${rank} ` : '';
      const label = `${prefix}${name}`.slice(0, 18);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 28px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText(label, 72, 48);

      // Sail number on right
      if (sailNumber) {
        ctx.fillStyle = '#38bdf8';
        ctx.font = '700 22px "JetBrains Mono", monospace';
        ctx.textAlign = 'right';
        ctx.fillText(`#${sailNumber}`, canvas.width - 30, 48);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
    return tex;
  }

  private disposeRemoteRacer(id: string): void {
    const entry = this.remoteRacers.get(id);
    if (!entry) return;
    this.scene.remove(entry.handles.root);
    entry.handles.dispose();
    entry.nameTex.dispose();
    entry.nameMat.dispose();
    this.remoteRacers.delete(id);
  }

  private createRemoteRacerEntry(
    p: RacePlayerState,
    rank: number | null,
    appearanceKey: string,
    spec: (typeof YACHT_SPECS)[YachtClassId],
    maxAniso: number,
  ) {
    const sailPreset = SAIL_SIZE_PRESETS[p.sailSizeId] ?? SAIL_SIZE_PRESETS['4.5'];
    const handles = buildLandYachtMesh(
      spec,
      this.currentChassis,
      '#1e293b',
      p.sailPrimaryColor || '#1162c7',
      p.sailAccentColor || '#f8fafc',
      p.sailNumber || '29',
      this.textures.tireTreadMap,
      this.textures.contactShadowMap,
      Math.min(4, maxAniso),
      false,
      p.hullColor || '#1162c7',
      sailPreset.mastHeightM,
      sailPreset.boomLengthM,
      this.textures.tireTreadNormalMap,
      this.textures.carbonWeaveMap,
      this.textures.carbonNormalMap,
    );

    // Keep mobile/tablet GPU frame budget comfortable with 3–12 simultaneous yachts
    // (remote yachts already render their crisp grounded contactShadow plane)
    if (this.isSoftwareGl || window.matchMedia('(pointer: coarse)').matches) {
      handles.root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          obj.castShadow = false;
        }
      });
    }

    const nameTex = this.createRacerBadgeTexture(p.name, p.hullColor, p.sailNumber, rank);
    const nameMat = new THREE.SpriteMaterial({
      map: nameTex,
      transparent: true,
      depthTest: false,
    });
    const nameSprite = new THREE.Sprite(nameMat);
    nameSprite.scale.set(2.4, 0.6, 1);
    nameSprite.position.set(0, sailPreset.mastHeightM + 0.85, 0);
    nameSprite.renderOrder = 15;
    handles.root.add(nameSprite);

    const safeX = Number.isFinite(p.x) ? p.x : 0;
    const safeZ = Number.isFinite(p.z) ? p.z : 95;
    const safeHeading = Number.isFinite(p.headingRad) ? p.headingRad : 0;
    const safeHeel = Number.isFinite(p.heelRad) ? p.heelRad : 0;
    const safeBoom = Number.isFinite(p.boomAngleRad) ? p.boomAngleRad : 0;
    const safeSteer = Number.isFinite(p.steerRad) ? p.steerRad : 0;
    const safeVx = Number.isFinite(p.vx) ? p.vx : 0;
    const safeVz = Number.isFinite(p.vz) ? p.vz : 0;
    const safeSpeed = Number.isFinite(p.speedKmh) ? p.speedKmh : 0;
    const safeSheet = Number.isFinite(p.sheetTrim) ? p.sheetTrim : 0.25;

    this.scene.add(handles.root);
    return {
      handles,
      nameSprite,
      nameTex,
      nameMat,
      appearanceKey,
      curX: safeX,
      curZ: safeZ,
      curHeading: safeHeading,
      curHeel: safeHeel,
      curBoom: safeBoom,
      curSteer: safeSteer,
      wheelSpin: 0,
      tx: safeX,
      tz: safeZ,
      vx: safeVx,
      vz: safeVz,
      tHeading: safeHeading,
      tHeel: safeHeel,
      tBoom: safeBoom,
      tSteer: safeSteer,
      speedKmh: safeSpeed,
      sheetTrim: safeSheet,
      luffing: Boolean(p.luffing),
      mastHeightM: sailPreset.mastHeightM,
      lastPacketMs: performance.now(),
    };
  }

  public syncRemoteRacers(
    players: RacePlayerState[],
    localPlayerId: string | null,
    ranksById?: Map<string, number>,
  ): void {
    const keepIds = new Set<string>();
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const spec = YACHT_SPECS[this.currentYachtClass];

    for (const p of players) {
      if (!p || !p.id || p.id === localPlayerId) continue;
      keepIds.add(p.id);

      const rank = ranksById?.get(p.id) ?? null;
      const appearanceKey = `${p.name}|${p.hullColor}|${p.sailPrimaryColor}|${p.sailAccentColor}|${p.sailNumber}|${p.sailSizeId}|${rank ?? ''}`;
      const existing = this.remoteRacers.get(p.id);

      if (!existing) {
        const entry = this.createRemoteRacerEntry(p, rank, appearanceKey, spec, maxAniso);
        this.remoteRacers.set(p.id, entry);
      } else {
        // Update target pose from snapshot if finite
        if (Number.isFinite(p.x)) existing.tx = p.x;
        if (Number.isFinite(p.z)) existing.tz = p.z;
        if (Number.isFinite(p.vx)) existing.vx = p.vx;
        if (Number.isFinite(p.vz)) existing.vz = p.vz;
        if (Number.isFinite(p.headingRad)) existing.tHeading = p.headingRad;
        if (Number.isFinite(p.heelRad)) existing.tHeel = p.heelRad;
        if (Number.isFinite(p.boomAngleRad)) existing.tBoom = p.boomAngleRad;
        if (Number.isFinite(p.steerRad)) existing.tSteer = p.steerRad;
        if (Number.isFinite(p.speedKmh)) existing.speedKmh = p.speedKmh;
        if (Number.isFinite(p.sheetTrim)) existing.sheetTrim = p.sheetTrim;
        existing.luffing = Boolean(p.luffing);

        if (existing.appearanceKey !== appearanceKey) {
          // Rebuild nameplate badge cleanly; rebuild yacht mesh only if colors/sail changed
          const oldParts = existing.appearanceKey.split('|');
          const newParts = appearanceKey.split('|');
          const meshChanged = oldParts.slice(1, 6).join('|') !== newParts.slice(1, 6).join('|');

          if (meshChanged) {
            const snapPose = {
              curX: existing.curX,
              curZ: existing.curZ,
              curHeading: existing.curHeading,
              curHeel: existing.curHeel,
              curBoom: existing.curBoom,
              curSteer: existing.curSteer,
              wheelSpin: existing.wheelSpin,
              lastPacketMs: existing.lastPacketMs,
            };
            this.disposeRemoteRacer(p.id);
            const rebuilt = this.createRemoteRacerEntry(p, rank, appearanceKey, spec, maxAniso);
            Object.assign(rebuilt, snapPose);
            this.remoteRacers.set(p.id, rebuilt);
          } else {
            existing.nameTex.dispose();
            existing.nameTex = this.createRacerBadgeTexture(p.name, p.hullColor, p.sailNumber, rank);
            existing.nameMat.map = existing.nameTex;
            existing.nameMat.needsUpdate = true;
            existing.appearanceKey = appearanceKey;
          }
        }
      }
    }

    for (const id of Array.from(this.remoteRacers.keys())) {
      if (!keepIds.has(id)) {
        this.disposeRemoteRacer(id);
      }
    }
  }

  public applyRemoteRacerDelta(playerId: string, state: RaceKinematicsPayload): void {
    const r = this.remoteRacers.get(playerId);
    if (!r) return;
    if (Number.isFinite(state.x)) r.tx = state.x;
    if (Number.isFinite(state.z)) r.tz = state.z;
    if (Number.isFinite(state.vx)) r.vx = state.vx;
    if (Number.isFinite(state.vz)) r.vz = state.vz;
    if (Number.isFinite(state.headingRad)) r.tHeading = state.headingRad;
    if (Number.isFinite(state.heelRad)) r.tHeel = state.heelRad;
    if (Number.isFinite(state.boomAngleRad)) r.tBoom = state.boomAngleRad;
    if (Number.isFinite(state.steerRad)) r.tSteer = state.steerRad;
    if (Number.isFinite(state.speedKmh)) r.speedKmh = state.speedKmh;
    if (Number.isFinite(state.sheetTrim)) r.sheetTrim = state.sheetTrim;
    r.luffing = Boolean(state.luffing);
    r.lastPacketMs = performance.now();
  }

  private updateRemoteRacers(dt: number): void {
    if (this.remoteRacers.size === 0) return;
    const spec = YACHT_SPECS[this.currentYachtClass];
    const now = performance.now();

    for (const r of this.remoteRacers.values()) {
      const ageSec = Math.min(0.25, Math.max(0, (now - r.lastPacketMs) / 1000));
      const predX = r.tx + r.vx * ageSec;
      const predZ = r.tz + r.vz * ageSec;

      // Snap cleanly on big teleports (e.g. race start grid reset), otherwise smoothly damp
      const distSq = (predX - r.curX) ** 2 + (predZ - r.curZ) ** 2;
      if (!Number.isFinite(distSq) || distSq > 144) {
        r.curX = Number.isFinite(predX) ? predX : 0;
        r.curZ = Number.isFinite(predZ) ? predZ : 95;
        r.curHeading = Number.isFinite(r.tHeading) ? r.tHeading : 0;
      } else {
        r.curX = THREE.MathUtils.damp(r.curX, predX, 11, dt);
        r.curZ = THREE.MathUtils.damp(r.curZ, predZ, 11, dt);
        const hDiff = Math.atan2(
          Math.sin(r.tHeading - r.curHeading),
          Math.cos(r.tHeading - r.curHeading),
        );
        r.curHeading += hDiff * (1 - Math.exp(-11 * dt));
      }

      r.curHeel = THREE.MathUtils.damp(r.curHeel, r.tHeel, 10, dt);
      r.curBoom = THREE.MathUtils.damp(r.curBoom, r.tBoom, 10, dt);
      r.curSteer = THREE.MathUtils.damp(r.curSteer, r.tSteer, 12, dt);
      r.wheelSpin += ((r.speedKmh / 3.6) / 0.255) * dt;

      updateYachtRigAnimation(r.handles, spec, {
        x: r.curX,
        z: r.curZ,
        headingRad: r.curHeading,
        heelRad: r.curHeel,
        axleFlexDeg: 0,
        mastBendRatio: 0.22,
        effectiveSheetTrim: r.sheetTrim,
        steerRad: r.curSteer,
        wheelSpinRad: r.wheelSpin,
        boomAngleRad: r.curBoom,
        mastRakeDeg: 11,
        sailCamber: r.luffing ? 0.12 : 0.48,
        luffing: r.luffing,
        trueWindRelRad: 0,
        trueWindKts: this.sim.currentWindKts,
        apparentWindRelRad: 0,
        apparentWindKts: this.sim.currentWindKts,
        driveForceN: 0,
        lateralForceN: 0,
        timeSec: this.sim.timeSec,
        showVectors: false,
        hidePilotHead: false,
        mastHeightOverrideM: r.mastHeightM,
      });
    }
  }

  public syncSeatColor(hex: string): void {
    this.yachtHandles.seatMat.color.set(hex);
  }

  private handleContextMenu = (e: MouseEvent): void => {
    if (
      this.cameraMode === 'pilote' ||
      this.cameraMode === 'atelier' ||
      this.cameraMode === 'satellite' ||
      this.cameraMode === 'pieton'
    ) {
      e.preventDefault();
    }
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.forceMapView && this.onBeachClick) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      _ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_ndc, this.camera);
      if (_raycaster.ray.intersectPlane(_groundPlane, _hitPoint)) {
        const clampedX = THREE.MathUtils.clamp(
          _hitPoint.x,
          BEACH_BOUNDS.seaEdgeX - 4,
          BEACH_BOUNDS.duneEdgeX - 4,
        );
        const clampedZ = THREE.MathUtils.clamp(
          _hitPoint.z,
          BEACH_BOUNDS.minZ + 20,
          BEACH_BOUNDS.maxZ - 20,
        );
        this.onBeachClick(clampedX, clampedZ);
      }
      return;
    }

    if (this.pointerDown) return;
    this.pointerDown = true;
    this.activePointerId = e.pointerId;
    this.pointerButton = e.button;
    this.dragStartX = e.clientX;
    this.dragStartY = e.clientY;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.pointerDown || e.pointerId !== this.activePointerId) return;
    const dx = e.clientX - this.dragStartX;
    const dy = e.clientY - this.dragStartY;

    if (this.cameraMode === 'atelier') {
      this.orbitYaw -= dx * 0.008;
      this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch + dy * 0.006, 0.08, 1.25);
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
    } else if (this.cameraMode === 'satellite') {
      this.satYaw -= dx * 0.0065;
      this.satPitch = THREE.MathUtils.clamp(this.satPitch + dy * 0.0055, 0.22, 1.48);
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
    } else if (this.cameraMode === 'pieton') {
      this.sim.pedestrian.yawRad -= dx * 0.006;
      this.pedPitch = THREE.MathUtils.clamp(this.pedPitch - dy * 0.005, -0.45, 0.65);
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
    } else if (this.cameraMode === 'pilote' && this.pointerButton === 2) {
      this.cockpitFreeYaw = THREE.MathUtils.clamp(this.cockpitFreeYaw - dx * 0.006, -1.75, 1.75);
      this.cockpitFreePitch = THREE.MathUtils.clamp(
        this.cockpitFreePitch - dy * 0.005,
        -0.3,
        1.15,
      );
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
    } else if (!this.forceMapView) {
      const steerVal = THREE.MathUtils.clamp(dx / 110, -1, 1);
      this.onDragSteer?.(steerVal);
    }
  };

  private handlePointerUp = (e?: PointerEvent): void => {
    if (!this.pointerDown) return;
    if (e && this.activePointerId !== null && e.pointerId !== this.activePointerId) return;
    this.pointerDown = false;
    this.activePointerId = null;
    this.onDragSteer?.(null);
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
  };

  private handleContextRestored = (): void => {
    if (this.disposed) return;
    this.lastPerfMs = performance.now();
    this.handleResize();
    this.tick();
  };

  private handleViewportShift = (): void => {
    if (this.disposed) return;
    this.handleResize();
    for (const id of this.resizeTimers) {
      window.clearTimeout(id);
    }
    this.resizeTimers = [
      window.setTimeout(() => this.handleResize(), 120),
      window.setTimeout(() => this.handleResize(), 320),
    ];
  };

  private handleResize(): void {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.maxPixelRatio));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private updateCamera(dt: number): void {
    const fwdX = Math.sin(this.sim.headingRad);
    const fwdZ = -Math.cos(this.sim.headingRad);
    const rightX = Math.cos(this.sim.headingRad);
    const rightZ = Math.sin(this.sim.headingRad);

    const activeCam: CameraMode = this.forceMapView ? 'dessus' : this.cameraMode;
    let targetFov = 56;

    // Responsive framing: compensate narrow horizontal FOV on portrait phones & short landscape phones
    const aspect = Math.max(0.35, this.camera.aspect);
    const portraitFactor = THREE.MathUtils.clamp((0.95 - aspect) / 0.5, 0, 1);
    const isShortLandscape =
      this.container.clientWidth > this.container.clientHeight &&
      this.container.clientHeight <= 500;
    const isCompactViewport = this.container.clientWidth < 960 || isShortLandscape;

    // Physical camera feel: tie cockpit/chase motion directly to chassis suspension, drift & gust surge!
    const slipBlendHeading =
      this.sim.headingRad + THREE.MathUtils.degToRad(this.sim.slipAngleDeg) * 0.42;
    const travelFwdX = Math.sin(slipBlendHeading);
    const travelFwdZ = -Math.cos(slipBlendHeading);
    const travelRightX = Math.cos(slipBlendHeading);
    const travelRightZ = Math.sin(slipBlendHeading);

    const targetLatSway = THREE.MathUtils.clamp(this.sim.yawRateRadS * 0.82, -0.75, 0.75);
    this.camSwayLat = THREE.MathUtils.damp(this.camSwayLat, targetLatSway, 4.2, dt);

    const targetAccelLag = THREE.MathUtils.clamp(this.sim.lastAccelMs2 * 0.14, -0.55, 0.72);
    this.camAccelLag = THREE.MathUtils.damp(this.camAccelLag, targetAccelLag, 3.8, dt);

    // Predictive apex look-ahead: camera gently anticipates the curve while carving buoys!
    const targetLookAhead = THREE.MathUtils.clamp(this.sim.yawRateRadS * 0.30, -0.28, 0.28);
    this.camLookAheadYaw = THREE.MathUtils.damp(this.camLookAheadYaw, targetLookAhead, 5.2, dt);
    const lookAheadHeading = this.sim.headingRad + this.camLookAheadYaw;
    const aheadFwdX = Math.sin(lookAheadHeading);
    const aheadFwdZ = -Math.cos(lookAheadHeading);

    const suspCamY =
      activeCam === 'pilote'
        ? this.sim.suspensionY * 0.92
        : activeCam === 'char'
          ? this.sim.suspensionY * 0.45
          : 0;

    if (activeCam === 'haute') {
      const speedRatio = THREE.MathUtils.clamp(this.sim.speedMs / 20, 0, 1);
      const highSpeedKick = THREE.MathUtils.clamp((this.sim.speedMs * 3.6 - 35) / 35, 0, 1);
      targetFov =
        54 +
        portraitFactor * 15 +
        (isShortLandscape ? 3 : 0) +
        speedRatio * 7.5 +
        highSpeedKick * 4.0 +
        Math.max(0, this.camAccelLag) * 2.6;
      const dist =
        8.4 +
        portraitFactor * 3.1 +
        (isShortLandscape ? 1.1 : 0) +
        speedRatio * 1.05 +
        this.camAccelLag;
      const camHeight = 3.82 + portraitFactor * 1.15 + (isShortLandscape ? 0.25 : 0) + speedRatio * 0.34;
      // Bring look-target closer on portrait/mobile so the full yacht + sail sit centered ABOVE bottom touch controls
      const lookLead = 8.2 - portraitFactor * 4.5 - (isShortLandscape ? 2.2 : 0);
      const lookY = 1.42 - portraitFactor * 0.32 + this.sim.pitchRad * 1.4;
      _camTargetPos.set(
        this.sim.x - travelFwdX * dist - travelRightX * this.camSwayLat,
        camHeight,
        this.sim.z - travelFwdZ * dist - travelRightZ * this.camSwayLat,
      );
      _camLookTarget.set(
        this.sim.x + aheadFwdX * lookLead,
        lookY,
        this.sim.z + aheadFwdZ * lookLead,
      );
    } else if (activeCam === 'char') {
      // Intimate windward-rear 3/4 view: clearly shows red sheet tackle, pulleys, palonnier, drift & wheel lift!
      const speedRatio = THREE.MathUtils.clamp(this.sim.speedMs / 20, 0, 1);
      targetFov =
        56 +
        portraitFactor * 15 +
        (isShortLandscape ? 4 : 0) +
        speedRatio * 9.5 +
        Math.max(0, this.camAccelLag) * 3.0;
      const desiredSide =
        (this.sim.boomAngleRad >= 0 ? -1.75 : 1.75) * (1 - portraitFactor * 0.22);
      this.camSideOffset = THREE.MathUtils.damp(this.camSideOffset, desiredSide, 2.4, dt);
      const dist =
        5.1 +
        portraitFactor * 3.4 +
        (isShortLandscape ? 1.4 : 0) +
        speedRatio * 0.9 +
        this.camAccelLag * 0.7;
      const lookLead = 4.8 - portraitFactor * 2.5 - (isShortLandscape ? 1.2 : 0);
      _camTargetPos.set(
        this.sim.x - travelFwdX * dist + rightX * (this.camSideOffset - this.camSwayLat * 0.45),
        2.04 + portraitFactor * 0.95 + Math.abs(this.sim.heelRad) * 0.32 + suspCamY,
        this.sim.z - travelFwdZ * dist + rightZ * (this.camSideOffset - this.camSwayLat * 0.45),
      );
      _camLookTarget.set(
        this.sim.x + aheadFwdX * lookLead,
        1.24 + portraitFactor * 0.22 + this.sim.pitchRad * 1.6,
        this.sim.z + aheadFwdZ * lookLead,
      );
    } else if (activeCam === 'pilote') {
      // True seated pilot cockpit POV: feet on palonnier, tie-rods, red sheet rope in hand, pulley & bow telltale visible!
      const highSpeedKick = THREE.MathUtils.clamp((this.sim.speedMs * 3.6 - 35) / 35, 0, 1);
      targetFov =
        74 +
        portraitFactor * 10 +
        highSpeedKick * 6.5 +
        Math.max(0, this.camAccelLag) * 2.5;
      if (!this.pointerDown && !this.glanceAtSail) {
        this.cockpitFreeYaw = THREE.MathUtils.damp(this.cockpitFreeYaw, 0, 4.5, dt);
        this.cockpitFreePitch = THREE.MathUtils.damp(this.cockpitFreePitch, 0, 4.5, dt);
      }
      const glanceYaw = this.glanceAtSail
        ? this.sim.boomAngleRad >= 0
          ? -0.55
          : 0.55
        : this.cockpitFreeYaw;
      // Natural slight downward angle so feet on palonnier & red sheet rope stay in frame + live chassis pitch feel!
      const baseCockpitPitch = -0.13 + this.sim.pitchRad * 0.65;
      const glancePitch = this.glanceAtSail ? 0.45 : baseCockpitPitch + this.cockpitFreePitch;

      const lookHeading = this.sim.headingRad - glanceYaw;
      const lx = Math.sin(lookHeading);
      const lz = -Math.cos(lookHeading);

      // Semi-reclined back in bucket seat (local z = +0.54 behind center, eye height 0.96 m)
      const seatBackDist = 0.54;
      const totalRoll = this.sim.heelRad + this.sim.surfaceRollRad;
      const heelLatShift = Math.sin(totalRoll) * 0.44;
      _camTargetPos.set(
        this.sim.x - fwdX * seatBackDist - rightX * heelLatShift,
        0.96 + Math.abs(Math.sin(this.sim.heelRad)) * 0.14 + suspCamY,
        this.sim.z - fwdZ * seatBackDist - rightZ * heelLatShift,
      );
      _camLookTarget.set(
        _camTargetPos.x + lx * 14,
        _camTargetPos.y + Math.sin(glancePitch) * 14,
        _camTargetPos.z + lz * 14,
      );
    } else if (activeCam === 'roue') {
      targetFov = 50 + portraitFactor * 12;
      const windwardSide = this.sim.heelRad >= 0 ? -1 : 1;
      _camTargetPos.set(
        this.sim.x - fwdX * 4.2 + rightX * (windwardSide * 3.2),
        1.12,
        this.sim.z - fwdZ * 4.2 + rightZ * (windwardSide * 3.2),
      );
      _camLookTarget.set(this.sim.x, 1.32, this.sim.z);
    } else if (activeCam === 'atelier') {
      targetFov = 46 + portraitFactor * 14;
      if (this.welcomeOrbit && !this.pointerDown) {
        this.orbitYaw += dt * 0.22;
      }
      const baseDist = this.welcomeOrbit ? 7.6 : this.orbitDist;
      const dist =
        baseDist +
        portraitFactor * (this.welcomeOrbit ? 7.8 : 3.2) +
        (isShortLandscape ? 1.4 : 0);
      const pitch = this.welcomeOrbit ? (portraitFactor > 0.3 ? 0.2 : 0.26) : this.orbitPitch;
      const rHoriz = Math.cos(pitch) * dist;
      const yOff = Math.sin(pitch) * dist;
      // Offset slightly so the yacht sits heroically in the clear right viewport on desktop,
      // centered cleanly on narrow portrait, or left of the right dock in short landscape
      const lookShiftX = !this.welcomeOrbit
        ? 0
        : isShortLandscape
          ? 1.55
          : isCompactViewport
            ? 0
            : -1.65;
      // On portrait mobile bottom-sheet (58dvh), aim below the hull so mast tip (~13% from top)
      // and wheels (~41% from top) sit completely unobstructed between the top header and the sheet.
      const lookY =
        this.welcomeOrbit && portraitFactor > 0.3
          ? 1.75 - portraitFactor * 3.4
          : 1.75;
      _camTargetPos.set(
        this.sim.x + Math.sin(this.orbitYaw) * rHoriz,
        Math.max(1.2, yOff + (this.welcomeOrbit && portraitFactor > 0.3 ? 0.15 : 0)),
        this.sim.z + Math.cos(this.orbitYaw) * rHoriz,
      );
      _camLookTarget.set(this.sim.x + lookShiftX, lookY, this.sim.z);
    } else if (activeCam === 'satellite') {
      targetFov = 46 + portraitFactor * 10;
      const rHoriz = Math.cos(this.satPitch) * this.satDist;
      const yOff = Math.sin(this.satPitch) * this.satDist;
      _camTargetPos.set(
        this.sim.x * 0.35 + Math.sin(this.satYaw) * rHoriz,
        Math.max(35, yOff),
        this.sim.z * 0.35 + Math.cos(this.satYaw) * rHoriz,
      );
      _camLookTarget.set(this.sim.x * 0.35, 0, this.sim.z * 0.35);
    } else if (activeCam === 'pieton') {
      targetFov = 64 + portraitFactor * 10;
      const px = this.sim.pedestrian.x;
      const pz = this.sim.pedestrian.z;
      const pyaw = this.sim.pedestrian.yawRad;
      _camTargetPos.set(px, 1.72, pz);
      _camLookTarget.set(
        px + Math.sin(pyaw) * 16,
        1.72 + Math.sin(this.pedPitch) * 12,
        pz - Math.cos(pyaw) * 16,
      );
    } else {
      targetFov = 46 + portraitFactor * 14;
      const h = this.forceMapView ? 175 : this.topHeightM;
      const cx = this.forceMapView ? 6 : this.sim.x;
      const cz = this.forceMapView ? this.sim.z * 0.25 : this.sim.z;
      _camTargetPos.set(cx, h, cz + 0.01);
      _camLookTarget.set(cx, 0, cz);
    }

    const posLambda =
      activeCam === 'pilote' || activeCam === 'pieton'
        ? 26
        : activeCam === 'atelier' || activeCam === 'satellite'
          ? 12
          : 7.2;
    const lookLambda = activeCam === 'pilote' || activeCam === 'pieton' ? 28 : 9.0;

    this.camera.position.x = THREE.MathUtils.damp(
      this.camera.position.x,
      _camTargetPos.x,
      posLambda,
      dt,
    );
    this.camera.position.y = THREE.MathUtils.damp(
      this.camera.position.y,
      _camTargetPos.y,
      posLambda,
      dt,
    );
    this.camera.position.z = THREE.MathUtils.damp(
      this.camera.position.z,
      _camTargetPos.z,
      posLambda,
      dt,
    );

    _camCurLook.x = THREE.MathUtils.damp(_camCurLook.x, _camLookTarget.x, lookLambda, dt);
    _camCurLook.y = THREE.MathUtils.damp(_camCurLook.y, _camLookTarget.y, lookLambda, dt);
    _camCurLook.z = THREE.MathUtils.damp(_camCurLook.z, _camLookTarget.z, lookLambda, dt);

    // Subtle cockpit horizon tilt following 36% of heel + sand micro-roll so wheel-lift & bumps feel visceral
    const targetRoll =
      activeCam === 'pilote'
        ? -(this.sim.heelRad + this.sim.surfaceRollRad * 0.65) * 0.36
        : activeCam === 'char'
          ? -this.camSwayLat * 0.045
          : 0;
    this.camera.up.set(Math.sin(targetRoll), Math.cos(targetRoll), 0);
    this.camera.lookAt(_camCurLook);

    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 4.5, dt);
      this.camera.updateProjectionMatrix();
    }
  }

  private updateEnvironmentEffects(dt: number): void {
    const t = this.sim.timeSec;

    // Smooth weather atmosphere transitions
    (this.scene.background as THREE.Color).lerp(this.targetBgColor, 1 - Math.exp(-3 * dt));
    this.sceneFog.color.copy(this.scene.background as THREE.Color);
    this.sceneFog.density = THREE.MathUtils.damp(
      this.sceneFog.density,
      this.targetFogDensity,
      3,
      dt,
    );
    this.sunLight.intensity = THREE.MathUtils.damp(
      this.sunLight.intensity,
      this.targetSunIntensity,
      3,
      dt,
    );

    // Sync GLSL Ocean shader uniforms!
    this.oceanMat.uniforms.uTime.value = t;
    this.oceanMat.uniforms.uFogColor.value.copy(this.sceneFog.color);
    this.oceanMat.uniforms.uFogDensity.value = this.sceneFog.density;

    this.skyDome.position.set(
      this.camera.position.x,
      this.camera.position.y + this.panoramaYOffset,
      this.camera.position.z,
    );

    if (this.beachGroup.visible) {
      for (const g of this.gulls) {
        g.angle += g.speed * dt;
        const gx = g.centerX + Math.cos(g.angle) * g.radius;
        const gz = g.centerZ + Math.sin(g.angle) * g.radius;
        g.group.position.set(gx, g.height + Math.sin(t * 1.3 + g.phase) * 1.4, gz);
        g.group.rotation.y = -g.angle;
        const flap = Math.sin(t * 5.5 + g.phase) * 0.36;
        g.rightWing.rotation.z = flap;
        g.leftWing.rotation.z = -flap;
      }
    }

    // Live Windsocks & Animated Beach Course Flags (ALL stream realistically in the live wind direction!)
    const fromRad = THREE.MathUtils.degToRad(this.sim.currentWindFromDeg);
    const dirX = -Math.sin(fromRad);
    const dirZ = Math.cos(fromRad);
    const streakYaw = Math.atan2(dirX, dirZ);
    const droop = THREE.MathUtils.clamp(0.62 - (this.sim.currentWindKts / 24) * 0.59, 0.03, 0.62);
    for (let i = 0; i < this.windSocks.length; i++) {
      const ws = this.windSocks[i];
      ws.pivot.rotation.y = streakYaw + Math.sin(t * 5.2 + ws.phase) * 0.09;
      ws.cone.rotation.x = droop + Math.sin(t * 8.4 + ws.phase) * 0.035;
    }

    // Course/start/orange-zone flags extend along local +X -> Ry(atan2(-dirZ, dirX)) aligns +X with (dirX, dirZ)
    const flagWindYaw = Math.atan2(-dirZ, dirX);
    const flutterAmp = THREE.MathUtils.clamp(0.06 + (this.sim.currentWindKts / 30) * 0.14, 0.06, 0.22);
    for (let i = 0; i < this.markFlagPivots.length; i++) {
      const fp = this.markFlagPivots[i];
      fp.mesh.rotation.y = flagWindYaw + Math.sin(t * 7.6 + fp.phase) * flutterAmp;
    }

    // Clean Single-Layer 3D Wind Field: 96 evenly spaced volumetric arrows (zero overlapping clutter!)
    const showArrows = this.showWindField && !this.welcomeOrbit;
    this.windArrowMesh.visible = showArrows;
    this.windLineMesh.visible = false;
    this.gustCorridorMesh.visible = false;

    if (showArrows) {
      const windCfg = this.sim.wind;
      const terrain = this.sim.terrainId;
      const manualGust = this.sim.manualGustKts;

      const camX = this.camera.position.x;
      const camZ = this.camera.position.z;
      const isTopView = this.cameraMode === 'dessus' || this.forceMapView;
      const isCockpitView = this.cameraMode === 'pilote';
      const viewSizeMul = isTopView ? 1.65 : isCockpitView ? 0.92 : 1.02;
      const minX = terrain === 'karting' ? -92 : -104;
      const maxX = terrain === 'karting' ? 92 : 104;
      const spanX = maxX - minX;
      const halfSpanZ = isTopView ? 165 : 130;

      // Organized 8 x 12 spatial cells around the beach so arrows stay evenly spaced and NEVER pile up!
      const gridCols = 8;
      const gridRows = 12;
      const cellW = spanX / gridCols;
      const cellD = (halfSpanZ * 2) / gridRows;

      const respawnParticle = (p: WindArrowParticle, index: number) => {
        p.age = 0;
        p.maxLife = 4.2 + Math.random() * 2.4;
        const col = index % gridCols;
        const row = Math.floor(index / gridCols) % gridRows;
        const jitterX = (Math.random() - 0.5) * cellW * 0.52;
        const jitterZ = (Math.random() - 0.5) * cellD * 0.52;
        p.x = THREE.MathUtils.clamp(minX + (col + 0.5) * cellW + jitterX, minX, maxX);
        p.z = this.sim.z - halfSpanZ + (row + 0.5) * cellD + jitterZ;
        p.heightNorm = Math.random();
        p.sizeJitter = 0.9 + Math.random() * 0.2;
      };

      const arrowTotal = this.windFlowArrows.length;
      for (let i = 0; i < arrowTotal; i++) {
        const p = this.windFlowArrows[i];
        p.age += dt;

        const outOfBounds =
          p.age >= p.maxLife ||
          p.x < minX - 16 ||
          p.x > maxX + 16 ||
          Math.abs(p.z - this.sim.z) > halfSpanZ + 18;
        if (outOfBounds) {
          respawnParticle(p, i);
        }

        const local = sampleWindFieldAt(p.x, p.z, t, windCfg, terrain, manualGust);
        // Calm, steady glide speed so every arrow reads clearly without frantic motion
        const glideSpeedMs = THREE.MathUtils.clamp(local.speedKts * 0.38, 2.6, 9.5);
        p.x += local.dirX * glideSpeedMs * dt;
        p.z += local.dirZ * glideSpeedMs * dt;

        const lifeFrac = THREE.MathUtils.clamp(p.age / p.maxLife, 0, 1);
        const smoothEnv =
          THREE.MathUtils.smoothstep(lifeFrac, 0.0, 0.18) *
          (1 - THREE.MathUtils.smoothstep(lifeFrac, 0.80, 1.0));

        const distToYacht = Math.hypot(p.x - this.sim.x, p.z - this.sim.z);
        const distToCam = Math.hypot(p.x - camX, p.z - camZ);

        // Generous clean halo around the yacht so no floating arrow ever clutters the sail or camera!
        const clearOfYacht = THREE.MathUtils.smoothstep(distToYacht, 7.5, 13.5);
        const farFade =
          1 - THREE.MathUtils.smoothstep(distToCam, isTopView ? 165 : 108, isTopView ? 245 : 165);

        const baseScale = viewSizeMul * 0.72 * p.sizeJitter * smoothEnv * clearOfYacht * farFade;
        const lenScale = THREE.MathUtils.clamp(0.95 + local.speedKts * 0.012, 0.95, 1.18);

        // Calm, uniform low-mid breeze band (zero messy sky scatter)
        const yPos = isTopView ? 0.75 : 0.65 + p.heightNorm * 0.80;

        const localYaw = Math.atan2(local.dirX, local.dirZ);
        _dummy.position.set(p.x, yPos, p.z);
        _dummy.rotation.set(0, localYaw, 0);
        _dummy.scale.set(baseScale, baseScale, baseScale * lenScale);
        _dummy.updateMatrix();
        this.windArrowMesh.setMatrixAt(i, _dummy.matrix);

        const rgb = getWindSpeedRgb(local.speedKts);
        _color.setRGB(rgb.r * 0.88, rgb.g * 0.88, rgb.b * 0.96);
        this.windArrowMesh.setColorAt(i, _color);
      }

      this.windArrowMesh.instanceMatrix.needsUpdate = true;
      if (this.windArrowMesh.instanceColor) this.windArrowMesh.instanceColor.needsUpdate = true;
    }

    // 3D Slanted Rain Streaks
    if (this.rainMesh.visible) {
      const cx = this.camera.position.x;
      const cz = this.camera.position.z;
      const windSpeedMs = this.sim.currentWindKts * 0.514444;
      for (let i = 0; i < this.rainData.length; i++) {
        const r = this.rainData[i];
        r.y -= r.speed * dt;
        r.x += dirX * windSpeedMs * 0.45 * dt;
        r.z += dirZ * windSpeedMs * 0.45 * dt;
        if (r.y < 0) {
          r.y = 26 + Math.random() * 6;
          r.x = cx + (Math.random() - 0.5) * 76;
          r.z = cz + (Math.random() - 0.5) * 76;
        }
        _dummy.position.set(r.x, r.y, r.z);
        _dummy.rotation.set(dirZ * 0.28, 0, -dirX * 0.28);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        this.rainMesh.setMatrixAt(i, _dummy.matrix);
      }
      this.rainMesh.instanceMatrix.needsUpdate = true;
    }

    // Animate physical damped spring tilt on bumped buoys/posts (flags already animated via markFlagPivots)
    for (let i = 0; i < this.markTiltPivots.length; i++) {
      const item = this.markTiltPivots[i];
      const hit = this.sim.markHits.get(item.key);
      if (hit) {
        const age = this.sim.timeSec - hit.timeSec;
        if (age >= 0 && age < 2.6) {
          const sway = hit.strength * 0.72 * Math.exp(-2.8 * age) * Math.cos(10.2 * age);
          item.pivot.rotation.x = hit.dirZ * sway;
          item.pivot.rotation.z = -hit.dirX * sway;
        } else {
          item.pivot.rotation.x = 0;
          item.pivot.rotation.z = 0;
        }
      } else {
        item.pivot.rotation.x = 0;
        item.pivot.rotation.z = 0;
      }
    }

    // Tire Tracks & Wheel Spray Particles
    const moved = Math.hypot(this.sim.x - this.lastTrackX, this.sim.z - this.lastTrackZ);
    this.trackDistAccum += moved;
    this.lastTrackX = this.sim.x;
    this.lastTrackZ = this.sim.z;

    const spec = YACHT_SPECS[this.sim.yachtId];
    const halfAxle = spec.axleWidthM * 0.5;
    const fwdX = Math.sin(this.sim.headingRad);
    const fwdZ = -Math.cos(this.sim.headingRad);
    const rightX = Math.cos(this.sim.headingRad);
    const rightZ = Math.sin(this.sim.headingRad);

    if (this.trackDistAccum >= 0.95 && !this.sim.capsized && this.currentTerrain !== 'karting') {
      this.trackDistAccum = 0;
      const rearX = this.sim.x - fwdX * 0.84;
      const rearZ = this.sim.z - fwdZ * 0.84;
      const absHeelDeg = Math.abs(this.sim.heelRad) * (180 / Math.PI);

      if (!(this.sim.heelRad > 0 && absHeelDeg > 5)) {
        _dummy.position.set(rearX - rightX * halfAxle, 0.02, rearZ - rightZ * halfAxle);
        _dummy.rotation.set(0, -this.sim.headingRad, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        this.trackMesh.setMatrixAt(this.trackCursor, _dummy.matrix);
        this.trackCursor = (this.trackCursor + 1) % this.trackMesh.count;
      }
      if (!(this.sim.heelRad < 0 && absHeelDeg > 5)) {
        _dummy.position.set(rearX + rightX * halfAxle, 0.02, rearZ + rightZ * halfAxle);
        _dummy.rotation.set(0, -this.sim.headingRad, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        this.trackMesh.setMatrixAt(this.trackCursor, _dummy.matrix);
        this.trackCursor = (this.trackCursor + 1) % this.trackMesh.count;
      }
      this.trackMesh.instanceMatrix.needsUpdate = true;
    }

    const inWater =
      this.sim.lastSurface.surface === 'bache' ||
      this.sim.lastSurface.surface === 'mer' ||
      this.sim.sandType === 'mouille';
    const isSoftSand = this.sim.sandType === 'mou' || this.sim.lastSurface.surface === 'sable_mou';
    const isBitume = this.sim.lastSurface.surface === 'bitume';
    const isDrifting = Math.abs(this.sim.slipAngleDeg) > 3.2;
    this.spraySpawnTimer += dt;
    if (
      this.sim.speedMs > 2.8 &&
      !this.sim.capsized &&
      !isBitume &&
      this.spraySpawnTimer > (isDrifting ? 0.018 : 0.028)
    ) {
      this.spraySpawnTimer = 0;
      const spawnCount = inWater || isDrifting ? 3 : isSoftSand ? 2 : 1;
      for (let s = 0; s < spawnCount; s++) {
        const slot = this.sprayParticles.find((p) => p.life <= 0);
        if (!slot) break;
        const side = Math.random() < 0.5 ? -1 : 1;
        const wx = this.sim.x - fwdX * 0.84 + rightX * side * halfAxle;
        const wz = this.sim.z - fwdZ * 0.84 + rightZ * side * halfAxle;
        const driftKick = isDrifting ? Math.sign(this.sim.slipAngleDeg) * 1.4 : 0;
        slot.x = wx + (Math.random() - 0.5) * 0.22;
        slot.y = 0.16;
        slot.z = wz + (Math.random() - 0.5) * 0.22;
        slot.vx =
          -fwdX * this.sim.speedMs * 0.28 + rightX * (side * (0.6 + Math.random() * 1.4) + driftKick);
        slot.vy = inWater ? 1.8 + Math.random() * 1.9 : isDrifting ? 1.1 + Math.random() * 1.1 : 0.7 + Math.random() * 0.9;
        slot.vz =
          -fwdZ * this.sim.speedMs * 0.28 + rightZ * (side * (0.6 + Math.random() * 1.4) + driftKick);
        slot.maxLife = inWater ? 0.58 : isDrifting ? 0.5 : 0.42;
        slot.life = slot.maxLife;
        slot.isWater = inWater;
      }
    }

    let sprayDirty = false;
    for (let i = 0; i < this.sprayParticles.length; i++) {
      const p = this.sprayParticles[i];
      if (p.life > 0) {
        sprayDirty = true;
        p.life -= dt;
        p.vy -= 6.8 * dt;
        p.x += p.vx * dt;
        p.y = Math.max(0.05, p.y + p.vy * dt);
        p.z += p.vz * dt;
        const alpha = Math.max(0, p.life / p.maxLife);
        const sc = (p.isWater ? 1.35 : 0.9) * alpha;
        _dummy.position.set(p.x, p.y, p.z);
        _dummy.rotation.set(p.life * 4, p.life * 3, 0);
        _dummy.scale.set(sc, sc, sc);
        _dummy.updateMatrix();
        this.sprayMesh.setMatrixAt(i, _dummy.matrix);
        this.sprayMesh.setColorAt(i, _color.set(p.isWater ? '#e0f4ff' : '#d8c39e'));
      } else {
        _dummy.scale.set(0, 0, 0);
        _dummy.updateMatrix();
        this.sprayMesh.setMatrixAt(i, _dummy.matrix);
      }
    }
    if (sprayDirty) {
      this.sprayMesh.instanceMatrix.needsUpdate = true;
      if (this.sprayMesh.instanceColor) this.sprayMesh.instanceColor.needsUpdate = true;
    }
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastPerfMs) / 1000));
    this.lastPerfMs = now;

    const simDt = rawDt * Math.max(0, Math.min(1.5, this.simTimeScale));
    if (simDt > 0) {
      this.sim.step(simDt);
    }

    if (
      this.sim.yachtId !== this.currentYachtClass ||
      this.sim.tuning.chassis !== this.currentChassis ||
      this.sim.tuning.hullColor !== this.currentHullColor ||
      this.sim.tuning.sailSizeId !== this.currentSailSize ||
      this.sim.tuning.sailPrimaryColor !== this.currentSailPrimary ||
      this.sim.tuning.sailAccentColor !== this.currentSailAccent ||
      this.sim.tuning.pilotSailNumber !== this.currentSailNumber
    ) {
      this.syncYachtModel(
        this.sim.yachtId,
        this.sim.tuning.chassis,
        this.sim.tuning.hullColor,
        this.sim.tuning.seatColor,
        this.sim.tuning.sailSizeId,
        this.sim.tuning.sailPrimaryColor,
        this.sim.tuning.sailAccentColor,
        this.sim.tuning.pilotSailNumber,
      );
    }
    if (this.sim.terrainId !== this.currentTerrain) {
      this.syncTerrain(this.sim.terrainId);
      this.syncSandType(this.sim.sandType);
    }
    if (this.sim.sandType !== this.currentSandType) {
      this.syncSandType(this.sim.sandType);
    }
    if (this.sim.wind.atmosphere !== this.currentAtmosphere) {
      this.syncAtmosphere(this.sim.wind.atmosphere);
    }

    const spec = YACHT_SPECS[this.sim.yachtId];
    const activeSail = SAIL_SIZE_PRESETS[this.sim.tuning.sailSizeId];
    const fromTwRelRad = THREE.MathUtils.degToRad(
      this.sim.currentWindFromDeg - (this.sim.headingRad * 180) / Math.PI,
    );

    updateYachtRigAnimation(this.yachtHandles, spec, {
      x: this.sim.x,
      z: this.sim.z,
      headingRad: this.sim.headingRad,
      heelRad: this.sim.heelRad,
      pitchRad: this.sim.pitchRad,
      suspensionY: this.sim.suspensionY,
      surfaceRollRad: this.sim.surfaceRollRad,
      axleFlexDeg: this.sim.axleFlexDeg,
      mastBendRatio: this.sim.mastBendRatio,
      effectiveSheetTrim: this.sim.input.sheetTrim,
      steerRad: this.sim.steerRad,
      wheelSpinRad: this.sim.wheelSpinRad,
      boomAngleRad: this.sim.boomAngleRad,
      mastRakeDeg: this.sim.tuning.mastRakeDeg,
      sailCamber: this.sim.sailCamber,
      luffing: this.sim.lastLuffing,
      sailFlow: this.sim.lastSailFlow,
      trueWindRelRad: fromTwRelRad,
      trueWindKts: this.sim.currentWindKts,
      speedMs: this.sim.speedMs,
      apparentWindRelRad: THREE.MathUtils.degToRad(this.sim.lastApparentWindRelDeg),
      apparentWindKts: this.sim.lastApparentWindKts,
      driveForceN: this.sim.lastDriveForceN,
      lateralForceN: this.sim.lastLateralForceN,
      timeSec: this.sim.timeSec,
      showVectors: this.showVectors && (!this.welcomeOrbit || this.showWindRose),
      hidePilotHead: this.cameraMode === 'pilote' && !this.forceMapView,
      mastHeightOverrideM: activeSail.mastHeightM,
    });
    this.updatePedagogicalWindRose();
    this.updateYachtWindCue(rawDt);

    const ghostClockSec = this.sim.customGhostTimeSec ?? this.sim.race.elapsedSec;
    const ghostSample = this.sim.getGhostSampleAt(ghostClockSec);
    if (ghostSample) {
      this.ghostHandles.root.visible = true;
      updateYachtRigAnimation(this.ghostHandles, spec, {
        x: ghostSample.x,
        z: ghostSample.z,
        headingRad: ghostSample.headingRad,
        heelRad: ghostSample.heelRad,
        axleFlexDeg: 0,
        mastBendRatio: 0.2,
        effectiveSheetTrim: 0.6,
        steerRad: 0,
        wheelSpinRad: this.sim.wheelSpinRad,
        boomAngleRad: ghostSample.boomAngleRad,
        mastRakeDeg: 11,
        sailCamber: 0.45,
        luffing: false,
        trueWindRelRad: 0,
        trueWindKts: 0,
        apparentWindRelRad: 0,
        apparentWindKts: 0,
        driveForceN: 0,
        lateralForceN: 0,
        timeSec: this.sim.timeSec,
        showVectors: false,
        hidePilotHead: false,
      });
    } else {
      this.ghostHandles.root.visible = false;
    }

    this.updateRemoteRacers(rawDt);
    this.updateStartGridLights();

    this.sunLight.position.set(this.sim.x - 75, 58, this.sim.z - 55);
    this.sunLight.target.position.set(this.sim.x, 0, this.sim.z);

    this.updateEnvironmentEffects(rawDt);
    this.updateCamera(rawDt);

    this.renderer.render(this.scene, this.camera);

    const telemetry = this.sim.getTelemetry();
    this.onAudioStep?.(telemetry, rawDt);

    if (now - this.uiThrottleMs >= 75) {
      this.uiThrottleMs = now;
      this.onTelemetry(telemetry);
    }

    this.afterDraw();
  };

  private afterDraw(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(this.tick, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    for (const id of this.resizeTimers) {
      window.clearTimeout(id);
    }
    this.resizeTimers = [];
    window.removeEventListener('resize', this.handleViewportShift);
    window.removeEventListener('orientationchange', this.handleViewportShift);
    window.screen?.orientation?.removeEventListener?.('change', this.handleViewportShift);
    window.visualViewport?.removeEventListener('resize', this.handleViewportShift);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('contextmenu', this.handleContextMenu);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    dom.removeEventListener('webglcontextlost', this.handleContextLost);
    dom.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.yachtHandles.dispose();
    this.ghostHandles.dispose();
    for (const id of Array.from(this.remoteRacers.keys())) {
      this.disposeRemoteRacer(id);
    }
    this.clearStartGrid();
    this.textures.dispose();
    this.envRT.dispose();
    this.spotLandscapeHandle?.dispose();
    this.customSkyTex?.dispose();
    this.defaultSkyTex?.dispose();
    this.pedagogicalRoseTex?.dispose();

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
        obj.geometry?.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => m?.dispose?.());
      } else if (obj instanceof THREE.Sprite) {
        obj.material?.dispose?.();
      }
    });

    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
