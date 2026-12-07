export type AppUiMode = 'pc' | 'mobile';

export type MobileControlMode = 'gyro_full' | 'gyro_steer' | 'touch';

export type GyroSensitivityPreset = 'doux' | 'precis' | 'vif';

export type GyroStatus =
  | 'idle'
  | 'needs_permission'
  | 'active'
  | 'no_sensor'
  | 'denied';

export interface GyroCalibrationSettings {
  sensitivity: GyroSensitivityPreset;
  invertSteer: boolean;
  calibratedOnce: boolean;
}

export interface GyroReading {
  steer: number; // -1 (left) to +1 (right)
  sheetTrim: number; // 0 (choqué) to 1 (bordé)
  rawSteerDeg: number;
  rawPitchDeg: number;
  neutralSteerDeg: number;
  neutralPitchDeg: number;
  deltaSteerDeg: number;
  deltaPitchDeg: number;
  screenAngle: number;
  hasSignal: boolean;
}

interface DeviceOrientationEventWithPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

const GYRO_SETTINGS_KEY = 'cvbm_gyro_calibration_v2';

export const GYRO_SENSITIVITY_SPECS: Record<
  GyroSensitivityPreset,
  { label: string; hint: string; fullLockDeg: number; deadzoneDeg: number; linearMix: number }
> = {
  doux: {
    label: 'Doux',
    hint: '±30° · Très stable',
    fullLockDeg: 30,
    deadzoneDeg: 2.0,
    linearMix: 0.55,
  },
  precis: {
    label: 'Précis',
    hint: '±22° · Recommandé',
    fullLockDeg: 22,
    deadzoneDeg: 1.4,
    linearMix: 0.68,
  },
  vif: {
    label: 'Vif',
    hint: '±16° · Réactif sport',
    fullLockDeg: 16,
    deadzoneDeg: 1.0,
    linearMix: 0.78,
  },
};

export function loadGyroCalibrationSettings(): GyroCalibrationSettings {
  try {
    const raw = window.localStorage.getItem(GYRO_SETTINGS_KEY);
    if (!raw) {
      return { sensitivity: 'precis', invertSteer: false, calibratedOnce: false };
    }
    const parsed = JSON.parse(raw) as Partial<GyroCalibrationSettings>;
    const sensitivity: GyroSensitivityPreset =
      parsed.sensitivity === 'doux' ||
      parsed.sensitivity === 'precis' ||
      parsed.sensitivity === 'vif'
        ? parsed.sensitivity
        : 'precis';
    return {
      sensitivity,
      invertSteer: Boolean(parsed.invertSteer),
      calibratedOnce: Boolean(parsed.calibratedOnce),
    };
  } catch {
    return { sensitivity: 'precis', invertSteer: false, calibratedOnce: false };
  }
}

