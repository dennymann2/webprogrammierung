import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowDownRight, ArrowRight, ArrowUpRight, BookOpen, Calculator,
  CalendarDays, Check, ChevronDown, ChevronRight, Dumbbell,
  Flame, Play, RotateCcw, Sparkles, Timer, TrendingUp, Trophy,
} from "lucide-react";
import { Modal } from "../components";
import SetCircle from "../components/SetCircle";
import { useWorkout } from "../context/WorkoutContext";
import { cycleSet } from "../context/workoutReducer";
import { sharesProgression } from "../../server/progression.js";
import { date, localDay, number, time } from "../lib";
import "../home.css";

const demoInitialSet = { targetReps: 5, completedReps: null, status: "pending" };
const weekDayNames = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const plateSizes = [25, 20, 15, 10, 5, 2.5, 1.25];

function latestIncrease(exercise, routine, routines, history, summary) {
  if (!routine) return null;
  // A shared linear lift (e.g. Squat in Workout A and B) was last trained in any linked routine.
  const linked = new Set([routine.id, ...routines
    .filter((other) => other.exercises.some((config) => sharesProgression(config, exercise)))
    .map((other) => other.id)]);
  const summaryWorkout = summary?.workout || summary;
  const change = linked.has(summaryWorkout?.routine_id)
    ? summary?.progressionChanges?.find((item) => item.exercise_id === exercise.exercise_id)
    : null;
  if (change?.action === "increase" && change.newWeight === exercise.current_weight)
    return { amount: change.newWeight - change.oldWeight, label: "Letzte automatische Steigerung" };
  const previous = history.find((workout) => linked.has(workout.routine_id) &&
    workout.sets?.some((set) => set.exercise_id === exercise.exercise_id && set.set_type !== "warmup"));
  const weights = [...new Set((previous?.sets || [])
    .filter((set) => set.exercise_id === exercise.exercise_id && set.set_type !== "warmup")
    .map((set) => set.weight))];
  return weights.length === 1 && exercise.current_weight > weights[0]
    ? { amount: exercise.current_weight - weights[0], label: "Mehr als beim letzten Training dieser Übung" }
    : null;
}

function weekNumber(dateValue) {
  const value = new Date(Date.UTC(dateValue.getFullYear(), dateValue.getMonth(), dateValue.getDate()));
  value.setUTCDate(value.getUTCDate() + 4 - (value.getUTCDay() || 7));
  return Math.ceil(((value - new Date(Date.UTC(value.getUTCFullYear(), 0, 1))) / 86400000 + 1) / 7);
}

