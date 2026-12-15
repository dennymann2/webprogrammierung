import { useWorkout } from "../context/WorkoutContext";
import { ExerciseView } from "../components/Model";
import React, { useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";
import { api, knowledgeTopicNames, sourceTypeNames } from "../lib";

/**
 * Durchsucht die geladenen Wissenstexte und Quellen nach Stichwort und Thema.
 * Verknüpfte Übungen ermöglichen den direkten Aufruf des Modells.
 * @return {!React.ReactElement}
 */
export default function KnowledgePage() {
  const { exercises } = useWorkout();
  const byId = new Map(exercises.map(exercise => [exercise.id, exercise]));
  const [items, setItems] = useState(null);
  const [topic, setTopic] = useState("");
  const [query, setQuery] = useState("");
  const [error, setError] = useState(false);
  useEffect(() => {
    if (error) return;
    const controller = new AbortController();
    api("/knowledge/library", { signal: controller.signal })
      .then(setItems).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [error]);

  const results = items?.filter(item => (!topic || item.topic === topic) &&
    [item.question, item.explanation, item.source, knowledgeTopicNames[item.topic], sourceTypeNames[item.source_type]]
      .some(value => value?.toLowerCase().includes(query.trim().toLowerCase())));
  const count = results?.length;
  const summary = count === 1 ? "1 Beitrag" : count + " Beiträge";
  return <section className="li-root library">
    <header>
      <h1 className="li-title-l">Trainingswissen</h1>
      <label><Search size={18} /><input type="search" aria-label="Wissen durchsuchen" placeholder="Thema oder Quelle suchen" value={query} onChange={e => setQuery(e.target.value)} /></label>
    </header>
    <div className="topics">
      {Object.entries({ "": "Alle", ...knowledgeTopicNames }).map(([id, name]) =>
        <button key={id} aria-pressed={topic === id} onClick={() => setTopic(id)}>{name}</button>)}
    </div>
    {error ? <p role="alert">Beiträge konnten nicht geladen werden. <button className="li-button" onClick={() => setError(false)}>Erneut laden</button></p> :
      <output className="li-label">{results ? summary : "Wird geladen …"}</output>}
    {results?.map(item => <details key={item.id}>
      <summary><span>{knowledgeTopicNames[item.topic]}</span>{item.question}<Plus size={20} /></summary>
      <p>{item.explanation}</p>
      {byId.has(item.exercise_id) && <div className="technique"><ExerciseView exercise={byId.get(item.exercise_id)} /></div>}
      <footer>{sourceTypeNames[item.source_type]} · {item.source}</footer>
    </details>)}
  </section>;
}
