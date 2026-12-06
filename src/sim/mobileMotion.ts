export type AppUiMode = 'pc' | 'mobile';

export type MobileControlMode = 'gyro_full' | 'gyro_steer' | 'touch';

export type GyroStatus =
  | 'idle'
  | 'needs_permission'
  | 'active'
  | 'no_sensor'
  | 'denied';

export interface GyroReading {
  steer: number; // -1 (left) to +1 (right)
  sheetTrim: number; // 0 (choqué) to 1 (bordé)
  rawSteerDeg: number;
  rawPitchDeg: number;
  hasSignal: boolean;
}

interface DeviceOrientationEventWithPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>;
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
 * Normalizes smartphone tilt (DeviceOrientationEvent) across Portrait and Landscape
 * into smooth land-yacht steering (-1..+1) and sail sheet trim (0..1), with one-tap
 * neutral zero-calibration and low-pass tremor filtering.
 */
export class MobileGyroController {
  private listening = false;
  private neutralSteerDeg = 0;
  private neutralPitchDeg = 42;
  private needsAutoCalibrate = true;
  private smoothSteer = 0;
  private smoothSheet = 0.5;
  private lastRawSteerDeg = 0;
  private lastRawPitchDeg = 42;
  private signalCount = 0;
  private onReading?: (reading: GyroReading) => void;
  private onStatusChange?: (status: GyroStatus) => void;
  private noSignalTimer = 0;

  constructor(opts?: {
    onReading?: (reading: GyroReading) => void;
    onStatusChange?: (status: GyroStatus) => void;
  }) {
    this.onReading = opts?.onReading;
    this.onStatusChange = opts?.onStatusChange;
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

    // If previously listening but never got a signal (e.g. after timeout/retry on iOS), reset listener cleanly
    if (this.listening && this.signalCount === 0) {
      window.removeEventListener('deviceorientation', this.handleOrientation, true);
      this.listening = false;
    }

    if (!this.listening) {
      this.listening = true;
      this.signalCount = 0;
      this.needsAutoCalibrate = true;
      window.addEventListener('deviceorientation', this.handleOrientation, true);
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
      window.removeEventListener('deviceorientation', this.handleOrientation, true);
    }
    window.clearTimeout(this.noSignalTimer);
    this.signalCount = 0;
    this.smoothSteer = 0;
  }

  public calibrateNeutral(): void {
    this.neutralSteerDeg = this.lastRawSteerDeg;
    this.neutralPitchDeg = this.lastRawPitchDeg;
    this.needsAutoCalibrate = false;
  }

  public getReading(): GyroReading {
    return {
      steer: this.smoothSteer,
      sheetTrim: this.smoothSheet,
      rawSteerDeg: this.lastRawSteerDeg,
      rawPitchDeg: this.lastRawPitchDeg,
      hasSignal: this.signalCount > 0,
    };
  }

  private handleOrientation = (ev: DeviceOrientationEvent): void => {
    if (ev.beta === null || ev.gamma === null) return;

    const beta = ev.beta; // front-back tilt [-180, 180]
    const gamma = ev.gamma; // left-right tilt [-90, 90]
    const angle = getScreenAngle();

    // Map device axes cleanly to screen-relative steering (turn phone right -> +)
    // and pitching (lift/tilt top of phone toward pilot -> border / sheet in +).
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
      this.onStatusChange?.('active');
    }
    this.signalCount++;

    if (this.needsAutoCalibrate) {
      this.neutralSteerDeg = steerDeg;
      this.neutralPitchDeg = pitchDeg;
      this.needsAutoCalibrate = false;
    }

    // Steering: ±28° from neutral = full steer, with a calm 2.5° deadzone
    const deltaSteer = steerDeg - this.neutralSteerDeg;
    const deadSteer = 2.5;
    let targetSteer = 0;
    if (Math.abs(deltaSteer) > deadSteer) {
      const mag = (Math.abs(deltaSteer) - deadSteer) / 26;
      const clamped = Math.min(1, mag);
      // Slight quadratic curve for ultra-precise straight-line sailing
      targetSteer = Math.sign(deltaSteer) * (clamped * 0.45 + clamped * clamped * 0.55);
    }

    // Sheet trim: tilting/lifting phone toward pilot (+22°) -> border (1.0),
    // tilting away (-22°) -> choquer (0.0)
    const deltaPitch = pitchDeg - this.neutralPitchDeg;
    const targetSheet = Math.max(0, Math.min(1, 0.5 + deltaPitch / 44));

    // Smooth low-pass filter to eliminate micro hand shake
    this.smoothSteer += (targetSteer - this.smoothSteer) * 0.24;
    this.smoothSheet += (targetSheet - this.smoothSheet) * 0.18;

    this.onReading?.({
      steer: this.smoothSteer,
      sheetTrim: this.smoothSheet,
      rawSteerDeg: steerDeg,
      rawPitchDeg: pitchDeg,
      hasSignal: true,
    });
  };
}
