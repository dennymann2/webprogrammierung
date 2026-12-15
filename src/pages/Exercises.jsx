import { ExerciseView } from "../components/Model";
import React, { useCallback, useState } from "react";
import { Globe2, Plus, Search, X } from "lucide-react";
import { api, equipmentNames, muscleNames } from "../lib";
import { validateName } from "../utils/routineValidation";
import {
  Button,
  Empty,
  ErrorBox,
  Field,
  Modal,
  PageTitle,
} from "../components";

function weightLabel(exercise) {
  if (exercise.equipment === "barbell") return `${exercise.bar_weight} kg Stange`;
  return exercise.equipment === "bodyweight" ? "Bodyweight" : "kg";
}

/**
 * Filtert den lokalen Übungskatalog und ermöglicht das Anlegen eigener
 * Übungen.
 * @param {!Object} props Katalog, Aktualisierung, Rückmeldungen und Wechsel
 *     zur Wger-Suche.
 * @return {!React.ReactElement}
 */
export default function Exercises({ data, refresh, notify, onOpenWger }) {
  const [query, setQuery] = useState(""),
    [group, setGroup] = useState("all"),
    [modal, setModal] = useState(false);
  const close = useCallback(() => setModal(false), []);
  const visible = data.exercises.filter(
    (ex) =>
      ex.name.toLowerCase().includes(query.toLowerCase()) &&
      (group === "all" || ex.muscle_group === group),
  );
  return (
    <>
      <PageTitle
        title="Übungen"
        subtitle={`${data.exercises.length} Übungen im Katalog. Neue Übungen legst du hier an oder übernimmst sie aus der Wger-Suche.`}
      >
        <Button icon={Plus} onClick={() => setModal(true)}>
          Neue Übung
        </Button>
      </PageTitle>
      <div className="exercise-toolbar">
        <div className="search-input">
          <Search size={18} />
          <input
            aria-label="Übungen suchen"
            placeholder="Übung suchen …"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button
              aria-label="Suche zurücksetzen"
              onClick={() => setQuery("")}
            >
              <X size={16} />
            </button>
          )}
        </div>
        <Button className="secondary" icon={Globe2} onClick={onOpenWger}>
          In Wger suchen
        </Button>
      </div>
      <div className="filter-tabs" aria-label="Muskelgruppe">
        <button
          className={group === "all" ? "selected" : ""}
          onClick={() => setGroup("all")}
        >
          Alle Übungen
        </button>
        {Object.entries(muscleNames).map(([key, label]) => (
          <button
            key={key}
            className={group === key ? "selected" : ""}
            onClick={() => setGroup(key)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="exercise-catalog">
        {visible.map((ex) => (
          <article className="catalog-item" key={ex.id}>
            <ExerciseView exercise={ex} preview />
            <div className="grow">
              <h3>{ex.name}</h3>
              <p>
                {muscleNames[ex.muscle_group]} <span>·</span>{" "}
                {equipmentNames[ex.equipment]}
              </p>
              {ex.description && (
                <p className="catalog-description" title={ex.description}>
                  {ex.description}
                </p>
              )}
            </div>
            <span className="subtle-tag">
              {weightLabel(ex)}
            </span>
          </article>
        ))}
      </div>
      {!visible.length && (
        <Empty
          title="Keine Übung gefunden"
          text="Leg eine neue Übung an oder such sie bei Wger."
        />
      )}
      {modal && (
        <Modal title="Deine neue Übung" onClose={close}>
          <ExerciseForm
            catalog={data.exercises}
            refresh={refresh}
            notify={notify}
            close={close}
          />
        </Modal>
      )}
    </>
  );
}
function ExerciseForm({ catalog, refresh, notify, close }) {
  const [form, setForm] = useState({
      name: "",
      muscle_group: "Chest",
      equipment: "barbell",
      bar_weight: 20,
    }),
    [error, setError] = useState(null),
    [busy, setBusy] = useState(false),
    [touched, setTouched] = useState(false);
  const nameError =
    validateName(form.name, { label: "Übungsname" }) ||
    (catalog.some(
      (ex) => ex.name.toLowerCase() === form.name.trim().toLowerCase(),
    )
      ? "Eine Übung mit diesem Namen existiert bereits."
      : null);
  const visibleNameError = (touched && nameError) || error?.errors?.name;
  const update = (key, value) =>
    setForm((v) => ({
      ...v,
      [key]: value,
      ...(key === "equipment"
        ? { bar_weight: value === "barbell" ? 20 : 0 }
        : {}),
    }));
  const submit = async (e) => {
    e.preventDefault();
    setTouched(true);
    if (nameError) return;
    setBusy(true);
    setError(null);
    try {
      await api("/exercises", {
        method: "POST",
        body: { ...form, bar_weight: Number(form.bar_weight) },
      });
      await refresh();
      notify("Übung angelegt.");
      close();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="form-stack" noValidate>
      <Field label="Übungsname" error={visibleNameError} hint="3–60 Zeichen">
        <input
          maxLength="80"
          placeholder="z. B. Seated Cable Row"
          value={form.name}
          aria-invalid={visibleNameError ? "true" : "false"}
          className={visibleNameError ? "border-red-500" : ""}
          onChange={(e) => {
            setTouched(true);
            update("name", e.target.value);
          }}
        />
      </Field>
      <div className="form-grid">
        <Field label="Muskelgruppe">
          <select
            value={form.muscle_group}
            onChange={(e) => update("muscle_group", e.target.value)}
          >
            {Object.entries(muscleNames).map(([k, v]) => (
              <option value={k} key={k}>
                {v}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Ausstattung">
          <select
            value={form.equipment}
            onChange={(e) => update("equipment", e.target.value)}
          >
            {Object.entries(equipmentNames).map(([k, v]) => (
              <option value={k} key={k}>
                {v}
              </option>
            ))}
          </select>
        </Field>
      </div>
      {form.equipment === "barbell" && (
        <Field label="Gewicht der Stange (kg)">
          <input
            type="number"
            min="0"
            max="50"
            step="0.25"
            value={form.bar_weight}
            onChange={(e) => update("bar_weight", e.target.value)}
          />
        </Field>
      )}
      <ErrorBox error={error} />
      <Button type="submit" busy={busy}>
        Übung speichern
      </Button>
    </form>
  );
}
