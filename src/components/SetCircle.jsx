import React from "react";
import { Check, Minus } from "lucide-react";
import "../workout.css";

/** The same one-tap control is used by the real tracker and the Home demo. */
export function SetCircle({ set, onClick, label = "Satz", disabled = false }) {
  const status = set.status || "pending";
  const pending = status === "pending";
  const reps = pending ? set.targetReps : set.completedReps;
  const description = pending
    ? `offen, Ziel ${set.targetReps} Wiederholungen. Tippen: Ziel erreicht`
    : `${reps} von ${set.targetReps} Wiederholungen, ${status === "success" ? "geschafft" : "Ziel verfehlt"}. ${reps > 0 ? "Tippen: eine Wiederholung weniger" : "Tippen: Satz zurücksetzen"}`;

  return (
    <button
      type="button"
      className={`lw-set-circle lw-set-circle--${status} font-mono tabular-nums`}
      aria-label={`${label}: ${description}`}
      aria-pressed={!pending}
      disabled={disabled}
      onClick={onClick}
      title={description}
    >
      {!pending && (
        <span className="lw-circle-mark" aria-hidden="true">
          {status === "success" ? <Check size={12} strokeWidth={3} /> : <Minus size={12} strokeWidth={3} />}
        </span>
      )}
      <span>{reps}</span>
    </button>
  );
}

export default SetCircle;
