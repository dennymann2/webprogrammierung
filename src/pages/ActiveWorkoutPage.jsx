import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, CheckCheck, Clock3, Dumbbell, Flag, Minus, Pencil, Play, Plus, SkipForward, Timer, Trash2, Trophy } from "lucide-react";
import { Button, ChangeBadge, Empty, ErrorBox, Field, Modal, PageTitle, Progress } from "../components";
import SetCircle from "../components/SetCircle";
import { useWorkout } from "../context/WorkoutContext";
import { number, time } from "../lib";
import "../workout.css";

const isWorking = (set) => set.setType !== "warmup";
const isRecorded = (set) => set.status !== "pending";

function SetEditor({ exercise, set, index, onSave, onRemove, onClose }) {
  const [details, setDetails] = useState({
    weight: set.weight,
    completedReps: set.completedReps ?? "",
    setType: set.setType,
    rpe: set.rpe ?? "",
  });
  const required = exercise.sets.filter(isWorking).length <= exercise.target_sets;
  const protectedSet = isWorking(set) && required;
  const update = (key) => (event) => setDetails((previous) => ({ ...previous, [key]: event.target.value }));

  return (
    <Modal title={`${exercise.name} · Satz ${index + 1}`} onClose={onClose}>
      <form className="form-stack lw-edit-form" onSubmit={(event) => {
        event.preventDefault();
        onSave({
          weight: Number(details.weight),
          completedReps: details.completedReps === "" ? null : Number(details.completedReps),
          setType: details.setType,
          rpe: details.rpe === "" ? null : Number(details.rpe),
        });
      }}>
        <div className="lw-edit-fields">
          <Field label="Gewicht · kg">
            <input className="font-mono tabular-nums" type="number" inputMode="decimal" min="0" max="500" step="0.25" required value={details.weight} onChange={update("weight")} />
          </Field>
          <Field label="Erreichte Wiederholungen" hint={<>Ziel: <span className="font-mono tabular-nums">{set.targetReps}</span>. Leer lassen = Satz noch offen.</>}>
            <input className="font-mono tabular-nums" type="number" inputMode="numeric" min="0" max="100" step="1" placeholder="Noch offen" value={details.completedReps} onChange={update("completedReps")} />
          </Field>
          <Field label="Satztyp">
            <select value={details.setType} onChange={update("setType")}>
              <option value="working">Arbeitssatz</option>
              <option value="amrap">AMRAP</option>
              <option value="dropset">Dropset</option>
              <option value="warmup" disabled={protectedSet}>Aufwärmsatz</option>
            </select>
          </Field>
          <Field label="RPE · optional" hint="1 = sehr leicht, 10 = maximale Anstrengung">
            <input className="font-mono tabular-nums" type="number" inputMode="decimal" min="1" max="10" step="0.5" placeholder="—" value={details.rpe} onChange={update("rpe")} />
          </Field>
        </div>
        <Button type="submit">Änderungen übernehmen</Button>
        <Button type="button" className="secondary" icon={Trash2} disabled={protectedSet} onClick={onRemove}>Satz entfernen</Button>
        {protectedSet && <p className="small muted">Deine Routine benötigt mindestens <span className="font-mono tabular-nums">{exercise.target_sets}</span> Arbeitssätze. Zusätzliche Sätze kannst du entfernen.</p>}
      </form>
    </Modal>
  );
}

