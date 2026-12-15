import React, { useEffect, useState } from "react";
import { Bot, Dumbbell, HeartPulse, RotateCcw, Save, Sparkles, Trophy, X } from "lucide-react";
import { Button, ExerciseGlyph } from "../../components";
import { api, muscleNames, number, progressionRule } from "../../lib";
import { ServerErrorBanner } from "./RoutineExerciseModal";

const GOALS = [
  { value: "strength", label: "Kraft / Powerlifting", text: "Schwere Grundübungen, 5er-Wiederholungen, lineare Steigerung.", icon: Trophy },
  { value: "muscle", label: "Hypertrophie / Muskelaufbau", text: "8–12 Wiederholungen mit Double Progression.", icon: Dumbbell },
  { value: "fullbody", label: "Ganzkörper", text: "Jede Einheit trainiert den ganzen Körper.", icon: HeartPulse },
];
const EQUIPMENT = [
  { value: "all", label: "Komplettes Studio" },
  { value: "barbell", label: "Langhantel" },
  { value: "dumbbell", label: "Kurzhanteln" },
  { value: "bodyweight", label: "Nur Körpergewicht" },
];
const EXAMPLES = [
  "3 Tage Push Pull Legs mit Fokus auf Bankdrücken und Schultern",
  "Anfänger, kurze Einheiten, vor allem Beine und Po",
  "Oberkörper-Fokus für mehr Kraft im Bankdrücken",
];
const STEPS = ["Ziel und Trainingstage werden ausgewertet …", "Übungen werden nach Ausrüstung gewählt …", "Sätze und Progressionsregeln werden festgelegt …"];

function promptFeedback(length) {
  if (length < 3) return "Beschreibe deinen Wunsch mit mindestens 3 Zeichen.";
  if (length > 1200) return "Höchstens 1200 Zeichen.";
  return null;
}

