export type AppUiMode = 'pc' | 'mobile' | 'novice';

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

const GYRO_SETTINGS_KEY = 'cvbm_gyro_settings_v4';

export const GYRO_SENSITIVITY_SPECS: Record<
  GyroSensitivityPreset,
  { label: string; hint: string; rangeDeg: number; deadzoneDeg: number }
> = {
  doux: {
    label: 'Doux',
    hint: 'Calme',
    rangeDeg: 34,
    deadzoneDeg: 3.0,
  },
  precis: {
    label: 'Normal',
    hint: 'V1 origine',
    rangeDeg: 26,
    deadzoneDeg: 2.5,
  },
  vif: {
    label: 'Vif',
    hint: 'Sport',
    rangeDeg: 18,
    deadzoneDeg: 1.5,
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

function getScreenAngle(): number {
  if (typeof window === 'undefined') return 0;
  const screenAngle = window.screen?.orientation?.angle;
  if (typeof screenAngle === 'number') return ((screenAngle % 360) + 360) % 360;
  const legacy = (window as unknown as { orientation?: number }).orientation;
  if (typeof legacy === 'number') return ((legacy % 360) + 360) % 360;
  return 0;
}

/**
 * Restored V1 smartphone tilt controller (DeviceOrientationEvent) across Portrait and Landscape:
 * - Tilt left/right -> steer (-1..+1)
 * - Tilt/lift top of phone toward pilot -> border (sheet in), lower away -> choquer (ease out)
 * - Automatic neutral calibration on start & screen rotation + one-tap Zéro recenter
 */
export class MobileGyroController {
  private listening = false;
  private listeningAbsolute = false;
  private neutralSteerDeg = 0;
  private neutralPitchDeg = 42;
  private needsAutoCalibrate = true;
  private recalibrateReadyAtMs = 0;
  private smoothSteer = 0;
  private smoothSheet = 0.5;
  private lastRawSteerDeg = 0;
  private lastRawPitchDeg = 42;
  private lastScreenAngle = 0;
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
      this.lastScreenAngle = getScreenAngle();
      this.needsAutoCalibrate = true;

      window.addEventListener('deviceorientation', this.handleOrientation, true);
      window.addEventListener('orientationchange', this.handleScreenRotate);
      window.screen?.orientation?.addEventListener?.('change', this.handleScreenRotate);

      // Android fallback for browsers emitting deviceorientationabsolute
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
      }, 2400);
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

  public calibrateNeutral(): void {
    this.neutralSteerDeg = this.lastRawSteerDeg;
    this.neutralPitchDeg = this.lastRawPitchDeg;
    this.needsAutoCalibrate = false;
    this.recalibrateReadyAtMs = 0;
    this.smoothSteer = 0;
    this.onReading?.(this.getReading());
  }

  public resetNeutralToHorizontal(): void {
    this.neutralSteerDeg = 0;
    this.neutralPitchDeg = this.lastRawPitchDeg;
    this.needsAutoCalibrate = false;
    this.smoothSteer = 0;
    this.onReading?.(this.getReading());
  }

  /**
   * Re-anchors pitch neutral so the phone's current tilt matches a user-chosen touch sheetTrim.
   * Prevents gyro_full from snapping the sail back when using the vertical touch sail slider.
   */
  public syncSheetTrim(trim: number): void {
    const clamped = Math.max(0, Math.min(1, trim));
    this.smoothSheet = clamped;
    this.neutralPitchDeg = this.lastRawPitchDeg - (clamped - 0.5) * 44;
    this.needsAutoCalibrate = false;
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
    this.needsAutoCalibrate = true;
    // Wait briefly so the user finishes rotating their hands before locking the new neutral angle
    this.recalibrateReadyAtMs = performance.now() + 380;
    this.smoothSteer = 0;
  };

  private handleOrientation = (ev: DeviceOrientationEvent): void => {
    if (ev.beta === null || ev.gamma === null) return;

    const beta = ev.beta; // front-back tilt [-180, 180]
    const gamma = ev.gamma; // left-right tilt [-90, 90]
    const angle = getScreenAngle();

    if (angle !== this.lastScreenAngle) {
      this.lastScreenAngle = angle;
      this.needsAutoCalibrate = true;
      this.recalibrateReadyAtMs = performance.now() + 380;
      this.smoothSteer = 0;
    }

    // Exact V1 screen-relative axis mapping: turn phone right -> +, lift toward pilot -> border +
    let steerDeg = gamma;
    let pitchDeg = beta;

    if (angle === 90) {
      // Landscape-left (home/USB on right): beta tilts steering wheel, -gamma pitches screen
      steerDeg = beta;
      pitchDeg = -gamma;
    } else if (angle === 270) {
      // Landscape-right (home/USB on left)
      steerDeg = -beta;
      pitchDeg = gamma;
    } else if (angle === 180) {
      steerDeg = -gamma;
      pitchDeg = -beta;
    }

    this.lastRawSteerDeg = steerDeg;
    this.lastRawPitchDeg = pitchDeg;

    if (this.signalCount === 0) {
      window.clearTimeout(this.noSignalTimer);
      this.onStatusChange?.('active');
    }
    this.signalCount++;

    if (this.needsAutoCalibrate) {
      if (performance.now() < this.recalibrateReadyAtMs) {
        this.smoothSteer = 0;
        this.onReading?.({
          steer: 0,
          sheetTrim: this.smoothSheet,
          rawSteerDeg: steerDeg,
          rawPitchDeg: pitchDeg,
          screenAngle: angle,
          hasSignal: true,
        });
        return;
      }
      this.neutralSteerDeg = steerDeg;
      this.neutralPitchDeg = pitchDeg;
      this.needsAutoCalibrate = false;
      this.recalibrateReadyAtMs = 0;
    }

    // Steering: V1 feel (±28° from neutral = full steer, calm 2.5° deadzone in Normal)
    const spec = GYRO_SENSITIVITY_SPECS[this.sensitivity];
    const rawDeltaSteer = steerDeg - this.neutralSteerDeg;
    const deltaSteer = this.invertSteer ? -rawDeltaSteer : rawDeltaSteer;
    let targetSteer = 0;
    if (Math.abs(deltaSteer) > spec.deadzoneDeg) {
      const mag = (Math.abs(deltaSteer) - spec.deadzoneDeg) / spec.rangeDeg;
      const clamped = Math.min(1, mag);
      targetSteer = Math.sign(deltaSteer) * (clamped * 0.45 + clamped * clamped * 0.55);
    }

    // Sheet trim: tilting/lifting phone toward pilot (+22°) -> border (1.0),
    // tilting away (-22°) -> choquer (0.0)
    const deltaPitch = pitchDeg - this.neutralPitchDeg;
    const targetSheet = Math.max(0, Math.min(1, 0.5 + deltaPitch / 44));

    // Smooth V1 low-pass filter to eliminate micro hand shake
    this.smoothSteer += (targetSteer - this.smoothSteer) * 0.24;
    this.smoothSheet += (targetSheet - this.smoothSheet) * 0.18;

    this.onReading?.({
      steer: this.smoothSteer,
      sheetTrim: this.smoothSheet,
      rawSteerDeg: steerDeg,
      rawPitchDeg: pitchDeg,
      screenAngle: angle,
      hasSignal: true,
    });
  };
}
