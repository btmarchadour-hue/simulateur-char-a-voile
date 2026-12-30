import type { QuickCourseMode } from '../components/WelcomeOverlay';
import { getMedalLabel, type MedalTier } from './leaderboard';

export interface IncomingChallenge {
  kind: 'chrono' | 'speed30';
  courseId: QuickCourseMode;
  laps: number;
  targetTimeSec: number | null;
  targetSpeedKmh: number | null;
  challengerName: string;
  windKts: number | null;
}

export interface ShareCardPayload {
  kind: 'chrono' | 'daily' | 'speed30';
  title: string;
  subtitle: string;
  pilotName: string;
  sailNumber: string;
  hullColor: string;
  spotName: string;
  windKts: number;
  heroValue: string;
  heroLabel: string;
  secondaryValue: string;
  secondaryLabel: string;
  medal: MedalTier;
  courseId: QuickCourseMode;
  laps: number;
  timeSec?: number;
  peakSpeedKmh?: number;
}

const VALID_COURSES: ReadonlySet<string> = new Set([
  'free',
  'test_2',
  'test_3',
  'banane',
  'triangle',
  'isrr_banane',
  'isrr_trapeze',
]);

export function parseChallengeFromUrl(): IncomingChallenge | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const defi = params.get('defi');
    if (!defi) return null;

    const challengerRaw = params.get('by') ?? 'Un pilote du club';
    const challengerName = challengerRaw.trim().replace(/\s+/g, ' ').slice(0, 22) || 'Un pilote du club';
    const windNum = Number(params.get('wind'));
    const windKts = Number.isFinite(windNum) && windNum >= 5 && windNum <= 45 ? Math.round(windNum) : null;

    if (defi === 'speed30') {
      const spd = Number(params.get('speed'));
      return {
        kind: 'speed30',
        courseId: 'free',
        laps: 1,
        targetTimeSec: null,
        targetSpeedKmh: Number.isFinite(spd) && spd > 5 && spd < 150 ? Number(spd.toFixed(1)) : null,
        challengerName,
        windKts,
      };
    }

    if (!VALID_COURSES.has(defi) || defi === 'free') return null;

    const lapsRaw = Number(params.get('laps'));
    const laps = Number.isFinite(lapsRaw) ? Math.max(1, Math.min(5, Math.round(lapsRaw))) : 2;
    const timeRaw = Number(params.get('time'));
    const targetTimeSec =
      Number.isFinite(timeRaw) && timeRaw > 3 && timeRaw < 3600 ? Number(timeRaw.toFixed(2)) : null;

    return {
      kind: 'chrono',
      courseId: defi as QuickCourseMode,
      laps,
      targetTimeSec,
      targetSpeedKmh: null,
      challengerName,
      windKts,
    };
  } catch {
    return null;
  }
}

