import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { AlertTriangle, ArrowDown, ArrowUp, ChevronDown, Library, ListPlus, PenLine, Plus, ServerCrash, Trash2, X } from "lucide-react";
import { Button, Modal } from "../../components";
import { api, defaults, equipmentNames, muscleNames, progressionNames, progressionRule } from "../../lib";
import { progressionPayload, validateName, validateProgression } from "../../utils/routineValidation";

const RULES = [
  { value: "linear", text: "Feste Wiederholungen. Alle Sätze geschafft, dann steigt das Gewicht." },
  { value: "double", text: "Wiederholungsbereich. Erst am Maximum steigt das Gewicht." },
  { value: "amrap", text: "Letzter Satz so viele wie möglich. +3 Wdh. verdoppeln die Steigerung." },
  { value: "none", text: "Gewicht bleibt gleich. Du steigerst manuell." },
];
const FIELD_LABELS = {
  name: "Name",
  current_weight: "Gewicht",
  target_sets: "Sätze",
  target_reps_min: "Wdh. min.",
  target_reps_max: "Wdh. max.",
  progression_type: "Progression",
  weight_increment: "Steigerung",
  rest_success_sec: "Pause",
  rest_fail_sec: "Pause nach Fehlversuch",
  deload_threshold: "Deload-Schwelle",
  deload_percent: "Deload",
  exercise_id: "Übung",
  muscle_group: "Muskelgruppe",
  equipment: "Ausstattung",
  program_id: "Programm",
  exercises: "Übungen",
};

const toValues = (config = {}) =>
  Object.fromEntries(Object.keys(defaults).map((key) => [key, String(config[key] ?? defaults[key])]));

/**
 * Übernimmt eine bereits im Programm vorhandene Vorgabe. Bei neuen Übungen
 * entscheidet die Geräteart über das Startgewicht.
 * @param {?Object} exercise Gewählte Katalogübung.
 * @param {?Object} program Programm, in dem die Routine liegt.
 * @return {!Object<string, string>} Anfangswerte für die Eingabefelder.
 */
function startValues(exercise, program) {
  const existing = program?.routines.flatMap((routine) => routine.exercises).find((item) => item.exercise_id === exercise?.id);
  if (existing) return toValues(existing);
  if (exercise?.equipment === "bodyweight") return toValues({ ...defaults, current_weight: 0, progression_type: "none", target_reps_max: 15 });
  return toValues(exercise?.equipment === "barbell" ? { ...defaults, current_weight: exercise.bar_weight || 20 } : defaults);
}

/**
 * Zeigt lokale Feldfehler nach der ersten Bearbeitung oder dem Absenden. Eine
 * Korrektur entfernt nur den Serverfehler des betroffenen Felds.
 * @return {!Object} Formularstatus und Aktionen zum Prüfen und Anzeigen von
 *     Fehlern.
 */
function useFeedback() {
  const [touched, setTouched] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [server, setServer] = useState(null);
  return {
    submitted,
    server,
    setServer,
    visible: (path, clientError) => ((submitted || touched[path]) && clientError) || server?.errors?.[path] || null,
    touch: (path) => {
      // Ein Wechsel der Regel kann den Wiederholungsbereich ungültig machen.
      const linked = path.endsWith("progression_type") ? path.replace(/progression_type$/, "target_reps_max") : null;
      setTouched((current) => (current[path] && (!linked || current[linked]) ? current : { ...current, [path]: true, ...(linked ? { [linked]: true } : {}) }));
      setServer((current) => {
        if (!current?.errors?.[path]) return current;
        const errors = { ...current.errors };
        delete errors[path];
        return { ...current, errors };
      });
    },
    submit: () => setSubmitted(true),
  };
}

function focusFirstInvalid(container) {
  requestAnimationFrame(() => container?.querySelector('[aria-invalid="true"]')?.focus());
}

/**
 * Wählt je nach Bearbeitungsmodus das Formular für einen Trainingstag, eine
 * Übung oder eine einzelne Progressionsregel.
 * @param {!Object} props Modus, aktuelles Programm, ausgewählte Vorgabe,
 *     Katalog und Aktionen zum Aktualisieren, Benachrichtigen und Schließen.
 * @return {!React.ReactElement}
 */
