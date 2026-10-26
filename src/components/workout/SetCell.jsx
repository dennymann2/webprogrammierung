import React from "react";
import { formatKg } from "../../utils/workoutMath";

const typeLabels = { working: "Arbeitssatz", warmup: "Aufwärmsatz", amrap: "AMRAP", dropset: "Dropset" };

/** Glyph of an unlogged set: target reps, `8+` for AMRAP. */
function pendingGlyph(set) {
  if (set.setType === "amrap") return `${set.targetReps}+`;
  return set.targetReps;
}

export function setState(set) {
  if (set.completedReps === null || set.completedReps === undefined) return "pending";
  return set.completedReps >= set.targetReps ? "success" : "fail";
}

const cellStates = { pending: "planned", success: "hit", fail: "miss" };

/**
 * One set as a square cell. Tapping cycles pending → target reps → one rep
 * less … → 0 → pending; the weight below opens the set inspector.
 */
export function SetCell({ set, active = false, onTap, onInspect, label = "Satz", disabled = false }) {
  const state = setState(set);
  const glyph = state === "pending" ? pendingGlyph(set) : set.completedReps;
  const description = state === "pending"
    ? `offen, Ziel ${set.targetReps} Wdh. Tippen: Ziel geschafft`
    : `${set.completedReps} von ${set.targetReps} Wdh., ${state === "success" ? "geschafft" : "verfehlt"}. ${set.completedReps > 0 ? "Tippen: eine Wdh. weniger" : "Tippen: Satz zurücksetzen"}`;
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
        <button type="button" className="li-training__weight" aria-label={`${label} bearbeiten: ${formatKg(set.weight)} kg${rpe ? `, RPE ${formatKg(set.rpe, 1)}` : ""}`} disabled={disabled || !onInspect} onClick={onInspect}>
          {formatKg(set.weight)}<span className="li-unit">kg{rpe}</span>
        </button>
      )}
    </>
  );
}

export default SetCell;
