import React from 'react';

interface WindVaneGaugeProps {
  /** Relative true wind origin angle in degrees (-180..180, 0 = from bow, +90 = from starboard, -90 = from port) */
  trueWindRelDeg: number;
  /** Relative apparent wind origin angle in degrees (-180..180, 0 = from bow, +90 = from starboard, -90 = from port) */
  apparentWindRelDeg: number;
  /** Live boom/sail swing angle in degrees (+ = swung to starboard/right, - = swung to port/left) */
  boomAngleDeg?: number;
  /** Visual theme matching daylight School HUD or dark Race HUD */
  theme?: 'light' | 'dark';
  /** Pixel diameter (default 58) */
  size?: number;
  /** Optional tooltip */
  title?: string;
}

export function normalizeSignedDeg(deg: number): number {
  let a = ((deg % 360) + 540) % 360 - 180;
  if (a === -180) a = 180;
  return a;
}

export interface RelativeWindSummary {
  label: string;
  shortLabel: string;
  lightColor: string;
  darkColor: string;
}

/**
 * Plain-French description of where the True Wind strikes the yacht relative to its bow.
 * Instantly eliminates the chase-camera illusion that the wind is always sideways.
 */
export function describeRelativeWind(signedTrueWindRelDeg: number): RelativeWindSummary {
  const signed = normalizeSignedDeg(signedTrueWindRelDeg);
  const abs = Math.abs(signed);
  const fromLeft = signed < 0;

  if (abs <= 34) {
    return {
      label: 'Vent de face',
      shortLabel: 'Face',
      lightColor: 'text-rose-700',
      darkColor: 'text-rose-300',
    };
  }
  if (abs <= 69) {
    return {
      label: fromLeft ? 'Devant gauche' : 'Devant droite',
      shortLabel: fromLeft ? 'Près G' : 'Près D',
      lightColor: 'text-sky-700',
      darkColor: 'text-sky-300',
    };
  }
  if (abs <= 110) {
    return {
      label: fromLeft ? 'Vent à gauche' : 'Vent à droite',
      shortLabel: fromLeft ? 'Gauche' : 'Droite',
      lightColor: 'text-emerald-700',
      darkColor: 'text-emerald-300',
    };
  }
  if (abs <= 148) {
    return {
      label: fromLeft ? '3/4 arr. gauche' : '3/4 arr. droite',
      shortLabel: fromLeft ? 'Largue G' : 'Largue D',
      lightColor: 'text-amber-700',
      darkColor: 'text-amber-300',
    };
  }
  return {
    label: 'Vent dans le dos',
    shortLabel: 'Dos',
    lightColor: 'text-orange-700',
    darkColor: 'text-orange-300',
  };
}

/**
 * Intuitive top-down Wind-Flow Dial ("Cadran de flux de vent") anchored to the yacht's heading (bow UP).
 * Immediately legible for beginners and instructors even from chase camera behind the yacht:
 * - 3 parallel sky-blue arrows sweep ACROSS the dial in the direction the true wind BLOWS
 * - Central top-down yacht silhouette points straight UP with a live curved sail/boom angle
 * - Outer orange-red chevron marks where the Apparent Wind strikes the yacht
 * - Subtle top red wedge (±32°) marks the no-go zone ("Face au vent")
 */
