import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  createCryptographicId,
  createSecretToken,
  safeTokenEqual,
  SlidingWindowRateLimiter,
  validateRaceFinishTime,
} from '../server/securityUtils.ts';
import { COURSE_PRESETS, FRENCH_SPOTS } from '../src/sim/catalog.ts';
import {
  sanitizeChatText,
  sanitizePilotName,
  sanitizeRoomCode,
  sortRaceStandings,
  sortSeriesStandings,
  type RacePlayerState,
} from '../src/sim/multiplayerTypes.ts';
import { LandYachtSimulation } from '../src/sim/physics.ts';
import { buildReferenceGhostForCourse } from '../src/sim/ghostReference.ts';

function makePlayer(overrides: Partial<RacePlayerState>): RacePlayerState {
  return {
    id: 'p_1',
    name: 'Pilote',
    hullColor: '#1162c7',
    sailPrimaryColor: '#ffffff',
    sailAccentColor: '#1162c7',
    sailNumber: '29',
    sailSizeId: '4.5',
    isHost: false,
    connected: true,
    ready: true,
    gridSlot: 0,
    x: 0,
    z: 0,
    vx: 0,
    vz: 0,
    headingRad: 0,
    heelRad: 0,
    boomAngleRad: 0,
    steerRad: 0,
    speedKmh: 0,
    sheetTrim: 0.5,
    luffing: false,
    currentLap: 1,
    nextMarkIndex: 1,
    progressScore: 0,
    finished: false,
    finishTimeSec: null,
    seriesPoints: 0,
    racesCompleted: 0,
    wins: 0,
    lastHeatRank: null,
    lastUpdatedMs: Date.now(),
    ...overrides,
  };
}

describe('Physics Engine — LandYachtSimulation', () => {
  it('accelerates cleanly on a beam reach with sheet trimmed in and stays numerically finite', () => {
    const sim = new LandYachtSimulation();
    sim.wind = { ...sim.wind, speedKts: 16, fromDeg: 270, mode: 'regulier' };
    sim.assistSheet = false;
    sim.x = 0;
    sim.z = 0;
    sim.speedMs = 0.5;
    sim.headingRad = 0; // Heading North -> exact beam reach (90° to West wind)
    sim.input.steer = 0;
    sim.input.sheetTrim = 0.65;

    for (let i = 0; i < 360; i++) {
      sim.step(1 / 60);
    }

    const speedKmh = Math.abs(sim.speedMs) * 3.6;
    assert.ok(Number.isFinite(speedKmh), 'speed must remain finite');
    assert.ok(speedKmh > 18, `expected beam reach speed > 18 km/h, got ${speedKmh.toFixed(1)}`);
    assert.ok(speedKmh < 120, `expected realistic speed < 120 km/h, got ${speedKmh.toFixed(1)}`);
  });

  it('does not accelerate when parked head-to-wind with sheet eased out', () => {
    const sim = new LandYachtSimulation();
    sim.wind = { ...sim.wind, speedKts: 15, fromDeg: 0, mode: 'regulier' };
    sim.assistSheet = false;
    sim.x = 0;
    sim.z = 0;
    sim.speedMs = 0;
    sim.headingRad = 0; // Pointing directly into North wind
    sim.input.steer = 0;
    sim.input.sheetTrim = 0; // Fully eased

    for (let i = 0; i < 180; i++) {
      sim.step(1 / 60);
    }

    const speedKmh = Math.abs(sim.speedMs) * 3.6;
    assert.ok(speedKmh < 2.5, `expected head-to-wind yacht to stay parked, got ${speedKmh.toFixed(2)} km/h`);
  });

  it('soft sand slows the yacht compared to hard packed sand under identical wind', () => {
    const runWithSand = (sand: 'lisse' | 'mou'): number => {
      const sim = new LandYachtSimulation();
      sim.wind = { ...sim.wind, speedKts: 15, fromDeg: 270, mode: 'regulier' };
      sim.sandType = sand;
      sim.assistSheet = false;
      sim.x = 0;
      sim.z = 0;
      sim.speedMs = 1.0;
      sim.headingRad = 0;
      sim.input.steer = 0;
      sim.input.sheetTrim = 0.62;
      for (let i = 0; i < 240; i++) {
        sim.step(1 / 60);
      }
      return Math.abs(sim.speedMs) * 3.6;
    };

    const hardSpeed = runWithSand('lisse');
    const softSpeed = runWithSand('mou');
    assert.ok(
      hardSpeed > softSpeed + 3,
      `expected hard sand (${hardSpeed.toFixed(1)} km/h) to be noticeably faster than soft sand (${softSpeed.toFixed(1)} km/h)`,
    );
  });
});

