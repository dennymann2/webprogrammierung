import React from "react";
import { BellRing, SkipForward, Timer, X } from "lucide-react";
import { formatCountdown } from "../../utils/workoutMath";

const ADJUST_SEC = 15;

/**
 * Floating live-activity banner for the rest between sets. Stays visible after
 * the countdown ends as a "go" cue until the next set or a dismiss.
 */
export default function RestTimerBanner({ timer, onAdjust, onSkip, disabled = false }) {
  const finished = !timer.isRunning && timer.totalSec > 0;
  if (!timer.isRunning && !finished) return null;
  const failMode = timer.mode === "fail";
  const progress = timer.totalSec > 0 ? Math.min(100, Math.max(0, ((timer.totalSec - timer.remainingSec) / timer.totalSec) * 100)) : 100;
  const tone = finished ? "text-[var(--accent)]" : failMode ? "text-amber-300" : "text-[var(--accent)]";
  const bar = failMode && !finished ? "bg-amber-400" : "bg-[var(--accent)]";

  return (
    <aside
      aria-label="Pausentimer"
      className="fixed inset-x-3 bottom-[calc(86px+env(safe-area-inset-bottom,0px))] z-40 overflow-hidden rounded-2xl border border-white/10 bg-zinc-900/90 shadow-[0_8px_40px_rgb(0_0_0/.55)] backdrop-blur-xl md:inset-x-auto md:bottom-6 md:left-[calc(256px+(100vw-256px)/2)] md:w-[min(560px,calc(100vw-304px))] md:-translate-x-1/2"
    >
      <div className="flex items-center gap-3 px-4 py-3 md:gap-4 md:px-5">
        <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/5 ${tone}`} aria-hidden="true">
          {finished ? <BellRing size={20} /> : <Timer size={20} />}
        </span>
        <div className="min-w-0 flex-1">
          <p className={`truncate text-[11px] font-semibold tracking-[.06em] uppercase ${tone}`} aria-live="polite">
            {finished ? "Pause vorbei – nächster Satz" : failMode ? "Erhöhte Pause nach Fehlversuch" : "Standard-Pause"}
          </p>
          <strong className="block font-mono text-3xl leading-tight font-semibold tracking-tight text-zinc-50 tabular-nums md:text-4xl" role="timer" aria-label={`Verbleibende Pause ${formatCountdown(timer.remainingSec)}`}>
            {formatCountdown(timer.remainingSec)}
          </strong>
        </div>
        {!finished && (
          <div className="flex shrink-0 items-center gap-1.5">
            <button type="button" disabled={disabled} className="min-h-11 min-w-12 rounded-xl border border-white/10 bg-white/5 px-2 font-mono text-xs text-zinc-200 tabular-nums hover:bg-white/10" aria-label={`Pause um ${ADJUST_SEC} Sekunden verkürzen`} onClick={() => onAdjust(-ADJUST_SEC)}>−{ADJUST_SEC}s</button>
            <button type="button" disabled={disabled} className="min-h-11 min-w-12 rounded-xl border border-white/10 bg-white/5 px-2 font-mono text-xs text-zinc-200 tabular-nums hover:bg-white/10" aria-label={`Pause um ${ADJUST_SEC} Sekunden verlängern`} onClick={() => onAdjust(ADJUST_SEC)}>+{ADJUST_SEC}s</button>
          </div>
        )}
        <button type="button" disabled={disabled} className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-white/10 px-3 text-xs font-semibold text-zinc-50 hover:bg-white/15" aria-label={finished ? "Hinweis schließen" : "Pause überspringen"} onClick={onSkip}>
          {finished ? <X size={16} aria-hidden="true" /> : <><SkipForward size={16} aria-hidden="true" /><span className="hidden sm:inline">Skip</span></>}
        </button>
      </div>
      <div className="h-1 bg-white/5" role="progressbar" aria-label="Pausenfortschritt" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}>
        <div className={`h-full ${bar} transition-[width] duration-1000 ease-linear motion-reduce:transition-none`} style={{ width: `${progress}%` }} />
      </div>
    </aside>
  );
}