export const WindVaneGauge: React.FC<WindVaneGaugeProps> = ({
  trueWindRelDeg,
  apparentWindRelDeg,
  boomAngleDeg = 0,
  theme = 'light',
  size = 58,
  title = 'Flux de vent (char pointé vers le haut) · Flèches bleues : sens du vent réel · Voile en direct · Repère orange : vent apparent',
}) => {
  const twDeg = normalizeSignedDeg(trueWindRelDeg);
  const awDeg = normalizeSignedDeg(apparentWindRelDeg);
  const clampedBoomDeg = Math.max(-88, Math.min(88, boomAngleDeg));
  const isLight = theme === 'light';

  const bgFill = isLight ? '#f8fafc' : '#0f172a';
  const ringStroke = isLight ? 'rgba(15, 23, 42, 0.18)' : 'rgba(255, 255, 255, 0.22)';
  const tickStroke = isLight ? 'rgba(15, 23, 42, 0.22)' : 'rgba(255, 255, 255, 0.22)';
  const flowColor = isLight ? '#0284c7' : '#38bdf8';
  const flowSideColor = isLight ? 'rgba(2, 132, 199, 0.52)' : 'rgba(56, 189, 248, 0.54)';
  const yachtStroke = isLight ? '#1e293b' : '#e2e8f0';
  const yachtFill = isLight ? '#ffffff' : '#1e293b';
  const sailStroke = isLight ? '#ea580c' : '#fb923c';

  // Curve the live sail belly gently toward the leeward side (matching boomAngleDeg sign)
  const camberX =
    Math.abs(clampedBoomDeg) < 2 ? 50 : clampedBoomDeg > 0 ? 54.8 : 45.2;

  return (
    <div
      className="relative shrink-0 select-none"
      style={{ width: size, height: size }}
      title={title}
      aria-label={`Flux de vent : vent réel à ${Math.round(Math.abs(twDeg))} degrés, vent apparent à ${Math.round(Math.abs(awDeg))} degrés`}
    >
      <svg viewBox="0 0 100 100" className="w-full h-full block">
        {/* Outer dial */}
        <circle cx="50" cy="50" r="46" fill={bgFill} stroke={ringStroke} strokeWidth="2.2" />

        {/* Subtle no-go sector (±32° ahead = face au vent) */}
        <path
          d="M 50 50 L 26.7 12.7 A 44 44 0 0 1 73.3 12.7 Z"
          fill={isLight ? 'rgba(239, 68, 68, 0.13)' : 'rgba(239, 68, 68, 0.22)'}
        />

        {/* Cardinal reference ticks relative to the yacht: Bow (0°), Beam (±90°), Stern (180°) */}
        <line x1="50" y1="5.5" x2="50" y2="11" stroke={tickStroke} strokeWidth="1.9" strokeLinecap="round" />
        <line x1="94.5" y1="50" x2="89" y2="50" stroke={tickStroke} strokeWidth="1.8" strokeLinecap="round" />
        <line x1="5.5" y1="50" x2="11" y2="50" stroke={tickStroke} strokeWidth="1.8" strokeLinecap="round" />
        <line x1="50" y1="94.5" x2="50" y2="89" stroke={tickStroke} strokeWidth="1.6" strokeLinecap="round" />

        {/* 3 Parallel True-Wind Flow Arrows sweeping ACROSS the dial in the direction the wind BLOWS.
            At twDeg = 0° (head-to-wind), arrows blow downward (top -> bottom).
            At twDeg = -90° (wind from left/port), arrows blow left-to-right (→ → →). */}
        <g transform={`rotate(${twDeg} 50 50)`}>
          {/* Left parallel wind stream */}
          <line
            x1="28"
            y1="21"
            x2="28"
            y2="71"
            stroke={flowSideColor}
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <polygon points="28,79 22.8,68.5 33.2,68.5" fill={flowSideColor} />

          {/* Center primary wind stream */}
          <line
            x1="50"
            y1="13"
            x2="50"
            y2="77"
            stroke={flowColor}
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <polygon points="50,86.5 43.8,74 56.2,74" fill={flowColor} />

          {/* Right parallel wind stream */}
          <line
            x1="72"
            y1="21"
            x2="72"
            y2="71"
            stroke={flowSideColor}
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <polygon points="72,79 66.8,68.5 77.2,68.5" fill={flowSideColor} />
        </g>

        {/* Top-down land yacht silhouette pointing straight UP (matches chase view from behind!) */}
        <g>
          {/* Rear axle + 2 rear wheels */}
          <line
            x1="34.5"
            y1="61"
            x2="65.5"
            y2="61"
            stroke={yachtStroke}
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <rect x="30.8" y="55.5" width="4.4" height="11" rx="1.6" fill={yachtStroke} />
          <rect x="64.8" y="55.5" width="4.4" height="11" rx="1.6" fill={yachtStroke} />
          {/* Front wheel */}
          <rect x="48" y="25.5" width="4" height="9.2" rx="1.5" fill={yachtStroke} />
          {/* Compact teardrop monocoque hull pointing UP */}
          <path
            d="M 50 30 L 57.5 53.5 Q 58 65 50 66.5 Q 42 65 42.5 53.5 Z"
            fill={yachtFill}
            stroke={yachtStroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </g>

        {/* Live Curved Sail & Boom pivoting from mast step (50, 41).
            Negative rotation maps +boomAngleDeg (starboard swing in 3D) to starboard/right (+X) in SVG. */}
        <g transform={`rotate(${-clampedBoomDeg} 50 41)`}>
          {/* High-contrast halo for instant readability over wind arrows */}
          <path
            d={`M 50 41 Q ${camberX} 55 50 70`}
            fill="none"
            stroke={isLight ? '#ffffff' : '#0f172a'}
            strokeWidth="6.2"
            strokeLinecap="round"
          />
          {/* Vivid sail curve */}
          <path
            d={`M 50 41 Q ${camberX} 55 50 70`}
            fill="none"
            stroke={sailStroke}
            strokeWidth="3.4"
            strokeLinecap="round"
          />
          {/* Mast pivot pin */}
          <circle
            cx="50"
            cy="41"
            r="3.4"
            fill={yachtStroke}
            stroke={isLight ? '#ffffff' : '#0f172a'}
            strokeWidth="1.4"
          />
        </g>

        {/* Outer Rim Apparent Wind Chevron (orange-red pointer showing where Apparent Wind strikes the yacht) */}
        <g transform={`rotate(${awDeg} 50 50)`}>
          <polygon
            points="50,14.5 43.5,3.5 56.5,3.5"
            fill="#f97316"
            stroke={isLight ? '#ffffff' : '#0f172a'}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </g>
      </svg>
    </div>
  );
};