describe('Courses, Spots & Firestore Schema Synchronicity', () => {
  it('ensures every timed course including ISRR presets is allowlisted in firestore.rules and firebase-blueprint.json', () => {
    const rulesText = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');
    const blueprint = JSON.parse(fs.readFileSync(path.resolve('firebase-blueprint.json'), 'utf8')) as {
      entities: {
        LeaderboardEntry: {
          properties: {
            courseId: { enum: string[] };
          };
        };
      };
    };

    const expectedCourses = ['free', 'test_2', 'test_3', 'banane', 'triangle', 'isrr_banane', 'isrr_trapeze'];
    for (const id of expectedCourses) {
      assert.ok(
        blueprint.entities.LeaderboardEntry.properties.courseId.enum.includes(id),
        `firebase-blueprint.json missing courseId "${id}"`,
      );
      assert.ok(
        rulesText.includes(`'${id}'`),
        `firestore.rules missing courseId "${id}"`,
      );
    }

    assert.ok(COURSE_PRESETS.length >= 4, 'expected at least 4 course presets');
    assert.ok(FRENCH_SPOTS.length >= 7, 'expected 7 French beach spots');
  });

  it('keeps /pilot_profiles/{uid} and school guest tracking guards synced between blueprint and firestore.rules', () => {
    const rulesText = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');
    const blueprint = JSON.parse(fs.readFileSync(path.resolve('firebase-blueprint.json'), 'utf8')) as {
      entities: {
        PilotProfile?: { properties?: { sailSizeId?: { enum?: string[] } } };
        SchoolStage?: { properties?: { allowGuestTracking?: { type?: string } } };
      };
    };

    assert.ok(blueprint.entities.PilotProfile, 'firebase-blueprint.json missing PilotProfile entity');
    assert.deepEqual(blueprint.entities.PilotProfile?.properties?.sailSizeId?.enum, ['2.5', '3.5', '4.5', '6.0']);
    assert.equal(blueprint.entities.SchoolStage?.properties?.allowGuestTracking?.type, 'boolean');

    assert.ok(rulesText.includes('match /pilot_profiles/{uid}'), 'firestore.rules missing /pilot_profiles/{uid}');
    assert.ok(rulesText.includes('isValidPilotProfile'), 'firestore.rules missing isValidPilotProfile');
    assert.ok(rulesText.includes('isValidGuestStudentId'), 'firestore.rules missing isValidGuestStudentId');
    assert.ok(rulesText.includes('stageAllowsGuestTracking'), 'firestore.rules missing stageAllowsGuestTracking');
  });

  it('generates a smooth, monotonic instructor reference ghost across course marks', () => {
    const banane = COURSE_PRESETS.find((c) => c.id === 'banane') ?? COURSE_PRESETS[0];
    const result = buildReferenceGhostForCourse({
      marks: banane.marks,
      laps: 2,
      spawn: { x: banane.marks[0].x, z: banane.marks[0].z, headingRad: 0 },
      windFromDeg: 270,
      targetSpeedMs: 10.5,
    });

    assert.ok(result.samples.length > 30, 'expected dense ghost trajectory samples');
    assert.ok(result.totalTimeSec > 10, `expected realistic multi-lap duration, got ${result.totalTimeSec}s`);
    for (let i = 0; i < result.samples.length; i++) {
      const s = result.samples[i];
      assert.ok(
        Number.isFinite(s.t) &&
          Number.isFinite(s.x) &&
          Number.isFinite(s.z) &&
          Number.isFinite(s.headingRad) &&
          Number.isFinite(s.heelRad) &&
          Number.isFinite(s.boomAngleRad),
        `ghost sample ${i} has non-finite values`,
      );
      if (i > 0) {
        assert.ok(s.t >= result.samples[i - 1].t, 'ghost sample timestamps must be monotonically non-decreasing');
      }
    }
  });
});

