import {
  computeSchoolPrepStatus,
  DEFAULT_SCHOOL_CLUB_NAME,
  formatSchoolDurationSec,
  SCHOOL_MODULES,
  SCHOOL_QUIZ_PASS_SCORE,
  SCHOOL_QUIZ_QUESTIONS,
  type SchoolModuleId,
} from './schoolCurriculum';
import type { StageSessionSnapshot } from './stageTypes';

export interface ClubDiplomaPayload {
  studentName: string;
  clubName?: string;
  groupName?: string;
  instructorName?: string;
  completedModules: Record<SchoolModuleId, boolean>;
  selectedModules?: SchoolModuleId[];
  includeQuiz?: boolean;
  bestQuizScore: number | null;
  bestFinalCourseSec?: number | null;
  issuedAt?: Date;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawLandYachtCrest(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number): void {
  ctx.save();
  ctx.translate(cx, cy);

  ctx.strokeStyle = '#0c4a6e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#0284c7';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.arc(0, 0, radius - 7, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#0284c7';
  ctx.beginPath();
  ctx.moveTo(-4, -radius * 0.62);
  ctx.quadraticCurveTo(radius * 0.52, -radius * 0.15, radius * 0.36, radius * 0.34);
  ctx.lineTo(-4, radius * 0.42);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-5, -radius * 0.66);
  ctx.lineTo(-8, radius * 0.48);
  ctx.stroke();

  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-radius * 0.45, radius * 0.48);
  ctx.lineTo(radius * 0.42, radius * 0.48);
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(-radius * 0.34, radius * 0.54, 4.5, 0, Math.PI * 2);
  ctx.arc(radius * 0.3, radius * 0.54, 4.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawCompassLineArt(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = 'rgba(2, 132, 199, 0.12)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
  ctx.stroke();

  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const len = i % 2 === 0 ? r * 1.06 : r * 0.78;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Renders a crisp A4-landscape (1600×1131) personalized Club Pre-Session Preparation Attestation PNG
 * adapting cleanly to any custom subset of ateliers programmed by the instructor.
 */
export function renderClubDiplomaDataUrl(payload: ClubDiplomaPayload): string {
  const W = 1600;
  const H = 1131;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const includeQuiz = payload.includeQuiz !== false;
  const activeModules =
    payload.selectedModules && payload.selectedModules.length > 0
      ? SCHOOL_MODULES.filter((m) => payload.selectedModules!.includes(m.id))
      : SCHOOL_MODULES;

  const prep = computeSchoolPrepStatus(
    payload.completedModules,
    payload.bestQuizScore,
    activeModules.map((m) => m.id),
    includeQuiz,
  );
  const studentName = payload.studentName.trim() || 'Élève stagiaire';
  const clubName = (payload.clubName || DEFAULT_SCHOOL_CLUB_NAME).trim();
  const groupName = (payload.groupName || '').trim();
  const instructorName = (payload.instructorName || '').trim();
  const issuedDate = payload.issuedAt ?? new Date();
  const formattedDate = issuedDate.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, W, H);

  const topGrad = ctx.createLinearGradient(0, 0, W, 0);
  topGrad.addColorStop(0, '#0c4a6e');
  topGrad.addColorStop(0.55, '#0369a1');
  topGrad.addColorStop(1, '#0d9488');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, W, 18);

  drawCompassLineArt(ctx, W - 185, 195, 114);

  ctx.strokeStyle = '#0c4a6e';
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, 44, 48, W - 88, H - 96, 18);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(2, 132, 199, 0.32)';
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, 58, 62, W - 116, H - 124, 12);
  ctx.stroke();

  drawLandYachtCrest(ctx, 146, 140, 50);

  ctx.fillStyle = '#0369a1';
  ctx.font = '700 19px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('ÉCOLE DE CHAR À VOILE · ATTESTATION DE PRÉPARATION VIRTUELLE', 220, 122);

  ctx.fillStyle = '#0f172a';
  ctx.font = '700 29px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(clubName, 220, 160);

  if (groupName) {
    ctx.fillStyle = '#475569';
    ctx.font = '600 19px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(`Séance / Programme : ${groupName}`, 220, 192);
  }

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(96, 218);
  ctx.lineTo(W - 96, 218);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#64748b';
  ctx.font = '600 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('PRÉPARATION AVANT SÉANCE SUR PLAGE · ÉLÈVE', W / 2, 264);

  ctx.fillStyle = '#0f172a';
  ctx.font = '800 58px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(studentName, W / 2, 332);

  ctx.strokeStyle = prep.sealHex;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 180, 352);
  ctx.lineTo(W / 2 + 180, 352);
  ctx.stroke();

  const sealW = 780;
  const sealH = 68;
  const sealX = (W - sealW) / 2;
  const sealY = 374;
  ctx.fillStyle = '#ffffff';
  drawRoundedRect(ctx, sealX, sealY, sealW, sealH, 14);
  ctx.fill();
  ctx.strokeStyle = prep.sealHex;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = prep.sealHex;
  ctx.font = '800 25px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(prep.statusLabel.toUpperCase(), W / 2, sealY + 43);

  // Adaptive Grid for 1..13 Selected Modules (2 columns for <= 8, 3 columns for > 8)
  const gridLeft = 104;
  const gridTop = 486;
  const fullW = W - gridLeft * 2;
  const cols = activeModules.length > 8 ? 3 : 2;
  const colGap = cols === 3 ? 22 : 36;
  const colW = (fullW - colGap * (cols - 1)) / cols;
  const rowsCount = Math.ceil(activeModules.length / cols);
  const availableH = 392;
  const rowStep = Math.min(76, Math.floor(availableH / Math.max(1, rowsCount)));
  const cardH = Math.max(48, rowStep - 10);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#475569';
  ctx.font = '700 17px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(
    `ATELIERS DU PROGRAMME VALIDÉS (${prep.completedCount}/${activeModules.length})`,
    gridLeft,
    gridTop - 16,
  );

  if (includeQuiz) {
    const quizLabel =
      payload.bestQuizScore !== null
        ? `QUIZ SÉCURITÉ : ${payload.bestQuizScore} / ${SCHOOL_QUIZ_QUESTIONS.length}`
        : `QUIZ SÉCURITÉ : NON PASSÉ`;
    ctx.textAlign = 'right';
    ctx.fillStyle = (payload.bestQuizScore ?? 0) >= SCHOOL_QUIZ_PASS_SCORE ? '#047857' : '#475569';
    ctx.fillText(quizLabel, W - gridLeft, gridTop - 16);
  }

  activeModules.forEach((mod, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = gridLeft + col * (colW + colGap);
    const y = gridTop + row * rowStep;
    const done = payload.completedModules[mod.id];

    ctx.fillStyle = done ? '#f0fdf4' : '#ffffff';
    drawRoundedRect(ctx, x, y, colW, cardH, 10);
    ctx.fill();
    ctx.strokeStyle = done ? '#86efac' : '#e2e8f0';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const r = cardH >= 58 ? 12 : 10;
    const cy = y + cardH / 2;
    ctx.beginPath();
    ctx.arc(x + 24, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = done ? '#059669' : '#e2e8f0';
    ctx.fill();

    if (done) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x + 19, cy);
      ctx.lineTo(x + 23, cy + 4.5);
      ctx.lineTo(x + 30, cy - 4.5);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#64748b';
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(mod.number, x + 24, cy + 4);
    }

    ctx.textAlign = 'left';
    ctx.fillStyle = done ? '#0f172a' : '#64748b';
    ctx.font = cols === 3 ? '700 15px "Plus Jakarta Sans", system-ui, sans-serif' : '700 17px "Plus Jakarta Sans", system-ui, sans-serif';
    const titleLabel =
      mod.id === 'final_course' && done && payload.bestFinalCourseSec
        ? `${mod.number}. ${mod.shortTitle} (${formatSchoolDurationSec(payload.bestFinalCourseSec)})`
        : `${mod.number}. ${cols === 3 ? mod.shortTitle : mod.title}`;
    ctx.fillText(titleLabel, x + 44, cardH >= 58 ? y + 25 : cy + 5);

    if (cardH >= 58) {
      ctx.fillStyle = done ? '#047857' : '#94a3b8';
      ctx.font = '500 13px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(mod.competency, x + 44, y + 45);
    }

    ctx.textAlign = 'right';
    ctx.fillStyle = done ? '#059669' : '#94a3b8';
    ctx.font = '700 12px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(done ? 'OK' : '—', x + colW - 14, cy + 4);
  });

  // Footer
  const footerY = 898;
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(96, footerY);
  ctx.lineTo(W - 96, footerY);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#64748b';
  ctx.font = '600 15px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('DATE DE PRÉPARATION', 112, footerY + 42);
  ctx.fillStyle = '#0f172a';
  ctx.font = '700 23px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(formattedDate, 112, footerY + 76);
  ctx.fillStyle = '#475569';
  ctx.font = '500 16px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Plage de Lestrevet · Plomodiern (Finistère 29)', 112, footerY + 106);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#64748b';
  ctx.font = '600 15px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('AVANCEMENT PROGRAMME', W / 2, footerY + 42);
  ctx.fillStyle = prep.sealHex;
  ctx.font = '800 36px "JetBrains Mono", monospace';
  ctx.fillText(`${prep.overallPercent}%`, W / 2, footerY + 86);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#64748b';
  ctx.font = '600 15px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('MONITEUR / CLUB', W - 112, footerY + 42);
  ctx.fillStyle = '#0f172a';
  ctx.font = '700 23px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(instructorName || 'Équipe pédagogique CVBM', W - 112, footerY + 76);
  ctx.fillStyle = '#475569';
  ctx.font = '500 16px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Briefing virtuel avant pratique réelle', W - 112, footerY + 106);

  return canvas.toDataURL('image/png');
}

