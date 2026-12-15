import React from "react";
import { SkipForward, X } from "lucide-react";
import { LiButton, LiDial } from "../../design/primitives";
import { time } from "../../lib";

const ADJUST_SEC = 15;

/**
 * Zeigt nach dem Countdown das Ende der Pause an, bis die Anzeige geschlossen
 * oder der nächste Satz erfasst wird.
 * @param {!Object} props Timer, Zeitkorrektur in Sekunden, Aktion zum
 *     Überspringen und Eingabesperre.
 * @return {?React.ReactElement}
 */
export default function RestTimerBanner({ timer, onAdjust, onSkip, disabled = false }) {
  const finished = !timer.isRunning && timer.totalSec > 0;
  if (!timer.isRunning && !finished) return null;
  const pause = timer.mode === "fail" ? "Pause nach Fehlversuch" : "Pause";
  const label = finished ? "Pause vorbei" : pause;

  return (
    <aside className="li-root li-resttimer" aria-label="Pausentimer">
      <LiDial remaining={timer.remainingSec} total={timer.totalSec} size={56} stroke={4} center={false} done={finished} />
      <div className="li-resttimer__time">
        <span className="li-label" aria-live="polite">{label}</span>
        <span className="li-numeric-l" role="timer" aria-label={`Verbleibende Pause ${time(timer.remainingSec)}`}>{time(timer.remainingSec)}</span>
      </div>
      <div className="li-resttimer__actions">
        {!finished && <>
          <LiButton disabled={disabled} aria-label={`Pause um ${ADJUST_SEC} Sekunden verkürzen`} onClick={() => onAdjust(-ADJUST_SEC)}>−{ADJUST_SEC} s</LiButton>
          <LiButton disabled={disabled} aria-label={`Pause um ${ADJUST_SEC} Sekunden verlängern`} onClick={() => onAdjust(ADJUST_SEC)}>+{ADJUST_SEC} s</LiButton>
        </>}
        <LiButton variant="ghost" icon={finished ? X : SkipForward} disabled={disabled} onClick={onSkip}>{finished ? "Schließen" : "Überspringen"}</LiButton>
      </div>
    </aside>
  );
}
