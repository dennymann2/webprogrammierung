import React, { useState } from "react";
import { Check, Trash2 } from "lucide-react";
import { LiButton, LiChoice, LiDialog } from "../../design/primitives";
import { formatKg } from "../../utils/workoutMath";
import "./workout-dialogs.css";

export const SET_TYPES = [
  { value: "working", label: "Arbeitssatz" },
  { value: "warmup", label: "Aufwärmen" },
  { value: "amrap", label: "AMRAP" },
  { value: "dropset", label: "Dropset" },
];
const RPE_VALUES = [6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10];
const WEIGHT_STEP = 1.25;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const toQuarterKg = (value) => Math.round(Number(value) * 4) / 4;
const repsLabels = { pending: "offen", success: "geschafft", fail: "verfehlt" };
const repsColors = { pending: "var(--li-color-text-tertiary)", success: "var(--li-color-hit)", fail: "var(--li-color-miss)" };

/**
 * Bearbeitet Gewicht, Wiederholungen, Satzart und empfundene Anstrengung (RPE)
 * eines Satzes bis zur Bestätigung lokal.
 * @param {!Object} props Übung, Satz, Satzindex und Aktionen zum Speichern,
 *     Entfernen und Schließen.
 * @return {!React.ReactElement}
 */
export default function SetInspectorModal({ exercise, set, index, onSave, onRemove, onClose }) {
  const [weight, setWeight] = useState(Number(set.weight) || 0);
  const [reps, setReps] = useState(set.completedReps);
  const [setType, setSetType] = useState(set.setType);
  const [rpe, setRpe] = useState(set.rpe);
  const workingCount = exercise.sets.filter((item) => item.setType !== "warmup").length;
  // Löschen und Umwandeln in Aufwärmsätze müssen die Mindestzahl
  // an Arbeitssätzen der Routine erhalten.
  const protectedSet = set.setType !== "warmup" && workingCount <= exercise.target_sets;
  const result = reps >= set.targetReps ? "success" : "fail";
  const repsState = reps === null ? "pending" : result;
  const decrease = (value) => {
    if (value === null) return set.targetReps;
    return value === 0 ? null : value - 1;
  };
  const step = (delta) => setWeight((value) => clamp(toQuarterKg(Number(value) + delta), 0, 500));

  const save = (event) => {
    event.preventDefault();
    onSave({ weight: toQuarterKg(clamp(weight, 0, 500)), completedReps: reps, setType, rpe });
  };

  return (
    <LiDialog title={`${exercise.name} · Satz ${index + 1}`} onClose={onClose}>
      <form className="li-inspector" onSubmit={save}>
        <div className="li-field">
          <span className="li-label">Gewicht · Schritt {formatKg(WEIGHT_STEP)} kg</span>
          <div className="li-stepper">
            <button type="button" aria-label={`Gewicht um ${formatKg(WEIGHT_STEP)} kg verringern`} onClick={() => step(-WEIGHT_STEP)}>−</button>
            <label className="li-stepper__value">
              <span className="sr-only">Gewicht in kg</span>
              <span>
                <input className="li-inspector__weight li-numeric-l" type="number" inputMode="decimal" min="0" max="500" step="0.25" required
                  value={weight}
                  onChange={(event) => setWeight(event.target.value === "" ? "" : Number(event.target.value))}
                  onBlur={() => setWeight((value) => clamp(toQuarterKg(value || 0), 0, 500))} />
                <span className="li-unit">kg</span>
              </span>
            </label>
            <button type="button" aria-label={`Gewicht um ${formatKg(WEIGHT_STEP)} kg erhöhen`} onClick={() => step(WEIGHT_STEP)}>+</button>
          </div>
        </div>

        <div className="li-field">
          <span className="li-label">Wdh. · Ziel {set.setType === "amrap" ? `${set.targetReps}+` : set.targetReps}</span>
          <div className="li-stepper">
            <button type="button" aria-label="Eine Wiederholung weniger" onClick={() => setReps(decrease)}>−</button>
            <span className="li-stepper__value" aria-live="polite">
              <span><span className="li-numeric-l" style={{ color: repsColors[repsState] }}>{reps ?? "–"}</span><span className="li-unit">{repsLabels[repsState]}</span></span>
            </span>
            <button type="button" aria-label="Eine Wiederholung mehr" onClick={() => setReps((value) => (value === null ? 0 : Math.min(100, value + 1)))}>+</button>
          </div>
        </div>

        <div className="li-field">
          <LiChoice legend="Satztyp" fill value={setType} onChange={setSetType}
            options={SET_TYPES.map((type) => ({ ...type, disabled: type.value === "warmup" && protectedSet }))} />
          {protectedSet && <span className="li-field__hint">Das Programm verlangt {exercise.target_sets} Arbeitssätze. Nur zusätzliche Sätze lassen sich zu Aufwärmsätzen machen oder entfernen.</span>}
        </div>

        <div className="li-field">
          <LiChoice legend="RPE · optional" value={rpe} onChange={setRpe}
            options={[{ value: null, label: "–", ariaLabel: "Kein RPE" }, ...RPE_VALUES.map((value) => ({ value, label: formatKg(value, 1), ariaLabel: `RPE ${formatKg(value, 1)}` }))]} />
          <span className="li-field__hint">10 = Muskelversagen · 8 = noch 2 Wdh. möglich</span>
        </div>

        <div className="li-dialog__actions">
          <LiButton type="submit" variant="primary" icon={Check}>Übernehmen</LiButton>
          <LiButton variant="danger" icon={Trash2} disabled={protectedSet} onClick={onRemove}>Satz entfernen</LiButton>
        </div>
      </form>
    </LiDialog>
  );
}
