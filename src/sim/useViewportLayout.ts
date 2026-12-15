import { useEffect, useState } from 'react';

export interface ViewportLayout {
  width: number;
  height: number;
  isPortrait: boolean;
  /** True on smartphones held horizontally (wide aspect, low height <= 500px) */
  isShortLandscape: boolean;
  /** True on narrow phones in portrait (<= 410px wide) */
  isNarrowPortrait: boolean;
}

function readViewportLayout(): ViewportLayout {
  if (typeof window === 'undefined') {
    return {
      width: 1280,
      height: 800,
      isPortrait: false,
      isShortLandscape: false,
      isNarrowPortrait: false,
    };
  }
  const vv = window.visualViewport;
  const width = Math.round(vv?.width ?? window.innerWidth);
  const height = Math.round(vv?.height ?? window.innerHeight);
  const isPortrait = height > width;
  const isShortLandscape = width > height && height <= 500;
  const isNarrowPortrait = isPortrait && width <= 420;
  return {
    width,
    height,
    isPortrait,
    isShortLandscape,
    isNarrowPortrait,
  };
}

/**
 * Tracks real mobile viewport dimensions across Portrait <-> Landscape rotations,
 * including iOS Safari & Android Chrome dynamic address bars (visualViewport).
 */
export function useViewportLayout(): ViewportLayout {
  const [layout, setLayout] = useState<ViewportLayout>(() => readViewportLayout());

  useEffect(() => {
    let settleTimer = 0;

    const sync = () => {
      setLayout((prev) => {
        const next = readViewportLayout();
        if (
          prev.width === next.width &&
          prev.height === next.height &&
          prev.isPortrait === next.isPortrait &&
          prev.isShortLandscape === next.isShortLandscape &&
          prev.isNarrowPortrait === next.isNarrowPortrait
        ) {
          return prev;
        }
        return next;
      });
    };

    const handleChange = () => {
      sync();
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(sync, 200);
    };

    window.addEventListener('resize', handleChange);
    window.addEventListener('orientationchange', handleChange);
    window.screen?.orientation?.addEventListener?.('change', handleChange);
    window.visualViewport?.addEventListener('resize', handleChange);

    return () => {
      window.clearTimeout(settleTimer);
      window.removeEventListener('resize', handleChange);
      window.removeEventListener('orientationchange', handleChange);
      window.screen?.orientation?.removeEventListener?.('change', handleChange);
      window.visualViewport?.removeEventListener('resize', handleChange);
    };
  }, []);

  return layout;
}