export function downloadClubDiplomaPng(payload: ClubDiplomaPayload): void {
  const dataUrl = renderClubDiplomaDataUrl(payload);
  if (!dataUrl) return;
  const slug = (payload.studentName.trim() || 'eleve')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `attestation-preparation-char-a-voile-${slug || 'eleve'}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/**
 * Exports a UTF-8 BOM semicolon-delimited CSV summary tailored to the exact modules selected for the session.
 */
export function downloadStageSessionCsv(session: StageSessionSnapshot): void {
  const esc = (v: string | number): string => {
    const s = String(v).replace(/"/g, '""');
    return `"${s}"`;
  };

  const sessionModules =
    session.selectedModules && session.selectedModules.length > 0
      ? SCHOOL_MODULES.filter((m) => session.selectedModules.includes(m.id))
      : SCHOOL_MODULES;
  const includeQuiz = session.includeQuiz !== false;
  const hasFinal = sessionModules.some((m) => m.id === 'final_course');

  const headers = [
    'Prénom',
    'Statut préparation',
    'Avancement %',
    'Ateliers validés',
    ...(includeQuiz ? [`Quiz sécurité (/${SCHOOL_QUIZ_QUESTIONS.length})`] : []),
    ...sessionModules.map((m) => `${m.number} ${m.shortTitle}`),
    ...(hasFinal ? ['Chrono 3 bouées'] : []),
    'Dernière activité',
  ];

  const rows = session.students.map((st) => {
    const ev = computeSchoolPrepStatus(
      st.completedModules,
      st.bestQuizScore,
      sessionModules.map((m) => m.id),
      includeQuiz,
    );
    const lastDate = new Date(st.lastSeenMs).toLocaleString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
    return [
      st.name,
      ev.statusLabel,
      `${ev.overallPercent}%`,
      `${ev.completedCount}/${ev.totalModules}`,
      ...(includeQuiz ? [st.bestQuizScore !== null ? st.bestQuizScore : '-'] : []),
      ...sessionModules.map((m) => (st.completedModules[m.id] ? 'Validé' : '-')),
      ...(hasFinal ? [formatSchoolDurationSec(st.bestFinalCourseSec)] : []),
      st.connected ? 'En ligne' : lastDate,
    ]
      .map(esc)
      .join(';');
  });

  const metaLines = [
    `Club;${esc(session.clubName)}`,
    `Groupe / Classe;${esc(session.groupName)}`,
    `Moniteur;${esc(session.instructorName)}`,
    session.scheduledDate ? `Date séance;${esc(session.scheduledDate)}` : '',
    `Code séance;${esc(session.code)}`,
    `Exporté le;${esc(new Date().toLocaleDateString('fr-FR'))}`,
    '',
  ].filter((line, idx, arr) => line !== '' || idx === arr.length - 1);

  const csvContent = '\uFEFF' + [...metaLines, headers.map(esc).join(';'), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dateStr = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `bilan-preparation-${session.code.toLowerCase()}-${dateStr}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
