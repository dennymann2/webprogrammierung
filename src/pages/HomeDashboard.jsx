import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowDown, ArrowUpRight, Dumbbell, Layers, Calculator, Flame, Play, RotateCcw, Sparkles } from "lucide-react";
import GymCalculatorModal from "../components/workout/GymCalculatorModal";
import SetCell from "../components/workout/SetCell";
import { useWorkout } from "../context/WorkoutContext";
import { cycleSet } from "../context/workoutReducer";
import { sharesProgression } from "../../server/progression.js";
import { LiButton, LiIcon, LiPanel, LiTag } from "../design/primitives";
import { date, muscleNames, localDay, number, time } from "../lib";
import Model, { ExerciseView } from "../components/Model";
import "../home.css";

const GUIDE_STORAGE_KEY = "gainmaster.guide.open";
const weekDayNames = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const reps = (exercise) =>
  exercise.target_reps_min === exercise.target_reps_max ? exercise.target_reps_min : `${exercise.target_reps_min}–${exercise.target_reps_max}`;

/**
 * Ermittelt die letzte Steigerung auch bei gemeinsamem Arbeitsgewicht. Ohne
 * passenden Abschlussbericht dient das letzte eindeutige Satzgewicht als
 * Vergleich.
 * @param {!Object} exercise Aktuelle Übungsvorgabe.
 * @param {!Object} routine Nächste Routine.
 * @param {!Array<!Object>} routines Routinen desselben Programms.
 * @param {!Array<!Object>} history Trainings mit dem neuesten zuerst.
 * @param {?Object} summary Letzter Abschlussbericht, falls vorhanden.
 * @return {?number} Positive Differenz in kg oder null ohne eindeutige
 *     Steigerung.
 */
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
    return window.localStorage.getItem(GUIDE_STORAGE_KEY) === "1";
  } catch {
    return true;
  }
}

/**
 * Zeigt den nächsten Trainingstag, die Wochenbilanz und den Einstieg in die
 * interaktive Anleitung.
 * @return {!React.ReactElement}
 */
