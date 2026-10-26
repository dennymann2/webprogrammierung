import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Dumbbell,
  Pencil,
  Play,
  Plus,
  Sparkles,
  X,
  Zap,
} from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { api, defaults, number, progressionNames } from "../lib";
import {
  Button,
  Empty,
  ErrorBox,
  ExerciseRow,
  Field,
  Modal,
  PageTitle,
} from "../components";

export default function Programs({
  data,
  refresh,
  notify,
  startWorkout,
  activeWorkout,
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [modal, setModal] = useState(null),
    [expanded, setExpanded] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(null);
  useEffect(() => {
    if (searchParams.get("tool") === "ai") setModal({ type: "generate" });
  }, [searchParams]);
  const close = useCallback(() => {
    setModal(null);
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.delete("tool");
      return next;
    }, { replace: true });
  }, [setSearchParams]);
  const activate = async (id) => {
    setBusy(true);
    setError(null);
    try {
      await api(`/programs/${id}/activate`, { method: "POST" });
      await refresh();
      notify("Programm aktiviert. Dein nächstes Training ist bereit.");
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <PageTitle
        eyebrow="PLANEN & WEITERKOMMEN"
        title="Deine Programme"
        subtitle="Wähle deinen Plan. Die Progression übernimmt Liftin’."
      >
        <Button icon={Sparkles} onClick={() => setModal({ type: "generate" })}>
          Programm generieren
        </Button>
      </PageTitle>
      <ErrorBox error={error} />
      <div className="program-list">
        {data.programs.map((program) => (
          <section
            className={`program-panel panel ${program.is_active ? "is-active" : ""}`}
            key={program.id}
          >
            <div className="program-header">
              <div className="program-heading">
                <span className="program-symbol">
                  <Dumbbell size={27} />
                </span>
                <div>
                  <div className="flex gap-3 items-center wrap">
                    <h2>{program.name}</h2>
                    {!!program.is_active && (
                      <span className="active-tag">
                        <Check size={12} />
                        Aktiver Plan
                      </span>
                    )}
                  </div>
                  <p className="muted">{program.description}</p>
                </div>
              </div>
              {!program.is_active && (
                <Button
                  className="secondary"
                  busy={busy}
                  disabled={!!activeWorkout}
                  onClick={() => activate(program.id)}
                >
                  Plan aktivieren
                </Button>
              )}
            </div>
            <div className="routine-list">
              {program.routines.map((routine, i) => (
                <div className="routine-block" key={routine.id}>
                  <button
                    className="routine-summary"
                    onClick={() =>
                      setExpanded(expanded === routine.id ? null : routine.id)
                    }
                    aria-expanded={expanded === routine.id}
                  >
                    <span className="day-letter">
                      {String.fromCharCode(65 + i)}
                    </span>
                    <div className="grow">
                      <strong>{routine.name}</strong>
                      <span>
                        {routine.exercises.length} Übungen ·{" "}
                        {routine.exercises.reduce(
                          (sum, ex) => sum + ex.target_sets,
                          0,
                        )}{" "}
                        Sätze
                      </span>
                    </div>
                    {!!program.is_active &&
                      i ===
                        program.next_routine_index %
                          program.routines.length && (
                        <span className="next-tag">ALS NÄCHSTES</span>
                      )}
                    <ChevronDown
                      size={18}
                      className={expanded === routine.id ? "rotated" : ""}
                    />
                  </button>
                  {expanded === routine.id && (
                    <div className="routine-detail">
                      {routine.exercises.map((ex, index) => (
                        <ExerciseRow
                          key={ex.id}
                          exercise={ex}
                          index={index}
                          trailing={
                            <div className="flex items-center gap-3">
                              <strong className="weight">
                                {number(ex.current_weight)} <span>kg</span>
                              </strong>
                              <button
                                className="icon-button"
                                disabled={!!activeWorkout}
                                aria-label={`${ex.name} bearbeiten`}
                                onClick={() =>
                                  setModal({ type: "edit", exercise: ex })
                                }
                              >
                                <Pencil size={16} />
                              </button>
                            </div>
                          }
                        />
                      ))}
                      <div className="routine-detail-footer">
                        <span className="small muted">
                          <Zap size={14} />
                          Progression wird nach jedem Training berechnet.
                        </span>
                        {!!program.is_active && (
                          <Button
                            className="secondary"
                            icon={Play}
                            onClick={() => startWorkout(routine)}
                          >
                            {activeWorkout
                              ? "Training fortsetzen"
                              : "Dieses Training starten"}
                          </Button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
            <button
              className="add-routine"
              disabled={!!activeWorkout}
              onClick={() => setModal({ type: "routine", program })}
            >
              <Plus size={17} />
              Trainingstag hinzufügen
            </button>
          </section>
        ))}
      </div>
      {activeWorkout && (
        <p className="muted small">
          Beende dein laufendes Training, um den Plan zu wechseln oder Übungen
          anzupassen.
        </p>
      )}
      {modal && (
        <Modal
          title={
            modal.type === "generate"
              ? "Dein Plan. Passend zu dir."
              : modal.type === "edit"
                ? modal.exercise.name
                : "Neuer Trainingstag"
          }
          onClose={close}
          wide={modal.type === "routine"}
        >
          {modal.type === "generate" ? (
            <Generator refresh={refresh} notify={notify} close={close} />
          ) : modal.type === "edit" ? (
            <EditExercise
              exercise={modal.exercise}
              refresh={refresh}
              notify={notify}
              close={close}
            />
          ) : (
            <RoutineForm
              program={modal.program}
              exercises={data.exercises}
              refresh={refresh}
              notify={notify}
              close={close}
            />
          )}
        </Modal>
      )}
    </>
  );
}

function ConfigFields({ value, update, advanced = true }) {
  return (
    <>
      <div className="form-grid">
        <Field label="Gewicht (kg)">
          <input
            type="number"
            min="0"
            max="500"
            step="0.25"
            required
            value={value.current_weight}
            onChange={(e) => update("current_weight", e.target.value)}
          />
        </Field>
        <Field label="Arbeitssätze">
          <input
            type="number"
            min="1"
            max="15"
            required
            value={value.target_sets}
            onChange={(e) => update("target_sets", e.target.value)}
          />
        </Field>
        <Field label="Wiederholungen min.">
          <input
            type="number"
            min="1"
            max="100"
            required
            value={value.target_reps_min}
            onChange={(e) => update("target_reps_min", e.target.value)}
          />
        </Field>
        <Field label="Wiederholungen max.">
          <input
            type="number"
            min="1"
            max="100"
            required
            value={value.target_reps_max}
            onChange={(e) => update("target_reps_max", e.target.value)}
          />
        </Field>
      </div>
      {advanced && (
        <>
          <Field label="Progression">
            <select
              value={value.progression_type}
              onChange={(e) => update("progression_type", e.target.value)}
            >
              {Object.entries(progressionNames).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
          <div className="form-grid">
            <Field label="Steigerung (kg)">
              <input
                type="number"
                min="0.5"
                max="25"
                step="0.25"
                value={value.weight_increment}
                onChange={(e) => update("weight_increment", e.target.value)}
              />
            </Field>
            <Field label="Deload nach Fehlversuchen">
              <input
                type="number"
                min="1"
                max="10"
                value={value.deload_threshold}
                onChange={(e) => update("deload_threshold", e.target.value)}
              />
            </Field>
            <Field label="Pause bei Erfolg (Sek.)">
              <input
                type="number"
                min="0"
                max="900"
                step="5"
                value={value.rest_success_sec}
                onChange={(e) => update("rest_success_sec", e.target.value)}
              />
            </Field>
            <Field label="Pause bei Fehlschlag (Sek.)">
              <input
                type="number"
                min="0"
                max="900"
                step="5"
                value={value.rest_fail_sec}
                onChange={(e) => update("rest_fail_sec", e.target.value)}
              />
            </Field>
            <Field label="Deload (%)">
              <input
                type="number"
                min="1"
                max="50"
                value={value.deload_percent}
                onChange={(e) => update("deload_percent", e.target.value)}
              />
            </Field>
          </div>
        </>
      )}
    </>
  );
}
function numericConfig(value) {
  return Object.fromEntries(
    Object.entries(value).map(([key, val]) => [
      key,
      key === "progression_type" ? val : Number(val),
    ]),
  );
}
function EditExercise({ exercise, refresh, notify, close }) {
  const [value, setValue] = useState(
      Object.fromEntries(
        Object.keys(defaults).map((key) => [
          key,
          exercise[key] ?? defaults[key],
        ]),
      ),
    ),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(null);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api(`/routine-exercises/${exercise.id}`, {
        method: "PATCH",
        body: numericConfig(value),
      });
      await refresh();
      notify("Trainingsziele aktualisiert.");
      close();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="form-stack">
      <p className="muted">
        Passe deine Ziele und die automatische Steigerung an.
      </p>
      <ConfigFields
        value={value}
        update={(key, val) => setValue((v) => ({ ...v, [key]: val }))}
      />
      <ErrorBox error={error} />
      <Button type="submit" busy={busy}>
        Änderungen speichern
      </Button>
    </form>
  );
}
function RoutineForm({ program, exercises, refresh, notify, close }) {
  const [name, setName] = useState(""),
    [chosen, setChosen] = useState([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(null);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/routines", {
        method: "POST",
        body: {
          program_id: program.id,
          name,
          exercises: chosen.map((ex) => ({
            exercise_id: ex.exercise_id,
            ...numericConfig(ex.config),
          })),
        },
      });
      await refresh();
      notify("Dein neuer Trainingstag wurde gespeichert.");
      close();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="form-stack">
      <p className="muted">Ein neuer Trainingstag für {program.name}.</p>
      <Field label="Name des Trainingstags">
        <input
          autoFocus
          minLength="3"
          maxLength="80"
          required
          placeholder="z. B. Upper Body – Kraft"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </Field>
      <Field label="Übung hinzufügen">
        <select
          value=""
          onChange={(e) => {
            if (e.target.value)
              setChosen((v) => [
                ...v,
                {
                  exercise_id: Number(e.target.value),
                  config: { ...defaults },
                },
              ]);
          }}
        >
          <option value="">Übung auswählen …</option>
          {exercises
            .filter((ex) => !chosen.some((c) => c.exercise_id === ex.id))
            .map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.name}
              </option>
            ))}
        </select>
      </Field>
      {chosen.map((ex, i) => (
        <div className="routine-form-exercise" key={ex.exercise_id}>
          <div className="panel-title">
            <h3>
              {i + 1}. {exercises.find((e) => e.id === ex.exercise_id)?.name}
            </h3>
            <button
              type="button"
              className="icon-button"
              aria-label="Übung entfernen"
              onClick={() =>
                setChosen((v) =>
                  v.filter((c) => c.exercise_id !== ex.exercise_id),
                )
              }
            >
              <X size={18} />
            </button>
          </div>
          <ConfigFields
            value={ex.config}
            advanced={false}
            update={(key, val) =>
              setChosen((v) =>
                v.map((c) =>
                  c.exercise_id === ex.exercise_id
                    ? { ...c, config: { ...c.config, [key]: val } }
                    : c,
                ),
              )
            }
          />
        </div>
      ))}
      <ErrorBox error={error} />
      <Button type="submit" busy={busy} disabled={!chosen.length}>
        Trainingstag speichern
      </Button>
    </form>
  );
}
function Generator({ refresh, notify, close }) {
  const [form, setForm] = useState({
      prompt: "",
      daysPerWeek: 3,
      equipment: "all",
      goal: "muscle",
    }),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(null),
    [result, setResult] = useState(null);
  const update = (k, v) => setForm((p) => ({ ...p, [k]: v }));
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api("/ai/generate-routine", {
        method: "POST",
        body: { ...form, daysPerWeek: Number(form.daysPerWeek) },
      });
      await refresh();
      setResult(res);
      notify("Dein neues Programm wurde erstellt.");
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  if (result)
    return (
      <div className="form-stack">
        <div className="generated-success">
          <Check size={30} />
          <h3>Dein Plan ist bereit.</h3>
          <p>{result.program?.name || "Dein neues Trainingsprogramm"}</p>
        </div>
        <p className="muted">
          {result.source === "openai"
            ? "Mit OpenAI erstellt."
            : "Mit dem lokalen Trainingsgenerator erstellt – ohne API-Schlüssel nutzbar."}{" "}
          Du findest den Plan in deiner Programmliste und kannst ihn dort
          aktivieren.
        </p>
        <Button onClick={close}>
          Programm ansehen
          <ArrowRight size={18} />
        </Button>
      </div>
    );
  return (
    <form onSubmit={submit} className="form-stack">
      <p className="muted">
        Sag uns, was du erreichen möchtest. Wir erstellen einen vollständigen
        Plan mit passenden Steigerungsregeln.
      </p>
      <Field label="Was ist dein Ziel?">
        <textarea
          autoFocus
          rows="3"
          required
          minLength="3"
          maxLength="1200"
          placeholder="z. B. Ich möchte als Anfänger stärker werden und vor allem meinen Oberkörper trainieren."
          value={form.prompt}
          onChange={(e) => update("prompt", e.target.value)}
        />
      </Field>
      <div className="form-grid">
        <Field label="Trainings pro Woche">
          <select
            value={form.daysPerWeek}
            onChange={(e) => update("daysPerWeek", e.target.value)}
          >
            {[2, 3, 4, 5, 6].map((d) => (
              <option key={d} value={d}>
                {d} Tage
              </option>
            ))}
          </select>
        </Field>
        <Field label="Schwerpunkt">
          <select
            value={form.goal}
            onChange={(e) => update("goal", e.target.value)}
          >
            <option value="muscle">Muskelaufbau</option>
            <option value="strength">Kraft</option>
            <option value="general">Allgemeine Fitness</option>
          </select>
        </Field>
      </div>
      <Field label="Deine Ausstattung">
        <select
          value={form.equipment}
          onChange={(e) => update("equipment", e.target.value)}
        >
          <option value="all">Fitnessstudio · Alles vorhanden</option>
          <option value="barbell">Langhantel</option>
          <option value="dumbbell">Kurzhanteln</option>
          <option value="bodyweight">Nur Körpergewicht</option>
        </select>
      </Field>
      <div className="info-box">
        <Sparkles size={18} />
        <span>
          Funktioniert auch offline. Mit hinterlegtem OpenAI-Schlüssel wird dein
          Plan KI-gestützt erstellt.
        </span>
      </div>
      <ErrorBox error={error} />
      <Button type="submit" busy={busy} icon={Sparkles}>
        {busy ? "Dein Plan entsteht …" : "Trainingsprogramm erstellen"}
      </Button>
    </form>
  );
}
