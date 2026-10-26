import React from "react";
import { Calculator, Flame, Plus, TrendingUp } from "lucide-react";
import { equipmentNames, muscleNames } from "../../lib";
import { progressionRuleLabel } from "../../utils/workoutMath";
import SetCircle, { setState } from "./SetCircle";

const isWorking = (set) => set.setType !== "warmup";

function setLabel(sets, index) {
  const set = sets[index];
  if (set.setType === "warmup") return "Warm-up";
  if (set.setType === "amrap") return "AMRAP";
  if (set.setType === "dropset") return "Drop";
  return `Satz ${sets.slice(0, index + 1).filter(isWorking).length}`;
}

export const isBarbellExercise = (exercise) => exercise.equipment === "barbell" || Number(exercise.bar_weight) > 0;

/** Current working weight: the first working set, falling back to the prescription. */
export const workingWeightOf = (exercise) => Number(exercise.sets.find(isWorking)?.weight ?? exercise.current_weight) || 0;

export default function ExerciseWorkoutCard({ exercise, index, disabled = false, canAddSet = true, onCycleSet, onInspectSet, onAddSet, onOpenCalculator }) {
  const working = exercise.sets.filter(isWorking);
  const logged = working.filter((set) => setState(set) !== "pending").length;
  const reps = exercise.target_reps_min === exercise.target_reps_max ? exercise.target_reps_min : `${exercise.target_reps_min}–${exercise.target_reps_max}`;
  const done = working.length > 0 && logged >= working.length;

  return (
    <section className="overflow-hidden rounded-2xl border border-white/8 bg-[#161618]" aria-labelledby={`exercise-${exercise.exercise_id}`}>
      <header className="flex items-start gap-3 px-4 pt-5 pb-4 md:px-5">
        <span className="pt-0.5 font-mono text-sm text-[var(--accent)] tabular-nums" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
        <div className="min-w-0 flex-1">
          <h2 id={`exercise-${exercise.exercise_id}`} className="text-[17px] break-words">{exercise.name}</h2>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {exercise.muscle_group && <span className="rounded-full bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] px-2.5 py-1 text-[11px] font-semibold text-[color-mix(in_srgb,var(--accent)_70%,white)]">{muscleNames[exercise.muscle_group] ?? exercise.muscle_group}</span>}
            {exercise.equipment && <span className="rounded-full border border-white/10 px-2.5 py-1 text-[11px] text-zinc-300">{equipmentNames[exercise.equipment] ?? exercise.equipment}</span>}
            <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 font-mono text-[11px] text-zinc-200 tabular-nums" title="Progressionsregel">
              <TrendingUp size={12} aria-hidden="true" />{progressionRuleLabel(exercise)}
            </span>
          </div>
          <p className="mt-2 text-[11px] text-zinc-400"><span className="font-mono tabular-nums">{exercise.target_sets} × {reps}</span> Wdh. · Pause <span className="font-mono tabular-nums">{exercise.rest_success_sec}s</span> / nach Fehlversuch <span className="font-mono tabular-nums">{exercise.rest_fail_sec}s</span></p>
        </div>
        <span className={`rounded-full px-2.5 py-1 font-mono text-xs tabular-nums ${done ? "bg-[var(--accent)] text-white" : "bg-white/5 text-zinc-400"}`} aria-label={`${logged} von ${working.length} Arbeitssätzen erfasst`}>{logged}/{working.length}</span>
      </header>

      <ol className="flex flex-wrap gap-x-3 gap-y-4 px-4 pb-5 md:gap-x-4 md:px-5" aria-label={`Sätze ${exercise.name}`}>
        {exercise.sets.map((set, setIndex) => (
          <li key={set.id} className="flex flex-col items-center gap-1.5">
            <span className={`text-[10px] tracking-wide ${set.setType === "warmup" ? "text-zinc-500" : "text-zinc-400"}`}>{setLabel(exercise.sets, setIndex)}</span>
            <SetCircle
              set={set}
              disabled={disabled}
              label={`${exercise.name}, ${setLabel(exercise.sets, setIndex)}`}
              onTap={() => onCycleSet(setIndex)}
              onInspect={() => onInspectSet(setIndex)}
            />
          </li>
        ))}
        <li className="flex flex-col items-center gap-1.5">
          <span className="text-[10px] text-transparent select-none" aria-hidden="true">+</span>
          <button type="button" disabled={disabled || !canAddSet} onClick={onAddSet}
            className="flex w-14 h-14 md:w-16 md:h-16 flex-col items-center justify-center rounded-full border-2 border-dashed border-zinc-700 text-zinc-400 hover:border-[var(--accent)] hover:text-[var(--accent)]"
            aria-label={`Zusätzlichen Satz zu ${exercise.name} hinzufügen`}>
            <Plus size={18} aria-hidden="true" />
            <span className="text-[10px] font-semibold">Satz</span>
          </button>
        </li>
      </ol>

      <div className="flex flex-wrap gap-1 border-t border-white/6 px-2 py-2 md:px-3">
        {isBarbellExercise(exercise) && (
          <button type="button" disabled={disabled} onClick={() => onOpenCalculator("plates")} className="flex min-h-10 items-center gap-2 rounded-lg px-3 text-xs text-zinc-300 hover:bg-white/5 hover:text-[var(--accent)]">
            <Calculator size={16} aria-hidden="true" />Scheibenrechner
          </button>
        )}
        <button type="button" disabled={disabled || !canAddSet} onClick={() => onOpenCalculator("warmup")} className="flex min-h-10 items-center gap-2 rounded-lg px-3 text-xs text-zinc-300 hover:bg-white/5 hover:text-[var(--accent)]">
          <Flame size={16} aria-hidden="true" />Warm-up generieren
        </button>
      </div>
    </section>
  );
}
