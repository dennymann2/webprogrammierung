import { ExerciseView } from "../Model";
import React from "react";
import { Calculator, Flame, Plus } from "lucide-react";
import { equipmentNames, muscleNames, time } from "../../lib";
import { progressionRuleLabel } from "../../utils/workoutMath";
import { LiButton, LiIcon } from "../../design/primitives";
import SetCell, { setState } from "./SetCell";

const isWorking = (set) => set.setType !== "warmup";

function setLabel(sets, index) {
  const set = sets[index];
  if (set.setType === "warmup") return "Aufw.";
  if (set.setType === "amrap") return "AMRAP";
  if (set.setType === "dropset") return "Drop";
  return `Satz ${sets.slice(0, index + 1).filter(isWorking).length}`;
}

/**
 * Berücksichtigt neben der Geräteart auch ein hinterlegtes Stangengewicht.
 * @param {!Object} exercise Übung der aktiven Sitzung.
 * @return {boolean} Ob der Scheibenrechner für die Übung verfügbar sein soll.
 */
export const isBarbellExercise = (exercise) => exercise.equipment === "barbell" || Number(exercise.bar_weight) > 0;

/**
 * Bestimmt das Startgewicht für den Rechner aus dem ersten Arbeitssatz.
 * @param {!Object} exercise Übung mit Sätzen und Gewichtsvorgabe.
 * @return {number} Gewicht in kg, ersatzweise die Vorgabe oder 0.
 */
export const workingWeightOf = (exercise) => Number(exercise.sets.find(isWorking)?.weight ?? exercise.current_weight) || 0;

/**
 * Zeigt die Vorgaben und den Fortschritt einer Übung. Für die Vollständigkeit
 * zählen nur protokollierte Sätze außerhalb des Aufwärmens.
 * @param {!Object} props Übung mit Sätzen, aktiver Satz, Eingabesperren und
 *     Aktionen zur Satzbearbeitung und zum Öffnen des Rechners.
 * @return {!React.ReactElement}
 */
export default function ExerciseWorkoutCard({ exercise, activeSetId, disabled = false, canAddSet = true, onCycleSet, onInspectSet, onAddSet, onOpenCalculator }) {
  const working = exercise.sets.filter(isWorking);
  const logged = working.filter((set) => setState(set) !== "pending").length;
  const reps = exercise.target_reps_min === exercise.target_reps_max ? exercise.target_reps_min : `${exercise.target_reps_min}–${exercise.target_reps_max}`;
  const done = working.length > 0 && logged >= working.length;
  const details = [muscleNames[exercise.muscle_group] ?? exercise.muscle_group, equipmentNames[exercise.equipment] ?? exercise.equipment].filter(Boolean).join(" · ");
  const headingId = `exercise-${exercise.exercise_id}`;

  return (
    <section className="li-panel li-training__exercise" aria-labelledby={headingId}>
      <header className="li-training__exercise-head">
        <ExerciseView exercise={exercise} preview />
        <div>
          <h2 id={headingId} className="li-title-m">{exercise.name}</h2>
          <p className="li-body-s">{exercise.target_sets} × {reps} Wdh.{details && ` · ${details}`}</p>
          <p className="li-body-s">Pause {time(exercise.rest_success_sec)} · nach Fehlversuch {time(exercise.rest_fail_sec)} · {progressionRuleLabel(exercise)}</p>
        </div>
        <span className="li-numeric-s" data-done={done || undefined} aria-label={`${logged} von ${working.length} Arbeitssätzen erfasst`}>{logged}/{working.length}</span>
      </header>

      <ol className="li-training__sets" aria-label={`Sätze ${exercise.name}`}>
        {exercise.sets.map((set, setIndex) => (
          <li key={set.id}>
            <span className="li-label">{setLabel(exercise.sets, setIndex)}</span>
            <SetCell
              set={set}
              active={set.id === activeSetId}
              disabled={disabled}
              label={`${exercise.name}, ${setLabel(exercise.sets, setIndex)}`}
              onTap={() => onCycleSet(setIndex)}
              onInspect={() => onInspectSet(setIndex)}
            />
          </li>
        ))}
        <li>
          <span className="li-label" aria-hidden="true">&nbsp;</span>
          <button type="button" className="li-set-cell li-set-cell--add" disabled={disabled || !canAddSet} onClick={onAddSet} aria-label={`Zusätzlichen Satz zu ${exercise.name} hinzufügen`}>
            <LiIcon icon={Plus} />
          </button>
        </li>
      </ol>

      <div className="li-training__tools">
        {isBarbellExercise(exercise) && <LiButton variant="ghost" icon={Calculator} disabled={disabled} onClick={() => onOpenCalculator("plates")}>Scheibenrechner</LiButton>}
        <LiButton variant="ghost" icon={Flame} disabled={disabled || !canAddSet} onClick={() => onOpenCalculator("warmup")}>Aufwärmsätze</LiButton>
      </div>
    </section>
  );
}
