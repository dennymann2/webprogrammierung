import React, { useState } from "react";
import { Check, Minus, Plus, Trash2 } from "lucide-react";
import { Button, Modal } from "../../components";
import { formatKg } from "../../utils/workoutMath";

export const SET_TYPES = [
  { value: "working", label: "Working" },
  { value: "warmup", label: "Warmup" },
  { value: "amrap", label: "AMRAP" },
  { value: "dropset", label: "Dropset" },
];
const RPE_VALUES = [6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10];
const WEIGHT_STEP = 1.25;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const toQuarterKg = (value) => Math.round(Number(value) * 4) / 4;

function Stepper({ label, value, unit, onDecrement, onIncrement, decrementLabel, incrementLabel, children }) {
  return (
    <div className="rounded-2xl border border-white/8 bg-zinc-950/60 p-4">
      <div className="mb-3 text-[11px] font-semibold tracking-[.08em] text-zinc-400 uppercase">{label}</div>
      <div className="flex items-center gap-3">
        <button type="button" className="flex h-12 min-w-14 items-center justify-center gap-1 rounded-xl border border-white/10 bg-white/5 text-sm text-zinc-200 hover:bg-white/10" aria-label={decrementLabel} onClick={onDecrement}>
          <Minus size={15} aria-hidden="true" />{unit && <span className="font-mono tabular-nums">{unit}</span>}
        </button>
        <div className="min-w-0 flex-1 text-center">{children ?? <span className="font-mono text-3xl font-semibold tabular-nums text-zinc-50">{value}</span>}</div>
        <button type="button" className="flex h-12 min-w-14 items-center justify-center gap-1 rounded-xl border border-white/10 bg-white/5 text-sm text-zinc-200 hover:bg-white/10" aria-label={incrementLabel} onClick={onIncrement}>
          <Plus size={15} aria-hidden="true" />{unit && <span className="font-mono tabular-nums">{unit}</span>}
        </button>
      </div>
    </div>
  );
}

/** Fine-tune a single set: weight in 1.25 kg steps, reps, set type and RPE. */
export default function SetInspectorModal({ exercise, set, index, onSave, onRemove, onClose }) {
  const [weight, setWeight] = useState(Number(set.weight) || 0);
  const [reps, setReps] = useState(set.completedReps);
  const [setType, setSetType] = useState(set.setType);
  const [rpe, setRpe] = useState(set.rpe);
  const workingCount = exercise.sets.filter((item) => item.setType !== "warmup").length;
  // The routine prescribes a minimum number of working sets; those cannot become warm-ups or be removed.
  const protectedSet = set.setType !== "warmup" && workingCount <= exercise.target_sets;
  const repsState = reps === null ? "pending" : reps >= set.targetReps ? "success" : "fail";

  const save = (event) => {
    event.preventDefault();
    onSave({ weight: toQuarterKg(clamp(weight, 0, 500)), completedReps: reps, setType, rpe });
  };

  return (
    <Modal title={`${exercise.name} · Satz ${index + 1}`} onClose={onClose}>
      <form className="flex flex-col gap-4" onSubmit={save}>
        <Stepper
          label="Gewicht"
          unit={formatKg(WEIGHT_STEP)}
          decrementLabel={`Gewicht um ${formatKg(WEIGHT_STEP)} kg verringern`}
          incrementLabel={`Gewicht um ${formatKg(WEIGHT_STEP)} kg erhöhen`}
          onDecrement={() => setWeight((value) => clamp(toQuarterKg(value - WEIGHT_STEP), 0, 500))}
          onIncrement={() => setWeight((value) => clamp(toQuarterKg(value + WEIGHT_STEP), 0, 500))}
        >
          <label className="flex items-baseline justify-center gap-1">
            <span className="sr-only">Gewicht in kg</span>
            <input
              className="w-28 border-0 bg-transparent p-0 text-center font-mono text-3xl font-semibold tabular-nums text-zinc-50 hover:border-0 focus:border-0"
              type="number" inputMode="decimal" min="0" max="500" step="0.25" required
              value={weight}
              onChange={(event) => setWeight(event.target.value === "" ? "" : Number(event.target.value))}
              onBlur={() => setWeight((value) => clamp(toQuarterKg(value || 0), 0, 500))}
            />
            <span className="text-sm text-zinc-400">kg</span>
          </label>
        </Stepper>

        <Stepper
          label={<>Wiederholungen · Ziel <span className="font-mono tabular-nums">{set.setType === "amrap" ? `${set.targetReps}+` : set.targetReps}</span></>}
          decrementLabel="Eine Wiederholung weniger"
          incrementLabel="Eine Wiederholung mehr"
          onDecrement={() => setReps((value) => (value === null ? set.targetReps : value === 0 ? null : value - 1))}
          onIncrement={() => setReps((value) => (value === null ? 0 : Math.min(100, value + 1)))}
        >
          <div className="flex flex-col items-center">
            <span className={`font-mono text-3xl font-semibold tabular-nums ${repsState === "pending" ? "text-zinc-500" : repsState === "success" ? "text-[var(--accent)]" : "text-amber-300"}`}>{reps ?? "–"}</span>
            <span className="text-[11px] text-zinc-500">{repsState === "pending" ? "noch offen" : repsState === "success" ? "Ziel erreicht" : "unter Ziel"}</span>
          </div>
        </Stepper>

        <fieldset>
          <legend className="mb-2 text-[11px] font-semibold tracking-[.08em] text-zinc-400 uppercase">Satztyp</legend>
          <div className="grid grid-cols-4 gap-1 rounded-xl bg-zinc-950/60 p-1">
            {SET_TYPES.map((type) => {
              const disabled = type.value === "warmup" && protectedSet;
              const selected = setType === type.value;
              return (
                <button key={type.value} type="button" aria-pressed={selected} disabled={disabled}
                  className={`min-h-10 rounded-lg text-xs font-semibold ${selected ? "bg-[var(--accent)] text-white" : "text-zinc-300 hover:bg-white/5"}`}
                  onClick={() => setSetType(type.value)}>{type.label}</button>
              );
            })}
          </div>
          {protectedSet && <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">Deine Routine verlangt mindestens <span className="font-mono tabular-nums">{exercise.target_sets}</span> Arbeitssätze. Nur zusätzliche Sätze lassen sich zu Warm-ups machen oder entfernen.</p>}
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-[11px] font-semibold tracking-[.08em] text-zinc-400 uppercase">RPE · optional</legend>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" aria-pressed={rpe === null} className={`min-h-10 min-w-10 rounded-lg border px-2 text-xs ${rpe === null ? "border-[var(--accent)] text-zinc-50" : "border-white/10 text-zinc-400 hover:bg-white/5"}`} onClick={() => setRpe(null)}>–</button>
            {RPE_VALUES.map((value) => (
              <button key={value} type="button" aria-pressed={rpe === value} aria-label={`RPE ${formatKg(value, 1)}`}
                className={`min-h-10 min-w-11 rounded-lg border px-2 font-mono text-xs tabular-nums ${rpe === value ? "border-[var(--accent)] bg-[var(--accent)] text-white" : "border-white/10 text-zinc-300 hover:bg-white/5"}`}
                onClick={() => setRpe(value)}>{formatKg(value, 1)}</button>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-zinc-500">10 = Muskelversagen · 8 = noch 2 Wiederholungen im Tank</p>
        </fieldset>

        <Button type="submit" icon={Check}>Änderungen übernehmen</Button>
        <Button type="button" className="secondary" icon={Trash2} disabled={protectedSet} onClick={onRemove}>Satz entfernen</Button>
      </form>
    </Modal>
  );
}
