import React from 'react';
import { Printer, X, CheckCircle2, Clock } from 'lucide-react';
import type { StageSessionSnapshot } from '../sim/stageTypes';
import { computeSchoolPrepStatus, SCHOOL_MODULES } from '../sim/schoolCurriculum';

interface StagePrintableReportProps {
  snapshot: StageSessionSnapshot;
  onClose: () => void;
}

export const StagePrintableReport: React.FC<StagePrintableReportProps> = ({
  snapshot,
  onClose,
}) => {
  const totalStudents = snapshot.students.length;
  const studentRows = snapshot.students.map((student) => {
    const progress = computeSchoolPrepStatus(
      student.completedModules,
      student.bestQuizScore,
      snapshot.selectedModules,
      snapshot.includeQuiz
    );
    return { student, progress };
  });

  const readyCount = studentRows.filter((r) => r.progress.isReadyForBeach).length;
  const quizScores = studentRows
    .map((r) => r.student.bestQuizScore)
    .filter((v): v is number => v !== null);
  const avgQuiz =
    quizScores.length > 0
      ? (quizScores.reduce((acc, v) => acc + v, 0) / quizScores.length).toFixed(1)
      : '—';
  const avgCompletionPct =
    totalStudents > 0
      ? Math.round(
          studentRows.reduce((acc, r) => acc + r.progress.overallPercent, 0) / totalStudents
        )
      : 0;

  const printedDate = new Date().toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  return (
    <div
      className="fixed inset-0 z-[135] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto print-sheet-root"
      role="dialog"
      aria-modal="true"
      aria-label="Bilan imprimable de séance"
    >
      <div className="w-full max-w-4xl rounded-2xl bg-white text-slate-900 shadow-2xl overflow-hidden my-auto print-sheet-root">
        {/* Screen-only action bar */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 bg-slate-900 text-slate-100 px-5 py-3.5 border-b border-slate-800">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-amber-400">
              Aperçu Bilan de séance · Format A4
            </p>
            <p className="text-xs text-slate-400">
              Utilisez « Enregistrer en PDF » dans la boîte d&apos;impression pour archiver ou transmettre à l&apos;école.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs px-4 py-2.5 min-h-[40px] cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Imprimer / PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold px-3 py-2.5 min-h-[40px] cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>Fermer</span>
            </button>
          </div>
        </div>

        {/* Printable A4 Content */}
        <div className="p-6 sm:p-8 max-h-[80vh] overflow-y-auto print:max-h-none print:overflow-visible print:p-2">
          {/* Club & Session Header */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-slate-900 pb-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-orange-700">
                {snapshot.clubName} · Plage de Lestrevet (Finistère)
              </p>
              <h1 className="font-display text-2xl font-extrabold text-slate-950 mt-1">
                Bilan de préparation virtuelle — {snapshot.groupName}
              </h1>
              <p className="text-xs text-slate-600 mt-1">
                Moniteur encadrant : <strong>{snapshot.instructorName}</strong>
                {snapshot.scheduledDate ? ` · Séance : ${snapshot.scheduledDate}` : ''}
                {' · '}Code séance : <strong className="font-mono-tabular">{snapshot.code}</strong>
              </p>
            </div>
            <div className="text-right text-xs text-slate-600">
              <div className="font-semibold text-slate-900">Édité le {printedDate}</div>
              <div>Support : Seagull Ludic · Simulateur CVBM</div>
            </div>
          </div>

          {/* Summary KPI strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 my-5">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold">
                Élèves inscrits
              </div>
              <div className="font-mono-tabular text-2xl font-extrabold text-slate-950 mt-0.5">
                {totalStudents}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold">
                Prêts pour la plage
              </div>
              <div className="font-mono-tabular text-2xl font-extrabold text-emerald-700 mt-0.5">
                {readyCount}/{totalStudents}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold">
                Avancement moyen
              </div>
              <div className="font-mono-tabular text-2xl font-extrabold text-slate-950 mt-0.5">
                {avgCompletionPct}%
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold">
                Moyenne Quiz sécurité
              </div>
              <div className="font-mono-tabular text-2xl font-extrabold text-slate-950 mt-0.5">
                {avgQuiz === '—' ? '—' : `${avgQuiz}/6`}
              </div>
            </div>
          </div>

          {/* Selected program recap */}
          <div className="mb-5 rounded-lg border border-slate-200 p-3.5 text-xs text-slate-700">
            <span className="font-bold text-slate-900">Programme retenu : </span>
            {snapshot.selectedModules
              .map((id) => SCHOOL_MODULES.find((m) => m.id === id)?.shortTitle ?? id)
              .join(' · ')}
            {snapshot.includeQuiz ? ' · Quiz sécurité (5/6 min.)' : ''}
            {snapshot.instructorNote ? (
              <div className="mt-1.5 text-slate-600">
                <span className="font-semibold text-slate-800">Consigne moniteur : </span>
                {snapshot.instructorNote}
              </div>
            ) : null}
          </div>

          {/* Student table */}
          {studentRows.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
              Aucun élève enregistré sur cette séance pour le moment.
            </div>
          ) : (
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b-2 border-slate-900 text-[11px] uppercase tracking-wider text-slate-600">
                  <th className="py-2 pr-3 font-bold">Élève</th>
                  <th className="py-2 px-3 font-bold">Progression</th>
                  <th className="py-2 px-3 font-bold">Quiz sécurité</th>
                  <th className="py-2 px-3 font-bold">Parcours 3 bouées</th>
                  <th className="py-2 pl-3 font-bold text-right">Statut plage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {studentRows.map(({ student, progress }) => (
                  <tr key={student.id}>
                    <td className="py-2.5 pr-3 font-semibold text-slate-900">
                      {student.name}
                      {student.isGuest ? (
                        <span className="ml-1.5 text-[10px] font-normal text-slate-500">
                          (accès libre)
                        </span>
                      ) : null}
                    </td>
                    <td className="py-2.5 px-3 font-mono-tabular text-slate-700">
                      {progress.completedCount}/{progress.totalModules} ({progress.overallPercent}%)
                    </td>
                    <td className="py-2.5 px-3 font-mono-tabular text-slate-700">
                      {student.bestQuizScore !== null ? `${student.bestQuizScore}/6` : '—'}
                    </td>
                    <td className="py-2.5 px-3 font-mono-tabular text-slate-700">
                      {student.bestFinalCourseSec !== null
                        ? `${student.bestFinalCourseSec.toFixed(1)} s`
                        : '—'}
                    </td>
                    <td className="py-2.5 pl-3 text-right font-semibold">
                      {progress.isReadyForBeach ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Prêt plage
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-amber-700">
                          <Clock className="w-3.5 h-3.5" />
                          En cours
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {/* Footer signature */}
          <div className="mt-8 pt-4 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
            <span>Char à Voile du Bout du Monde (CVBM) · Plage de Lestrevet · Plomodiern (29)</span>
            <span>Visa moniteur : _______________________</span>
          </div>
        </div>
      </div>
    </div>
  );
};
