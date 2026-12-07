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
}

export interface GyroReading {
  steer: number; // -1 (left) to +1 (right)
  sheetTrim: number; // 0 (choqué) to 1 (bordé)
  rawSteerDeg: number;
  rawPitchDeg: number;
  screenAngle: number;
  hasSignal: boolean;
}

interface DeviceOrientationEventWithPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

const GYRO_SETTINGS_KEY = 'cvbm_gyro_settings_v3';

export const GYRO_SENSITIVITY_SPECS: Record<
  GyroSensitivityPreset,
  { label: string; hint: string; fullLockDeg: number; deadzoneDeg: number; linearMix: number }
> = {
  doux: {
    label: 'Doux',
    hint: 'Calme',
    fullLockDeg: 28,
    deadzoneDeg: 2.0,
    linearMix: 0.58,
  },
  precis: {
    label: 'Précis',
    hint: 'Équilibré',
    fullLockDeg: 21,
    deadzoneDeg: 1.5,
    linearMix: 0.7,
  },
  vif: {
    label: 'Vif',
    hint: 'Sport',
    fullLockDeg: 15,
    deadzoneDeg: 1.1,
    linearMix: 0.8,
  },
};

export function loadGyroCalibrationSettings(): GyroCalibrationSettings {
  try {
    const raw = window.localStorage.getItem(GYRO_SETTINGS_KEY);
    if (!raw) {
      return { sensitivity: 'precis', invertSteer: false };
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
    };
  } catch {
    return { sensitivity: 'precis', invertSteer: false };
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
  return 0;
}

/**
 * Computes true, full-gain steering tilt relative to Earth's natural horizontal (0° = level!),
 * across BOTH Portrait and Landscape holds at any pitch angle (flat, 45°, or upright 90°).
 *
 * - Landscape (90° / 270°): 3D gravity vector gives exact 1:1 steering-wheel angle with zero gimbal lock.
 * - Portrait (0° / 180°): uses un-attenuated wrist roll (gamma) up to 60° pitch so tilting at a natural
 *   45°–65° hold never loses gain, then smoothly blends into the gimbal-lock-free 3D gravity roll
 *   between 60° and 78° pitch so vertical holds never jump or flip.
 */
function computeNaturalTiltDegrees(
  betaDeg: number,
  gammaDeg: number,
  screenAngle: number,
): { steerDeg: number; pitchDeg: number } {
  const b = (betaDeg * Math.PI) / 180;
  const g = (gammaDeg * Math.PI) / 180;

  // Earth +Z (UP) expressed in Device frame (W3C Z-X'-Y'' convention)
  const upX = -Math.cos(b) * Math.sin(g);
  const upY = Math.sin(b);
  const upZ = Math.cos(b) * Math.cos(g);

  let sx = upX;
  let sy = upY;
  const sz = upZ;

  if (screenAngle === 90) {
    sx = -upY;
    sy = upX;
  } else if (screenAngle === 270) {
    sx = upY;
    sy = -upX;
  } else if (screenAngle === 180) {
    sx = -upX;
    sy = -upY;
  }

  // Gimbal-lock-free gravity roll in screen plane (level = 0°, right tilt = +)
  const gravitySteerDeg = (Math.atan2(-sx, Math.hypot(sy, sz)) * 180) / Math.PI;
  const pitchDeg = (Math.atan2(sy, sz) * 180) / Math.PI;

  // Landscape: gravity roll is already exact 1:1 at every pitch angle
  if (screenAngle === 90 || screenAngle === 270) {
    return { steerDeg: gravitySteerDeg, pitchDeg };
  }

  // Portrait: avoid cos(beta) shrinkage during natural 35°–70° wrist banking
  // while smoothly handing off to gimbal-lock-free gravity roll near vertical (60°–78°).
  const absBeta = Math.abs(betaDeg);
  const bankSteerDeg = screenAngle === 180 ? -gammaDeg : gammaDeg;
  if (absBeta <= 60) {
    return { steerDeg: bankSteerDeg, pitchDeg };
  }
  if (absBeta >= 78) {
    return { steerDeg: gravitySteerDeg, pitchDeg };
  }
  const t = (absBeta - 60) / 18;
  // Blend safely only when both share sign; otherwise trust gravitySteerDeg
  const blended =
    Math.sign(bankSteerDeg) === Math.sign(gravitySteerDeg) || Math.abs(gravitySteerDeg) < 4
      ? bankSteerDeg * (1 - t) + gravitySteerDeg * t
      : gravitySteerDeg;
  return { steerDeg: blended, pitchDeg };
}

function angleDeltaDeg(current: number, reference: number): number {
  let d = current - reference;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}

/**
 * Speed-adaptive precision shaping: keeps full snappy turn authority at low speeds
 * (buoy roundings & restarts) while softening small center movements at high speeds
 * (> 32 km/h) so straight reaches feel rock-steady.
 */
export function shapeGyroSteerForSpeed(rawSteer: number, speedKmh: number): number {
  const abs = Math.abs(rawSteer);
  if (abs < 0.001) return 0;
  // 0 at <= 18 km/h (full agility), smoothly up to 1 at >= 52 km/h (high-speed stability)
  const highSpeedFactor = Math.max(0, Math.min(1, (speedKmh - 18) / 34));
  const exponent = 1 + highSpeedFactor * 0.65; // 1.0 (agile) -> 1.65 (fine center at high speed)
  return Math.sign(rawSteer) * Math.pow(abs, exponent);
}

/**
 * Zero-calibration smartphone tilt controller (iOS + Android, Portrait + Landscape).
 * Steering is ALWAYS anchored to Earth's true horizontal (0° = phone level), so the pilot
 * never needs to press "Zero" or go through a calibration screen!
 */
export class MobileGyroController {
  private listening = false;
  private listeningAbsolute = false;
  private neutralSteerOffsetDeg = 0;
  private neutralPitchDeg = 48;
  private pitchCalibSamples: number[] = [];
  private needsAutoPitch = true;
  private smoothSteer = 0;
  private smoothSheet = 0.5;
  private lastRawSteerDeg = 0;
  private lastRawPitchDeg = 48;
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

    if (this.listening && this.signalCount === 0) {
      this.detachListeners();
      this.listening = false;
    }

    if (!this.listening) {
      this.listening = true;
      this.signalCount = 0;
      this.lastEventTimeMs = 0;
      this.lastScreenAngle = getScreenAngle();
      this.needsAutoPitch = true;
      this.pitchCalibSamples = [];

      window.addEventListener('deviceorientation', this.handleOrientation, true);
      window.addEventListener('orientationchange', this.handleScreenRotate);
      window.screen?.orientation?.addEventListener?.('change', this.handleScreenRotate);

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
      }, 750);

      window.clearTimeout(this.noSignalTimer);
      this.noSignalTimer = window.setTimeout(() => {
        if (this.listening && this.signalCount === 0) {
          this.onStatusChange?.('no_sensor');
        }
      }, 1900);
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
   * Optional manual calibration from Settings (captures current tilt as 0°).
   */
  public calibrateNeutral(): void {
    this.neutralSteerOffsetDeg = this.lastRawSteerDeg;
    this.neutralPitchDeg = this.lastRawPitchDeg;
    this.needsAutoPitch = false;
    this.pitchCalibSamples = [];
    this.smoothSteer = 0;
    this.onReading?.(this.getReading());
  }

  /**
   * Resets steering back to Earth's natural horizontal (0°).
   */
  public resetNeutralToHorizontal(): void {
    this.neutralSteerOffsetDeg = 0;
    this.needsAutoPitch = true;
    this.pitchCalibSamples = [];
    this.smoothSteer = 0;
    this.onReading?.(this.getReading());
  }

  public getReading(): GyroReading {
    return {
      steer: this.smoothSteer,
      sheetTrim: this.smoothSheet,
      rawSteerDeg: this.lastRawSteerDeg,
      rawPitchDeg: this.lastRawPitchDeg,
      screenAngle: this.lastScreenAngle,
      hasSignal: this.signalCount > 0,
    };
  }

  private handleScreenRotate = (): void => {
    this.lastScreenAngle = getScreenAngle();
    this.needsAutoPitch = true;
    this.pitchCalibSamples = [];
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
      this.needsAutoPitch = true;
      this.pitchCalibSamples = [];
    }

    const { steerDeg, pitchDeg } = computeNaturalTiltDegrees(ev.beta, ev.gamma, angle);

    this.lastRawSteerDeg = steerDeg;
    this.lastRawPitchDeg = pitchDeg;

    if (this.signalCount === 0) {
      window.clearTimeout(this.noSignalTimer);
      this.onStatusChange?.('active');
    }
    this.signalCount++;

    // Silently settle neutral viewing pitch for optional gyro_full sail control
    if (this.needsAutoPitch) {
      this.pitchCalibSamples.push(pitchDeg);
      let sum = 0;
      for (let i = 0; i < this.pitchCalibSamples.length; i++) {
        sum += this.pitchCalibSamples[i];
      }
      this.neutralPitchDeg = sum / this.pitchCalibSamples.length;
      if (this.pitchCalibSamples.length >= 6) {
        this.needsAutoPitch = false;
      }
    }

    // Steering defaults to natural gravity horizontal (0°), with optional manual offset from Settings
    const spec = GYRO_SENSITIVITY_SPECS[this.sensitivity];
    const deltaSteer = angleDeltaDeg(steerDeg, this.neutralSteerOffsetDeg);
    const signedSteerDeg = this.invertSteer ? -deltaSteer : deltaSteer;
    const absSteer = Math.abs(signedSteerDeg);

    let targetSteer = 0;
    if (absSteer > spec.deadzoneDeg) {
      const effectiveRange = Math.max(8, spec.fullLockDeg - spec.deadzoneDeg);
      const clamped = Math.min(1, (absSteer - spec.deadzoneDeg) / effectiveRange);
      const curved = clamped * spec.linearMix + clamped * clamped * (1 - spec.linearMix);
      targetSteer = Math.sign(signedSteerDeg) * curved;
    }

    // Optional sheet trim (when user explicitly selects gyro_full + manual sail)
    const deltaPitch = angleDeltaDeg(pitchDeg, this.neutralPitchDeg);
    const targetSheet = Math.max(0, Math.min(1, 0.5 + deltaPitch / 40));

    // Crisp dt-normalized filter (48ms steer response across 20Hz..120Hz phones)
    const steerAlpha = 1 - Math.exp(-dt / 0.048);
    const sheetAlpha = 1 - Math.exp(-dt / 0.085);

    this.smoothSteer += (targetSteer - this.smoothSteer) * steerAlpha;
    if (Math.abs(this.smoothSteer) < 0.004 && targetSteer === 0) {
      this.smoothSteer = 0;
    }
    this.smoothSheet += (targetSheet - this.smoothSheet) * sheetAlpha;

    this.onReading?.(this.getReading());
  };
}
