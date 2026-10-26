import React from "react";
import { Link } from "react-router-dom";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  ChevronRight,
  Clock3,
  Dumbbell,
  Flame,
  Play,
  TrendingUp,
  Trophy,
  Zap,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Button,
  Empty,
  ExerciseRow,
  PageTitle,
  PanelTitle,
  PrBadge,
} from "../components";
import { date, epley, localDay, number } from "../lib";

const tooltipStyle = {
  background: "#252722",
  border: "1px solid #41443b",
  borderRadius: 10,
  color: "#f1f2ec",
  fontSize: 12,
};
export default function Dashboard({ data, startWorkout, activeWorkout }) {
  const { programs, workouts } = data;
  const active = programs.find((p) => p.is_active) || programs[0];
  const routine =
    active?.routines?.[active.next_routine_index % active.routines.length];
  const sorted = [...workouts].sort(
    (a, b) => new Date(b.completed_at) - new Date(a.completed_at),
  );
  const now = new Date(),
    startWeek = new Date(now);
  startWeek.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  startWeek.setHours(0, 0, 0, 0);
  const thisWeek = sorted.filter((w) => new Date(w.completed_at) >= startWeek);
  const prevWeek = sorted.filter(
    (w) =>
      new Date(w.completed_at) < startWeek &&
      new Date(w.completed_at) >= new Date(startWeek.getTime() - 604800000),
  );
  const totalVolume = workouts.reduce((n, w) => n + w.total_volume, 0);
  const bestSets = new Map();
  for (const w of sorted)
    for (const s of w.sets || []) {
      if (s.set_type === "warmup" || s.completed_reps <= 0 || s.weight <= 0)
        continue;
      if (
        !bestSets.has(s.exercise_id) ||
        epley(s) > epley(bestSets.get(s.exercise_id))
      )
        bestSets.set(s.exercise_id, { ...s, date: w.completed_at });
    }
  const records = [...bestSets.values()]
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .slice(0, 3);
  const volumeData = sorted
    .slice(0, 8)
    .reverse()
    .map((w) => ({
      date: date(w.completed_at),
      volume: Math.round(w.total_volume),
    }));
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(startWeek);
    d.setDate(d.getDate() + i);
    return {
      date: d,
      trained: sorted.some((w) => localDay(w.completed_at) === localDay(d)),
      today: localDay(d) === localDay(now),
    };
  });
  return (
    <>
      <PageTitle
        eyebrow={now
          .toLocaleDateString("de-DE", {
            weekday: "long",
            day: "numeric",
            month: "long",
          })
          .toUpperCase()}
        title={
          <>
            Dein nächstes Level.
            <span className="orange"> Ein Satz entfernt.</span>
          </>
        }
        subtitle="Schön, dass du da bist. Mach heute einen Unterschied."
      >
        <div className="heading-label">
          <span className="status-dot" />
          {active?.name || "Bereit fürs Training"}
        </div>
      </PageTitle>
      <div className="stats-strip">
        <div className="stat-item">
          <span>
            <Dumbbell size={16} />
            Trainings diese Woche
          </span>
          <div>
            <strong>{thisWeek.length.toString().padStart(2, "0")}</strong>
            <small className="stat-note">
              {prevWeek.length
                ? `${thisWeek.length >= prevWeek.length ? "+" : ""}${thisWeek.length - prevWeek.length} zur Vorwoche`
                : "Jedes Training zählt"}
            </small>
          </div>
        </div>
        <div className="stat-item">
          <span>
            <TrendingUp size={16} />
            Gesamtvolumen
          </span>
          <div>
            <strong>{number(totalVolume / 1000)}</strong>
            <small>t bewegt</small>
          </div>
        </div>
        <div className="stat-item">
          <span>
            <Trophy size={16} />
            Persönliche Rekorde
          </span>
          <div>
            <strong>
              {new Set(
                workouts.flatMap((w) =>
                  (w.sets || [])
                    .filter((s) => s.is_pr)
                    .map((s) => s.exercise_id),
                ),
              ).size
                .toString()
                .padStart(2, "0")}
            </strong>
            <small>Übungen mit PR</small>
          </div>
        </div>
        <div className="stat-item">
          <span>
            <Clock3 size={16} />
            Zeit für dich
          </span>
          <div>
            <strong>
              {number(workouts.reduce((s, w) => s + w.duration_sec, 0) / 3600)}
            </strong>
            <small>Stunden trainiert</small>
          </div>
        </div>
      </div>
      <div className="dashboard-grid">
        <section className="next-workout panel">
          <div className="next-top">
            <span className="eyebrow orange">
              <span className="tiny-line" /> NEXT UP
            </span>
            <span className="subtle-tag">{active?.name}</span>
          </div>
          {routine ? (
            <>
              <div className="next-heading">
                <div>
                  <h2>{routine.name.replace(" - ", " · ")}</h2>
                  <p>
                    <span>
                      <Dumbbell size={14} />
                      {routine.exercises.length} Übungen
                    </span>
                    <span>
                      <Clock3 size={14} />
                      ca.{" "}
                      {Math.round(
                        routine.exercises.reduce(
                          (n, e) =>
                            n + e.target_sets * (e.rest_success_sec + 40),
                          0,
                        ) / 60,
                      )}{" "}
                      Min.
                    </span>
                    <span>
                      <Zap size={14} />
                      Automatische Progression
                    </span>
                  </p>
                </div>
                <div className="routine-letter">
                  {String.fromCharCode(
                    65 + (active.next_routine_index % active.routines.length),
                  )}
                  <span>WORKOUT</span>
                </div>
              </div>
              <div className="exercise-list">
                {routine.exercises.map((ex, i) => (
                  <ExerciseRow key={ex.id} exercise={ex} index={i} />
                ))}
              </div>
              <div className="next-bottom">
                <span>Ein bisschen stärker als letztes Mal.</span>
                <Button icon={Play} onClick={() => startWorkout(routine)}>
                  {activeWorkout ? "Training fortsetzen" : "Training starten"}
                  <ArrowRight size={18} />
                </Button>
              </div>
            </>
          ) : (
            <Empty
              title="Dein Plan wartet."
              text="Erstelle ein Programm und starte dein erstes Training."
            >
              <Link className="button" to="/programs">
                Programm erstellen
              </Link>
            </Empty>
          )}
        </section>
        <section className="week-panel panel">
          <PanelTitle title="Deine Woche" meta={`KW ${getWeek(now)}`} />
          <div className="week-headline">
            <span className="week-number">{thisWeek.length}</span>
            <div>
              <strong>Mal Zeit für dich.</strong>
              <p>
                Eine gute Woche beginnt
                <br />
                mit einem guten Training.
              </p>
            </div>
          </div>
          <div className="week-days">
            {days.map(({ date: d, trained, today }, i) => (
              <div
                className={`week-day ${today ? "today" : ""} ${trained ? "trained" : ""}`}
                key={i}
              >
                <span>{["M", "D", "M", "D", "F", "S", "S"][i]}</span>
                <div>{trained ? <Dumbbell size={17} /> : d.getDate()}</div>
                {today && <i />}
              </div>
            ))}
          </div>
          <div className="week-legend">
            <span>
              <i className="legend-trained" />
              Trainiert
            </span>
            <span>
              <i className="legend-today" />
              Heute
            </span>
          </div>
          <div className="week-callout">
            <Flame size={20} />
            <p>
              <strong>Beständigkeit schlägt Perfektion.</strong>
              <br />
              Jeder geloggte Satz bringt dich weiter.
            </p>
          </div>
          <Link to="/history" className="text-link">
            Trainingskalender öffnen <ArrowUpRight size={16} />
          </Link>
        </section>
        <section className="volume-panel panel">
          <PanelTitle title="Du bewegst etwas.">
            <Link className="text-link muted" to="/analytics">
              Statistiken <ArrowUpRight size={16} />
            </Link>
          </PanelTitle>
          <div className="chart-subtitle">
            Trainingsvolumen{" "}
            <span>Letzte {volumeData.length} Trainings · kg</span>
          </div>
          <div className="dashboard-chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={volumeData}
                margin={{ top: 20, right: 8, left: -15, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="volumeFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#ff7547" stopOpacity={0.24} />
                    <stop offset="100%" stopColor="#ff7547" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  stroke="#34362f"
                  vertical={false}
                  strokeDasharray="3 5"
                />
                <XAxis
                  dataKey="date"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "#979b8e", fontSize: 11 }}
                  minTickGap={25}
                  dy={10}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "#979b8e", fontSize: 11 }}
                  tickFormatter={(n) => `${number(n / 1000)}k`}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(v) => [`${number(v)} kg`, "Volumen"]}
                />
                <Area
                  isAnimationActive={false}
                  type="monotone"
                  dataKey="volume"
                  stroke="#ff865d"
                  strokeWidth={2.5}
                  fill="url(#volumeFill)"
                  activeDot={{ r: 5, stroke: "#201e18", strokeWidth: 3 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="records-panel panel">
          <PanelTitle title="Deine Bestleistungen">
            <Trophy size={19} className="orange" />
          </PanelTitle>
          <p className="muted small">Stärker, als du gestern warst.</p>
          <div className="records-list">
            {records.length ? (
              records.map((s, i) => (
                <div className="record-row" key={s.exercise_id}>
                  <span className="record-medal">
                    <Trophy size={17} />
                  </span>
                  <div className="grow">
                    <strong>{s.exercise_name}</strong>
                    <span className="small muted">
                      {date(s.date)} · {s.completed_reps} Wiederholungen
                    </span>
                  </div>
                  <strong>
                    {number(s.weight)}
                    <small> kg</small>
                  </strong>
                </div>
              ))
            ) : (
              <Empty
                title="Dein erster Rekord wartet."
                text="Starte ein Training und setze deine erste Bestmarke."
              />
            )}
          </div>
          <Link className="text-link" to="/analytics">
            Alle Fortschritte entdecken <ArrowUpRight size={16} />
          </Link>
        </section>
      </div>
      <section className="recent-section">
        <PanelTitle title="Zuletzt abgeliefert.">
          <Link className="text-link muted" to="/history">
            Alle Trainings <ArrowRight size={16} />
          </Link>
        </PanelTitle>
        <div className="recent-table">
          <div className="table-head">
            <span>TRAINING</span>
            <span>DATUM</span>
            <span>DAUER</span>
            <span>VOLUMEN</span>
            <span />
          </div>
          {sorted.slice(0, 3).map((w) => (
            <Link
              to={`/history?workout=${w.id}`}
              className="recent-row"
              key={w.id}
            >
              <div>
                <span className="recent-icon">
                  <Dumbbell size={19} />
                </span>
                <strong>{w.routine_name}</strong>
                {w.sets?.some((s) => s.is_pr) && (
                  <span className="desktop-pr">
                    <PrBadge>PR</PrBadge>
                  </span>
                )}
              </div>
              <span className="muted">{date(w.completed_at)}</span>
              <span className="muted">
                {Math.round(w.duration_sec / 60)} Min.
              </span>
              <span>
                {number(w.total_volume)} <small className="muted">kg</small>
              </span>
              <ChevronRight size={17} className="muted" />
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
function getWeek(d) {
  const value = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  value.setUTCDate(value.getUTCDate() + 4 - (value.getUTCDay() || 7));
  return Math.ceil(
    ((value - new Date(Date.UTC(value.getUTCFullYear(), 0, 1))) / 86400000 +
      1) /
      7,
  );
}