function WarmupEditor({ exercise, maxSets, onSave, onClose }) {
  const weight = exercise.sets.find(isWorking)?.weight ?? exercise.current_weight;
  const barWeight = Number(exercise.bar_weight) || 0;
  const [sets, setSets] = useState(() => [0.4, 0.6, 0.8].map((factor, index) => ({
    weight: Math.max(barWeight, Math.round((Number(weight) * factor) / 2.5) * 2.5),
    targetReps: [8, 5, 3][index],
    setType: "warmup",
  })).filter((set, index, suggestions) => set.weight < Number(weight) && suggestions.findIndex((other) => other.weight === set.weight) === index).slice(0, maxSets));
  return (
    <Modal title="Aufwärmsätze vorbereiten" onClose={onClose}>
      <form className="form-stack lw-edit-form" onSubmit={(event) => { event.preventDefault(); onSave(sets); }}>
        <p className="muted">{exercise.name}: Vorschläge mit <span className="font-mono tabular-nums">40 %, 60 % und 80 %</span> deines Arbeitsgewichts, auf <span className="font-mono tabular-nums">2,5 kg</span> gerundet. {barWeight > 0 && <>Mindestens <span className="font-mono tabular-nums">{number(barWeight)} kg</span> Stangengewicht. </>}Gleiche Gewichte werden zusammengefasst.</p>
        {sets.map((set, index) => (
          <div className="lw-warmup-row" key={index}>
            <span className="font-mono tabular-nums">W{index + 1}</span>
            <Field label="Gewicht · kg">
              <input className="font-mono tabular-nums" type="number" min={barWeight} max="500" step="0.25" required value={set.weight} onChange={(event) => setSets((previous) => previous.map((value, item) => item === index ? { ...value, weight: event.target.value } : value))} />
            </Field>
            <Field label="Wiederholungen">
              <input className="font-mono tabular-nums" type="number" min="1" max="100" step="1" required value={set.targetReps} onChange={(event) => setSets((previous) => previous.map((value, item) => item === index ? { ...value, targetReps: event.target.value } : value))} />
            </Field>
          </div>
        ))}
        {sets.length ? <Button type="submit" icon={Plus}><span className="font-mono tabular-nums">{sets.length}</span> {sets.length === 1 ? "Aufwärmsatz" : "Aufwärmsätze"} hinzufügen</Button> : <p className="muted">Das Arbeitsgewicht liegt bereits am Mindestgewicht. Bereite die Bewegung zunächst ohne zusätzliches Gewicht vor.</p>}
        <p className="small muted">Aufwärmsätze zählen nicht zu Fortschritt und Arbeitsvolumen.</p>
      </form>
    </Modal>
  );
}