export default function HomeDashboard() {
  const { programs = [], history = [], activeSession, lastWorkoutSummary, dispatch, loading } = useWorkout();
  const navigate = useNavigate();
  const [guideOpen, setGuideOpen] = useState(true);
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
  const nextWeek = new Date(weekStart);
  nextWeek.setDate(nextWeek.getDate() + 7);
  const thisWeek = sortedHistory.filter((workout) => new Date(workout.completed_at) >= weekStart && new Date(workout.completed_at) < nextWeek);
  const totalVolume = history.reduce((sum, workout) => sum + (Number(workout.total_volume) || 0), 0);
  const records = useMemo(() => {
    const latest = new Map();
    for (const workout of sortedHistory) {
      const prs = [...(workout.sets || [])].filter((set) => set.is_pr && set.set_type !== "warmup" && set.completed_reps > 0)
        .sort((a, b) => b.weight * (1 + b.completed_reps / 30) - a.weight * (1 + a.completed_reps / 30));
      for (const set of prs) if (!latest.has(set.exercise_id)) latest.set(set.exercise_id, { ...set, workout_log_id: workout.id, completed_at: workout.completed_at });
    }
    return [...latest.values()].slice(0, 3);
  }, [sortedHistory]);
  const days = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(weekStart);
    day.setDate(day.getDate() + index);
    const count = thisWeek.filter((workout) => localDay(workout.completed_at) === localDay(day)).length;
    return { day, count, isToday: localDay(day) === localDay(now) };
  });
  const workingSets = routine?.exercises.reduce((sum, exercise) => sum + exercise.target_sets, 0) || 0;
  const shortRoutineName = routine?.name.split(/\s[·–—]\s/)[0] || "Workout";
  const startWorkout = () => {
    if (!activeSession && routine) dispatch({ type: "START_WORKOUT", payload: { routineId: routine.id } });
    navigate("/workout");
  };

  return (
    <div className="home-dashboard">
      <header className="home-heading">
        <div>
          <p className="home-date">{now.toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" })}</p>
          <h1>Dein Training.</h1>
          <p>Plane dein Krafttraining, tracke jeden Satz und sieh deinen Fortschritt.</p>
        </div>
        <Link to="/history" className="home-header-link"><CalendarDays size={17} /> Trainingskalender <ArrowUpRight size={15} /></Link>
      </header>

      <div className="home-overview">
        <section className="home-card home-next" aria-labelledby="next-workout-heading" aria-busy={loading}>
          <div className="home-section-top"><span className="home-overline">Next up in deinem Programm</span><span className="home-program-status"><span />{activeProgram ? "Aktiv" : "Dein Start"}</span></div>
          {routine ? <>
            <p className="home-program-name">{activeProgram.name}</p>
            <div className="home-routine-heading">
              <h2 id="next-workout-heading">{routine.name}</h2>
              <span className="home-rotation" title="Position in der Programmrotation"><span className="home-number">{routineIndex + 1}</span> / <span className="home-number">{routines.length}</span></span>
            </div>
            <div className="home-routine-meta"><span><Dumbbell size={14} /><b className="home-number">{routine.exercises.length}</b> Übungen</span><span><Check size={14} /><b className="home-number">{workingSets}</b> Arbeitssätze</span></div>
            <div className="home-exercise-list">
              {routine.exercises.map((exercise, index) => {
                const increase = latestIncrease(exercise, routine, routines, sortedHistory, lastWorkoutSummary);
                return <div className="home-exercise" key={exercise.id}>
                  <span className="home-exercise-index home-number">{String(index + 1).padStart(2, "0")}</span>
                  <div className="home-exercise-info"><strong>{exercise.name}</strong><span><b className="home-number">{exercise.target_sets} × {exercise.target_reps_min === exercise.target_reps_max ? exercise.target_reps_min : `${exercise.target_reps_min}–${exercise.target_reps_max}`}</b> Wiederholungen</span></div>
                  <div className="home-exercise-weight"><strong className="home-number">{number(exercise.current_weight)} <small>kg</small></strong>{increase && <span className="home-increase home-number" title={increase.label}><ArrowUpRight size={12} />+{number(increase.amount)} kg</span>}</div>
                </div>;
              })}
            </div>
            <button className="home-start" onClick={startWorkout}><Play size={17} fill="currentColor" /><span>{activeSession ? "Aktives Workout fortsetzen" : `${shortRoutineName} jetzt starten`}</span><ArrowRight size={19} /></button>
            <p className="home-next-note">{activeSession ? `Du trainierst gerade: ${activeSession.routineName}` : "Zielgewichte aus deinem Plan · Fortschritt nach jedem Workout"}</p>
          </> : <div className="home-empty-next"><Dumbbell size={32} /><h2 id="next-workout-heading">{loading ? "Dein Trainingsplan lädt …" : "Dein erstes Workout wartet."}</h2><p>{loading ? "Programme und Zielgewichte werden geladen." : "Wähle ein Programm und aktiviere es. Deine nächste Einheit und Zielgewichte erscheinen dann hier."}</p>{!loading && <Link className="home-start" to="/routines">Programm auswählen <ArrowRight size={18} /></Link>}</div>}
        </section>

        <aside className="home-week-column">
          <section className="home-card home-week" aria-labelledby="week-heading">
            <div className="home-section-top"><h2 id="week-heading">Deine Woche</h2><span className="home-muted home-number">KW {weekNumber(now)}</span></div>
            <div className="home-week-total"><strong className="home-number">{thisWeek.length}</strong><span>{thisWeek.length === 1 ? "Workout" : "Workouts"}<small>abgeschlossen</small></span><span className="home-week-icon"><Dumbbell size={22} /></span></div>
            <div className="home-week-days">{days.map(({ day, count, isToday }, index) => <div className={`home-week-day${isToday ? " is-today" : ""}${count ? " is-trained" : ""}`} key={index} aria-label={`${day.toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" })}: ${count} ${count === 1 ? "Workout" : "Workouts"}${isToday ? ", heute" : ""}`}>
              <span>{weekDayNames[index]}</span><div className="home-number">{count ? <Check size={17} strokeWidth={2.5} /> : day.getDate()}</div><i aria-hidden="true" />
            </div>)}</div>
            <div className="home-week-footer"><span><i /> Heute</span><Link to="/history">Kalender öffnen <ChevronRight size={14} /></Link></div>
          </section>
          <section className="home-volume" aria-label="Bewegtes Gesamtvolumen"><span className="home-volume-icon"><TrendingUp size={22} /></span><div><span>Insgesamt bewegt</span><strong className="home-number">{number(totalVolume / 1000, 2)} <small>Tonnen</small></strong><p>aus <b className="home-number">{history.length}</b> {history.length === 1 ? "abgeschlossenen Workout" : "abgeschlossenen Workouts"}</p></div><Link to="/analytics" aria-label="Trainingsstatistik öffnen"><ArrowUpRight size={20} /></Link></section>
        </aside>
      </div>

      <section className="home-card home-guide" aria-labelledby="home-guide-heading">
        <button className="home-guide-toggle" onClick={() => setGuideOpen((value) => !value)} aria-expanded={guideOpen} aria-controls="home-guide-content">
          <span className="home-guide-title"><BookOpen size={20} /><span><span id="home-guide-heading">So funktioniert Liftin’</span><small>Drei Dinge, die dein Training einfacher machen.</small></span></span><span className="home-guide-toggle-end"><span>{guideOpen ? "Einklappen" : "Entdecken"}</span><ChevronDown size={19} className={guideOpen ? "is-open" : ""} /></span>
        </button>
        {guideOpen && <div id="home-guide-content" className="home-guide-content">
          <OneTapDemo />
          <ProgressionGuide exercise={routine?.exercises[0]} />
          <div className="home-guide-step"><div className="home-step-heading"><span className="home-step-number home-number">03</span><h3>Smarte Gym-Tools</h3></div><p>Weniger rechnen, mehr trainieren. Die passenden Helfer sind nur einen Tap entfernt.</p><div className="home-tool-links"><button onClick={() => setTool("plates")}><Calculator size={17} /><span>Scheibenrechner</span><ChevronRight size={16} /></button><button onClick={() => setTool("warmup")}><Flame size={17} /><span>Aufwärmrechner</span><ChevronRight size={16} /></button><Link to="/routines?tool=ai"><Sparkles size={17} /><span>KI-Trainingsplaner</span><ChevronRight size={16} /></Link></div></div>
        </div>}
      </section>

      <section className="home-records" aria-labelledby="home-records-heading">
        <div className="home-records-heading"><div><Trophy size={19} /><h2 id="home-records-heading">Deine letzten PRs</h2></div><Link to="/analytics">Alle Fortschritte <ArrowRight size={15} /></Link></div>
        {records.length ? <div className="home-records-list">{records.map((record) => <Link to={`/history?workout=${record.workout_log_id}`} className="home-record" key={record.exercise_id}><div className="home-record-info"><strong>{record.exercise_name}</strong><span>{date(record.completed_at)} · neuer 1RM-Bestwert</span></div><div className="home-record-value"><strong className="home-number">{number(record.weight)} <small>kg</small><span> × </span>{record.completed_reps}</strong><span className="home-record-badge"><Trophy size={11} /> PR</span></div></Link>)}</div> : <div className="home-no-records"><Trophy size={23} /><div><strong>Hier beginnt deine persönliche Bestleistung.</strong><p>Nach deinem ersten Workout siehst du hier deine neuen Rekorde.</p></div></div>}
      </section>

      {tool && <GymCalculator type={tool} initialWeight={routine?.exercises[0]?.current_weight ?? 60} initialBarWeight={routine?.exercises[0]?.bar_weight ?? 20} onClose={() => setTool(null)} />}
    </div>
  );
}

