import React, { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowUpRight, ChartNoAxesCombined, Dumbbell, Gauge, Layers, Minus, TrendingDown, TrendingUp, Trophy } from "lucide-react";
import { Empty, PageTitle } from "../components";
import ExerciseProgressChart from "../components/analytics/ExerciseProgressChart";
import MuscleVolumeBreakdown from "../components/analytics/MuscleVolumeBreakdown";
import { useWorkout } from "../context/WorkoutContext";
import { date, muscleNames, number } from "../lib";
import { exerciseKpis, exerciseSessions, muscleGroupBreakdown } from "../utils/workoutStats";
import "../analytics.css";

const TREND_WEEKS = 4;

/**
 * Vergleicht die Leistungen einer ausgewählten Übung und die Verteilung der
 * Arbeitssätze auf die Muskelgruppen.
 * @return {!React.ReactElement}
 */
export default function AnalyticsPage() {
  const { history, exercises, programs } = useWorkout();
  const [searchParams, setSearchParams] = useSearchParams();
  // Stichtag einmal pro Seitenaufruf festhalten, damit Rendern rein bleibt.
  const [now] = useState(() => Date.now());

  // Nur Übungen mit mindestens einem gewichteten Arbeitssatz sind auswertbar.
  const trained = useMemo(
    () => exercises.filter((exercise) => exerciseSessions(history, exercise.id).length > 0),
    [exercises, history],
  );
  // Die Auswahl steht in der URL (?exercise=…), damit Zurück-Navigation und Links sie behalten.
  // Fehlt sie oder ist sie ungültig, wird die erste trainierte Übung gezeigt.
  const requested = Number(searchParams.get("exercise"));
  const selected = trained.find((exercise) => exercise.id === requested) || trained[0];
  const kpis = useMemo(
    () => (selected ? exerciseKpis(history, selected.id, { now, windowDays: TREND_WEEKS * 7 }) : null),
    [history, selected, now],
  );
  const breakdown = useMemo(() => muscleGroupBreakdown(history, exercises, { now, days: 30 }), [history, exercises, now]);
  const plannedWeight = useMemo(() => {
    const active = programs.find((program) => program.is_active);
    const config = active?.routines.flatMap((routine) => routine.exercises).find((item) => item.exercise_id === selected?.id);
    return config ? config.current_weight : null;
  }, [programs, selected]);

  const choose = (id) => setSearchParams({ exercise: String(id) }, { replace: true });

  return (
    <div className="analytics-page">
      <PageTitle
        title="Statistik"
        subtitle="Geschätztes 1RM, Arbeitsgewicht und Volumen je Übung, berechnet aus allen gespeicherten Sätzen."
      />

      {!selected ? (
        <Empty icon={ChartNoAxesCombined} title="Noch keine Daten" text="Nach dem ersten Training mit Gewicht stehen hier 1RM, Bestwerte und Verlauf.">
          <Link className="button" to="/">Zu Heute</Link>
        </Empty>
      ) : (
        <>
          <fieldset className="exercise-pills">
            <legend className="sr-only">Übung auswählen</legend>
            {trained.map((exercise) => (
              <button key={exercise.id} type="button" className={exercise.id === selected.id ? "active" : ""} aria-pressed={exercise.id === selected.id} onClick={() => choose(exercise.id)}>
                {exercise.name}
              </button>
            ))}
          </fieldset>

          <div className="kpi-bento">
            <KpiCard
              hero
              icon={Gauge}
              label="Geschätztes 1RM"
              value={kpis.estimated1RM.value}
              detail={`aus ${kpis.estimated1RM.reps} × ${number(kpis.estimated1RM.weight)} kg · ${date(kpis.estimated1RM.date)}`}
              foot="Epley: Gewicht × (1 + Wdh. / 30)"
            />
            <KpiCard
              icon={Trophy}
              label="Schwerstes Gewicht"
              value={kpis.maxWeight.value}
              detail={`${kpis.maxWeight.reps} Wdh. · ${date(kpis.maxWeight.date)}`}
              foot="Höchstes Gewicht eines Arbeitssatzes"
            />
            <KpiCard
              icon={Layers}
              label="Bestes Satz-Volumen"
              value={kpis.bestSetVolume.value}
              detail={`${kpis.bestSetVolume.reps} × ${number(kpis.bestSetVolume.weight)} kg · ${date(kpis.bestSetVolume.date)}`}
              foot="Gewicht × Wiederholungen in einem Satz"
            />
            <ProgressCard progress={kpis.progress} plannedWeight={plannedWeight} />
          </div>

          <ExerciseProgressChart sessions={kpis.sessions} exerciseName={selected.name} />

          <div className="analytics-bottom">
            <MuscleVolumeBreakdown rows={breakdown.rows} total={breakdown.total} days={30} />
            <RecentSessions exercise={selected} sessions={kpis.sessions} />
          </div>
        </>
      )}
    </div>
  );
}

