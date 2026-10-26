import React, { useCallback, useState } from "react";
import {
  ArrowDownToLine,
  Check,
  Database,
  Globe2,
  Plus,
  Search,
  X,
} from "lucide-react";
import { api, equipmentNames, muscleNames } from "../lib";
import {
  Button,
  Empty,
  ErrorBox,
  ExerciseGlyph,
  Field,
  Modal,
  PageTitle,
} from "../components";

export default function Exercises({ data, refresh, notify }) {
  const [query, setQuery] = useState(""),
    [group, setGroup] = useState("all"),
    [modal, setModal] = useState(false),
    [external, setExternal] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(null),
    [saving, setSaving] = useState(null);
  const close = useCallback(() => setModal(false), []);
  const visible = data.exercises.filter(
    (ex) =>
      ex.name.toLowerCase().includes(query.toLowerCase()) &&
      (group === "all" || ex.muscle_group === group),
  );
  const searchExternal = async () => {
    setBusy(true);
    setError(null);
    try {
      setExternal(
        await api(
          `/external/wger?query=${encodeURIComponent(query || "press")}`,
        ),
      );
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  const importExercise = async (ex) => {
    setSaving(ex.name);
    setError(null);
    try {
      await api("/exercises", {
        method: "POST",
        body: {
          name: ex.name,
          muscle_group: ex.muscle_group,
          equipment: ex.equipment,
          bar_weight: ex.bar_weight || 0,
        },
      });
      await refresh();
      notify(`${ex.name} zum Katalog hinzugefügt.`);
    } catch (err) {
      setError(err);
    } finally {
      setSaving(null);
    }
  };
  return (
    <>
      <PageTitle
        eyebrow="DIE BASIS DEINES TRAININGS"
        title="Jede Übung. Dein Werkzeug."
        subtitle={`${data.exercises.length} Übungen in deiner persönlichen Bibliothek.`}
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
        <Button
          className="secondary"
          icon={Globe2}
          busy={busy}
          onClick={searchExternal}
        >
          Wger durchsuchen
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
      <ErrorBox error={error} />
      <div className="exercise-catalog">
        {visible.map((ex) => (
          <article className="catalog-item" key={ex.id}>
            <ExerciseGlyph group={ex.muscle_group} large />
            <div className="grow">
              <h3>{ex.name}</h3>
              <p>
                {muscleNames[ex.muscle_group]} <span>·</span>{" "}
                {equipmentNames[ex.equipment]}
              </p>
            </div>
            <span className="subtle-tag">
              {ex.equipment === "barbell"
                ? `${ex.bar_weight} kg Stange`
                : ex.equipment === "bodyweight"
                  ? "Bodyweight"
                  : "kg"}
            </span>
          </article>
        ))}
      </div>
      {!visible.length && (
        <Empty
          title="Noch keine passende Übung."
          text="Lege eine neue Übung an oder suche in der Wger-Datenbank."
        />
      )}
      {external && (
        <section className="external-results panel">
          <div className="panel-title">
            <h2>
              <Globe2 size={20} />
              Wger-Suchergebnisse
            </h2>
            <button
              className="icon-button"
              aria-label="Suchergebnisse schließen"
              onClick={() => setExternal(null)}
            >
              <X size={20} />
            </button>
          </div>
          <p className="info-box">
            <Database size={17} />
            {external.fallback
              ? "Offline-Fallback: Die Live-API ist gerade nicht erreichbar. Diese Ergebnisse stammen aus dem lokalen Ersatzkatalog."
              : "Live-Ergebnisse aus der öffentlichen Wger-Datenbank."}
          </p>
          {(external.exercises || []).map((ex, i) => {
            const exists = data.exercises.some(
              (e) => e.name.toLowerCase() === ex.name.toLowerCase(),
            );
            return (
              <div className="external-row" key={`${ex.name}-${i}`}>
                <div className="grow">
                  <strong>{ex.name}</strong>
                  <span className="small muted">
                    {muscleNames[ex.muscle_group]} ·{" "}
                    {equipmentNames[ex.equipment]}
                  </span>
                </div>
                <Button
                  className="secondary compact"
                  disabled={exists}
                  busy={saving === ex.name}
                  icon={exists ? Check : Plus}
                  onClick={() => importExercise(ex)}
                >
                  {exists ? "Im Katalog" : "Übernehmen"}
                </Button>
              </div>
            );
          })}
          {!external.exercises?.length && (
            <Empty
              title="Keine externen Treffer."
              text="Probiere einen englischen Suchbegriff wie squat oder press."
            />
          )}
        </section>
      )}
      {modal && (
        <Modal title="Deine neue Übung" onClose={close}>
          <ExerciseForm refresh={refresh} notify={notify} close={close} />
        </Modal>
      )}
    </>
  );
}
function ExerciseForm({ refresh, notify, close }) {
  const [form, setForm] = useState({
      name: "",
      muscle_group: "Chest",
      equipment: "barbell",
      bar_weight: 20,
    }),
    [error, setError] = useState(null),
    [busy, setBusy] = useState(false);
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
    setBusy(true);
    setError(null);
    try {
      await api("/exercises", {
        method: "POST",
        body: { ...form, bar_weight: Number(form.bar_weight) },
      });
      await refresh();
      notify("Übung zu deiner Bibliothek hinzugefügt.");
      close();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="form-stack">
      <Field label="Übungsname" error={error?.errors?.name}>
        <input
          autoFocus
          required
          minLength="3"
          maxLength="60"
          placeholder="z. B. Seated Cable Row"
          value={form.name}
          onChange={(e) => update("name", e.target.value)}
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