function PlanPreview({ loading, step, result, saving, activeWorkout, onDiscard, generate, save }) {
  if (loading) return (
    <div className="ai-loading panel">
      <div className="ai-loading-head"><Sparkles size={20} className="ai-pulse" /><strong>{STEPS[step]}</strong></div>
      {[0, 1, 2].map((item) => <div key={item} className="skeleton-card"><span /><span /><span /></div>)}
    </div>
  );
  if (!result?.draft) return (
    <div className="ai-empty panel">
      <Bot size={30} />
      <h3>Noch keine Vorschau</h3>
      <p>Ziel, Tage und Ausrüstung wählen und das Training beschreiben. Die Vorschau erscheint hier; gespeichert wird erst nach der Bestätigung.</p>
    </div>
  );
  const draft = result.draft;
  const totals = {
    exercises: draft.routines.reduce((sum, routine) => sum + routine.exercises.length, 0),
    sets: draft.routines.reduce((sum, routine) => sum + routine.exercises.reduce((inner, exercise) => inner + exercise.target_sets, 0), 0),
  };
  return (
    <div className="ai-plan panel">
      <div className="ai-plan-head">
        <span className={`source-note ${result.fallback ? "is-fallback" : ""}`}>{result.source === "openai" ? <Bot size={15} /> : <Sparkles size={15} />}{result.message}</span>
        <h2>{draft.name}</h2>
        <p className="muted">{draft.description}</p>
        <div className="ai-totals">
          <span><strong>{draft.routines.length}</strong> Tage</span>
          <span><strong>{totals.exercises}</strong> Übungen</span>
          <span><strong>{totals.sets}</strong> Arbeitssätze / Woche</span>
        </div>
      </div>
      <ol className="ai-days">
        {draft.routines.map((routine, index) => (
          <li key={routine.name + index} className="ai-day">
            <h3><span className="day-letter">{String.fromCodePoint(65 + index)}</span>{routine.name}</h3>
            <ul>
              {routine.exercises.map((exercise) => (
                <li key={exercise.name}>
                  <ExerciseGlyph group={exercise.muscle_group} />
                  <div className="grow">
                    <strong>{exercise.name}</strong>
                    <span className="small muted">{muscleNames[exercise.muscle_group]} · {exercise.target_sets} × {exercise.target_reps_min === exercise.target_reps_max ? exercise.target_reps_min : `${exercise.target_reps_min}–${exercise.target_reps_max}`} · Start {number(exercise.current_weight, 2)} kg · {exercise.rest_success_sec} s Pause</span>
                    <span className="rule-chip">{progressionRule(exercise)}</span>
                  </div>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
      <div className="ai-actions">
        <Button type="button" className="secondary" icon={X} onClick={onDiscard} disabled={saving}>Verwerfen</Button>
        <Button type="button" className="secondary" icon={RotateCcw} onClick={generate} disabled={saving}>Neu generieren</Button>
        <Button type="button" icon={Save} busy={saving} onClick={save}>{activeWorkout ? "Programm speichern" : "Programm speichern & aktivieren"}</Button>
      </div>
      {activeWorkout && <p className="small muted">Während eines laufenden Trainings wird das Programm nur gespeichert. Aktiviere es danach unter „Programme & Routinen“.</p>}
    </div>
  );
}

/**
 * Fordert zunächst einen Plan zur Vorschau an. Erst die Bestätigung
 * übermittelt den Entwurf zur Speicherung.
 * @param {!Object} props Aktive Sitzung und Aktionen zum Aktualisieren,
 *     Benachrichtigen und Wechseln in die Programmübersicht.
 * @return {!React.ReactElement}
 */
export default function AiRoutineGenerator({ refresh, notify, activeWorkout, onSaved }) {
  const [form, setForm] = useState({ goal: "muscle", daysPerWeek: 3, equipment: "all", prompt: "" });
  const [touched, setTouched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState(0);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const promptLength = form.prompt.trim().length;
  const promptError = promptFeedback(promptLength);

  useEffect(() => {
    if (!loading) return undefined;
    setStep(0);
    const timer = setInterval(() => setStep((current) => Math.min(STEPS.length - 1, current + 1)), 900);
    return () => clearInterval(timer);
  }, [loading]);

  const generate = async (event) => {
    event?.preventDefault();
    setTouched(true);
    if (promptError) return;
    setLoading(true);
    setError(null);
    try {
      setResult(await api("/ai/generate-routine", { method: "POST", body: { ...form, prompt: form.prompt.trim() } }));
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  };
  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const response = await api("/ai/save-program", { method: "POST", body: { program: result.draft, activate: !activeWorkout } });
      await refresh();
      notify(activeWorkout ? `${response.program.name} gespeichert. Aktiviere es nach deinem laufenden Training.` : `${response.program.name} ist jetzt dein aktives Programm.`);
      setResult(null);
      onSaved?.(response.program);
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  const actionLabel = result ? "Neu generieren" : "Plan generieren";
  const showError = touched && Boolean(promptError);
  return (
    <section className="api-tab" aria-labelledby="ai-title">
      <header className="api-tab-header">
        <div>
          <span className="api-badge"><Bot size={13} />Externe API · POST /api/ai/generate-routine</span>
          <h1 id="ai-title">Programm generieren</h1>
          <p>Aus Ziel, Trainingstagen, Ausrüstung und einer kurzen Beschreibung entsteht ein Programm mit Sätzen und Progressionsregeln. Gespeichert wird erst nach deiner Bestätigung.</p>
        </div>
      </header>
      <div className="ai-layout">
        <form className="ai-form panel" onSubmit={generate} noValidate>
          <fieldset>
            <legend>Trainingsziel</legend>
            <div className="goal-options">
              {GOALS.map(({ value, label, icon: Icon, text }) => (
                <label htmlFor={`goal-${value}`} key={value} className={form.goal === value ? "selected" : ""}>
                  <input id={`goal-${value}`} type="radio" name="goal" value={value} checked={form.goal === value} onChange={() => update("goal", value)} />
                  <Icon size={19} />
                  <span><strong>{label}</strong><small>{text}</small></span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>Trainingstage pro Woche</legend>
            <div className="segmented-control days" role="radiogroup" aria-label="Trainingstage pro Woche">
              {[2, 3, 4, 5, 6].map((days) => <button type="button" role="radio" aria-checked={form.daysPerWeek === days} key={days} onClick={() => update("daysPerWeek", days)}>{days}</button>)}
            </div>
          </fieldset>
          <fieldset>
            <legend>Ausrüstung</legend>
            <div className="suggestion-chips">
              {EQUIPMENT.map((item) => <button type="button" key={item.value} aria-pressed={form.equipment === item.value} className={form.equipment === item.value ? "selected" : ""} onClick={() => update("equipment", item.value)}>{item.label}</button>)}
            </div>
          </fieldset>
          <div className="vfield">
            <label htmlFor="ai-prompt">Beschreibung</label>
            <textarea id="ai-prompt" rows={4} maxLength={1200} value={form.prompt} placeholder="z. B. 3 Tage Push Pull Legs mit Fokus auf Bankdrücken und Schultern" onChange={(event) => { setTouched(true); update("prompt", event.target.value); }} aria-invalid={showError ? "true" : "false"} aria-describedby="ai-prompt-help" className={showError ? "border-red-500" : ""} />
            <small id="ai-prompt-help" className={showError ? "vfield-error" : "vfield-hint"}>{showError ? promptError : `${promptLength}/1200 Zeichen`}</small>
          </div>
          <div className="example-prompts">
            {EXAMPLES.map((example) => <button type="button" key={example} onClick={() => { setTouched(true); update("prompt", example); }}><Sparkles size={13} />{example}</button>)}
          </div>
          <Button type="submit" busy={loading} icon={Sparkles}>{loading ? "Plan wird erstellt …" : actionLabel}</Button>
        </form>

        <div className="ai-preview" aria-live="polite" aria-busy={loading}>
          <ServerErrorBanner error={error} describe={(path) => path.replace(/^routines\.(\d+)\.exercises\.(\d+)\./, (_, r, e) => `Tag ${Number(r) + 1}, Übung ${Number(e) + 1} · `)} />
          <PlanPreview loading={loading} step={step} result={result} saving={saving}
            activeWorkout={activeWorkout} onDiscard={() => setResult(null)} generate={generate} save={save} />
        </div>
      </div>
    </section>
  );
}