function KpiCard({ icon: Icon, label, value, detail, foot, hero = false }) {
  return (
    <article className={`kpi-card ${hero ? "is-hero" : ""}`}>
      <span className="kpi-label"><Icon size={15} aria-hidden="true" />{label}</span>
      <strong className="kpi-value">{number(value, 1)}<small> kg</small></strong>
      <span className="kpi-detail">{detail}</span>
      <span className="kpi-foot">{foot}</span>
    </article>
  );
}

function ProgressCard({ progress, plannedWeight }) {
  const { trendPercent } = progress;
  const sign = { 1: "+", 0: "±", "-1": "−" }[Math.sign(trendPercent)];
  const movement = trendPercent > 0 ? "up" : "down";
  const direction = trendPercent == null || Math.abs(trendPercent) < 0.05 ? "flat" : movement;
  const TrendIcon = { up: TrendingUp, down: TrendingDown, flat: Minus }[direction];
  return (
    <article className="kpi-card">
      <span className="kpi-label"><Dumbbell size={15} aria-hidden="true" />Progressions-Status</span>
      <strong className="kpi-value">{number(progress.workingWeight)}<small> kg</small></strong>
      <span className={`kpi-trend is-${direction}`}>
        <TrendIcon size={14} aria-hidden="true" />
        {trendPercent == null
          ? "Noch kein Vergleich möglich"
          : `${sign}${number(Math.abs(trendPercent), 1)} % in ${TREND_WEEKS} Wochen`}
      </span>
      <span className="kpi-foot">
        {progress.baselineWeight != null ? `vorher ${number(progress.baselineWeight)} kg am ${date(progress.baselineDate)}` : "Aktuelles Arbeitsgewicht"}
        {plannedWeight != null && plannedWeight !== progress.workingWeight && ` · nächstes Mal ${number(plannedWeight)} kg`}
      </span>
    </article>
  );
}

function RecentSessions({ exercise, sessions }) {
  const recent = sessions.slice(-6).reverse();
  return (
    <section className="panel recent-sessions" aria-labelledby="recent-sessions-title">
      <header className="analytics-panel-head">
        <div>
          <span className="eyebrow">{(muscleNames[exercise.muscle_group] || exercise.muscle_group).toUpperCase()} · {sessions.length} {sessions.length === 1 ? "TRAINING" : "TRAININGS"}</span>
          <h2 id="recent-sessions-title">Letzte Trainings</h2>
        </div>
      </header>
      <ul>
        {recent.map((session) => (
          <li key={session.workoutId}>
            <Link to={`/history?workout=${session.workoutId}`}>
              <span className="recent-date">{date(session.date)}</span>
              <span className="recent-set">{session.bestSet.reps} × {number(session.bestSet.weight)} kg</span>
              {session.hasPR ? <span className="gold-badge"><Trophy size={11} aria-hidden="true" /> PR</span> : <span />}
              <span className="recent-1rm">{number(session.estimated1RM)} kg <small>1RM</small></span>
              <span className="sr-only">Im Verlauf öffnen</span>
              <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
