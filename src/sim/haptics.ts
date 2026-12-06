/**
 * Lightweight Android Haptics helper using the standard Web Vibration API.
 * On iOS Safari (where navigator.vibrate is absent), all calls safely no-op
 * while Web Audio cues carry the full tactile feedback on iPhone.
 */

function pulse(pattern: number | number[]): void {
  try {
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.vibrate === 'function'
    ) {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore restricted/unsupported vibration contexts
  }
}

export function vibrateCountdownTick(): void {
  pulse(22);
}

export function vibrateGo(): void {
  pulse([38, 35, 70]);
}

export function vibrateBuoy(ahead: boolean | null): void {
  if (ahead === true) {
    pulse([24, 28, 36]);
  } else {
    pulse(28);
  }
}

export function vibrateTwoWheelRecord(): void {
  pulse([20, 30, 45]);
}

export function vibrateFinish(hasMedal: boolean): void {
  pulse(hasMedal ? [45, 40, 45, 40, 95] : [45, 45, 70]);
}
