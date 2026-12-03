/**
 * Screen Wake Lock Manager
 * Prevents smartphones and tablets from dimming or locking the screen
 * during gyroscope / touch land-yacht sessions.
 */

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
}

type WakeLockNavigator = {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>;
  };
};

export class ScreenWakeLockManager {
  private sentinel: WakeLockSentinelLike | null = null;
  private wanted = false;
  private requesting = false;

  constructor() {
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('pointerdown', this.handleUserGesture, { passive: true });
    }
  }

  public static isSupported(): boolean {
    return typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  }

  public isActive(): boolean {
    return Boolean(this.sentinel && !this.sentinel.released);
  }

  /** Enable or disable wake lock keeping the screen awake while driving */
  public setWanted(active: boolean): void {
    this.wanted = active;
    if (active) {
      void this.acquire();
    } else {
      void this.release();
    }
  }

  /** Call directly inside a user tap/click handler for best iOS Safari compatibility */
  public async acquire(): Promise<boolean> {
    if (!this.wanted || !ScreenWakeLockManager.isSupported()) return false;
    if (this.sentinel && !this.sentinel.released) return true;
    if (this.requesting) return false;
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return false;

    this.requesting = true;
    try {
      const nav = navigator as unknown as WakeLockNavigator;
      const lock = await nav.wakeLock?.request('screen');
      if (!lock) return false;
      if (!this.wanted) {
        await lock.release().catch(() => {});
        return false;
      }
      this.sentinel = lock;
      lock.addEventListener?.('release', () => {
        if (this.sentinel === lock) {
          this.sentinel = null;
        }
      });
      return true;
    } catch {
      // Browser may reject if battery saver is on or gesture required — retried on next tap
      return false;
    } finally {
      this.requesting = false;
    }
  }

  public async release(): Promise<void> {
    const current = this.sentinel;
    this.sentinel = null;
    if (current && !current.released) {
      try {
        await current.release();
      } catch {
        // ignore release errors
      }
    }
  }

  private handleVisibilityChange = (): void => {
    if (this.wanted && document.visibilityState === 'visible') {
      void this.acquire();
    }
  };

  private handleUserGesture = (): void => {
    if (this.wanted && (!this.sentinel || this.sentinel.released)) {
      void this.acquire();
    }
  };

  public dispose(): void {
    this.wanted = false;
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('pointerdown', this.handleUserGesture);
    }
    void this.release();
  }
}
