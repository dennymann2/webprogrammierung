import React, { useEffect, useRef, useState } from "react";
import { Check, Globe2, LoaderCircle, Plus, Search, WifiOff, X } from "lucide-react";
import { Button, Empty, ErrorBox, ExerciseGlyph } from "../../components";
import { api, equipmentNames, muscleNames } from "../../lib";
import { validateName } from "../../utils/routineValidation";

const SUGGESTIONS = ["Bench", "Curl", "Squat", "Row", "Deadlift", "Press"];
const DEBOUNCE_MS = 300;

/**
 * Prüft vor dem Import die Zuordnung von Muskelgruppe und Gerät sowie den
 * Namen auf Gültigkeit und Duplikate.
 * @param {!Object} exercise Normalisierter Suchtreffer.
 * @param {!Array<!Object>} catalog Vorhandene Übungen.
 * @return {?string} Erste Fehlermeldung oder null für einen importierbaren
 *     Treffer.
 */
function importErrors(exercise, catalog) {
  const nameError = validateName(exercise.name, { label: "Übungsname" });
  if (nameError) return nameError;
  if (!muscleNames[exercise.muscle_group] || !equipmentNames[exercise.equipment])
    return "Muskelgruppe oder Ausstattung konnte nicht zugeordnet werden.";
  if (catalog.some((item) => item.name.toLowerCase() === exercise.name.toLowerCase()))
    return "Diese Übung ist bereits in deinem Katalog.";
  return null;
}

/**
 * Bündelt schnell aufeinanderfolgende Suchanfragen und ermöglicht die
 * Übernahme einzelner Treffer in den lokalen Katalog.
 * @param {!Object} props Katalogdaten und Aktionen für Aktualisierung und
 *     Rückmeldungen.
 * @return {!React.ReactElement}
 */