function OneTapDemo() {
  const [set, setSet] = useState(demoInitialSet);
  const [deadline, setDeadline] = useState(null);
  const [remaining, setRemaining] = useState(0);
  useEffect(() => {
    if (!deadline) return;
    const tick = () => {
      const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setRemaining(seconds);
      if (seconds === 0) setDeadline(null);
    };
    tick();
    const interval = window.setInterval(tick, 250);
    return () => window.clearInterval(interval);
  }, [deadline]);
  const handleClick = () => {
    const next = cycleSet(set);
    const seconds = next.status === "pending" ? 0 : next.status === "success" ? 90 : 180;
    setSet(next);
    setRemaining(seconds);
    setDeadline(seconds ? Date.now() + seconds * 1000 : null);
  };
  const reset = () => { setSet(demoInitialSet); setDeadline(null); setRemaining(0); };
  return <div className="home-guide-step home-tap-guide"><div className="home-step-heading"><span className="home-step-number home-number">01</span><h3>One-Tap Tracking</h3></div><p>Ein Tap: Satz geschafft und Pause startet. Jeder weitere Tap reduziert die Wiederholungen.</p><div className="home-demo"><SetCircle set={set} onClick={handleClick} label="Testsatz" /><div className="home-demo-copy"><strong>{set.status === "pending" ? "Probier’s aus" : set.status === "success" ? "Satz geschafft!" : <><b className="home-number">{set.completedReps}</b> von <b className="home-number">5</b> geschafft</>}</strong><span>{set.status === "pending" ? <>Ziel: <b className="home-number">5</b> Wiederholungen</> : <><Timer size={13} /> <b className="home-number">{time(remaining)}</b> {remaining ? "Pause" : "Pause vorbei"}</>}</span></div><button className="home-demo-reset" onClick={reset} aria-label="Testsatz zurücksetzen" title="Zurücksetzen"><RotateCcw size={16} /></button></div><p className="home-demo-hint">Demo · Dein Trainingslog bleibt unverändert.</p></div>;
}

