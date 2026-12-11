import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Calculator, Flame, Play, RotateCcw, Sparkles } from "lucide-react";
import GymCalculatorModal from "../components/workout/GymCalculatorModal";
import SetCell from "../components/workout/SetCell";
import { useWorkout } from "../context/WorkoutContext";
import { cycleSet } from "../context/workoutReducer";
import { sharesProgression } from "../../server/progression.js";
import { LiButton, LiIcon, LiPanel, LiReadout, LiSegments, LiTag } from "../design/primitives";
import { date, localDay, number, time } from "../lib";
import "../components/knowledge/knowledge.css";
import "../home.css";

const GUIDE_STORAGE_KEY = "gainmaster.guide.open";
const weekDayNames = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const reps = (exercise) =>
  exercise.target_reps_min === exercise.target_reps_max ? exercise.target_reps_min : `${exercise.target_reps_min}–${exercise.target_reps_max}`;

/** Wie viel schwerer als beim letzten Training dieser Übung (auch über geteilte Progression). */
function latestIncrease(exercise, routine, routines, history, summary) {
  const linked = new Set([routine.id, ...routines
    .filter((other) => other.exercises.some((config) => sharesProgression(config, exercise)))
    .map((other) => other.id)]);
  const summaryWorkout = summary?.workout || summary;
  const change = linked.has(summaryWorkout?.routine_id)
    ? summary?.progressionChanges?.find((item) => item.exercise_id === exercise.exercise_id)
    : null;
  if (change?.action === "increase" && change.newWeight === exercise.current_weight) return change.newWeight - change.oldWeight;
  const previous = history.find((workout) => linked.has(workout.routine_id) &&
    workout.sets?.some((set) => set.exercise_id === exercise.exercise_id && set.set_type !== "warmup"));
  const weights = [...new Set((previous?.sets || [])
    .filter((set) => set.exercise_id === exercise.exercise_id && set.set_type !== "warmup")
    .map((set) => set.weight))];
  return weights.length === 1 && exercise.current_weight > weights[0] ? exercise.current_weight - weights[0] : null;
}

function weekNumber(dateValue) {
  const value = new Date(Date.UTC(dateValue.getFullYear(), dateValue.getMonth(), dateValue.getDate()));
  value.setUTCDate(value.getUTCDate() + 4 - (value.getUTCDay() || 7));
  return Math.ceil(((value - new Date(Date.UTC(value.getUTCFullYear(), 0, 1))) / 86400000 + 1) / 7);
}

function readGuideOpen() {
  try {
    return window.localStorage.getItem(GUIDE_STORAGE_KEY) !== "0";
  } catch {
    return true;
  }
}

/**
 * Heute: erklärt in einem Satz, wozu Gainmaster da ist, zeigt das nächste
 * Training (die eine Aktion dieser Seite), Woche, Volumen und Wissensstand,
 * und lässt die drei Kernideen direkt ausprobieren.
 */
