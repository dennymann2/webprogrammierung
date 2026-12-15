import React from "react";
import { formatKg } from "../../utils/workoutMath";

const typeLabels = { working: "Arbeitssatz", warmup: "Aufwärmsatz", amrap: "AMRAP", dropset: "Dropset" };

/**
 * Kennzeichnet ein offenes Wiederholungsziel bei AMRAP mit einem Pluszeichen.
 * @param {!Object} set Noch offener Satz.
 * @return {(number|string)} Wiederholungsziel mit optionalem Pluszeichen.
 */
function pendingGlyph(set) {
  if (set.setType === "amrap") return `${set.targetReps}+`;
  return set.targetReps;
}

/**
 * Unterscheidet eine fehlende Eingabe von einem erfassten Fehlversuch mit null
 * Wiederholungen.
 * @param {!Object} set Satz mit Ziel und tatsächlichen Wiederholungen.
 * @return {string} Status pending, success oder fail.
 */
export function setState(set) {
  if (set.completedReps === null || set.completedReps === undefined) return "pending";
  return set.completedReps >= set.targetReps ? "success" : "fail";
}

const cellStates = { pending: "planned", success: "hit", fail: "miss" };

/**
 * Trennt das Erfassen der Wiederholungen vom Bearbeiten des Gewichts. Die
 * Satzzelle meldet einen Tipp, die Gewichtsangabe öffnet die Details.
 * @param {!Object} props Satzdaten, Markierung, Beschriftung, Eingabesperre
 *     und Aktionen für die beiden Schaltflächen.
 * @return {!React.ReactElement}
 */
export function SetCell({ set, active = false, onTap, onInspect, label = "Satz", disabled = false }) {
  const state = setState(set);
  const glyph = state === "pending" ? pendingGlyph(set) : set.completedReps;
  const outcome = state === "success" ? "geschafft" : "verfehlt";
  const nextTap = set.completedReps > 0 ? "eine Wdh. weniger" : "Satz zurücksetzen";
  const description = state === "pending"
    ? `offen, Ziel ${set.targetReps} Wdh. Tippen: Ziel geschafft`
    : `${set.completedReps} von ${set.targetReps} Wdh., ${outcome}. Tippen: ${nextTap}`;
  const hasWeight = set.weight !== undefined && set.weight !== null;
  const rpe = set.rpe != null && state !== "pending" ? ` @${formatKg(set.rpe, 1)}` : "";

  return (
    <>
      <button
        type="button"
        className="li-set-cell"
        data-state={state === "pending" && active ? "active" : cellStates[state]}
        data-kind={set.setType === "warmup" ? "warmup" : undefined}
        aria-label={`${label} (${typeLabels[set.setType] ?? typeLabels.working}): ${description}`}
        aria-pressed={state !== "pending"}
        title={description}
        disabled={disabled}
        onClick={onTap}
      >
        {glyph}
      </button>
      {hasWeight && (
        <button type="button" className="li-training__weight" disabled={disabled || !onInspect} onClick={onInspect}>
          {formatKg(set.weight)} <span className="li-unit">kg{rpe}</span>
          <span className="sr-only"> {label} bearbeiten</span>
        </button>
      )}
    </>
  );
}

export default SetCell;