export function saveGyroCalibrationSettings(settings: GyroCalibrationSettings): void {
  try {
    window.localStorage.setItem(GYRO_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

export function detectDefaultUiMode(): AppUiMode {
  if (typeof window === 'undefined') return 'pc';
  const narrow = window.innerWidth < 860;
  const coarse =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  return narrow || coarse ? 'mobile' : 'pc';
}

export function supportsIosPermissionPrompt(): boolean {
  if (typeof window === 'undefined') return false;
  const doe = window.DeviceOrientationEvent as unknown as
    | DeviceOrientationEventWithPermission
    | undefined;
  return Boolean(doe && typeof doe.requestPermission === 'function');
}

export function supportsDeviceOrientation(): boolean {
  return typeof window !== 'undefined' && 'DeviceOrientationEvent' in window;
}

export function getScreenAngle(): number {
  if (typeof window === 'undefined') return 0;
  const screenAngle = window.screen?.orientation?.angle;
  if (typeof screenAngle === 'number') return ((screenAngle % 360) + 360) % 360;
  const legacy = (window as unknown as { orientation?: number }).orientation;
  if (typeof legacy === 'number') return ((legacy % 360) + 360) % 360;
  // Fallback using viewport aspect if orientation API is unavailable
  return 0;
}

/**
 * Projects W3C DeviceOrientation Euler angles (beta, gamma) into the continuous 3D UP vector
 * in screen coordinates (sx, sy, sz), completely eliminating Euler gimbal lock near vertical
 * holds (~90° pitch) and 180° axis flips in Landscape mode on both iOS and Android.
 */
function computeScreenTiltDegrees(
  betaDeg: number,
  gammaDeg: number,
  screenAngle: number,
): { steerDeg: number; pitchDeg: number } {
  const b = (betaDeg * Math.PI) / 180;
  const g = (gammaDeg * Math.PI) / 180;

  // Earth +Z (UP) vector expressed in Device frame (Z-X'-Y'' W3C convention):
  //   up_dev = R_y(-g) * R_x(-b) * [0, 0, 1]^T
  const upX = -Math.cos(b) * Math.sin(g);
  const upY = Math.sin(b);
  const upZ = Math.cos(b) * Math.cos(g);

  // Rotate device UP vector into current screen frame (+X right, +Y top, +Z out of screen)
  let sx = upX;
  let sy = upY;
  const sz = upZ;

  if (screenAngle === 90) {
    // Landscape-left (earpiece on left): screen +X = -devY, screen +Y = +devX
    sx = -upY;
    sy = upX;
  } else if (screenAngle === 270) {
    // Landscape-right (earpiece on right): screen +X = +devY, screen +Y = -devX
    sx = upY;
    sy = -upX;
  } else if (screenAngle === 180) {
    sx = -upX;
    sy = -upY;
  }

  // Continuous steering roll angle [-90°..+90°]: tilting phone clockwise / right -> positive
  const steerDeg = (Math.atan2(-sx, Math.hypot(sy, sz)) * 180) / Math.PI;

  // Continuous pitch angle [-180°..+180°]: flat face-up = 0°, vertical upright = +90°
  const pitchDeg = (Math.atan2(sy, sz) * 180) / Math.PI;

  return { steerDeg, pitchDeg };
}

/**
 * Computes shortest signed angular delta (handles any wraparound seamlessly).
 */
function angleDeltaDeg(current: number, reference: number): number {
  let d = current - reference;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}

/**
 * Gimbal-lock-free smartphone tilt controller (iOS + Android, Portrait + Landscape).
 * Features:
 * - 3D UP-vector projection (zero jumps at vertical hold or landscape transitions)
 * - Automatic settling calibration + auto-recenter when screen rotates
 * - Frame-rate independent (dt-normalized) low-pass filtering for crisp precision
 * - Configurable sensitivity presets (Doux / Précis / Vif) and optional axis inversion
 */
export class MobileGyroController {
  private listening = false;
  private listeningAbsolute = false;
  private neutralSteerDeg = 0;
  private neutralPitchDeg = 45;
  private autoCalibSamples: Array<{ steer: number; pitch: number }> = [];
  private needsAutoCalibrate = true;
  private smoothSteer = 0;
  private smoothSheet = 0.5;
  private lastRawSteerDeg = 0;
  private lastRawPitchDeg = 45;
  private lastDeltaSteerDeg = 0;
  private lastDeltaPitchDeg = 0;
  private lastScreenAngle = 0;
  private lastEventTimeMs = 0;
  private signalCount = 0;
  private sensitivity: GyroSensitivityPreset = 'precis';
  private invertSteer = false;
  private onReading?: (reading: GyroReading) => void;
  private onStatusChange?: (status: GyroStatus) => void;
  private noSignalTimer = 0;
  private absoluteFallbackTimer = 0;

  constructor(opts?: {
    sensitivity?: GyroSensitivityPreset;
    invertSteer?: boolean;
    onReading?: (reading: GyroReading) => void;
    onStatusChange?: (status: GyroStatus) => void;
  }) {
    if (opts?.sensitivity) this.sensitivity = opts.sensitivity;
    if (typeof opts?.invertSteer === 'boolean') this.invertSteer = opts.invertSteer;
    this.onReading = opts?.onReading;
    this.onStatusChange = opts?.onStatusChange;
  }

  public setSettings(settings: {
    sensitivity?: GyroSensitivityPreset;
    invertSteer?: boolean;
  }): void {
    if (settings.sensitivity) this.sensitivity = settings.sensitivity;
    if (typeof settings.invertSteer === 'boolean') {
      this.invertSteer = settings.invertSteer;
    }
  }

  public async start(): Promise<GyroStatus> {
    if (!supportsDeviceOrientation()) {
      this.onStatusChange?.('no_sensor');
      return 'no_sensor';
    }

    const doe = window.DeviceOrientationEvent as unknown as
      | DeviceOrientationEventWithPermission
      | undefined;

    if (doe && typeof doe.requestPermission === 'function') {
      try {
        const res = await doe.requestPermission();
        if (res !== 'granted') {
          this.onStatusChange?.('denied');
          return 'denied';
        }
      } catch {
        this.onStatusChange?.('needs_permission');
        return 'needs_permission';
      }
    }

    // If previously listening but never got a signal (e.g. after timeout/retry on iOS), reset cleanly
    if (this.listening && this.signalCount === 0) {
      this.detachListeners();
      this.listening = false;
    }

    if (!this.listening) {
      this.listening = true;
      this.signalCount = 0;
      this.lastEventTimeMs = 0;
      this.lastScreenAngle = getScreenAngle();
      this.needsAutoCalibrate = true;
      this.autoCalibSamples = [];

      window.addEventListener('deviceorientation', this.handleOrientation, true);
      window.addEventListener('orientationchange', this.handleScreenRotate);
      window.screen?.orientation?.addEventListener?.('change', this.handleScreenRotate);

      // Some Android browsers emit deviceorientationabsolute instead of deviceorientation
      window.clearTimeout(this.absoluteFallbackTimer);
      this.absoluteFallbackTimer = window.setTimeout(() => {
        if (this.listening && this.signalCount === 0 && !this.listeningAbsolute) {
          this.listeningAbsolute = true;
          window.addEventListener(
            'deviceorientationabsolute' as keyof WindowEventMap,
            this.handleOrientation as EventListener,
            true,
          );
        }
      }, 900);

      window.clearTimeout(this.noSignalTimer);
      this.noSignalTimer = window.setTimeout(() => {
        if (this.listening && this.signalCount === 0) {
          this.onStatusChange?.('no_sensor');
        }
      }, 2600);
    }

    this.onStatusChange?.(this.signalCount > 0 ? 'active' : 'idle');
    return this.signalCount > 0 ? 'active' : 'idle';
  }

  public stop(): void {
    if (this.listening) {
      this.listening = false;
      this.detachListeners();
    }
    window.clearTimeout(this.noSignalTimer);
    window.clearTimeout(this.absoluteFallbackTimer);
    this.signalCount = 0;
    this.smoothSteer = 0;
    this.lastDeltaSteerDeg = 0;
    this.lastDeltaPitchDeg = 0;
  }

  private detachListeners(): void {
    window.removeEventListener('deviceorientation', this.handleOrientation, true);
    if (this.listeningAbsolute) {
      this.listeningAbsolute = false;
      window.removeEventListener(
        'deviceorientationabsolute' as keyof WindowEventMap,
        this.handleOrientation as EventListener,
        true,
      );
    }
    window.removeEventListener('orientationchange', this.handleScreenRotate);
    window.screen?.orientation?.removeEventListener?.('change', this.handleScreenRotate);
  }

  /**
   * Immediately captures current phone angle as straight-ahead / neutral sheet zero.
   */
  public calibrateNeutral(): void {
    this.neutralSteerDeg = this.lastRawSteerDeg;
    this.neutralPitchDeg = this.lastRawPitchDeg;
    this.needsAutoCalibrate = false;
    this.autoCalibSamples = [];
    this.smoothSteer = 0;
    this.lastDeltaSteerDeg = 0;
    this.lastDeltaPitchDeg = 0;
    this.emitReading();
  }

  public getReading(): GyroReading {
    return {
      steer: this.smoothSteer,
      sheetTrim: this.smoothSheet,
      rawSteerDeg: this.lastRawSteerDeg,
      rawPitchDeg: this.lastRawPitchDeg,
      neutralSteerDeg: this.neutralSteerDeg,
      neutralPitchDeg: this.neutralPitchDeg,
      deltaSteerDeg: this.lastDeltaSteerDeg,
      deltaPitchDeg: this.lastDeltaPitchDeg,
      screenAngle: this.lastScreenAngle,
      hasSignal: this.signalCount > 0,
    };
  }

  private emitReading(): void {
    this.onReading?.(this.getReading());
  }

  private handleScreenRotate = (): void => {
    // When pilot rotates phone between Portrait and Landscape, re-zero smoothly so steering never locks!
    this.lastScreenAngle = getScreenAngle();
    this.needsAutoCalibrate = true;
    this.autoCalibSamples = [];
    this.smoothSteer = 0;
  };

  private handleOrientation = (ev: DeviceOrientationEvent): void => {
    if (ev.beta === null || ev.gamma === null) return;
    if (!Number.isFinite(ev.beta) || !Number.isFinite(ev.gamma)) return;

    const now = performance.now();
    const dt =
      this.lastEventTimeMs > 0
        ? Math.max(0.004, Math.min(0.12, (now - this.lastEventTimeMs) / 1000))
        : 0.016;
    this.lastEventTimeMs = now;

    const angle = getScreenAngle();
    if (angle !== this.lastScreenAngle) {
      this.lastScreenAngle = angle;
      this.needsAutoCalibrate = true;
      this.autoCalibSamples = [];
    }

    const { steerDeg, pitchDeg } = computeScreenTiltDegrees(ev.beta, ev.gamma, angle);

    this.lastRawSteerDeg = steerDeg;
    this.lastRawPitchDeg = pitchDeg;

    if (this.signalCount === 0) {
      window.clearTimeout(this.noSignalTimer);
      this.onStatusChange?.('active');
    }
    this.signalCount++;

    // Average the first 5 stable frames for clean auto-zero (avoids 1-frame tap spike)
    if (this.needsAutoCalibrate) {
      this.autoCalibSamples.push({ steer: steerDeg, pitch: pitchDeg });
      const count = this.autoCalibSamples.length;
      let sumS = 0;
      let sumP = 0;
      for (let i = 0; i < count; i++) {
        sumS += this.autoCalibSamples[i].steer;
        sumP += this.autoCalibSamples[i].pitch;
      }
      this.neutralSteerDeg = sumS / count;
      this.neutralPitchDeg = sumP / count;
      if (count >= 5) {
        this.needsAutoCalibrate = false;
      }
    }

    const spec = GYRO_SENSITIVITY_SPECS[this.sensitivity];
    const rawDeltaSteer = angleDeltaDeg(steerDeg, this.neutralSteerDeg);
    const deltaSteer = this.invertSteer ? -rawDeltaSteer : rawDeltaSteer;
    const deltaPitch = angleDeltaDeg(pitchDeg, this.neutralPitchDeg);

    this.lastDeltaSteerDeg = deltaSteer;
    this.lastDeltaPitchDeg = deltaPitch;

    let targetSteer = 0;
    const absSteer = Math.abs(deltaSteer);
    if (absSteer > spec.deadzoneDeg) {
      const effectiveRange = Math.max(8, spec.fullLockDeg - spec.deadzoneDeg);
      const clamped = Math.min(1, (absSteer - spec.deadzoneDeg) / effectiveRange);
      // Responsive linear core + gentle quadratic precision curve
      const curved = clamped * spec.linearMix + clamped * clamped * (1 - spec.linearMix);
      targetSteer = Math.sign(deltaSteer) * curved;
    }

    // Sheet trim: lifting top of phone toward pilot (+20°) -> border (1.0),
    // tilting away (-20°) -> choquer (0.0)
    const targetSheet = Math.max(0, Math.min(1, 0.5 + deltaPitch / 40));

    // Frame-rate independent exponential smoothing (crisp 55ms steer, 85ms sheet on 20Hz..120Hz phones)
    const steerAlpha = 1 - Math.exp(-dt / 0.055);
    const sheetAlpha = 1 - Math.exp(-dt / 0.085);

    this.smoothSteer += (targetSteer - this.smoothSteer) * steerAlpha;
    if (Math.abs(this.smoothSteer) < 0.004 && targetSteer === 0) {
      this.smoothSteer = 0;
    }
    this.smoothSheet += (targetSheet - this.smoothSheet) * sheetAlpha;

    this.emitReading();
  };
}
