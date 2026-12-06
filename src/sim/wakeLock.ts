/**
 * Screen Wake Lock Manager (iOS Safari + Android Chrome safe)
 * Prevents smartphones and tablets from dimming or locking the screen
 * during gyroscope / touch land-yacht sessions without stealing iOS
 * Safari's transient user activation from DeviceOrientationEvent.requestPermission().
 */

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
}

type WakeLockNavigator = {
  wakeLock?: {
    request?: (type: 'screen') => Promise<WakeLockSentinelLike>;
  };
};

export class ScreenWakeLockManager {
  private sentinel: WakeLockSentinelLike | null = null;
  private wanted = false;
  private requesting = false;
  private retryTimer: number | null = null;

  constructor() {
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
    // Use passive click (NEVER pointerdown) with a short defer so iOS Safari's
    // DeviceOrientationEvent.requestPermission() always gets first claim on the tap gesture.
    if (typeof window !== 'undefined') {
      window.addEventListener('click', this.handleDeferredGesture, { passive: true });
    }
  }

  public static isSupported(): boolean {
    if (typeof navigator === 'undefined') return false;
    const nav = navigator as unknown as WakeLockNavigator;
    return Boolean(nav.wakeLock && typeof nav.wakeLock.request === 'function');
  }

  public isActive(): boolean {
    return Boolean(this.sentinel && !this.sentinel.released);
  }

  /** Enable or disable wake lock keeping the screen awake while driving */
  public setWanted(active: boolean, deferMs = 0): void {
    this.wanted = active;
    if (this.retryTimer !== null) {
      window.clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    if (active) {
      if (deferMs > 0 && typeof window !== 'undefined') {
        this.retryTimer = window.setTimeout(() => {
          this.retryTimer = null;
          void this.acquire();
        }, deferMs);
      } else {
        void this.acquire();
      }
    } else {
      void this.release();
    }
  }

  public async acquire(): Promise<boolean> {
    if (!this.wanted || !ScreenWakeLockManager.isSupported()) return false;
    if (this.sentinel && !this.sentinel.released) return true;
    if (this.requesting) return false;
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return false;

    this.requesting = true;
    try {
      const nav = navigator as unknown as WakeLockNavigator;
      const lock = await nav.wakeLock?.request?.('screen');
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
      // Browser may reject if battery saver is on, iOS < 16.4, or gesture required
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

  private handleDeferredGesture = (): void => {
    if (!this.wanted || (this.sentinel && !this.sentinel.released)) return;
    if (this.retryTimer !== null) return;
    this.retryTimer = window.setTimeout(() => {
      this.retryTimer = null;
      void this.acquire();
    }, 180);
  };

  public dispose(): void {
    this.wanted = false;
    if (this.retryTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('click', this.handleDeferredGesture);
    }
    void this.release();
  }
}