function ProgressionGuide({ exercise }) {
  const config = exercise || { target_sets: 5, target_reps_min: 5, target_reps_max: 5, weight_increment: 2.5, deload_threshold: 2, deload_percent: 10, progression_type: "linear" };
  const manual = config.progression_type === "none";
  const target = config.progression_type === "double" ? config.target_reps_max : config.target_reps_min;
  return (
    <div className="home-guide-step">
      <div className="home-step-heading"><span className="home-step-number home-number">02</span><h3>Progression & Deload</h3></div>
      <p>{manual ? "Für diese Übung legst du das nächste Gewicht selbst fest. Automatik aktivierst du im Routine-Editor." : "Du machst die Sätze. Liftin’ passt nach dem Abschluss dein nächstes Zielgewicht an."}</p>
      <div className="home-progression-example">
        <span>{exercise ? exercise.name : "Beispiel: lineare Progression"}</span>
        {manual ? <div><span>Manuelle Progression</span><strong>Gewicht bleibt</strong></div> : <>
          <div><span><b className="home-number">{config.target_sets} × {target}</b> geschafft</span><ArrowRight size={13} /><strong className="home-number">+{number(config.weight_increment)} kg</strong></div>
          <div><span><b className="home-number">{config.deload_threshold}</b> Einheiten in Folge unter <b className="home-number">{config.target_reps_min}</b> Reps</span><ArrowDownRight size={14} /><strong className="home-number">−{number(config.deload_percent)} %</strong></div>
        </>}
      </div>
      {!manual && <p className="home-progression-note">
        Für eine Steigerung müssen alle Arbeitssätze erfasst sein und das Wiederholungsziel erreichen. {config.progression_type === "double" ? <>Im Bereich <span className="home-number">{config.target_reps_min}–{config.target_reps_max}</span> bleibt das Gewicht gleich, bis alle Sätze das obere Ende erreichen. </> : config.progression_type === "amrap" ? <>AMRAP-Bonus: letzter Satz als AMRAP mit mindestens <span className="home-number">3</span> Reps über dem Ziel → doppelte Steigerung. </> : null}
        Deload bei unterschrittenem Mindestziel, auf <span className="home-number">2,5 kg</span> gerundet.
      </p>}
      <Link to="/routines" className="home-inline-link">Regeln im Plan anpassen <ArrowUpRight size={13} /></Link>
    </div>
  );
}