export function buildChallengeUrl(payload: ShareCardPayload): string {
  try {
    const url = new URL(window.location.origin + window.location.pathname);
    if (payload.kind === 'speed30') {
      url.searchParams.set('defi', 'speed30');
      if (payload.peakSpeedKmh && payload.peakSpeedKmh > 0) {
        url.searchParams.set('speed', payload.peakSpeedKmh.toFixed(1));
      }
    } else {
      url.searchParams.set('defi', payload.courseId === 'free' ? 'test_3' : payload.courseId);
      url.searchParams.set('laps', String(Math.max(1, payload.laps)));
      if (payload.timeSec && payload.timeSec > 0) {
        url.searchParams.set('time', payload.timeSec.toFixed(2));
      }
    }
    url.searchParams.set('by', payload.pilotName.trim().slice(0, 18) || 'Pilote CVBM');
    url.searchParams.set('wind', String(Math.max(5, Math.round(payload.windKts))));
    return url.toString();
  } catch {
    return window.location.href;
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export async function generateResultCardBlob(payload: ShareCardPayload): Promise<Blob | null> {
  const size = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Deep marine ocean-to-horizon gradient backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, size);
  bg.addColorStop(0, '#07111f');
  bg.addColorStop(0.55, '#0d223a');
  bg.addColorStop(1, '#081322');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Subtle decorative Atlantic wind arcs
  ctx.save();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.12)';
  ctx.lineWidth = 4;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(-60, 220 + i * 190);
    ctx.bezierCurveTo(320, 150 + i * 190, 740, 290 + i * 190, size + 60, 200 + i * 190);
    ctx.stroke();
  }
  ctx.restore();

  // Checkered racing ribbon along top edge
  const sq = 30;
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < Math.ceil(size / sq); col++) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#f8fafc' : '#0f172a';
      ctx.fillRect(col * sq, row * sq, sq, sq);
    }
  }

  // Club header
  ctx.fillStyle = '#38bdf8';
  ctx.font = '700 28px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CHAR À VOILE DU BOUT DU MONDE', size / 2, 126);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 22px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${payload.spotName.toUpperCase()} · FINISTÈRE 29 · SEAGULL LUDIC`, size / 2, 162);

  // Main center card
  const cardX = 84;
  const cardY = 208;
  const cardW = size - 168;
  const cardH = 656;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 36);
  ctx.fillStyle = 'rgba(11, 18, 30, 0.92)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.stroke();

  // Pilot hull color top accent bar inside card
  drawRoundedRect(ctx, cardX + 48, cardY + 34, cardW - 96, 10, 5);
  ctx.fillStyle = /^#[0-9a-fA-F]{6}$/.test(payload.hullColor) ? payload.hullColor : '#1162c7';
  ctx.fill();

  // Course / Challenge Title
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 44px system-ui, -apple-system, sans-serif';
  ctx.fillText(payload.title.toUpperCase(), size / 2, cardY + 114);

  ctx.fillStyle = '#7dd3fc';
  ctx.font = '600 26px system-ui, -apple-system, sans-serif';
  ctx.fillText(payload.subtitle, size / 2, cardY + 156);

  // Medal Badge
  const medalColors: Record<MedalTier, { bg: string; border: string; text: string }> = {
    gold: { bg: 'rgba(250, 204, 21, 0.18)', border: '#facc15', text: '#fde047' },
    silver: { bg: 'rgba(226, 232, 240, 0.16)', border: '#cbd5e1', text: '#f1f5f9' },
    bronze: { bg: 'rgba(251, 146, 60, 0.18)', border: '#fb923c', text: '#fdba74' },
    none: { bg: 'rgba(56, 189, 248, 0.14)', border: '#38bdf8', text: '#bae6fd' },
  };
  const mc = medalColors[payload.medal];
  drawRoundedRect(ctx, size / 2 - 210, cardY + 190, 420, 62, 16);
  ctx.fillStyle = mc.bg;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = mc.border;
  ctx.stroke();

  ctx.fillStyle = mc.text;
  ctx.font = '800 26px system-ui, -apple-system, sans-serif';
  ctx.fillText(getMedalLabel(payload.medal).toUpperCase(), size / 2, cardY + 230);

  // Hero metric (Chrono time or Peak km/h)
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 24px system-ui, -apple-system, sans-serif';
  ctx.fillText(payload.heroLabel.toUpperCase(), size / 2, cardY + 312);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 116px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(payload.heroValue, size / 2, cardY + 432);

  // Bottom 3 stats strip inside card
  const statsY = cardY + 492;
  const statW = (cardW - 120) / 3;
  const stats = [
    { label: 'PILOTE', value: payload.pilotName.slice(0, 14) },
    { label: payload.secondaryLabel.toUpperCase(), value: payload.secondaryValue },
    { label: 'VENT', value: `${Math.round(payload.windKts)} nds` },
  ];

  stats.forEach((st, idx) => {
    const sx = cardX + 48 + idx * (statW + 12);
    drawRoundedRect(ctx, sx, statsY, statW, 118, 20);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 20px system-ui, -apple-system, sans-serif';
    ctx.fillText(st.label, sx + statW / 2, statsY + 42);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 30px system-ui, -apple-system, sans-serif';
    ctx.fillText(st.value, sx + statW / 2, statsY + 88);
  });

  // Footer Challenge CTA
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 28px system-ui, -apple-system, sans-serif';
  ctx.fillText('Tu penses faire mieux ? Relève le défi sur le lien !', size / 2, 944);

  ctx.fillStyle = '#38bdf8';
  ctx.font = '600 22px system-ui, -apple-system, sans-serif';
  ctx.fillText(`Voile ${payload.sailNumber} · Simulateur Officiel CVBM`, size / 2, 994);

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png', 0.95);
  });
}

export async function shareResultCard(
  payload: ShareCardPayload,
): Promise<{ ok: boolean; message: string }> {
  const challengeUrl = buildChallengeUrl(payload);
  const shareText =
    payload.kind === 'speed30'
      ? `⚡ ${payload.pilotName} a flashé ${payload.heroValue} (${getMedalLabel(payload.medal)}) en Chasse à la Vitesse 30s sur ${payload.spotName} ! Tu fais mieux ?`
      : `🏁 ${payload.pilotName} a signé ${payload.heroValue} (${getMedalLabel(payload.medal)}) sur ${payload.title} (${payload.spotName}) ! Clique pour battre mon chrono :`;

  try {
    const blob = await generateResultCardBlob(payload);
    const file =
      blob && typeof File !== 'undefined'
        ? new File([blob], 'cvbm-chrono-defi.png', { type: 'image/png' })
        : null;

    const nav = navigator as Navigator & {
      canShare?: (data: ShareData) => boolean;
    };

    if (file && typeof nav.share === 'function' && (!nav.canShare || nav.canShare({ files: [file] }))) {
      await nav.share({
        title: `Défi CVBM · ${payload.title}`,
        text: `${shareText}\n${challengeUrl}`,
        files: [file],
      });
      return { ok: true, message: 'Carte de défi partagée !' };
    }

    if (typeof nav.share === 'function') {
      await nav.share({
        title: `Défi CVBM · ${payload.title}`,
        text: shareText,
        url: challengeUrl,
      });
      return { ok: true, message: 'Lien de défi partagé !' };
    }

    // Desktop / fallback: copy link + download PNG card
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(`${shareText} ${challengeUrl}`);
    }
    if (blob) {
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = 'cvbm-defi.png';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(objUrl), 2500);
    }
    return { ok: true, message: 'Image téléchargée & lien de défi copié !' };
  } catch (err) {
    // User cancelled native share sheet -> not an error
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { ok: false, message: '' };
    }
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(`${shareText} ${challengeUrl}`);
        return { ok: true, message: 'Lien de défi copié dans le presse-papiers !' };
      }
    } catch {
      // ignore
    }
    return { ok: false, message: 'Partage indisponible sur ce navigateur.' };
  }
}
