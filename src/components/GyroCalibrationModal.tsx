import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  CheckCircle2,
  Compass,
  Crosshair,
  Play,
  RotateCw,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import {
  GYRO_SENSITIVITY_SPECS,
  type GyroCalibrationSettings,
  type GyroReading,
  type GyroSensitivityPreset,
  type GyroStatus,
  type MobileControlMode,
} from '../sim/mobileMotion';

interface GyroCalibrationModalProps {
  gyroStatus: GyroStatus;
  reading: GyroReading | null;
  controlMode: MobileControlMode;
  assistSheet: boolean;
  settings: GyroCalibrationSettings;
  onActivateGyro: () => void;
  onCalibrateNeutral: () => void;
  onChangeSensitivity: (preset: GyroSensitivityPreset) => void;
  onToggleInvertSteer: () => void;
  onChangeControlMode: (mode: MobileControlMode) => void;
  onFinish: () => void;
}

export const GyroCalibrationModal: React.FC<GyroCalibrationModalProps> = ({
  gyroStatus,
  reading,
  controlMode,
  assistSheet,
  settings,
  onActivateGyro,
  onCalibrateNeutral,
  onChangeSensitivity,
  onToggleInvertSteer,
  onChangeControlMode,
  onFinish,
}) => {
  const [zeroSavedFlash, setZeroSavedFlash] = useState(false);
  const [testedLeft, setTestedLeft] = useState(false);
  const [testedRight, setTestedRight] = useState(false);

  const hasLiveSignal = gyroStatus === 'active' && Boolean(reading?.hasSignal);
  const steer = hasLiveSignal && reading ? reading.steer : 0;
  const sheetTrim = hasLiveSignal && reading ? reading.sheetTrim : 0.5;
  const deltaSteerDeg = hasLiveSignal && reading ? reading.deltaSteerDeg : 0;
  const screenAngle = reading?.screenAngle ?? 0;
  const isLandscape = screenAngle === 90 || screenAngle === 270;

  // Automatically validate left & right tilt test as soon as the pilot tilts past 35%
  useEffect(() => {
    if (!hasLiveSignal) return;
    if (steer <= -0.35 && !testedLeft) {
      setTestedLeft(true);
    }
    if (steer >= 0.35 && !testedRight) {
      setTestedRight(true);
    }
  }, [hasLiveSignal, steer, testedLeft, testedRight]);

  const handleTapZero = () => {
    onCalibrateNeutral();
    setTestedLeft(false);
    setTestedRight(false);
    setZeroSavedFlash(true);
    window.setTimeout(() => setZeroSavedFlash(false), 1600);
  };

  const visualTiltDeg = Math.max(-36, Math.min(36, deltaSteerDeg));
  const steerPct = Math.round(steer * 100);
  const bothSidesTested = testedLeft && testedRight;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 flex items-end sm:items-center justify-center p-0 sm:p-4 pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Guide et calibration du gyroscope"
    >
      <div className="w-full max-w-md bg-[#0a111d] border-t sm:border border-white/15 rounded-t-3xl sm:rounded-3xl text-slate-100 shadow-2xl flex flex-col max-h-[92dvh] overflow-hidden">
        {/* Top drag handle (mobile) */}
        <div className="shrink-0 pt-2.5 pb-1 flex justify-center sm:hidden">
          <div className="w-10 h-1 rounded-full bg-white/20" aria-hidden="true" />
        </div>

        {/* Header */}
        <div className="shrink-0 px-5 pt-2 pb-3 border-b border-white/10 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
              <Compass className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
              Calibration Gyroscope
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Vérifie que ton char répond avec précision
            </p>
          </div>
          <button
            type="button"
            onClick={onFinish}
            aria-label="Fermer la calibration"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-900 border border-white/10 text-slate-200 flex items-center justify-center active:scale-95 transition-transform cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y px-5 py-4 space-y-5"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          {/* STEP 1 : Sensor Status & iOS/Android Permission */}
          {!hasLiveSignal ? (
            <div className="rounded-2xl bg-amber-500/12 border border-amber-400/45 p-4 space-y-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle
                  className="w-5 h-5 text-amber-300 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <div className="text-sm font-bold text-amber-100">
                    {gyroStatus === 'denied'
                      ? 'Capteurs refusés par le navigateur'
                      : gyroStatus === 'no_sensor'
                        ? 'Aucun signal gyroscope détecté'
                        : 'Autorisation gyroscope requise'}
                  </div>
                  <p className="text-xs text-amber-100/85 leading-relaxed">
                    {gyroStatus === 'denied'
                      ? 'Sur iPhone : ferme complètement l’onglet Safari puis rouvre le lien (ou active « Mouvement et orientation » dans Réglages). Tu peux aussi piloter immédiatement au toucher.'
                      : gyroStatus === 'no_sensor'
                        ? 'Si tu as ouvert le lien depuis WhatsApp ou Messenger, ouvre-le dans Safari ou Chrome. Sinon, passe en mode Tactile ci-dessous.'
                        : 'Touche le bouton ci-dessous pour activer les capteurs d’inclinaison de ton téléphone.'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onActivateGyro}
                  className="min-h-[46px] px-4 rounded-xl bg-amber-400 text-slate-950 font-display font-bold text-xs flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform cursor-pointer"
                >
                  <Smartphone className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Activer le gyroscope
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onChangeControlMode('touch');
                    onFinish();
                  }}
                  className="min-h-[46px] px-4 rounded-xl bg-slate-900 border border-white/15 text-slate-100 font-bold text-xs flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform cursor-pointer"
                >
                  Passer en 100% Tactile
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-bold text-emerald-300">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                Gyroscope actif
              </span>
              <span className="text-slate-400 font-medium">
                {isLandscape ? 'Mode Paysage' : 'Mode Portrait'} ·{' '}
                <strong className="font-mono-tabular text-slate-200">
                  {deltaSteerDeg >= 0 ? '+' : ''}
                  {Math.round(deltaSteerDeg)}°
                </strong>
              </span>
            </div>
          )}

          {/* STEP 2 : Live Tilt Horizon & Steering Test */}
          <div className="space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
              1. Position droite (Zéro) &amp; Test en direct
            </div>

            {/* Live Horizon + Steering Gauge Box */}
            <div className="rounded-2xl bg-slate-900/95 border border-white/10 p-4 space-y-3.5">
              {/* Tilting Phone / Horizon Silhouette */}
              <div className="flex items-center justify-between gap-4">
                <div className="flex-1 flex flex-col items-center">
                  <div className="relative w-full h-16 flex items-center justify-center overflow-hidden">
                    {/* Reference horizontal horizon */}
                    <div
                      className="absolute inset-x-4 top-1/2 h-px bg-white/12"
                      aria-hidden="true"
                    />
                    <div
                      className="absolute left-1/2 top-2 bottom-2 w-px bg-white/12"
                      aria-hidden="true"
                    />

                    {/* Rotating phone/steering bar */}
                    <div
                      className="relative w-28 h-10 rounded-xl border-2 border-sky-400 bg-sky-500/15 flex items-center justify-center transition-transform duration-75"
                      style={{ transform: `rotate(${visualTiltDeg}deg)` }}
                    >
                      <div className="w-2.5 h-2.5 rounded-full bg-sky-300" />
                      <div className="absolute -top-1.5 w-5 h-1 rounded-full bg-sky-300" />
                    </div>
                  </div>
                  <div className="text-[11px] font-semibold text-slate-400">
                    Inclinaison comme un volant
                  </div>
                </div>

                {/* Live Sheet Bar (when gyro_full & manual sail) */}
                {controlMode === 'gyro_full' && !assistSheet && (
                  <div className="w-16 shrink-0 flex flex-col items-center gap-1 border-l border-white/10 pl-3">
                    <span className="text-[10px] font-bold text-sky-300">Choq.</span>
                    <div className="w-3 h-12 rounded-full bg-slate-800 overflow-hidden relative">
                      <div
                        className="absolute bottom-0 inset-x-0 bg-orange-400 rounded-full transition-all duration-75"
                        style={{ height: `${Math.round(sheetTrim * 100)}%` }}
                      />
                    </div>
                    <span className="text-[10px] font-bold text-orange-300">Bord.</span>
                  </div>
                )}
              </div>

              {/* Steering Gauge Bar (-100% Left .. 0 .. +100% Right) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span className={steer < -0.1 ? 'text-sky-300' : 'text-slate-400'}>
                    ← Gauche
                  </span>
                  <span className="font-mono-tabular text-white">
                    {steerPct === 0
                      ? 'Tout droit (0%)'
                      : steerPct < 0
                        ? `Gauche ${Math.abs(steerPct)}%`
                        : `Droite ${steerPct}%`}
                  </span>
                  <span className={steer > 0.1 ? 'text-sky-300' : 'text-slate-400'}>
                    Droite →
                  </span>
                </div>

                <div className="relative h-4 rounded-full bg-slate-950 border border-white/10 overflow-hidden">
                  {/* Center notch */}
                  <div
                    className="absolute left-1/2 top-0 bottom-0 w-0.5 bg-white/30 -ml-px"
                    aria-hidden="true"
                  />
                  {/* Active directional fill from center */}
                  <div
                    className="absolute top-0 bottom-0 bg-sky-400 transition-all duration-75"
                    style={{
                      left: steer >= 0 ? '50%' : `${50 + steer * 50}%`,
                      width: `${Math.abs(steer) * 50}%`,
                    }}
                  />
                </div>
              </div>

              {/* Live Tilt Verification Checks */}
              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <div
                  className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                    testedLeft
                      ? 'bg-emerald-500/18 border-emerald-400/50 text-emerald-200'
                      : 'bg-slate-950/70 border-white/8 text-slate-400'
                  }`}
                >
                  {testedLeft ? (
                    <Check className="w-3.5 h-3.5 text-emerald-300 shrink-0" aria-hidden="true" />
                  ) : (
                    <RotateCw className="w-3.5 h-3.5 -scale-x-100 shrink-0" aria-hidden="true" />
                  )}
                  {testedLeft ? 'Gauche OK' : 'Penche à gauche'}
                </div>
                <div
                  className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                    testedRight
                      ? 'bg-emerald-500/18 border-emerald-400/50 text-emerald-200'
                      : 'bg-slate-950/70 border-white/8 text-slate-400'
                  }`}
                >
                  {testedRight ? (
                    <Check className="w-3.5 h-3.5 text-emerald-300 shrink-0" aria-hidden="true" />
                  ) : (
                    <RotateCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                  {testedRight ? 'Droite OK' : 'Penche à droite'}
                </div>
              </div>
            </div>

            {/* Primary Set Neutral Zero Button */}
            <button
              type="button"
              onClick={handleTapZero}
              disabled={!hasLiveSignal}
              className={`w-full min-h-[48px] px-4 rounded-2xl border font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors active:scale-[0.98] cursor-pointer disabled:opacity-45 ${
                zeroSavedFlash
                  ? 'bg-emerald-400 border-emerald-300 text-slate-950'
                  : 'bg-emerald-500/20 border-emerald-400/50 text-emerald-100'
              }`}
            >
              <Crosshair className="w-4 h-4 shrink-0" aria-hidden="true" />
              {zeroSavedFlash
                ? 'Position neutre enregistrée ✓'
                : 'Définir ma position droite (Zéro)'}
            </button>

            <p className="text-xs text-slate-400 leading-relaxed">
              Tiens ton téléphone dans ta position habituelle (portrait ou paysage), touche{' '}
              <strong className="text-slate-200">Zéro</strong>, puis penche à gauche et à droite
              pour vérifier la jauge.
            </p>
          </div>

          {/* STEP 3 : Precision & Sensitivity */}
          <div className="pt-4 border-t border-white/8 space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
              2. Précision de direction
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(['doux', 'precis', 'vif'] as GyroSensitivityPreset[]).map((preset) => {
                const spec = GYRO_SENSITIVITY_SPECS[preset];
                const active = settings.sensitivity === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => onChangeSensitivity(preset)}
                    className={`min-h-[54px] px-2 py-2 rounded-2xl border text-center transition-colors active:scale-[0.98] cursor-pointer ${
                      active
                        ? 'bg-sky-400 text-slate-950 border-sky-300'
                        : 'bg-slate-900/90 border-white/10 text-slate-200'
                    }`}
                  >
                    <div className="text-xs font-bold leading-tight">{spec.label}</div>
                    <div
                      className={`text-[10px] mt-0.5 ${
                        active ? 'text-slate-900' : 'text-slate-400'
                      }`}
                    >
                      ±{spec.fullLockDeg}°
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Invert Steer Toggle */}
            <button
              type="button"
              onClick={onToggleInvertSteer}
              className={`w-full min-h-[48px] px-3.5 rounded-2xl border flex items-center justify-between gap-2 text-xs font-bold transition-colors active:scale-[0.99] cursor-pointer ${
                settings.invertSteer
                  ? 'bg-amber-400/18 border-amber-400/50 text-amber-100'
                  : 'bg-slate-900/90 border-white/10 text-slate-200'
              }`}
            >
              <span className="flex items-center gap-2">
                <ArrowLeftRight className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
                Inverser gauche / droite
              </span>
              <span>{settings.invertSteer ? 'Inversé' : 'Normal'}</span>
            </button>

            {assistSheet && controlMode === 'gyro_full' && (
              <div className="flex items-start gap-2 text-xs text-emerald-200/90 bg-emerald-500/10 border border-emerald-400/25 rounded-xl px-3 py-2">
                <Sparkles className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  La <strong>Voile auto</strong> est activée : tu n’as qu’à pencher à gauche/droite
                  pour diriger.
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Sticky Bottom CTA */}
        <div
          className="shrink-0 px-5 pt-3 border-t border-white/10 bg-[#080e18]"
          style={{ paddingBottom: 'max(0.85rem, env(safe-area-inset-bottom))' }}
        >
          <button
            type="button"
            onClick={onFinish}
            className="w-full min-h-[50px] px-5 rounded-2xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-display font-extrabold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-transform cursor-pointer"
          >
            <Play className="w-4 h-4 fill-slate-950 shrink-0" aria-hidden="true" />
            {bothSidesTested ? 'Calibration validée — Rouler !' : 'C’est bon — Rouler !'}
          </button>
        </div>
      </div>
    </div>
  );
};