export default function RoutineExerciseModal({ mode, program, routine, config, catalog, refresh, notify, onClose }) {
  const [kind, setKind] = useState(mode === "create" ? "routine" : mode);
  const titles = {
    routine: routine ? `${routine.name} bearbeiten` : "Neuer Trainingstag",
    exercise: "Übung hinzufügen",
    config: config ? `${config.name} · Progression` : "Progression",
  };
  const shared = { program, catalog, refresh, notify, onClose };
  return (
    <Modal title={titles[kind]} onClose={onClose} wide={kind !== "config"}>
      {mode === "create" && (
        <div className="segmented-control mb-6" role="tablist" aria-label="Was möchtest du anlegen?">
          <button type="button" role="tab" aria-selected={kind === "routine"} onClick={() => setKind("routine")}><ListPlus size={16} />Neue Routine</button>
          <button type="button" role="tab" aria-selected={kind === "exercise"} onClick={() => setKind("exercise")}><PenLine size={16} />Eigene Übung</button>
        </div>
      )}
      {kind === "routine" && <RoutineForm key="routine" routine={routine} {...shared} />}
      {kind === "exercise" && <ExerciseForm key="exercise" routine={routine} {...shared} />}
      {kind === "config" && <ConfigForm config={config} {...shared} />}
    </Modal>
  );
}

/**
 * Bringt die Fehlermeldungen der API nach dem Absenden in den sichtbaren
 * Bereich.
 * @param {!Object} props Fehlerobjekt und optionale Übersetzung der Feldpfade
 *     in Bezeichnungen.
 * @return {?React.ReactElement}
 */
export function ServerErrorBanner({ error, describe = (path) => path }) {
  const ref = useRef(null);
  useEffect(() => {
    if (error) ref.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
  }, [error]);
  if (!error) return null;
  const entries = Object.entries(error.errors || {});
  const suffix = error.status ? ` (HTTP ${error.status})` : "";
  const title = error.status === 400
    ? "Der Server hat die Eingaben abgelehnt (HTTP 400)"
    : "Speichern fehlgeschlagen" + suffix;
  return (
    <div ref={ref} className="server-error-banner" role="alert">
      <ServerCrash size={19} />
      <div>
        <strong>{title}</strong>
        {entries.length ? (
          <ul>{entries.map(([path, message]) => <li key={path}><span>{describe(path)}:</span> {message}</li>)}</ul>
        ) : (
          <p>{error.message}</p>
        )}
      </div>
    </div>
  );
}

function ValidatedInput({ id, label, unit, value, error, invalid = !!error, onChange, onBlur, hint, numeric = true, ...props }) {
  const hintId = hint ? `${id}-hint` : undefined;
  return (
    <div className="vfield">
      <label htmlFor={id}>{label}</label>
      <div className="vfield-control">
        <input
          id={id}
          type="text"
          inputMode={numeric ? "decimal" : undefined}
          autoComplete="off"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
          aria-invalid={invalid ? "true" : "false"}
          aria-describedby={error ? `${id}-error` : hintId}
          className={`${numeric ? "font-mono" : ""} ${invalid ? "border-red-500 focus-visible:outline-red-500" : ""}`}
          {...props}
        />
        {unit && <span className="vfield-unit">{unit}</span>}
      </div>
      {error ? (
        <small id={`${id}-error`} className="vfield-error"><AlertTriangle size={13} />{error}</small>
      ) : (
        hint && <small id={`${id}-hint`} className="vfield-hint">{hint}</small>
      )}
    </div>
  );
}

function SelectField({ id, label, value, error, onChange, children }) {
  return (
    <div className="vfield">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)} aria-invalid={error ? "true" : "false"} aria-describedby={error ? `${id}-error` : undefined} className={error ? "border-red-500" : ""}>
        {children}
      </select>
      {error && <small id={`${id}-error`} className="vfield-error"><AlertTriangle size={13} />{error}</small>}
    </div>
  );
}

/**
 * Verknüpft die Trainingsvorgaben mit der Vorschau der aktuellen Regel.
 * @param {!Object} props ID-Präfix, Feldwerte, Änderungsfunktion und
 *     Fehlerabfrage pro Feld.
 * @return {!React.ReactElement}
 */