function WorkoutSummary({ summary, onClose }) {
  const saved = summary.workout || summary;
  return (
    <Modal title="Training gespeichert" onClose={onClose} wide>
      <div className="lw-summary form-stack">
        <CheckCheck className="lw-summary-icon" size={42} />
        <div><h2>Stark. Wieder einen Schritt weiter.</h2><p className="muted">{saved.routine_name} · Alle erfassten Sätze sind im Logbuch.</p></div>
        <div className="lw-summary-metrics">
          <div><strong className="font-mono tabular-nums">{Math.round((saved.duration_sec || 0) / 60)}</strong><span>Minuten</span></div>
          <div><strong className="font-mono tabular-nums">{number(saved.total_volume)}</strong><span>kg Volumen</span></div>
          <div><strong className="font-mono tabular-nums">{summary.newPRs?.length || 0}</strong><span>neue PRs</span></div>
        </div>
        {!!summary.newPRs?.length && <div className="lw-pr-message"><Trophy size={20} /><span>Neue Bestleistung: {[...new Set(summary.newPRs.map((pr) => pr.exercise_name || pr.exerciseName))].join(" · ")}</span></div>}
        {!!summary.progressionChanges?.length && <div className="lw-progression"><h3>Deine nächsten Zielgewichte</h3>{summary.progressionChanges.map((change, index) => <ChangeBadge key={index} change={change} />)}</div>}
        <Button icon={ArrowRight} onClick={onClose}>Zurück zur Startseite</Button>
      </div>
    </Modal>
  );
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

  const dismissSummary = () => {
    dispatch({ type: "DISMISS_WORKOUT_SUMMARY" });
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
        {routine?.exercises?.length ? <Button icon={Play} onClick={() => { setNow(Date.now()); dispatch({ type: "START_WORKOUT", payload: { routineId: routine.id } }); }}>{routine.name} starten</Button> : <Link className="button" to="/routines">Routine auswählen <ArrowRight size={17} /></Link>}
      </Empty>
      {lastWorkoutSummary && <WorkoutSummary summary={lastWorkoutSummary} onClose={dismissSummary} />}
    </>;
  }

  const allSets = activeSession.exercises.flatMap((exercise) => exercise.sets);
  const workingSets = allSets.filter(isWorking);
  const completed = workingSets.filter(isRecorded).length;
  const progress = workingSets.length ? (completed / workingSets.length) * 100 : 0;
  const ready = workingSets.length > 0 && workingSets.every(isRecorded) && activeSession.exercises.every((exercise) => exercise.sets.filter((set) => isWorking(set) && isRecorded(set)).length >= exercise.target_sets);
  const volume = workingSets.filter(isRecorded).reduce((total, set) => total + Number(set.weight) * Number(set.completedReps), 0);
  const elapsed = Math.max(0, Math.floor((now - new Date(activeSession.startedAt).getTime()) / 1000));
  const selectedExercise = dialog?.exerciseIndex != null ? activeSession.exercises[dialog.exerciseIndex] : null;
  const selectedSet = selectedExercise?.sets[dialog?.setIndex];
  const send = (type, payload = {}) => dispatch({ type, payload });

  return (
    <div className="lw-page">
      <PageTitle eyebrow="LIVE WORKOUT" title={activeSession.routineName} subtitle="Ein Tipp auf den Kreis. Dein Satz ist gespeichert.">
        <div className="lw-elapsed"><Clock3 size={18} /><strong className="font-mono tabular-nums">{time(elapsed)}</strong><span>Trainingszeit</span></div>
      </PageTitle>
      <div className="lw-progress"><div><span>Dein Fortschritt</span><strong className="font-mono tabular-nums">{completed} / {workingSets.length} Sätze</strong></div><Progress value={progress} /></div>
      <div className="lw-layout">
        <div className="lw-exercises">
          <p className="lw-tap-hint"><span>1× tippen = Ziel erreicht.</span> Weiter tippen = eine Wiederholung weniger. Nach <span className="font-mono tabular-nums">0</span> wird der Satz zurückgesetzt.</p>
          {activeSession.exercises.map((exercise, exerciseIndex) => {
            const completedSets = exercise.sets.filter((set) => isWorking(set) && isRecorded(set)).length;
            return <section className="lw-exercise" key={exercise.id ?? exercise.exercise_id}>
              <div className="lw-exercise-heading"><span className="lw-exercise-index font-mono tabular-nums">{String(exerciseIndex + 1).padStart(2, "0")}</span><div><h2>{exercise.name}</h2><p><span className="font-mono tabular-nums">{exercise.target_sets} × {exercise.target_reps_min === exercise.target_reps_max ? exercise.target_reps_min : `${exercise.target_reps_min}–${exercise.target_reps_max}`}</span> Wiederholungen · <span className="font-mono tabular-nums">{exercise.rest_success_sec} s</span> Pause</p></div><span className="lw-exercise-count font-mono tabular-nums" aria-label={`${completedSets} Arbeitssätze erfasst`}>{completedSets}/{exercise.sets.filter(isWorking).length}</span></div>
              <div className="lw-set-grid">{exercise.sets.map((set, setIndex) => <div className={`lw-set-item ${set.setType === "warmup" ? "lw-set-item--warmup" : ""}`} key={set.id}>
                <span className="lw-set-label">{set.setType === "warmup" ? "Warm-up" : set.setType === "amrap" ? "AMRAP" : set.setType === "dropset" ? "Dropset" : `Satz ${exercise.sets.slice(0, setIndex + 1).filter(isWorking).length}`}</span>
                <SetCircle set={set} disabled={busy} label={`${exercise.name}, Satz ${setIndex + 1}`} onClick={() => send("CYCLE_SET_STATUS", { exerciseIndex, setIndex })} />
                <button className="lw-set-edit" disabled={busy} aria-label={`${exercise.name}, Satz ${setIndex + 1} bearbeiten`} onClick={() => setDialog({ type: "set", exerciseIndex, setIndex })}><span className="font-mono tabular-nums">{number(set.weight)} <small>kg</small></span><Pencil size={11} /></button>
                {set.status === "fail" && <small className="lw-set-missed">Ziel verfehlt</small>}
                {set.rpe != null && <small className="lw-set-rpe">RPE <span className="font-mono tabular-nums">{number(set.rpe)}</span></small>}
              </div>)}</div>
              <div className="lw-exercise-tools"><button disabled={busy || exercise.sets.length >= 100 || allSets.length >= 400} onClick={() => send("ADD_SET", { exerciseIndex })}><Plus size={16} />Satz hinzufügen</button><button disabled={busy || exercise.sets.length >= 100 || allSets.length >= 400} onClick={() => setDialog({ type: "warmup", exerciseIndex })}><Dumbbell size={16} />Aufwärmen</button></div>
            </section>;
          })}
          <Field label="Deine Trainingsnotiz"><textarea rows="3" disabled={busy} maxLength="2000" value={activeSession.notes || ""} placeholder="Wie war dein Training heute?" onChange={(event) => send("UPDATE_SESSION_NOTES", { notes: event.target.value })} /></Field>
        </div>
        <aside className="lw-sidebar">
          <section className={`lw-timer ${restTimer.isRunning ? "lw-timer--running" : ""}`} aria-label="Pausentimer">
            <div className="lw-timer-heading"><Timer size={17} /><span>SATZPAUSE</span><span>{restTimer.isRunning ? (restTimer.mode === "fail" ? "Mehr Erholung" : "Läuft") : "Bereit"}</span></div>
            <strong className="lw-timer-digits font-mono tabular-nums" role="timer" aria-label={`Verbleibende Pause: ${time(restTimer.remainingSec)}`}>{time(restTimer.remainingSec)}</strong>
            <p>{restTimer.isRunning ? "Durchatmen. Dein nächster Satz kommt." : restTimer.totalSec > 0 ? "Pause vorbei. Weiter, wenn du bereit bist." : "Startet automatisch mit deinem ersten Satz."}</p>
            <div className="lw-timer-controls"><button disabled={busy || !restTimer.isRunning} aria-label="Pause um 30 Sekunden verkürzen" onClick={() => send("ADJUST_REST_TIMER", { deltaSec: -30 })}><Minus size={14} /><span className="font-mono tabular-nums">30 s</span></button><button disabled={busy} aria-label="Pause um 30 Sekunden verlängern" onClick={() => restTimer.isRunning ? send("ADJUST_REST_TIMER", { deltaSec: 30 }) : send("START_REST_TIMER", { seconds: 30, mode: "success" })}><Plus size={14} /><span className="font-mono tabular-nums">30 s</span></button><button disabled={busy || !restTimer.isRunning} aria-label="Pause überspringen" onClick={() => send("STOP_REST_TIMER")}><SkipForward size={18} /></button></div>
          </section>
          <section className="lw-today"><h3>Dein Einsatz heute</h3><div><span>Arbeitsvolumen</span><strong className="font-mono tabular-nums">{number(volume)} kg</strong></div><div><span>Erfasste Sätze</span><strong className="font-mono tabular-nums">{completed} / {workingSets.length}</strong></div><div><span>Übungen</span><strong className="font-mono tabular-nums">{activeSession.exercises.length}</strong></div></section>
          <div className="lw-actions"><Button icon={Flag} disabled={!ready} busy={busy} onClick={() => setDialog({ type: "complete" })}>Training abschließen</Button>{!ready && <p className="small muted">Erfasse alle Arbeitssätze. Ein nicht geschaffter Satz kann auch <span className="font-mono tabular-nums">0</span> Wiederholungen haben.</p>}<button className="lw-discard" disabled={busy} onClick={() => setDialog({ type: "cancel" })}>Training verwerfen</button></div>
        </aside>
      </div>
      {dialog?.type === "set" && selectedSet && <SetEditor key={selectedSet.id} exercise={selectedExercise} set={selectedSet} index={dialog.setIndex} onClose={closeDialog} onSave={(details) => { send("UPDATE_SET_DETAILS", { exerciseIndex: dialog.exerciseIndex, setIndex: dialog.setIndex, details }); closeDialog(); }} onRemove={() => { send("REMOVE_SET", { exerciseIndex: dialog.exerciseIndex, setIndex: dialog.setIndex }); closeDialog(); }} />}
      {dialog?.type === "warmup" && selectedExercise && <WarmupEditor exercise={selectedExercise} maxSets={Math.min(100 - selectedExercise.sets.length, 400 - allSets.length)} onClose={closeDialog} onSave={(warmupSetsArray) => { send("INJECT_WARMUP_SETS", { exerciseIndex: dialog.exerciseIndex, warmupSetsArray }); closeDialog(); }} />}
      {(dialog?.type === "complete" || dialog?.type === "cancel") && <Modal title={dialog.type === "complete" ? "Workout abschließen?" : "Training verwerfen?"} onClose={closeDialog}><div className="form-stack"><p className="muted">{dialog.type === "complete" ? <><span className="font-mono tabular-nums">{completed}</span> Arbeitssätze und <span className="font-mono tabular-nums">{number(volume)} kg</span> Volumen. Dein Training wird gespeichert und deine nächsten Zielgewichte werden automatisch berechnet.</> : "Alle Sätze dieses laufenden Workouts werden verworfen. Dieser Schritt lässt sich nicht rückgängig machen."}</p><ErrorBox error={error} /><Button busy={busy} icon={dialog.type === "complete" ? CheckCheck : Trash2} onClick={dialog.type === "complete" ? finish : () => { send("CANCEL_WORKOUT"); setDialog(null); navigate("/"); }}>{dialog.type === "complete" ? "Workout speichern" : "Workout verwerfen"}</Button><Button className="secondary" disabled={busy} onClick={closeDialog}>Weitertrainieren</Button></div></Modal>}
    </div>
  );
}