function GymCalculator({ type, initialWeight, initialBarWeight, onClose }) {
  const [weight, setWeight] = useState(String(initialWeight));
  const [barWeight, setBarWeight] = useState(String(initialBarWeight));
  const barOptions = [...new Set([20, 15, 10, 0, Number(initialBarWeight)])].sort((a, b) => b - a);
  const target = Number(weight);
  const bar = Number(barWeight);
  const valid = weight !== "" && Number.isFinite(target) && target >= bar && target <= 500;
  let remaining = valid ? Math.round((target - bar) * 1000 / 2) : 0;
  const plates = plateSizes.flatMap((size) => {
    const count = Math.floor(remaining / (size * 1000));
    remaining -= count * size * 1000;
    return count ? [{ size, count }] : [];
  });
  const loadedWeight = bar + plates.reduce((sum, { size, count }) => sum + size * count * 2, 0);
  const warmups = valid ? [{ ratio: 0.4, reps: 8 }, { ratio: 0.6, reps: 5 }, { ratio: 0.8, reps: 3 }]
    .map((item) => ({ ...item, weight: Math.max(bar, Math.round(target * item.ratio / 2.5) * 2.5) }))
    .filter((item, index, array) => item.weight < target && array.findIndex((other) => other.weight === item.weight) === index) : [];
  return <Modal title={type === "plates" ? "Scheibenrechner" : "Aufwärmrechner"} onClose={onClose}><div className="home-calculator"><p>{type === "plates" ? "Dein Zielgewicht inklusive Stange. Wir rechnen die Scheiben pro Seite aus." : "Ein Vorschlag für deine Aufwärmsätze vor dem ersten Arbeitssatz."}</p><div className="home-calculator-fields"><label>Zielgewicht (kg)<input className="home-number" type="number" min={bar} max="500" step="0.25" value={weight} onChange={(event) => setWeight(event.target.value)} /></label><label>Stange<select value={barWeight} className="home-number" onChange={(event) => setBarWeight(event.target.value)}>{barOptions.map((value) => <option key={value} value={value}>{value ? `${number(value)} kg` : "Ohne Stange"}</option>)}</select></label></div>{!valid ? <p className="home-calculator-error" role="status">Gib ein Gewicht zwischen <span className="home-number">{bar}</span> und <span className="home-number">500 kg</span> ein.</p> : type === "plates" ? <div className="home-calculator-result" aria-live="polite"><div className="home-calculator-result-heading"><strong>Pro Seite</strong><span className="home-number">{number((loadedWeight - bar) / 2, 2)} kg</span></div>{plates.length ? <div className="home-plates">{plates.map(({ size, count }) => <div className="home-plate" key={size}><strong className="home-number">{number(size, 2)} <small>kg</small></strong><span className="home-number">{count}×</span></div>)}</div> : <p className="home-calculator-note">Nur die Stange, ohne zusätzliche Scheiben.</p>}<p className="home-calculator-equation home-number">{number(bar)} kg + 2 × {number((loadedWeight - bar) / 2, 2)} kg = <strong>{number(loadedWeight, 2)} kg</strong></p>{remaining > 0 && <p className="home-calculator-error">Mit Standardscheiben ab <span className="home-number">1,25 kg</span> bleiben <span className="home-number">{number(remaining * 2 / 1000, 2)} kg</span> zum Ziel übrig.</p>}<p className="home-calculator-note">Verwendet Scheiben von <span className="home-number">1,25 bis 25 kg</span>, ohne Mengenbegrenzung.</p></div> : <div className="home-calculator-result" aria-live="polite"><div className="home-calculator-result-heading"><strong>Deine Aufwärmsätze</strong><Flame size={17} /></div>{warmups.length ? warmups.map((set, index) => <div className="home-warmup-row" key={set.weight}><span>Satz <b className="home-number">{index + 1}</b></span><strong className="home-number">{number(set.weight)} kg</strong><span className="home-number">{set.reps} Reps</span></div>) : <p className="home-calculator-note">Dein Zielgewicht liegt bereits am Stangengewicht. Bereite die Bewegung ohne zusätzliches Gewicht vor.</p>}<div className="home-warmup-row home-working-row"><span>Arbeitssatz</span><strong className="home-number">{number(target)} kg</strong><Check size={16} /></div><p className="home-calculator-note">Vorschlag mit <span className="home-number">40 / 60 / 80 %</span> des Zielgewichts, auf <span className="home-number">2,5 kg</span> gerundet. Gleiche Gewichte werden zusammengefasst.</p></div>}</div></Modal>;
}
