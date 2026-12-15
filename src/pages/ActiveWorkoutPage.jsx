import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Check, Flag, Play, Trash2 } from "lucide-react";
import ElapsedTime from "../components/ElapsedTime";
import ExerciseWorkoutCard, { isBarbellExercise, workingWeightOf } from "../components/workout/ExerciseWorkoutCard";
import GymCalculatorModal from "../components/workout/GymCalculatorModal";
import RestTimerBanner from "../components/workout/RestTimerBanner";
import SetInspectorModal from "../components/workout/SetInspectorModal";
import WorkoutSummaryModal from "../components/workout/WorkoutSummaryModal";
import { useWorkout } from "../context/WorkoutContext";
import { LiAlert, LiButton, LiDialog, LiNudge, LiPanel, LiReadout, LiSegments } from "../design/primitives";
import { number } from "../lib";
import { formatKg } from "../utils/workoutMath";
import "../training.css";

const MAX_SETS_PER_EXERCISE = 100;
const MAX_SETS_PER_WORKOUT = 400;
const WEIGHT_STEP = 2.5;
const isWorking = (set) => set.setType !== "warmup";
const isRecorded = (set) => set.status !== "pending";

/**
 * Sucht in Trainingsreihenfolge den ersten noch offenen Satz.
 * @param {!Array<!Object>} exercises Übungen der laufenden Sitzung.
 * @return {?Object} Übung und Satz mit beiden Indizes oder null nach dem
 *     letzten Satz.
 */
function findActiveSet(exercises) {
  for (const [exerciseIndex, exercise] of exercises.entries()) {
    const setIndex = exercise.sets.findIndex((set) => !isRecorded(set));
    if (setIndex !== -1) return { exerciseIndex, setIndex, exercise, set: exercise.sets[setIndex] };
  }
  return null;
}

function setTitle(exercise, setIndex) {
  const set = exercise.sets[setIndex];
  if (set.setType === "warmup") return "Aufwärmsatz";
  const working = exercise.sets.filter(isWorking);
  const position = exercise.sets.slice(0, setIndex + 1).filter(isWorking).length;
  const kind = { amrap: "AMRAP · ", dropset: "Drop · " }[set.setType] ?? "";
  return `${kind}Satz ${position} von ${working.length}`;
}

/**
 * Hält Gewicht und Wiederholungen bis zur Bestätigung lokal.
 * @param {!Object} props Offener Satz, Eingabesperre und Rückruf zum
 *     Protokollieren.
 * @return {!React.ReactElement}
 */
function CurrentSet({ active, disabled, onLog }) {
  const { exercise, set } = active;
  const [weight, setWeight] = useState(Number(set.weight) || 0);
  const [reps, setReps] = useState(set.targetReps);
  return (
    <LiPanel signal label={setTitle(exercise, active.setIndex)} aria-label="Aktueller Satz">
      <div className="li-training__console">
        <h2 className="li-title-m">{exercise.name}</h2>
        <div className="li-training__hero" aria-live="polite">
          <span><span className="li-numeric-hero">{formatKg(weight)}</span><span className="li-unit">kg</span></span>
          <span className="li-numeric-xl li-training__target" data-state={reps < set.targetReps ? "miss" : undefined} aria-label={`${reps} von ${set.targetReps} Wiederholungen`}>×{reps}</span>
        </div>
        <div className="li-training__steppers">
          <LiNudge label="Gewicht" unit="kg" value={weight} step={WEIGHT_STEP} max={500} onChange={setWeight} />
          <LiNudge label="Wdh." value={reps} step={1} max={100} onChange={setReps} />
        </div>
        <LiButton variant="primary" size="large" block icon={Check} disabled={disabled} onClick={() => onLog(weight, reps)}>Satz loggen</LiButton>
      </div>
    </LiPanel>
  );
}

function errorText(error) {
  if (!error) return null;
  if (typeof error === "string") return error;
  return Object.values(error.errors || { general: error.message }).join(" ");
}

/**
 * Koordiniert die Satzeingabe, Pausen, Korrekturen und den Abschluss der
 * laufenden Sitzung.
 * @return {!React.ReactElement}
 */