export default function HomeDashboard() {
  const { programs = [], history = [], knowledge, activeSession, lastWorkoutSummary, dispatch, loading } = useWorkout();
  const navigate = useNavigate();
  const [guideOpen, setGuideOpen] = useState(readGuideOpen);
  const [tool, setTool] = useState(null);
  const now = new Date();
  const activeProgram = programs.find((program) => program.is_active);
  const routines = activeProgram?.routines || [];
  const routineIndex = routines.length ? (activeProgram.next_routine_index || 0) % routines.length : 0;
  const routine = routines[routineIndex];
  const sortedHistory = useMemo(() => [...history].sort((a, b) => new Date(b.completed_at) - new Date(a.completed_at)), [history]);
  const weekStart = new Date(now);
  weekStart.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  weekStart.setHours(0, 0, 0, 0);
  const thisWeek = sortedHistory.filter((workout) => new Date(workout.completed_at) >= weekStart);
  const weekVolume = thisWeek.reduce((sum, workout) => sum + (Number(workout.total_volume) || 0), 0);
  const totalVolume = history.reduce((sum, workout) => sum + (Number(workout.total_volume) || 0), 0);
  const days = weekDayNames.map((name, index) => {
    const day = new Date(weekStart);
    day.setDate(day.getDate() + index);
    const trained = thisWeek.some((workout) => localDay(workout.completed_at) === localDay(day));
    return { name, trained, isToday: localDay(day) === localDay(now) };
  });
  const records = useMemo(() => {
    const latest = new Map();
    for (const workout of sortedHistory) {
      const prs = (workout.sets || []).filter((set) => set.is_pr && set.set_type !== "warmup" && set.completed_reps > 0)
        .sort((a, b) => b.weight * (1 + b.completed_reps / 30) - a.weight * (1 + a.completed_reps / 30));
      for (const set of prs) if (!latest.has(set.exercise_id)) latest.set(set.exercise_id, { ...set, workout_log_id: workout.id, completed_at: workout.completed_at });
    }
    return [...latest.values()].slice(0, 3);
  }, [sortedHistory]);
  const workingSets = routine?.exercises.reduce((sum, exercise) => sum + exercise.target_sets, 0) || 0;
  const accuracy = knowledge?.accuracy_30d?.answered ? Math.round((knowledge.accuracy_30d.correct / knowledge.accuracy_30d.answered) * 100) : null;
  const toggleGuide = () => {
    setGuideOpen((open) => {
      try { window.localStorage.setItem(GUIDE_STORAGE_KEY, open ? "0" : "1"); } catch { /* nur Komfort */ }
      return !open;
    });
  };
  const startWorkout = () => {
    if (!activeSession && routine) dispatch({ type: "START_WORKOUT", payload: { routineId: routine.id } });
    navigate("/workout");
  };

  return (
    <div className="li-root li-home" data-density="dense">
      <header className="li-home__head">
        <h1 className="li-title-l">{now.toLocaleDateString("de-DE", { weekday: "long", day: "2-digit", month: "2-digit" })}</h1>
        <p className="li-body li-home__purpose">Trainingslog für Krafttraining. Du loggst Sätze, Gainmaster rechnet das nächste Arbeitsgewicht aus und stellt dir in jeder Pause eine Frage zur Trainingslehre.</p>
      </header>

      <div className="li-home__grid">
        <LiPanel signal className="li-home__next" aria-busy={loading}
          label={routine ? `Als Nächstes · ${activeProgram.name}` : "Als Nächstes"}
          action={routine && <span className="li-numeric-s li-home__rotation" title="Position in der Programmrotation">{routineIndex + 1} / {routines.length}</span>}>
          {routine ? (
            <div className="li-home__next-body">
              <div>
                <h2 className="li-title-m">{routine.name}</h2>
                <p className="li-body-s">{routine.exercises.length} Übungen · {workingSets} Arbeitssätze</p>
              </div>
              <ul className="li-rows">
                {routine.exercises.map((exercise) => {
                  const increase = latestIncrease(exercise, routine, routines, sortedHistory, lastWorkoutSummary);
                  return (
                    <li key={exercise.id} className="li-row">
                      <div><div className="li-title-s">{exercise.name}</div><div className="li-body-s">{exercise.target_sets} × {reps(exercise)} Wdh.</div></div>
                      <span className="li-home__weight">
                        <span><span className="li-numeric-m">{number(exercise.current_weight)}</span><span className="li-unit">kg</span></span>
                        {increase > 0 && <span className="li-readout__delta" data-trend="up">+{number(increase)} kg</span>}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <LiButton variant="primary" size="large" block icon={Play} onClick={startWorkout}>{activeSession ? "Training fortsetzen" : "Training starten"}</LiButton>
              {activeSession && <p className="li-body-s">Läuft gerade: {activeSession.routineName}</p>}
            </div>
          ) : (
            <div className="li-empty">
              <h2 className="li-title-m">{loading ? "Daten werden geladen" : "Kein Programm aktiv"}</h2>
              {!loading && <><p className="li-body-s">Aktiviere ein Programm. Dann stehen hier das nächste Training und seine Arbeitsgewichte.</p><Link className="li-button" to="/routines">Programm wählen</Link></>}
            </div>
          )}
        </LiPanel>

        <div className="li-home__side">
          <LiPanel label={`Woche · KW ${weekNumber(now)}`} action={<Link className="li-body-s li-home__link" to="/history">Verlauf</Link>}>
            <div className="li-home__week">
              <LiReadout value={String(thisWeek.length)} unit={thisWeek.length === 1 ? "Training" : "Trainings"} size="l" />
              <div>
                <LiSegments states={days.map((day) => (day.trained ? "on" : "off"))} label={`Trainiert an ${days.filter((day) => day.trained).length} von 7 Tagen`} />
                <div className="li-home__weekdays" aria-hidden="true">{days.map((day) => <span key={day.name} data-today={day.isToday || undefined}>{day.name}</span>)}</div>
              </div>
              <LiReadout label="Volumen diese Woche" value={number(weekVolume / 1000, 1)} unit="t" size="m" caption={`Gesamt ${number(totalVolume / 1000, 1)} t aus ${history.length} Trainings`} />
            </div>
          </LiPanel>

          <LiPanel label="Wissensstand">
            {knowledge ? (
              <div className="li-home__knowledge">
                <LiReadout value={String(knowledge.mastered)} unit={`/ ${knowledge.total} Karten sicher`} size="l" />
                <LiSegments states={[...Array(knowledge.mastered).fill("hit"), ...Array(knowledge.learning).fill("on"), ...Array(knowledge.new).fill("off")]} label={`${knowledge.mastered} sicher, ${knowledge.learning} in Wiederholung, ${knowledge.new} neu`} />
                <p className="li-body-s">{knowledge.learning} in Wiederholung · {knowledge.due} fällig{accuracy != null && ` · ${accuracy} % richtig in 30 Tagen`}</p>
              </div>
            ) : <p className="li-body-s">Wird geladen.</p>}
          </LiPanel>
        </div>
      </div>

      <section className="li-panel li-home__guide" aria-labelledby="home-guide-heading">
        <header className="li-panel__head">
          <h2 id="home-guide-heading" className="li-title-m">So funktioniert Gainmaster</h2>
          <LiButton variant="ghost" aria-expanded={guideOpen} aria-controls="home-guide-content" onClick={toggleGuide}>{guideOpen ? "Einklappen" : "Aufklappen"}</LiButton>
        </header>
        {guideOpen && (
          <div id="home-guide-content" className="li-home__guide-grid">
            <OneTapDemo />
            <ProgressionGuide exercise={routine?.exercises[0]} />
            <KnowledgeDemo />
          </div>
        )}
        <div className="li-home__tools">
          <LiButton variant="ghost" icon={Calculator} onClick={() => setTool("plates")}>Scheibenrechner</LiButton>
          <LiButton variant="ghost" icon={Flame} onClick={() => setTool("warmup")}>Aufwärmsätze</LiButton>
          <Link className="li-button li-button--ghost" to="/routines?tab=ai"><LiIcon icon={Sparkles} />Programm generieren</Link>
        </div>
      </section>

      <LiPanel label="Rekorde" action={<Link className="li-body-s li-home__link" to="/analytics">Statistik</Link>}>
        {records.length ? (
          <ul className="li-rows">
            {records.map((record) => (
              <li key={record.exercise_id} className="li-row">
                <Link to={`/history?workout=${record.workout_log_id}`} className="li-home__record">
                  <LiTag variant="record">PR</LiTag>
                  <span><span className="li-title-s">{record.exercise_name}</span><span className="li-body-s"> · {date(record.completed_at)}</span></span>
                </Link>
                <span className="li-numeric-s">{number(record.weight)} kg × {record.completed_reps}</span>
              </li>
            ))}
          </ul>
        ) : <p className="li-body-s">Noch keine Rekorde. Nach dem ersten Training stehen sie hier.</p>}
      </LiPanel>

      {tool && <GymCalculatorModal initialTab={tool} initialWeight={routine?.exercises[0]?.current_weight ?? 60} initialBarWeight={routine?.exercises[0]?.bar_weight || 20} onClose={() => setTool(null)} />}
    </div>
  );
}

const demoInitialSet = { targetReps: 5, completedReps: null, status: "pending" };

/** Echte Satzzelle mit derselben Logik wie im Training – nur ohne Speichern. */
function OneTapDemo() {
  const [set, setSet] = useState(demoInitialSet);
  const [deadline, setDeadline] = useState(null);
  const [remaining, setRemaining] = useState(0);
  useEffect(() => {
    if (!deadline) return undefined;
    const tick = () => {
      const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setRemaining(seconds);
      if (seconds === 0) setDeadline(null);
    };
    tick();
    const interval = window.setInterval(tick, 250);
    return () => window.clearInterval(interval);
  }, [deadline]);
  const tap = () => {
    const next = cycleSet(set);
    const seconds = next.status === "pending" ? 0 : next.status === "success" ? 90 : 180;
    setSet(next);
    setRemaining(seconds);
    setDeadline(seconds ? Date.now() + seconds * 1000 : null);
  };
  const reset = () => { setSet(demoInitialSet); setDeadline(null); setRemaining(0); };
  const status = set.status === "pending" ? "Ziel 5 Wdh. Tippe auf den Satz."
    : set.status === "success" ? `Geschafft. Pause ${time(remaining)}.`
    : `${set.completedReps} von 5 Wdh. Pause nach Fehlversuch ${time(remaining)}.`;
  return (
    <div className="li-home__step">
      <h3 className="li-label">Satz loggen</h3>
      <p className="li-body-s">Ein Tipp: Ziel geschafft, die Pause startet. Jeder weitere Tipp zieht eine Wdh. ab.</p>
      <div className="li-home__demo">
        <SetCell set={set} onTap={tap} label="Testsatz" />
        <p className="li-body-s" aria-live="polite">{status}</p>
        <LiButton variant="ghost" icon={RotateCcw} aria-label="Testsatz zurücksetzen" onClick={reset} />
      </div>
      <p className="li-body-s li-home__hint">Demo · Dein Trainingslog bleibt unverändert.</p>
    </div>
  );
}

/** Progressionsregel mit den echten Werten der nächsten Übung. */
function ProgressionGuide({ exercise }) {
  const config = exercise || { name: "Beispiel", target_sets: 5, target_reps_min: 5, target_reps_max: 5, weight_increment: 2.5, deload_threshold: 2, deload_percent: 10, progression_type: "linear" };
  const manual = config.progression_type === "none";
  const target = config.progression_type === "double" ? config.target_reps_max : config.target_reps_min;
  return (
    <div className="li-home__step">
      <h3 className="li-label">Arbeitsgewicht</h3>
      <p className="li-body-s">{manual ? "Für diese Übung legst du das nächste Gewicht selbst fest." : "Nach dem Abschluss vergleicht Gainmaster deine Wdh. mit dem Ziel und setzt das nächste Arbeitsgewicht."}</p>
      {!manual && (
        <ul className="li-rows">
          <li className="li-row"><span className="li-body-s">{config.name}: {config.target_sets} × {target} geschafft</span><span className="li-readout__delta" data-trend="up">+{number(config.weight_increment)} kg</span></li>
          <li className="li-row"><span className="li-body-s">{config.deload_threshold} Trainings in Folge unter {config.target_reps_min} Wdh.</span><span className="li-readout__delta" data-trend="down">−{number(config.deload_percent)} %</span></li>
        </ul>
      )}
      <Link className="li-body-s li-home__link" to="/routines">Regeln im Programm ändern</Link>
    </div>
  );
}

const demoCard = {
  question: "Squat 100 kg × 5 Wdh. Welchen 1RM schätzt Gainmaster nach Epley?",
  options: ["≈ 105 kg", "≈ 117 kg", "≈ 125 kg"],
  correct: 1,
  explanation: "Epley: Gewicht × (1 + Wdh. / 30) = 100 × 1,167 ≈ 116,7 kg. Rekorde in Gainmaster vergleichen diesen Schätzwert.",
};

/** Eine Pausenkarte zum Ausprobieren – wird lokal bewertet und nirgends gespeichert. */
function KnowledgeDemo() {
  const [choice, setChoice] = useState(null);
  const answered = choice !== null;
  const state = (index) => (!answered ? undefined : index === demoCard.correct ? "hit" : index === choice ? "miss" : "dim");
  return (
    <div className="li-home__step">
      <h3 className="li-label">Pausenwissen</h3>
      <p className="li-body-s">In jeder Pause eine Karte: Frage, drei Antworten, Begründung mit Quelle. Richtige Karten kommen in wachsenden Abständen wieder, falsche am nächsten Tag.</p>
      <p className="li-title-s">{demoCard.question}</p>
      <div className="li-knowledge__options">
        {demoCard.options.map((option, index) => (
          <button key={option} type="button" className="li-answer" data-state={state(index)} disabled={answered} onClick={() => setChoice(index)}>{option}</button>
        ))}
      </div>
      {answered && <p className="li-body-s" aria-live="polite"><span className="li-label" data-state={choice === demoCard.correct ? "hit" : "miss"}>{choice === demoCard.correct ? "Richtig" : "Falsch"}</span> {demoCard.explanation}</p>}
      <div className="li-home__demo-foot">
        <p className="li-body-s li-home__hint">Demo · Dein Wissensstand bleibt unverändert.</p>
        {answered && <LiButton variant="ghost" icon={RotateCcw} onClick={() => setChoice(null)}>Nochmal</LiButton>}
      </div>
    </div>
  );
}