function ProgressionFields({ idPrefix, values, onChange, error }) {
  const input = (field, label, extra = {}) => (
    <ValidatedInput id={`${idPrefix}-${field}`} label={label} value={values[field]} error={error(field)} onChange={(value) => onChange(field, value)} {...extra} />
  );
  const repsLinked = error("target_reps_max") && values.progression_type === "double";
  return (
    <div className="progression-fields">
      <fieldset className="rule-picker">
        <legend>Progressionsregel</legend>
        <div className="rule-options">
          {RULES.map((rule) => (
            <label key={rule.value} className={values.progression_type === rule.value ? "selected" : ""}>
              <input type="radio" name={`${idPrefix}-progression`} value={rule.value} checked={values.progression_type === rule.value} onChange={() => onChange("progression_type", rule.value)} />
              <strong>{progressionNames[rule.value]}</strong>
              <span>{rule.text}</span>
            </label>
          ))}
        </div>
        <p className="rule-preview" aria-live="polite"><span>Regel</span>{progressionRule(values)}</p>
      </fieldset>
      <div className="vfield-grid">
        {input("current_weight", "Aktuelles Gewicht", { unit: "kg", hint: "0–500 kg, in Schritten von 0,25 kg" })}
        {input("target_sets", "Arbeitssätze", { hint: "1–15", inputMode: "numeric" })}
        <ValidatedInput id={`${idPrefix}-target_reps_min`} label="Wiederholungen min." value={values.target_reps_min} error={error("target_reps_min")} invalid={!!(error("target_reps_min") || repsLinked)} onChange={(value) => onChange("target_reps_min", value)} hint="1–100" inputMode="numeric" />
        {input("target_reps_max", "Wiederholungen max.", { hint: values.progression_type === "double" ? "Größer als das Minimum" : "1–100", inputMode: "numeric" })}
        {input("weight_increment", "Steigerung", { unit: "kg", hint: "0.5–25 kg" })}
        {input("rest_success_sec", "Pause nach Erfolg", { unit: "Sek.", hint: "10–600 Sekunden", inputMode: "numeric" })}
      </div>
      <details className="advanced-fields" open={!!(error("rest_fail_sec") || error("deload_threshold") || error("deload_percent")) || undefined}>
        <summary><ChevronDown size={15} />Deload & Pausen bei Fehlversuch</summary>
        <div className="vfield-grid three">
          {input("rest_fail_sec", "Pause nach Fehlversuch", { unit: "Sek.", inputMode: "numeric" })}
          {input("deload_threshold", "Deload nach", { unit: "Fehlv.", inputMode: "numeric" })}
          {input("deload_percent", "Deload", { unit: "%" })}
        </div>
      </details>
    </div>
  );
}