export default function HomeDashboard() {
  const { programs = [], history = [], activeSession, lastWorkoutSummary, dispatch, loading } = useWorkout();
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
  const thisWeek = sortedHistory.filter((workout) => new Date(workout.completed_at) >= weekStart && new Date(workout.completed_at) <= now);
  const weekVolume = thisWeek.reduce((sum, workout) => sum + (Number(workout.total_volume) || 0), 0);
  const days = weekDayNames.map((name, index) => {
    const day = new Date(weekStart);
    day.setDate(day.getDate() + index);
    const sessions = thisWeek.filter((workout) => localDay(workout.completed_at) === localDay(day));
    return { name, date: localDay(day), trained: sessions.length > 0, volume: sessions.reduce((sum, w) => sum + Number(w.total_volume), 0), isToday: localDay(day) === localDay(now) };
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
  const peak = Math.max(1, ...days.map(day => day.volume));
  const [title, subtitle] = (routine?.name || "").split(/ · (.*)/);
  const showGuide = (open) => {
    setGuideOpen(open);
    try { window.localStorage.setItem(GUIDE_STORAGE_KEY, open ? "1" : "0"); } catch { /* nur Komfort */ }
  };
  const startWorkout = () => {
    if (!activeSession && routine) dispatch({ type: "START_WORKOUT", payload: { routineId: routine.id } });
    void navigate("/workout");
  };

  const placeholder = loading ? "Wird geladen" : "Kein Programm aktiv";
  return (
    <div className="li-root li-home" data-density="dense">
      <section className="stage">
        <Model />
        <div className="stage-copy">
          <Link to="/routines" className="kicker">{activeProgram?.name || "Programme"}</Link>
          <h1>{routine ? title : placeholder}</h1>
          {subtitle && <p className="stage-subtitle">{subtitle}</p>}
          {routine && (
            <div className="prescription"><Dumbbell size={17} />{routine.exercises.length} Übungen <Layers size={17} />{workingSets} Arbeitssätze</div>
          )}
          {!routine && !loading && <p className="stage-intro">Wähle ein Programm für dein Krafttraining. Hier siehst du dann deine nächste Einheit mit Übungen, Sätzen und Gewichten.</p>}
          {routine && (
            <p className="stage-intro">
              Plane dein Krafttraining und tippe nach jedem Satz auf <strong>„Satz loggen“</strong>. Gainmaster berechnet daraus dein nächstes Arbeitsgewicht.
            </p>
          )}
          {(routine || !loading) && (
            <div className="stage-actions">
              {routine || activeSession ? (
                <LiButton variant="primary" size="large" icon={Play} onClick={startWorkout}>{activeSession ? "Training fortsetzen" : "Training starten"}</LiButton>
              ) : (
                <Link className="li-button li-button--primary" to="/routines">Programm wählen</Link>
              )}
              <a className="stage-guide" href="#home-guide-heading" onClick={() => showGuide(true)}>
                Anleitung <ArrowDown size={16} aria-hidden="true" />
              </a>
            </div>
          )}
          {activeSession && <small>Läuft gerade: {activeSession.routineName}</small>}
        </div>
      </section>

      <div className="li-home__grid">
        <section>
          <header className="section-heading"><h2>Übungen</h2><Link to="/routines?tab=exercises">Alle Übungen <ArrowUpRight size={16}/></Link></header>
          {routine?.exercises.map(exercise => {
            const increase = latestIncrease(exercise, routine, routines, sortedHistory, lastWorkoutSummary);
            return <div key={exercise.id} className="lift">
              <ExerciseView exercise={exercise} preview />
              <div><strong>{exercise.name}</strong><span>{muscleNames[exercise.muscle_group] || exercise.muscle_group}</span></div>
              <div>{exercise.target_sets} × {reps(exercise)} <span>Wdh.</span></div>
              <div><b>{number(exercise.current_weight)}</b> kg
                {increase > 0 && <span className="li-readout__delta" data-trend="up">+{number(increase)} kg</span>}
              </div>
            </div>;
          })}
          {!routine && <Link className="li-home__link" to="/routines">Programm wählen</Link>}
        </section>
        <section>
          <header className="section-heading"><h2>Diese Woche</h2><Link to="/history">KW {weekNumber(now)} <ArrowUpRight size={16}/></Link></header>
          <div className="week">
            <div className="week-numbers">
              <div><b>{thisWeek.length}</b> {thisWeek.length === 1 ? "Training" : "Trainings"}</div>
              <div><b>{number(weekVolume / 1000, 1)}</b> t Volumen</div>
            </div>
            <div className="week-chart">
              {days.map(day => <Link to={"/history?day=" + day.date} key={day.name} aria-label={day.name + ", " + number(day.volume) + " kg"} data-trained={day.trained || undefined} data-today={day.isToday || undefined} title={day.name + " · " + number(day.volume) + " kg"}>
                <i style={{height: day.trained ? Math.max(6, day.volume / peak * 90) : 3}} />
                {day.name}
              </Link>)}
            </div>
          </div>
        </section>
      </div>

      <section className="li-panel li-home__guide" aria-labelledby="home-guide-heading">
        <header className="li-panel__head">
          <h2 id="home-guide-heading" tabIndex={-1} className="li-title-m">So funktioniert Gainmaster</h2>
          <LiButton variant="ghost" aria-expanded={guideOpen} aria-controls="home-guide-content" onClick={() => showGuide(!guideOpen)}>{guideOpen ? "Einklappen" : "Aufklappen"}</LiButton>
        </header>
        {guideOpen && (
          <div id="home-guide-content" className="li-home__guide-grid">
            <OneTapDemo />
            <ProgressionGuide exercise={routine?.exercises[0]} />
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

/**
 * Demonstriert die Satzeingabe mit der Logik des Trainings. Satz und Pause
 * bleiben lokal und verändern die laufende Sitzung nicht.
 * @return {!React.ReactElement}
 */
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
    const seconds = { pending: 0, success: 90, fail: 180 }[next.status];
    setSet(next);
    setRemaining(seconds);
    setDeadline(seconds ? Date.now() + seconds * 1000 : null);
  };
  const reset = () => { setSet(demoInitialSet); setDeadline(null); setRemaining(0); };
  const status = {
    pending: "Ziel 5 Wdh. Tippe auf den Satz.",
    success: `Geschafft. Pause ${time(remaining)}.`,
    fail: `${set.completedReps} von 5 Wdh. Pause nach Fehlversuch ${time(remaining)}.`,
  }[set.status];
  return (
    <div className="li-home__step">
      <h3 className="li-label">Satz loggen</h3>
      <p className="li-body-s">Ein Tipp: Ziel geschafft, die Pause startet. Jeder weitere Tipp zieht eine Wdh. ab.</p>
      <div className="li-home__demo">
        <SetCell set={set} onTap={tap} label="Testsatz" />
        <p className="li-body-s" aria-live="polite">{status}</p>
        <LiButton variant="ghost" icon={RotateCcw} aria-label="Testsatz zurücksetzen" onClick={reset} />
      </div>
      <p className="li-body-s li-home__hint">Demo · Es wird nichts gespeichert.</p>
    </div>
  );
}

/**
 * Erklärt die nächste Gewichtsänderung anhand der aktuellen Trainingsvorgabe.
 * @param {!Object} props Beispielübung mit Progressionsregel.
 * @return {!React.ReactElement}
 */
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
