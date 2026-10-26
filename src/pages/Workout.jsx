import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Check,
  CheckCheck,
  ChevronRight,
  Clock3,
  Dumbbell,
  Flag,
  Minus,
  Play,
  Plus,
  SkipForward,
  Timer,
  Trophy,
  X,
} from "lucide-react";
import { api, number, time, workoutVolume } from "../lib";
import {
  Button,
  ChangeBadge,
  Empty,
  ErrorBox,
  ExerciseGlyph,
  Field,
  Modal,
  PageTitle,
  PrBadge,
  Progress,
} from "../components";

export default function Workout({
  data,
  workout,
  setWorkout,
  refresh,
  notify,
  startWorkout,
}) {
  const [now, setNow] = useState(Date.now()),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(null),
    [dialog, setDialog] = useState(null),
    [summary, setSummary] = useState(null);
  const navigate = useNavigate();
  const close = useCallback(() => setDialog(null), []);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const changeSet = (index, key, value) =>
    setWorkout((w) => ({
      ...w,
      sets: w.sets.map((s, i) =>
        i === index
          ? { ...s, [key]: value, ...(key !== "done" ? { done: false } : {}) }
          : s,
      ),
    }));
  const markSet = (index, exercise) =>
    setWorkout((w) => {
      const set = w.sets[index];
      const done = !set.done;
      const seconds =
        set.completed_reps >= exercise.target_reps_min
          ? exercise.rest_success_sec
          : exercise.rest_fail_sec;
      return {
        ...w,
        restUntil: done ? Date.now() + seconds * 1000 : w.restUntil,
        sets: w.sets.map((s, i) => (i === index ? { ...s, done } : s)),
      };
    });
  const complete = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await api("/workouts/complete", {
        method: "POST",
        body: {
          routine_id: workout.routine.id,
          started_at: workout.started_at,
          notes: workout.notes,
          request_id: workout.request_id,
          sets: workout.sets
            .filter((s) => s.done)
            .map(
              ({
                exercise_id,
                set_number,
                set_type,
                weight,
                target_reps,
                completed_reps,
                rpe,
              }) => ({
                exercise_id,
                set_number,
                set_type,
                weight: Number(weight),
                target_reps: Number(target_reps),
                completed_reps: Number(completed_reps),
                rpe: rpe === "" || rpe == null ? null : Number(rpe),
              }),
            ),
        },
      });
      setSummary(result);
      setWorkout(null);
      setDialog(null);
      await refresh().catch(() =>
        notify(
          "Training gespeichert. Die Übersicht wird beim nächsten Laden aktualisiert.",
        ),
      );
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  if (summary) {
    const saved = summary.workout || summary;
    return (
      <div className="workout-summary">
        <div className="finish-icon">
          <CheckCheck size={40} />
        </div>
        <div className="eyebrow orange">TRAINING ABGESCHLOSSEN</div>
        <h1>Stark. Du hast abgeliefert.</h1>
        <p className="muted">
          {saved.routine_name} · Jeder Satz ist gespeichert.
        </p>
        <div className="summary-metrics">
          <div>
            <strong>{Math.round(saved.duration_sec / 60)}</strong>
            <span>Minuten</span>
          </div>
          <div>
            <strong>{number(saved.total_volume)}</strong>
            <span>kg bewegt</span>
          </div>
          <div>
            <strong>{summary.newPRs?.length || 0}</strong>
            <span>neue Rekorde</span>
          </div>
        </div>
        {!!summary.newPRs?.length && (
          <div className="summary-pr">
            <Trophy size={23} />
            <div>
              <strong>Neue persönliche Bestleistungen!</strong>
              <p>
                {[
                  ...new Set(
                    summary.newPRs.map(
                      (s) => s.exercise_name || s.exerciseName,
                    ),
                  ),
                ].join(" · ")}
              </p>
            </div>
          </div>
        )}
        <section className="panel summary-changes">
          <h2>Dein nächstes Training wird stärker.</h2>
          <p className="muted small">
            Diese Anpassungen sind bereits in deinem Plan gespeichert.
          </p>
          {summary.progressionChanges?.map((change, i) => (
            <ChangeBadge change={change} key={i} />
          ))}
        </section>
        <Link className="button" to="/">
          Zurück zur Übersicht
          <ArrowRight size={18} />
        </Link>
      </div>
    );
  }
  if (!workout) {
    const program = data.programs.find((p) => p.is_active);
    const routine =
      program?.routines[program.next_routine_index % program.routines.length];
    return (
      <Empty
        title="Bereit, wenn du es bist."
        text="Starte dein nächstes Training und protokolliere jeden Satz."
      >
        {routine && (
          <Button icon={Play} onClick={() => startWorkout(routine)}>
            Training starten
          </Button>
        )}
      </Empty>
    );
  }
  const working = workout.sets.filter((s) => s.set_type !== "warmup"),
    completed = working.filter((s) => s.done).length;
  const ready = workout.routine.exercises.every(
    (ex) =>
      working.filter((s) => s.exercise_id === ex.exercise_id && s.done)
        .length >= ex.target_sets,
  );
  const seconds = Math.floor(
      (now - new Date(workout.started_at).getTime()) / 1000,
    ),
    rest = workout.restUntil
      ? Math.max(0, Math.floor((workout.restUntil - now) / 1000))
      : 0;
  return (
    <>
      <PageTitle
        eyebrow="DEIN MOMENT. DEIN TRAINING."
        title={workout.routine.name}
        subtitle="Gewicht und Wiederholungen eintragen. Satz abhaken. Weiterkommen."
      >
        <div className="elapsed-time">
          <Clock3 size={18} />
          <strong>{time(seconds)}</strong>
          <span>Trainingszeit</span>
        </div>
      </PageTitle>
      <div className="workout-progress">
        <div>
          <span>
            {completed} von {working.length} Arbeitssätzen
          </span>
          <strong>{Math.round((completed / working.length) * 100)} %</strong>
        </div>
        <Progress value={(completed / working.length) * 100} />
      </div>
      <div className="workout-layout">
        <div className="workout-exercises">
          <fieldset disabled={busy} className="workout-fieldset">
            {workout.routine.exercises.map((exercise, exIndex) => {
              const sets = workout.sets
                .map((s, i) => ({ ...s, index: i }))
                .filter((s) => s.exercise_id === exercise.exercise_id);
              return (
                <section className="panel workout-exercise" key={exercise.id}>
                  <div className="workout-exercise-header">
                    <ExerciseGlyph group={exercise.muscle_group} large />
                    <div className="grow">
                      <span className="eyebrow">
                        ÜBUNG {String(exIndex + 1).padStart(2, "0")}
                      </span>
                      <h2>{exercise.name}</h2>
                    </div>
                    <span className="subtle-tag">
                      {exercise.target_reps_min === exercise.target_reps_max
                        ? exercise.target_reps_min
                        : `${exercise.target_reps_min}–${exercise.target_reps_max}`}{" "}
                      Wdh. · {exercise.rest_success_sec} s Pause
                    </span>
                  </div>
                  <div className="set-table">
                    <div className="set-table-header">
                      <span>SATZ</span>
                      <span>TYP</span>
                      <span>
                        GEWICHT <small>KG</small>
                      </span>
                      <span>WDH.</span>
                      <span>
                        RPE <small>OPTIONAL</small>
                      </span>
                      <span />
                    </div>
                    {sets.map((set, index) => (
                      <div
                        className={`set-row ${set.done ? "done" : ""} ${set.done && set.completed_reps < exercise.target_reps_min ? "missed" : ""}`}
                        key={set.index}
                      >
                        <span className="set-number">
                          {set.set_type === "warmup" ? "W" : index + 1}
                        </span>
                        {set.set_type === "warmup" ? (
                          <span className="small muted">Warm-up</span>
                        ) : (
                          <select
                            aria-label={`${exercise.name} Satz ${index + 1} Typ`}
                            value={set.set_type}
                            onChange={(e) =>
                              changeSet(set.index, "set_type", e.target.value)
                            }
                          >
                            <option value="working">Arbeit</option>
                            <option value="amrap">AMRAP</option>
                            <option value="dropset">Dropset</option>
                          </select>
                        )}
                        <input
                          aria-label={`${exercise.name} Satz ${index + 1} Gewicht`}
                          type="number"
                          min="0"
                          max="500"
                          step="0.25"
                          value={set.weight}
                          onChange={(e) =>
                            changeSet(set.index, "weight", e.target.value)
                          }
                        />
                        <input
                          aria-label={`${exercise.name} Satz ${index + 1} Wiederholungen`}
                          type="number"
                          min="0"
                          max="100"
                          value={set.completed_reps}
                          onChange={(e) =>
                            changeSet(
                              set.index,
                              "completed_reps",
                              e.target.value,
                            )
                          }
                        />
                        <select
                          aria-label={`${exercise.name} Satz ${index + 1} RPE`}
                          value={set.rpe ?? ""}
                          onChange={(e) =>
                            changeSet(set.index, "rpe", e.target.value)
                          }
                        >
                          <option value="">—</option>
                          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 9.5, 10].map((n) => (
                            <option key={n} value={n}>
                              {n}
                            </option>
                          ))}
                        </select>
                        <button
                          className={`set-check ${set.done ? "checked" : ""}`}
                          aria-label={`${exercise.name} Satz ${index + 1} ${set.done ? "wieder öffnen" : "abschließen"}`}
                          aria-pressed={set.done}
                          disabled={
                            set.weight === "" ||
                            set.completed_reps === "" ||
                            Number(set.weight) < 0 ||
                            Number(set.weight) > 500 ||
                            (Number(set.weight) * 4) % 1 !== 0 ||
                            !Number.isInteger(Number(set.completed_reps)) ||
                            Number(set.completed_reps) < 0 ||
                            Number(set.completed_reps) > 100
                          }
                          onClick={() => markSet(set.index, exercise)}
                        >
                          <Check size={19} />
                        </button>
                      </div>
                    ))}
                  </div>
                  <button
                    className="warmup-button"
                    onClick={() =>
                      setWorkout((w) => ({
                        ...w,
                        sets: [
                          ...w.sets,
                          {
                            exercise_id: exercise.exercise_id,
                            exercise_name: exercise.name,
                            set_number:
                              Math.max(...sets.map((s) => s.set_number)) + 1,
                            set_type: "warmup",
                            weight:
                              Math.round(
                                (exercise.current_weight * 0.5) / 2.5,
                              ) * 2.5,
                            target_reps: 8,
                            completed_reps: 8,
                            rpe: null,
                            done: false,
                          },
                        ],
                      }))
                    }
                  >
                    <Plus size={15} />
                    Aufwärmsatz hinzufügen
                  </button>
                </section>
              );
            })}
          </fieldset>
          <Field label="Deine Trainingsnotiz">
            <textarea
              maxLength="2000"
              rows="3"
              placeholder="Wie lief es heute? Halte fest, was dir wichtig ist."
              value={workout.notes}
              onChange={(e) =>
                setWorkout((w) => ({ ...w, notes: e.target.value }))
              }
            />
          </Field>
        </div>
        <aside className="session-sidebar">
          <div className={`rest-timer panel ${rest > 0 ? "running" : ""}`}>
            <span className="eyebrow">
              <Timer size={16} />
              SATZPAUSE
            </span>
            <strong>{time(rest)}</strong>
            <p>
              {rest > 0
                ? "Durchatmen. Gleich geht’s weiter."
                : workout.restUntil
                  ? "Bereit für den nächsten Satz."
                  : "Startet nach jedem abgehakten Satz."}
            </p>
            <div>
              <Button
                className="secondary compact"
                disabled={busy}
                onClick={() =>
                  setWorkout((w) => ({
                    ...w,
                    restUntil: Math.max(Date.now(), w.restUntil || 0) + 30000,
                  }))
                }
              >
                + 30 Sek.
              </Button>
              <button
                className="icon-button"
                disabled={!rest || busy}
                aria-label="Pause überspringen"
                onClick={() => setWorkout((w) => ({ ...w, restUntil: null }))}
              >
                <SkipForward size={20} />
              </button>
            </div>
          </div>
          <div className="session-stats panel">
            <h3>Dein Einsatz heute</h3>
            <div>
              <span>Volumen</span>
              <strong>
                {number(workoutVolume(workout.sets.filter((s) => s.done)))} kg
              </strong>
            </div>
            <div>
              <span>Arbeitssätze</span>
              <strong>
                {completed} / {working.length}
              </strong>
            </div>
            <div>
              <span>Übungen</span>
              <strong>
                {
                  workout.routine.exercises.filter((ex) =>
                    working
                      .filter((s) => s.exercise_id === ex.exercise_id)
                      .every((s) => s.done),
                  ).length
                }{" "}
                / {workout.routine.exercises.length}
              </strong>
            </div>
          </div>
          <Button
            icon={Flag}
            disabled={!ready}
            busy={busy}
            onClick={() => setDialog("complete")}
          >
            Training abschließen
          </Button>
          {!ready && (
            <p className="small muted completion-hint">
              Hake alle Arbeitssätze ab, um dein Training zu speichern. Nicht
              geschaffte Wiederholungen kannst du mit 0 eintragen.
            </p>
          )}
          <button
            className="text-button muted"
            disabled={busy}
            onClick={() => setDialog("cancel")}
          >
            Training verwerfen
          </button>
        </aside>
      </div>
      <ErrorBox error={error} />
      {dialog && (
        <Modal
          title={
            dialog === "complete" ? "Alles gegeben?" : "Training verwerfen?"
          }
          onClose={busy ? () => {} : close}
        >
          <div className="form-stack">
            <p className="muted">
              {dialog === "complete"
                ? `${completed} Arbeitssätze und ${number(workoutVolume(workout.sets.filter((s) => s.done)))} kg Volumen. Wir speichern dein Training und berechnen deine nächsten Gewichte.`
                : "Deine noch nicht gespeicherten Sätze gehen verloren. Deine bisherigen Trainings bleiben erhalten."}
            </p>
            <ErrorBox error={error} />
            <Button
              busy={busy}
              icon={dialog === "complete" ? CheckCheck : X}
              onClick={
                dialog === "complete"
                  ? complete
                  : () => {
                      setWorkout(null);
                      setDialog(null);
                      navigate("/");
                      notify("Training verworfen.");
                    }
              }
            >
              {dialog === "complete"
                ? "Speichern & Fortschritt ansehen"
                : "Training verwerfen"}
            </Button>
            <Button className="secondary" disabled={busy} onClick={close}>
              Weitertrainieren
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
