import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, CheckCheck, Clock3, Flag, Play, Trash2 } from "lucide-react";
import { Button, Empty, ErrorBox, Field, Modal, PageTitle, Progress } from "../components";
import ExerciseWorkoutCard, { isBarbellExercise, workingWeightOf } from "../components/workout/ExerciseWorkoutCard";
import GymCalculatorModal from "../components/workout/GymCalculatorModal";
import RestTimerBanner from "../components/workout/RestTimerBanner";
import SetInspectorModal from "../components/workout/SetInspectorModal";
import WorkoutSummaryModal from "../components/workout/WorkoutSummaryModal";
import { useWorkout } from "../context/WorkoutContext";
import { number, time } from "../lib";

const MAX_SETS_PER_EXERCISE = 100;
const MAX_SETS_PER_WORKOUT = 400;
const isWorking = (set) => set.setType !== "warmup";
const isRecorded = (set) => set.status !== "pending";

function StatRow({ label, children }) {
  return <div className="flex items-center justify-between gap-3 text-xs"><span className="text-zinc-400">{label}</span><strong className="font-mono font-medium text-zinc-200 tabular-nums">{children}</strong></div>;
}

export default function ActiveWorkoutPage() {
  const { activeSession, restTimer, lastWorkoutSummary, programs, dispatch, completeWorkout, isCompleting } = useWorkout();
  const [now, setNow] = useState(Date.now());
  const [dialog, setDialog] = useState(null);
  const [saving, setSaving] = useState(false);
  const busy = saving || isCompleting;
  const [error, setError] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!activeSession) return;
    setNow(Date.now());
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [activeSession?.startedAt]);

  const send = (type, payload = {}) => dispatch({ type, payload });
  const dismissSummary = () => {
    send("DISMISS_WORKOUT_SUMMARY");
    navigate("/");
  };
  const closeDialog = () => { if (!busy) { setDialog(null); setError(null); } };
  const finish = async () => {
    setSaving(true);
    setError(null);
    try {
      await completeWorkout();
      setDialog(null);
    } catch (problem) {
      setError(problem);
    } finally {
      setSaving(false);
    }
  };

  if (!activeSession) {
    const program = programs.find((item) => item.is_active);
    const routine = program?.routines?.[Number(program.next_routine_index || 0) % program.routines.length];
    return <>
      <PageTitle eyebrow="DEIN TRAINING" title="Bereit für den nächsten Satz?" subtitle="Dein Training wartet auf dich." />
      <Empty title="Gerade kein Workout aktiv" text="Starte deine nächste Einheit. Sätze und Pausentimer bleiben beim Seitenwechsel erhalten.">
        {routine?.exercises?.length ? <Button icon={Play} onClick={() => { setNow(Date.now()); send("START_WORKOUT", { routineId: routine.id }); }}>{routine.name} starten</Button> : <Link className="button" to="/routines">Routine auswählen <ArrowRight size={17} /></Link>}
      </Empty>
      {lastWorkoutSummary && <WorkoutSummaryModal summary={lastWorkoutSummary} onClose={dismissSummary} />}
    </>;
  }

  const allSets = activeSession.exercises.flatMap((exercise) => exercise.sets);
  const workingSets = allSets.filter(isWorking);
  const completed = workingSets.filter(isRecorded).length;
  const achieved = workingSets.filter((set) => isRecorded(set) && set.completedReps >= set.targetReps).length;
  const progress = workingSets.length ? (completed / workingSets.length) * 100 : 0;
  const ready = workingSets.length > 0 && workingSets.every(isRecorded) && activeSession.exercises.every((exercise) => exercise.sets.filter((set) => isWorking(set) && isRecorded(set)).length >= exercise.target_sets);
  const volume = workingSets.filter(isRecorded).reduce((total, set) => total + Number(set.weight) * Number(set.completedReps), 0);
  const elapsed = Math.max(0, Math.floor((now - new Date(activeSession.startedAt).getTime()) / 1000));
  const selectedExercise = dialog?.exerciseIndex != null ? activeSession.exercises[dialog.exerciseIndex] : null;
  const selectedSet = dialog?.type === "set" ? selectedExercise?.sets[dialog.setIndex] : null;
  const capacityFor = (exercise) => Math.min(MAX_SETS_PER_EXERCISE - exercise.sets.length, MAX_SETS_PER_WORKOUT - allSets.length);
  const timerVisible = restTimer.isRunning || restTimer.totalSec > 0;

  return (
    <div className={`min-w-0 ${timerVisible ? "pb-28 md:pb-32" : ""}`}>
      <PageTitle eyebrow="LIVE WORKOUT" title={activeSession.routineName} subtitle="Ein Tipp auf den Kreis. Dein Satz ist gespeichert.">
        <div className="flex items-center gap-2 text-xs whitespace-nowrap text-zinc-400"><Clock3 size={18} aria-hidden="true" /><strong className="font-mono text-lg font-medium text-zinc-50 tabular-nums">{time(elapsed)}</strong><span>Trainingszeit</span></div>
      </PageTitle>
      <div className="mb-6">
        <div className="mb-2.5 flex items-center justify-between text-xs text-zinc-400"><span>Dein Fortschritt</span><strong className="font-mono font-medium text-zinc-50 tabular-nums">{completed} / {workingSets.length} Sätze</strong></div>
        <Progress value={progress} />
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_264px]">
        <div className="flex min-w-0 flex-col gap-4">
          <p className="text-xs leading-relaxed text-zinc-400"><span className="text-zinc-200">1× tippen = Ziel erreicht.</span> Weiter tippen = eine Wiederholung weniger. Nach <span className="font-mono tabular-nums">0</span> wird der Satz zurückgesetzt. Tipp aufs Gewicht für Feinjustierung und RPE.</p>
          {activeSession.exercises.map((exercise, exerciseIndex) => (
            <ExerciseWorkoutCard
              key={exercise.id ?? exercise.exercise_id}
              exercise={exercise}
              index={exerciseIndex}
              disabled={busy}
              canAddSet={capacityFor(exercise) > 0}
              onCycleSet={(setIndex) => send("CYCLE_SET_STATUS", { exerciseIndex, setIndex })}
              onInspectSet={(setIndex) => setDialog({ type: "set", exerciseIndex, setIndex })}
              onAddSet={() => send("ADD_SET", { exerciseIndex })}
              onOpenCalculator={(tab) => setDialog({ type: "calculator", exerciseIndex, tab })}
            />
          ))}
          <Field label="Deine Trainingsnotiz"><textarea rows="3" disabled={busy} maxLength="2000" value={activeSession.notes || ""} placeholder="Wie war dein Training heute?" onChange={(event) => send("UPDATE_SESSION_NOTES", { notes: event.target.value })} /></Field>
        </div>

        <aside className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-7">
          <section className="flex flex-col gap-3 rounded-2xl border border-white/8 bg-[#161618] p-5">
            <h3 className="mb-1 text-[13px]">Dein Einsatz heute</h3>
            <StatRow label="Arbeitsvolumen">{number(volume)} kg</StatRow>
            <StatRow label="Erfasste Sätze">{completed} / {workingSets.length}</StatRow>
            <StatRow label="Davon geschafft">{achieved}</StatRow>
            <StatRow label="Übungen">{activeSession.exercises.length}</StatRow>
          </section>
          <div className="flex flex-col gap-3">
            <Button icon={Flag} disabled={!ready} busy={busy} onClick={() => setDialog({ type: "complete" })}>Workout abschließen</Button>
            {!ready && <p className="text-center text-[11px] leading-relaxed text-zinc-400">Erfasse alle Arbeitssätze. Ein nicht geschaffter Satz kann auch <span className="font-mono tabular-nums">0</span> Wiederholungen haben.</p>}
            <button type="button" className="p-2.5 text-xs text-zinc-400 hover:text-zinc-50" disabled={busy} onClick={() => setDialog({ type: "cancel" })}>Training verwerfen</button>
          </div>
        </aside>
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
      {(dialog?.type === "complete" || dialog?.type === "cancel") && (
        <Modal title={dialog.type === "complete" ? "Workout abschließen?" : "Training verwerfen?"} onClose={closeDialog}>
          <div className="form-stack">
            <p className="muted">{dialog.type === "complete" ? <><span className="font-mono tabular-nums">{completed}</span> Arbeitssätze und <span className="font-mono tabular-nums">{number(volume)} kg</span> Volumen. Dein Training wird gespeichert und deine nächsten Zielgewichte werden automatisch berechnet.</> : "Alle Sätze dieses laufenden Workouts werden verworfen. Dieser Schritt lässt sich nicht rückgängig machen."}</p>
            <ErrorBox error={error} />
            <Button busy={busy} icon={dialog.type === "complete" ? CheckCheck : Trash2} onClick={dialog.type === "complete" ? finish : () => { send("CANCEL_WORKOUT"); setDialog(null); navigate("/"); }}>{dialog.type === "complete" ? "Workout speichern" : "Workout verwerfen"}</Button>
            <Button className="secondary" disabled={busy} onClick={closeDialog}>Weitertrainieren</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