function RoutineForm({ routine, program, catalog, refresh, notify, onClose }) {
  const formRef = useRef(null);
  const id = useId();
  const feedback = useFeedback();
  const [name, setName] = useState(routine?.name ?? "");
  const [items, setItems] = useState(() => (routine?.exercises ?? []).map((exercise) => ({ exercise_id: exercise.exercise_id, values: toValues(exercise) })));
  const [open, setOpen] = useState(() => new Set());
  const [busy, setBusy] = useState(false);
  const exerciseName = (exerciseId) => catalog.find((exercise) => exercise.id === exerciseId)?.name ?? "Übung";

  const errors = useMemo(() => {
    const result = {};
    const nameError = validateName(name, { label: "Name des Trainingstags" });
    if (nameError) result.name = nameError;
    if (!items.length) result.exercises = "Füge mindestens eine Übung hinzu.";
    items.forEach((item, index) => {
      for (const [field, message] of Object.entries(validateProgression(item.values))) result[`exercises.${index}.${field}`] = message;
    });
    return result;
  }, [name, items]);

  const update = (index, field, value) => {
    feedback.touch(`exercises.${index}.${field}`);
    setItems((current) => current.map((item, i) => (i === index ? { ...item, values: { ...item.values, [field]: value } } : item)));
  };
  const move = (index, delta) => setItems((current) => {
    const next = [...current];
    [next[index], next[index + delta]] = [next[index + delta], next[index]];
    return next;
  });
  const add = (exerciseId) => {
    const exercise = catalog.find((item) => item.id === exerciseId);
    if (!exercise) return;
    feedback.touch("exercises");
    setItems((current) => [...current, { exercise_id: exercise.id, values: startValues(exercise, program) }]);
    setOpen((current) => new Set(current).add(exercise.id));
  };
  const describe = (path) => {
    const match = /^exercises\.(\d+)\.(\w+)$/.exec(path);
    if (match) return `${exerciseName(items[Number(match[1])]?.exercise_id)} · ${FIELD_LABELS[match[2]] ?? match[2]}`;
    return FIELD_LABELS[path] ?? path;
  };

  const submit = async (event) => {
    event.preventDefault();
    feedback.submit();
    if (Object.keys(errors).length) {
      // Fehlerhafte Abschnitte vor dem Fokussieren des ersten Felds öffnen.
      setOpen((current) => new Set([...current, ...items.filter((_, index) => Object.keys(errors).some((key) => key.startsWith(`exercises.${index}.`))).map((item) => item.exercise_id)]));
      focusFirstInvalid(formRef.current);
      return;
    }
    setBusy(true);
    feedback.setServer(null);
    const body = { name: name.trim(), exercises: items.map((item) => ({ exercise_id: item.exercise_id, ...progressionPayload(item.values) })) };
    try {
      if (routine) await api(`/routines/${routine.id}`, { method: "PUT", body });
      else await api("/routines", { method: "POST", body: { ...body, program_id: program.id } });
      await refresh();
      notify(routine ? "Trainingstag gespeichert." : "Trainingstag angelegt.");
      onClose();
    } catch (error) {
      feedback.setServer(error);
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!window.confirm(`„${routine.name}“ wirklich löschen? Bisherige Trainings bleiben im Verlauf erhalten.`)) return;
    setBusy(true);
    try {
      await api(`/routines/${routine.id}`, { method: "DELETE" });
      await refresh();
      notify("Trainingstag gelöscht.");
      onClose();
    } catch (error) {
      feedback.setServer(error);
      setBusy(false);
    }
  };

  const available = catalog.filter((exercise) => !items.some((item) => item.exercise_id === exercise.id));
  return (
    <form ref={formRef} onSubmit={submit} className="form-stack" noValidate>
      <ServerErrorBanner error={feedback.server} describe={describe} />
      <p className="muted">{routine ? "Name, Reihenfolge, Übungen und Progressionsregeln anpassen." : `Ein neuer Trainingstag für ${program.name}.`}</p>
      <ValidatedInput id={`${id}-name`} label="Name des Trainingstags" numeric={false} value={name} placeholder="z. B. Upper Body – Kraft" error={feedback.visible("name", errors.name)} hint="3–60 Zeichen" onChange={(value) => { feedback.touch("name"); setName(value); }} maxLength={80} />
      <div className="routine-editor-list">
        {items.map((item, index) => {
          const prefix = `exercises.${index}.`;
          const hasError = Object.keys(errors).some((key) => key.startsWith(prefix) && feedback.visible(key, errors[key]));
          const expanded = open.has(item.exercise_id);
          return (
            <section key={item.exercise_id} className={`routine-editor-item ${hasError ? "has-error" : ""}`}>
              <div className="routine-editor-head">
                <button type="button" className="routine-editor-toggle" aria-expanded={expanded} onClick={() => setOpen((current) => { const next = new Set(current); next.has(item.exercise_id) ? next.delete(item.exercise_id) : next.add(item.exercise_id); return next; })}>
                  <span className="row-number">{String(index + 1).padStart(2, "0")}</span>
                  <span className="grow"><strong>{exerciseName(item.exercise_id)}</strong><span>{item.values.target_sets} × {item.values.target_reps_min === item.values.target_reps_max ? item.values.target_reps_min : `${item.values.target_reps_min}–${item.values.target_reps_max}`} · {item.values.current_weight} kg · {progressionRule(item.values)}</span></span>
                  {hasError && <AlertTriangle size={16} className="text-red-400" aria-label="Enthält Fehler" />}
                  <ChevronDown size={17} className={expanded ? "rotated" : ""} />
                </button>
                <div className="routine-editor-actions">
                  <button type="button" className="icon-button" disabled={index === 0} onClick={() => move(index, -1)} aria-label={`${exerciseName(item.exercise_id)} nach oben`}><ArrowUp size={16} /></button>
                  <button type="button" className="icon-button" disabled={index === items.length - 1} onClick={() => move(index, 1)} aria-label={`${exerciseName(item.exercise_id)} nach unten`}><ArrowDown size={16} /></button>
                  <button type="button" className="icon-button" onClick={() => setItems((current) => current.filter((_, i) => i !== index))} aria-label={`${exerciseName(item.exercise_id)} entfernen`}><X size={17} /></button>
                </div>
              </div>
              {expanded && (
                <ProgressionFields idPrefix={`${id}-${item.exercise_id}`} values={item.values} onChange={(field, value) => update(index, field, value)} error={(field) => feedback.visible(`${prefix}${field}`, errors[`${prefix}${field}`])} />
              )}
            </section>
          );
        })}
      </div>
      <SelectField id={`${id}-add`} label="Übung hinzufügen" value="" error={feedback.visible("exercises", errors.exercises)} onChange={(value) => add(Number(value))}>
        <option value="">{available.length ? "Übung aus dem Katalog auswählen …" : "Alle Übungen sind bereits enthalten"}</option>
        {available.map((exercise) => <option key={exercise.id} value={exercise.id}>{exercise.name} · {muscleNames[exercise.muscle_group]}</option>)}
      </SelectField>
      <div className="modal-actions">
        {routine && program.routines.length > 1 && <Button type="button" className="secondary danger" icon={Trash2} disabled={busy} onClick={remove}>Löschen</Button>}
        <Button type="submit" busy={busy}>{routine ? "Änderungen speichern" : "Trainingstag speichern"}</Button>
      </div>
    </form>
  );
}

