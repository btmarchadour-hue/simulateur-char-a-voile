import type { CourseMark, GhostSample } from './types';

export type GhostMode = 'personal' | 'reference' | 'off';

interface Point2D {
  x: number;
  z: number;
}

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function normalizeAngleRad(a: number): number {
  let out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}

/**
 * Generates a smooth, pedagogically realistic instructor reference ghost trajectory
 * that rounds every course mark cleanly for the requested number of laps.
 *
 * Uses centripetal-style offset control points around each mark so the reference yacht
 * carves wide, realistic turns instead of cutting sharply through buoys.
 */
export function buildReferenceGhostForCourse(params: {
  marks: CourseMark[];
  laps: number;
  spawn: { x: number; z: number; headingRad?: number };
  windFromDeg?: number;
  targetSpeedMs?: number;
}): { samples: GhostSample[]; totalTimeSec: number } {
  const { marks, spawn } = params;
  const laps = Math.max(1, Math.min(10, Math.round(params.laps)));
  const windFromRad = ((params.windFromDeg ?? 270) * Math.PI) / 180;

  if (!marks || marks.length < 2) {
    return { samples: [], totalTimeSec: 0 };
  }

  // Compute centroid of marks so we offset rounding arcs cleanly outside each buoy
  let cx = 0;
  let cz = 0;
  for (const m of marks) {
    cx += m.x;
    cz += m.z;
  }
  cx /= marks.length;
  cz /= marks.length;

  // Build smoothed waypoint path across all laps
  const controlPts: Point2D[] = [{ x: spawn.x, z: spawn.z }];
  const startAtMark0 =
    marks[0].kind === 'start' && Math.hypot(spawn.x - marks[0].x, spawn.z - marks[0].z) < 16;

  for (let lap = 0; lap < laps; lap++) {
    const startIdx = lap === 0 && startAtMark0 ? 1 : 0;
    for (let i = startIdx; i < marks.length; i++) {
      const m = marks[i];
      const dxOut = m.x - cx;
      const dzOut = m.z - cz;
      const distOut = Math.hypot(dxOut, dzOut) || 1;
      const ux = dxOut / distOut;
      const uz = dzOut / distOut;

      // Rounding clearance: pass cleanly around the outside of each turning buoy
      const offset = m.kind === 'start' ? 1.5 : Math.max(4.5, Math.min(9, m.radiusM * 0.45));
      controlPts.push({
        x: m.x + ux * offset,
        z: m.z + uz * offset,
      });
    }
  }

  // Finish cleanly across start/finish mark
  const finishMark = marks[0];
  controlPts.push({ x: finishMark.x, z: finishMark.z });

  // Subdivide with Catmull-Rom spline into dense arc points
  const densePts: Point2D[] = [];
  const subStepsPerSeg = 18;
  for (let i = 0; i < controlPts.length - 1; i++) {
    const p0 = controlPts[Math.max(0, i - 1)];
    const p1 = controlPts[i];
    const p2 = controlPts[i + 1];
    const p3 = controlPts[Math.min(controlPts.length - 1, i + 2)];

    for (let s = 0; s < subStepsPerSeg; s++) {
      const u = s / subStepsPerSeg;
      densePts.push({
        x: catmullRom(p0.x, p1.x, p2.x, p3.x, u),
        z: catmullRom(p0.z, p1.z, p2.z, p3.z, u),
      });
    }
  }
  densePts.push(controlPts[controlPts.length - 1]);

  // Estimate realistic instructor reference speed (~10.5 m/s ≈ 38 km/h average, slowing in tight turns)
  const baseCruiseMs = Math.max(6.5, Math.min(18, params.targetSpeedMs ?? 10.6));
  const samples: GhostSample[] = [];
  let elapsed = 0;
  let prevHeading =
    typeof spawn.headingRad === 'number'
      ? spawn.headingRad
      : Math.atan2(densePts[1].x - densePts[0].x, -(densePts[1].z - densePts[0].z));

  for (let i = 0; i < densePts.length; i++) {
    const cur = densePts[i];
    const next = densePts[Math.min(densePts.length - 1, i + 1)];
    const prev = densePts[Math.max(0, i - 1)];

    const segDx = i > 0 ? cur.x - prev.x : 0;
    const segDz = i > 0 ? cur.z - prev.z : 0;
    const segDist = Math.hypot(segDx, segDz);

    const dirDx = next.x - prev.x;
    const dirDz = next.z - prev.z;
    const headingRad =
      Math.hypot(dirDx, dirDz) > 0.01 ? Math.atan2(dirDx, -dirDz) : prevHeading;

    const turnDelta = Math.abs(normalizeAngleRad(headingRad - prevHeading));
    // Slow down realistically in tight buoy roundings and accelerate smoothly from start
    const launchRamp = Math.min(1, 0.45 + (i / 14) * 0.55);
    const cornerFactor = Math.max(0.58, 1 - turnDelta * 1.4);
    const localSpeed = Math.max(3.5, baseCruiseMs * launchRamp * cornerFactor);

    if (i > 0) {
      elapsed += segDist / localSpeed;
    }

    // Relative wind angle for realistic boom angle & light heel tilt
    const relWind = normalizeAngleRad(windFromRad - headingRad);
    const absRelWind = Math.abs(relWind);
    const windSign = relWind >= 0 ? 1 : -1;
    // Sail sits on leeward side (opposite windFrom)
    const targetBoomMag = Math.max(0.08, Math.min(1.15, (absRelWind - 0.35) * 0.55));
    const boomAngleRad = -windSign * targetBoomMag;
    const heelMag = Math.min(0.16, Math.sin(Math.min(Math.PI, absRelWind)) * 0.11 * (localSpeed / baseCruiseMs));
    const heelRad = -windSign * heelMag;

    samples.push({
      t: Math.round(elapsed * 100) / 100,
      x: cur.x,
      z: cur.z,
      headingRad,
      heelRad,
      boomAngleRad,
    });
    prevHeading = headingRad;
  }

  const totalTimeSec = samples.length > 0 ? samples[samples.length - 1].t : 0;
  return { samples, totalTimeSec };
}
