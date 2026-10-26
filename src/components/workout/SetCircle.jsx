import React from "react";
import { Pencil } from "lucide-react";
import { formatKg } from "../../utils/workoutMath";

const typeLabels = { working: "Arbeitssatz", warmup: "Aufwärmsatz", amrap: "AMRAP", dropset: "Dropset" };

/** Centre glyph of an unlogged set: target reps, `W` for warm-ups, `8+` for AMRAP. */
function pendingGlyph(set) {
  if (set.setType === "warmup") return "W";
  if (set.setType === "amrap") return `${set.targetReps}+`;
  return set.targetReps;
}

export function setState(set) {
  if (set.completedReps === null || set.completedReps === undefined) return "pending";
  return set.completedReps >= set.targetReps ? "success" : "fail";
}

const circleStyles = {
  pending: "bg-zinc-800/90 border-2 border-zinc-700 text-zinc-300 hover:border-[var(--accent)]",
  success: "bg-[var(--accent)] border-2 border-[var(--accent)] text-white shadow-lg shadow-[color-mix(in_srgb,var(--accent)_35%,transparent)]",
  fail: "bg-amber-500/20 border-2 border-amber-500 text-amber-300",
};

/**
 * One set as a tappable circle. Tapping cycles pending → target reps → one rep
 * less … → 0 → pending; the weight label below opens the set inspector.
 */
export function SetCircle({ set, onTap, onInspect, label = "Satz", disabled = false }) {
  const state = setState(set);
  const glyph = state === "pending" ? pendingGlyph(set) : set.completedReps;
  const description = state === "pending"
    ? `offen, Ziel ${set.targetReps} Wiederholungen. Tippen: Ziel erreicht`
    : `${set.completedReps} von ${set.targetReps} Wiederholungen, ${state === "success" ? "geschafft" : "Ziel verfehlt"}. ${set.completedReps > 0 ? "Tippen: eine Wiederholung weniger" : "Tippen: Satz zurücksetzen"}`;
  const hasWeight = set.weight !== undefined && set.weight !== null;

  return (
    <div className="flex flex-col items-center gap-1.5">
      <button
        type="button"
        className={`relative flex w-14 h-14 md:w-16 md:h-16 shrink-0 items-center justify-center rounded-full font-mono tabular-nums font-semibold transition-[transform,background-color,border-color] duration-150 enabled:active:scale-95 motion-reduce:transition-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--accent)] ${circleStyles[state]} ${String(glyph).length > 2 ? "text-lg" : "text-xl md:text-2xl"}`}
        aria-label={`${label} (${typeLabels[set.setType] ?? typeLabels.working}): ${description}`}
        aria-pressed={state !== "pending"}
        title={description}
        disabled={disabled}
        onClick={onTap}
      >
        {glyph}
        {set.rpe != null && state !== "pending" && (
          <span className="absolute -top-1 -right-1 rounded-full bg-zinc-900 px-1.5 py-0.5 text-[9px] leading-none text-zinc-300 ring-1 ring-zinc-700" aria-hidden="true">@{formatKg(set.rpe, 0)}</span>
        )}
      </button>
      {hasWeight && (onInspect ? (
        <button
          type="button"
          className="flex min-h-8 items-center gap-1 rounded-md px-1.5 text-xs text-zinc-200 hover:bg-white/5 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
          aria-label={`${label} bearbeiten: ${formatKg(set.weight)} kg`}
          disabled={disabled}
          onClick={onInspect}
        >
          <span className="font-mono tabular-nums">{formatKg(set.weight)}</span>
          <span className="text-zinc-500">kg</span>
          <Pencil size={11} className="text-zinc-500" aria-hidden="true" />
        </button>
      ) : (
        <span className="text-xs text-zinc-300"><span className="font-mono tabular-nums">{formatKg(set.weight)}</span> <span className="text-zinc-500">kg</span></span>
      ))}
    </div>
  );
}

export default SetCircle;