function ExerciseForm({ routine: initialRoutine, program, catalog, refresh, notify, onClose }) {
  const formRef = useRef(null);
  const id = useId();
  const feedback = useFeedback();
  const [routineId, setRoutineId] = useState(String(initialRoutine?.id ?? program.routines[0]?.id ?? ""));
  const [source, setSource] = useState("custom");
  const [exerciseId, setExerciseId] = useState("");
  const [custom, setCustom] = useState({ name: "", muscle_group: "Chest", equipment: "dumbbell" });
  const [values, setValues] = useState(() => toValues(defaults));
  const [busy, setBusy] = useState(false);
  const routine = program.routines.find((item) => String(item.id) === routineId);
  const available = catalog.filter((exercise) => !routine?.exercises.some((item) => item.exercise_id === exercise.id));

  const errors = useMemo(() => {
    const result = {};
    if (!routine) result.routine = "Bitte einen Trainingstag auswählen.";
    if (source === "catalog" && !exerciseId) result.exercise_id = "Bitte eine Übung auswählen.";
    if (source === "custom") {
      const nameError = validateName(custom.name, { label: "Übungsname" });
      if (nameError) result["exercise.name"] = nameError;
      else if (catalog.some((exercise) => exercise.name.toLowerCase() === custom.name.trim().toLowerCase()))
        result["exercise.name"] = "Diese Übung existiert bereits. Wähle sie unter „Aus dem Katalog“ aus.";
    }
    return { ...result, ...validateProgression(values) };
  }, [routine, source, exerciseId, custom, values, catalog]);

  const change = (field, value) => {
    feedback.touch(field);
    setValues((current) => ({ ...current, [field]: value }));
  };
  const chooseCatalog = (value) => {
    feedback.touch("exercise_id");
    setExerciseId(value);
    const exercise = catalog.find((item) => String(item.id) === value);
    if (exercise) setValues(startValues(exercise, program));
  };
  const describe = (path) => (path === "exercise.name" ? "Übungsname" : FIELD_LABELS[path.replace(/^exercise\./, "")] ?? path);

  const submit = async (event) => {
    event.preventDefault();
    feedback.submit();
    if (Object.keys(errors).length) return focusFirstInvalid(formRef.current);
    setBusy(true);
    feedback.setServer(null);
    const body = { ...progressionPayload(values), ...(source === "catalog" ? { exercise_id: Number(exerciseId) } : { exercise: { ...custom, name: custom.name.trim() } }) };
    try {
      await api(`/routines/${routine.id}/exercises`, { method: "POST", body });
      await refresh();
      notify(`${source === "catalog" ? catalog.find((item) => String(item.id) === exerciseId)?.name : custom.name.trim()} zu ${routine.name} hinzugefügt.`);
      onClose();
    } catch (error) {
      feedback.setServer(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form ref={formRef} onSubmit={submit} className="form-stack" noValidate>
      <ServerErrorBanner error={feedback.server} describe={describe} />
      <SelectField id={`${id}-routine`} label="Trainingstag" value={routineId} error={feedback.visible("routine", errors.routine)} onChange={(value) => { feedback.touch("routine"); setRoutineId(value); }}>
        {program.routines.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </SelectField>
      <div className="segmented-control small" role="radiogroup" aria-label="Quelle der Übung">
        <button type="button" role="radio" aria-checked={source === "custom"} onClick={() => setSource("custom")}><Plus size={15} />Eigene Übung anlegen</button>
        <button type="button" role="radio" aria-checked={source === "catalog"} onClick={() => setSource("catalog")}><Library size={15} />Aus dem Katalog</button>
      </div>
      {source === "custom" ? (
        <div className="custom-exercise-fields">
          <ValidatedInput id={`${id}-exercise-name`} label="Übungsname" numeric={false} value={custom.name} placeholder="z. B. Cable Face Pull" hint="3–60 Zeichen, wird auch im Übungskatalog gespeichert" error={feedback.visible("exercise.name", errors["exercise.name"])} onChange={(value) => { feedback.touch("exercise.name"); setCustom((current) => ({ ...current, name: value })); }} maxLength={80} />
          <div className="vfield-grid">
            <SelectField id={`${id}-muscle`} label="Muskelgruppe" value={custom.muscle_group} error={feedback.visible("exercise.muscle_group")} onChange={(value) => setCustom((current) => ({ ...current, muscle_group: value }))}>
              {Object.entries(muscleNames).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </SelectField>
            <SelectField id={`${id}-equipment`} label="Ausstattung" value={custom.equipment} error={feedback.visible("exercise.equipment")} onChange={(value) => setCustom((current) => ({ ...current, equipment: value }))}>
              {Object.entries(equipmentNames).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </SelectField>
          </div>
        </div>
      ) : (
        <SelectField id={`${id}-exercise`} label="Übung" value={exerciseId} error={feedback.visible("exercise_id", errors.exercise_id)} onChange={chooseCatalog}>
          <option value="">Übung auswählen …</option>
          {available.map((exercise) => <option key={exercise.id} value={exercise.id}>{exercise.name} · {muscleNames[exercise.muscle_group]}</option>)}
        </SelectField>
      )}
      <ProgressionFields idPrefix={id} values={values} onChange={change} error={(field) => feedback.visible(field, errors[field])} />
      <div className="modal-actions">
        <Button type="submit" busy={busy} icon={Plus}>Übung hinzufügen</Button>
      </div>
    </form>
  );
}

function ConfigForm({ config, refresh, notify, onClose }) {
  const formRef = useRef(null);
  const id = useId();
  const feedback = useFeedback();
  const [values, setValues] = useState(() => toValues(config));
  const [busy, setBusy] = useState(false);
  const errors = useMemo(() => validateProgression(values), [values]);
  const submit = async (event) => {
    event.preventDefault();
    feedback.submit();
    if (Object.keys(errors).length) return focusFirstInvalid(formRef.current);
    setBusy(true);
    feedback.setServer(null);
    try {
      await api(`/routine-exercises/${config.id}`, { method: "PATCH", body: progressionPayload(values) });
      await refresh();
      notify(`${config.name}: Trainingsziele aktualisiert.`);
      onClose();
    } catch (error) {
      feedback.setServer(error);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form ref={formRef} onSubmit={submit} className="form-stack" noValidate>
      <ServerErrorBanner error={feedback.server} describe={(path) => FIELD_LABELS[path] ?? path} />
      <p className="muted">Passe Ziele und die automatische Steigerung an. Linear progressierte Übungen mit gleichem Schema teilen ihr Gewicht im ganzen Programm.</p>
      <ProgressionFields idPrefix={id} values={values} onChange={(field, value) => { feedback.touch(field); setValues((current) => ({ ...current, [field]: value })); }} error={(field) => feedback.visible(field, errors[field])} />
      <div className="modal-actions">
        <Button type="submit" busy={busy}>Änderungen speichern</Button>
      </div>
    </form>
  );
}