describe('Server Security Utilities & Multiplayer Helpers', () => {
  it('generates distinct cryptographic IDs and verifies tokens in constant time', () => {
    const id1 = createCryptographicId('p');
    const id2 = createCryptographicId('p');
    assert.notEqual(id1, id2);
    assert.match(id1, /^p_[0-9a-f]{16}$/);

    const token = createSecretToken(16);
    assert.equal(safeTokenEqual(token, token), true);
    assert.equal(safeTokenEqual(token, `${token}x`), false);
    assert.equal(safeTokenEqual(token, undefined), false);
    assert.equal(safeTokenEqual('', ''), false);
  });

  it('enforces sliding-window rate limits accurately', () => {
    const limiter = new SlidingWindowRateLimiter();
    assert.equal(limiter.allow('chat', 2, 1000, 100), true);
    assert.equal(limiter.allow('chat', 2, 1000, 200), true);
    assert.equal(limiter.allow('chat', 2, 1000, 300), false);
    // After first request expires (> 1100ms), a new slot opens
    assert.equal(limiter.allow('chat', 2, 1000, 1101), true);
  });

  it('rejects implausibly fast race finishes and accepts authoritative race times', () => {
    const startedAt = 10_000;
    const tooFast = validateRaceFinishTime(startedAt, 1.2, 2, startedAt + 1200);
    assert.equal(tooFast.valid, false);

    const legit = validateRaceFinishTime(startedAt, 48.42, 2, startedAt + 48_900);
    assert.equal(legit.valid, true);
    assert.equal(legit.finishTimeSec, 48.42);

    // Client reporting wildly spoofed time gets clamped to server elapsed clock
    const spoofed = validateRaceFinishTime(startedAt, 12.0, 2, startedAt + 50_000);
    assert.equal(spoofed.valid, true);
    assert.equal(spoofed.finishTimeSec, 50);
  });

  it('sanitizes room codes, pilot names, chat, and ranks standings properly', () => {
    assert.equal(sanitizeRoomCode(' ab-12!99 '), 'AB1299');
    assert.equal(sanitizePilotName('   '), 'Pilote CVBM');
    assert.equal(sanitizeChatText('  Bonne   manche !  '), 'Bonne manche !');

    const ranked = sortRaceStandings([
      makePlayer({ id: 'slow', finished: true, finishTimeSec: 64.5, gridSlot: 0 }),
      makePlayer({ id: 'fast', finished: true, finishTimeSec: 52.1, gridSlot: 1 }),
      makePlayer({ id: 'racing', finished: false, progressScore: 150, gridSlot: 2 }),
    ]);
    assert.deepEqual(
      ranked.map((p) => p.id),
      ['fast', 'slow', 'racing'],
    );

    const series = sortSeriesStandings([
      makePlayer({ id: 'b', racesCompleted: 2, seriesPoints: 5, wins: 0 }),
      makePlayer({ id: 'a', racesCompleted: 2, seriesPoints: 2, wins: 2 }),
    ]);
    assert.deepEqual(
      series.map((p) => p.id),
      ['a', 'b'],
    );
  });

  it('validates allowed request origins strictly and rejects foreign or spoofed hosts', async () => {
    const { isAllowedRequestOrigin } = await import('../server/spotifyOAuth.ts');
    assert.equal(isAllowedRequestOrigin('https://app.example.com', 'app.example.com', 'https'), true);
    assert.equal(isAllowedRequestOrigin('http://localhost:3000', 'localhost:3000', 'http'), true);
    assert.equal(isAllowedRequestOrigin('https://evil.example.com', 'app.example.com', 'https'), false);
    assert.equal(isAllowedRequestOrigin('https://app.example.com.evil.com', 'app.example.com', 'https'), false);
    assert.equal(isAllowedRequestOrigin(undefined, 'app.example.com', 'https'), false);
  });
});