export default function WgerExplorer({ data, refresh, notify }) {
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [rowErrors, setRowErrors] = useState({});
  const [saving, setSaving] = useState(null);
  const cache = useRef(new Map());

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (debounced.length < 2) {
      setResult(null);
      setLoading(false);
      return undefined;
    }
    const key = debounced.toLowerCase();
    if (cache.current.has(key)) {
      setResult(cache.current.get(key));
      setLoading(false);
      return undefined;
    }
    // Eine verspätete Antwort darf neuere Suchtreffer nicht überschreiben.
    let current = true;
    setLoading(true);
    setError(null);
    api(`/external/wger?query=${encodeURIComponent(debounced)}`)
      .then((response) => {
        if (!current) return;
        if (!response.fallback) cache.current.set(key, response);
        setResult(response);
      })
      .catch((err) => current && setError(err))
      .finally(() => current && setLoading(false));
    return () => {
      current = false;
    };
  }, [debounced]);

  const importExercise = async (exercise, rowKey) => {
    const clientError = importErrors(exercise, data.exercises);
    if (clientError) return setRowErrors((current) => ({ ...current, [rowKey]: clientError }));
    setSaving(rowKey);
    setRowErrors((current) => ({ ...current, [rowKey]: null }));
    try {
      await api("/exercises", {
        method: "POST",
        body: {
          name: exercise.name,
          muscle_group: exercise.muscle_group,
          equipment: exercise.equipment,
          bar_weight: exercise.bar_weight || 0,
          description: (exercise.description || "").slice(0, 600),
        },
      });
      await refresh();
      notify(`${exercise.name} wurde in deinen Katalog importiert.`);
    } catch (err) {
      setRowErrors((current) => ({ ...current, [rowKey]: Object.values(err.errors || {}).join(" ") || err.message }));
    } finally {
      setSaving(null);
    }
  };

  const exercises = result?.exercises ?? [];
  const pending = loading || (query.trim().length >= 2 && query.trim() !== debounced);
  return (
    <section className="api-tab" aria-labelledby="wger-title">
      <header className="api-tab-header">
        <div>
          <span className="api-badge"><Globe2 size={13} />Externe API · GET /api/external/wger</span>
          <h1 id="wger-title">Wger-Suche</h1>
          <p>Live-Suche in der öffentlichen Übungsdatenbank wger.de. Treffer lassen sich in den eigenen Katalog übernehmen. Ohne Internet zeigt die Suche einen lokalen Katalog.</p>
        </div>
      </header>
      <div className="wger-search">
        <div className="search-input">
          <Search size={18} />
          <input type="search" aria-label="Wger-Übungen durchsuchen" placeholder="Englischen Begriff suchen, z. B. Bench, Curl, Squat …" value={query} onChange={(event) => setQuery(event.target.value)} autoFocus maxLength={100} />
          {pending ? <LoaderCircle size={17} className="spin search-spinner" aria-label="Suche läuft" /> : query && <button type="button" aria-label="Suche zurücksetzen" onClick={() => setQuery("")}><X size={16} /></button>}
        </div>
        <div className="suggestion-chips" aria-label="Vorschläge">
          {SUGGESTIONS.map((term) => <button type="button" key={term} className={debounced.toLowerCase() === term.toLowerCase() ? "selected" : ""} onClick={() => setQuery(term)}>{term}</button>)}
        </div>
      </div>
      <ErrorBox error={error} />
      {result && (
        <div className={`source-note ${result.fallback ? "is-fallback" : ""}`} role="status">
          {result.fallback ? <WifiOff size={16} /> : <span className="status-dot" />}
          <span>{result.fallback ? result.message || "Wger ist gerade nicht erreichbar. Du siehst den Offline-Katalog." : `${exercises.length} Live-Treffer von wger.de für „${debounced}“`}</span>
        </div>
      )}
      {!result && !pending && !error && (
        <Empty icon={Globe2} title="Suchbegriff eingeben" text="Mindestens zwei Buchstaben. Die Suche startet automatisch." />
      )}
      {result && !exercises.length && !pending && (
        <Empty icon={Search} title="Keine Treffer" text="Wger kennt vor allem englische Namen, zum Beispiel squat, press oder row." />
      )}
      <div className={`wger-results ${pending ? "is-pending" : ""}`} aria-busy={pending}>
        {exercises.map((exercise, index) => {
          const rowKey = `${exercise.external_id ?? "local"}-${exercise.name}-${index}`;
          const exists = data.exercises.some((item) => item.name.toLowerCase() === exercise.name.toLowerCase());
          const equipment = exercise.equipment_labels?.length ? exercise.equipment_labels.join(", ") : equipmentNames[exercise.equipment];
          return (
            <article className="wger-card panel" key={rowKey}>
              <div className="wger-card-head">
                <ExerciseGlyph group={exercise.muscle_group} />
                <div className="grow">
                  <h3>{exercise.name}</h3>
                  <div className="wger-meta">
                    <span className="subtle-tag">Kategorie: {exercise.category || muscleNames[exercise.muscle_group]}</span>
                    <span className="subtle-tag">Equipment: {equipment || "Keins"}</span>
                  </div>
                </div>
              </div>
              <p className="wger-description">{exercise.description || "Für diese Übung ist bei Wger keine Beschreibung hinterlegt."}</p>
              <p className="small muted">Wird gespeichert als {muscleNames[exercise.muscle_group]} · {equipmentNames[exercise.equipment]}</p>
              {rowErrors[rowKey] && <p className="vfield-error" role="alert">{rowErrors[rowKey]}</p>}
              <Button className={exists ? "secondary compact" : "compact"} disabled={exists} busy={saving === rowKey} icon={exists ? Check : Plus} onClick={() => importExercise(exercise, rowKey)}>
                {exists ? "Im Katalog" : "In meinen Katalog importieren"}
              </Button>
            </article>
          );
        })}
      </div>
      <p className="api-attribution">Übungsdaten: <a href="https://wger.de" target="_blank" rel="noreferrer">wger Workout Manager</a> (CC-BY-SA 4.0). Ohne Verbindung liefert der Server einen gekennzeichneten Offline-Katalog.</p>
    </section>
  );
}