export default function ActiveWorkoutPage() {
  const { activeSession, restTimer, lastWorkoutSummary, programs, dispatch, completeWorkout, isCompleting } = useWorkout();
  const [dialog, setDialog] = useState(null);
  const [saving, setSaving] = useState(false);
  const busy = saving || isCompleting;
  const [error, setError] = useState(null);
  const navigate = useNavigate();

  const send = (type, payload = {}) => dispatch({ type, payload });
  const dismissSummary = () => {
    send("DISMISS_WORKOUT_SUMMARY");
    void navigate("/");
  };
  const closeDialog = () => { if (!busy) { setDialog(null); setError(null); } };
  const finish = async () => {
    setSaving(true);
    setError(null);
    try {
      await completeWorkout();
      setDialog(null);
    } catch (error) {
      setError(error);
    } finally {
      setSaving(false);
    }
  };

  if (!activeSession) {
    const program = programs.find((item) => item.is_active);
    const routine = program?.routines?.[Number(program.next_routine_index || 0) % program.routines.length];
    return (
      <div className="li-root li-empty">
        <h1 className="li-title-l">Kein Training aktiv</h1>
        {routine?.exercises?.length ? <>
          <p className="li-body-s">Als Nächstes: {routine.name} · {routine.exercises.length} Übungen. Sätze und Pause bleiben beim Seitenwechsel erhalten.</p>
          <LiButton variant="primary" icon={Play} onClick={() => send("START_WORKOUT", { routineId: routine.id })}>Training starten</LiButton>
        </> : <>
          <p className="li-body-s">Es ist kein Programm aktiv.</p>
          <Link className="li-button" to="/routines">Programm wählen</Link>
        </>}
        {lastWorkoutSummary && <WorkoutSummaryModal summary={lastWorkoutSummary} onClose={dismissSummary} />}
      </div>
    );
  }

  const allSets = activeSession.exercises.flatMap((exercise) => exercise.sets);
  const workingSets = allSets.filter(isWorking);
  const completed = workingSets.filter(isRecorded).length;
  const achieved = workingSets.filter((set) => isRecorded(set) && set.completedReps >= set.targetReps).length;
  const ready = workingSets.length > 0 && workingSets.every(isRecorded) && activeSession.exercises.every((exercise) => exercise.sets.filter((set) => isWorking(set) && isRecorded(set)).length >= exercise.target_sets);
  const volume = workingSets.filter(isRecorded).reduce((total, set) => total + Number(set.weight) * Number(set.completedReps), 0);
  const active = findActiveSet(activeSession.exercises);
  function segmentState(set) {
    if (set.id === active?.set.id) return "active";
    if (!isRecorded(set)) return "off";
    return set.completedReps >= set.targetReps ? "hit" : "miss";
  }
  const segments = workingSets.map((set) => ({ id: set.id, state: segmentState(set) }));
  const selectedExercise = dialog?.exerciseIndex != null ? activeSession.exercises[dialog.exerciseIndex] : null;
  const selectedSet = dialog?.type === "set" ? selectedExercise?.sets[dialog.setIndex] : null;
  const capacityFor = (exercise) => Math.min(MAX_SETS_PER_EXERCISE - exercise.sets.length, MAX_SETS_PER_WORKOUT - allSets.length);
  const timerVisible = restTimer.isRunning || restTimer.totalSec > 0;

  return (
    <div className={`li-root li-training ${timerVisible ? "li-training--timer" : ""}`} data-density="glance">
      <header className="li-training__head">
        <h1 className="li-title-l">{activeSession.routineName}</h1>
        <div className="li-readout li-training__clock">
          <span className="li-label">Dauer</span>
          <span className="li-numeric-m"><ElapsedTime startedAt={activeSession.startedAt} /></span>
        </div>
      </header>
      <div className="li-training__progress">
        <LiSegments segments={segments} label={`${completed} von ${workingSets.length} Arbeitssätzen erfasst`} />
        <span className="li-label">Sätze {completed} / {workingSets.length}</span>
      </div>

      <div className="li-training__layout">
        <aside className="li-training__side">
          {active ? (
            <CurrentSet
              key={active.set.id}
              active={active}
              disabled={busy}
              onLog={(weight, reps) => send("LOG_SET", { exerciseIndex: active.exerciseIndex, setIndex: active.setIndex, weight, completedReps: reps })}
            />
          ) : (
            <LiPanel signal label="Alle Sätze erfasst">
              <div className="li-training__console">
                <LiReadout value={number(volume, 0)} unit="kg" size="xl" caption="Volumen dieses Trainings" />
                {ready
                  ? <LiButton variant="primary" size="large" block icon={Flag} disabled={busy} onClick={() => setDialog({ type: "complete" })}>Training abschließen</LiButton>
                  : <p className="li-body-s">Jede Übung braucht ihre geplanten Arbeitssätze. Füge fehlende Sätze hinzu oder mach Aufwärmsätze zu Arbeitssätzen.</p>}
              </div>
            </LiPanel>
          )}


          <section className="li-training__summary" aria-label="Bisher">
            <LiReadout label="Volumen" value={number(volume, 0)} unit="kg" size="m" />
            <LiReadout label="Geschafft" value={`${achieved}/${completed}`} size="m" />
          </section>

          <div className="li-training__end">
            {active && (
              <LiButton block icon={Flag} aria-disabled={!ready || busy} onClick={() => { if (ready && !busy) setDialog({ type: "complete" }); }}>Training abschließen</LiButton>
            )}
            {active && !ready && <p className="li-body-s">Erst nach allen Arbeitssätzen. Ein verfehlter Satz darf 0 Wdh. haben.</p>}
            <LiButton variant="ghost" block disabled={busy} onClick={() => setDialog({ type: "cancel" })}>Training verwerfen</LiButton>
          </div>
        </aside>

        <div className="li-training__exercises">
          <p className="li-body-s">Satz antippen: Ziel geschafft. Erneut antippen: eine Wdh. weniger. Gewicht antippen: Satz bearbeiten.</p>
          {activeSession.exercises.map((exercise, exerciseIndex) => (
            <ExerciseWorkoutCard
              key={exercise.id ?? exercise.exercise_id}
              exercise={exercise}
              activeSetId={active?.set.id}
              disabled={busy}
              canAddSet={capacityFor(exercise) > 0}
              onCycleSet={(setIndex) => send("CYCLE_SET_STATUS", { exerciseIndex, setIndex })}
              onInspectSet={(setIndex) => setDialog({ type: "set", exerciseIndex, setIndex })}
              onAddSet={() => send("ADD_SET", { exerciseIndex })}
              onOpenCalculator={(tab) => setDialog({ type: "calculator", exerciseIndex, tab })}
            />
          ))}
          <label className="li-field">
            <span className="li-label">Notiz</span>
            <textarea className="li-input li-training__notes" rows="3" disabled={busy} maxLength="2000" value={activeSession.notes || ""} placeholder="Squat: Tiefe gut, letzter Satz zäh" onChange={(event) => send("UPDATE_SESSION_NOTES", { notes: event.target.value })} />
          </label>
        </div>
      </div>

      <RestTimerBanner timer={restTimer} disabled={busy} onAdjust={(deltaSec) => send("ADJUST_REST_TIMER", { deltaSec })} onSkip={() => send("STOP_REST_TIMER")} />

      {selectedSet && (
        <SetInspectorModal
          key={selectedSet.id}
          exercise={selectedExercise}
          set={selectedSet}
          index={dialog.setIndex}
          onClose={closeDialog}
          onSave={(details) => { send("UPDATE_SET_DETAILS", { exerciseIndex: dialog.exerciseIndex, setIndex: dialog.setIndex, details }); closeDialog(); }}
          onRemove={() => { send("REMOVE_SET", { exerciseIndex: dialog.exerciseIndex, setIndex: dialog.setIndex }); closeDialog(); }}
        />
      )}
      {dialog?.type === "calculator" && selectedExercise && (
        <GymCalculatorModal
          exerciseName={selectedExercise.name}
          initialTab={dialog.tab}
          initialWeight={workingWeightOf(selectedExercise)}
          initialBarWeight={Number(selectedExercise.bar_weight) || 20}
          barbell={isBarbellExercise(selectedExercise)}
          existingWarmups={selectedExercise.sets.length - selectedExercise.sets.filter(isWorking).length}
          maxWarmups={capacityFor(selectedExercise)}
          onClose={closeDialog}
          onInjectWarmups={(warmupSetsArray) => { send("INJECT_WARMUP_SETS", { exerciseIndex: dialog.exerciseIndex, warmupSetsArray }); closeDialog(); }}
        />
      )}
      {dialog?.type === "complete" && (
        <LiDialog title="Training abschließen" onClose={closeDialog}>
          <p className="li-body">{completed} Arbeitssätze · {number(volume, 0)} kg Volumen. Nach dem Speichern werden die Arbeitsgewichte fürs nächste Training berechnet.</p>
          {error && <LiAlert variant="danger" label="Fehler">{errorText(error)}</LiAlert>}
          <div className="li-dialog__actions">
            <LiButton variant="primary" icon={Check} disabled={busy} onClick={finish}>{busy ? "Wird gespeichert" : "Speichern"}</LiButton>
            <LiButton disabled={busy} onClick={closeDialog}>Weitertrainieren</LiButton>
          </div>
        </LiDialog>
      )}
      {dialog?.type === "cancel" && (
        <LiDialog title="Training verwerfen" onClose={closeDialog}>
          <p className="li-body">Alle Sätze dieses Trainings werden gelöscht. Das lässt sich nicht rückgängig machen.</p>
          <div className="li-dialog__actions">
            <LiButton variant="danger" icon={Trash2} onClick={() => { send("CANCEL_WORKOUT"); setDialog(null); void navigate("/"); }}>Verwerfen</LiButton>
            <LiButton onClick={closeDialog}>Weitertrainieren</LiButton>
          </div>
        </LiDialog>
      )}
    </div>
  );
}
