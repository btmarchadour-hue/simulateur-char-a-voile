import React from 'react';

export const CLUB_LOGO_ASSET_URL = `${import.meta.env.BASE_URL}assets/aistudio/image_fdaadd04.png`;

interface ClubLogoProps {
  size?: number;
  variant?: 'mark' | 'banner';
  className?: string;
}

/**
 * Logo officiel « Char à Voile du Bout du Monde » (Plage de Lestrevet · Finistère 29).
 * Utilise directement le visuel officiel fourni (656×116 px).
 */
export const ClubLogo: React.FC<ClubLogoProps> = ({
  size = 32,
  variant = 'mark',
  className = '',
}) => {
  if (variant === 'banner') {
    return (
      <div className={`w-full bg-white overflow-hidden select-none ${className}`}>
        <img
          src={CLUB_LOGO_ASSET_URL}
          alt="Char à Voile du Bout du Monde — École de char à voile · Plage de Lestrevet"
          className="w-full h-auto block"
          draggable={false}
        />
      </div>
    );
  }

  // Exact crop of the left emblem (orange Crozon coastline + orange 5-batten land yacht)
  // Source image is 656×116 px; emblem occupies x:[14..78], y:[14..94] (64×80 px)
  const scale = size / 82;
  const imgW = Math.round(656 * scale);
  const imgH = Math.round(116 * scale);
  const offsetX = -Math.round(12 * scale);
  const offsetY = -Math.round(13 * scale);
  const boxW = Math.round(68 * scale);

  return (
    <span
      className={`relative inline-block overflow-hidden rounded-md bg-white border border-amber-400/75 shadow-sm select-none ${className}`}
      style={{ width: boxW, height: size }}
      aria-hidden="true"
    >
      <img
        src={CLUB_LOGO_ASSET_URL}
        alt=""
        draggable={false}
        className="absolute max-w-none pointer-events-none"
        style={{
          width: imgW,
          height: imgH,
          left: offsetX,
          top: offsetY,
        }}
      />
    </span>
  );
};
