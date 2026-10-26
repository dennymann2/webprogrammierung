import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  ChartNoAxesCombined,
  Dumbbell,
  Layers,
  TrendingUp,
  Trophy,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Empty, Field, PageTitle, PanelTitle } from "../components";
import { date, epley, number, workoutVolume } from "../lib";
import "../insights.css";

const workSets = (workout) =>
  workout.sets.filter(
    (set) => set.set_type !== "warmup" && set.completed_reps > 0,
  );
const axisStyle = { fill: "#a1a1aa", fontSize: 11 };

export default function Analytics({ data }) {
  const [period, setPeriod] = useState("4");
  // Data can arrive after mount (reload during an active workout), so the
  // default selection is derived on every render instead of frozen in state.
  const [chosenExerciseId, setExerciseId] = useState("");
  const exerciseId = data.exercises.some(
    (exercise) => String(exercise.id) === chosenExerciseId,
  )
    ? chosenExerciseId
    : String(
        data.exercises.find((exercise) =>
          data.workouts.some((workout) =>
            workSets(workout).some(
              (set) => set.exercise_id === exercise.id && set.weight > 0,
            ),
          ),
        )?.id ||
          data.exercises[0]?.id ||
          "",
      );
  const [volumeMode, setVolumeMode] = useState("total");
  const selectedExercise = data.exercises.find(
    (exercise) => exercise.id === Number(exerciseId),
  );
  const chronological = useMemo(
    () =>
      [...data.workouts].sort(
        (a, b) =>
          new Date(a.completed_at) - new Date(b.completed_at) || a.id - b.id,
      ),
    [data.workouts],
  );
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - Number(period) * 7);
  cutoff.setHours(0, 0, 0, 0);
  const filtered =
    period === "all"
      ? chronological
      : chronological.filter(
          (workout) => new Date(workout.completed_at) >= cutoff,
        );
  const strengthData = filtered
    .map((workout) => {
      const sets = workSets(workout).filter(
        (set) => set.exercise_id === Number(exerciseId) && set.weight > 0,
      );
      return sets.length
        ? {
            id: workout.id,
            date: date(workout.completed_at),
            fullDate: date(workout.completed_at, { year: "numeric" }),
            routine: workout.routine_name,
            estimated1RM: Math.round(Math.max(...sets.map(epley)) * 10) / 10,
          }
        : null;
    })
    .filter(Boolean);
  const volumeData = filtered
    .filter(
      (workout) =>
        volumeMode === "total" ||
        workout.sets.some(
          (set) =>
            set.exercise_id === Number(exerciseId) && set.set_type !== "warmup",
        ),
    )
    .map((workout) => ({
      id: workout.id,
      date: date(workout.completed_at),
      fullDate: date(workout.completed_at, { year: "numeric" }),
      routine: workout.routine_name,
      volume:
        volumeMode === "total"
          ? workout.total_volume
          : workoutVolume(
              workout.sets.filter(
                (set) => set.exercise_id === Number(exerciseId),
              ),
            ),
    }));
  const totalVolume = filtered.reduce(
    (sum, workout) => sum + workout.total_volume,
    0,
  );
  const recordSets = filtered.flatMap(workSets).filter((set) => set.is_pr);
  const bestEstimate = strengthData.length
    ? Math.max(...strengthData.map((point) => point.estimated1RM))
    : null;
  const change =
    strengthData.length > 1
      ? strengthData.at(-1).estimated1RM - strengthData[0].estimated1RM
      : null;

  const records = useMemo(() => {
    const best = new Map();
    for (const workout of chronological) {
      for (const set of workSets(workout)) {
        if (set.weight <= 0) continue;
        const estimate = epley(set);
        if (
          !best.has(set.exercise_id) ||
          estimate > best.get(set.exercise_id).estimate
        )
          best.set(set.exercise_id, {
            ...set,
            estimate,
            date: workout.completed_at,
            workoutId: workout.id,
          });
      }
    }
    return [...best.values()].sort((a, b) => b.estimate - a.estimate);
  }, [chronological]);

  return (
    <>
      <PageTitle
        eyebrow="DEIN FORTSCHRITT IN ZAHLEN"
        title={
          <>
            Du wirst stärker.
            <span className="orange"> Hier ist der Beweis.</span>
          </>
        }
        subtitle="Echte Trainingsdaten. Sichtbarer Fortschritt."
      >
        <div className="filter-tabs insights-period" aria-label="Zeitraum">
          {[
            ["4", "4 Wochen"],
            ["12", "12 Wochen"],
            ["all", "Gesamt"],
          ].map(([value, label]) => (
            <button
              key={value}
              className={period === value ? "active" : ""}
              aria-pressed={period === value}
              onClick={() => setPeriod(value)}
            >
              {label}
            </button>
          ))}
        </div>
      </PageTitle>
      <div className="stats-strip">
        <div className="stat-item">
          <span>
            <Dumbbell size={16} />
            Abgeschlossene Trainings
          </span>
          <div>
            <strong>{String(filtered.length).padStart(2, "0")}</strong>
            <small>im Zeitraum</small>
          </div>
        </div>
        <div className="stat-item">
          <span>
            <TrendingUp size={16} />
            Trainingsvolumen
          </span>
          <div>
            <strong>{number(totalVolume / 1000)}</strong>
            <small>Tonnen</small>
          </div>
        </div>
        <div className="stat-item">
          <span>
            <Layers size={16} />
            Arbeitssätze
          </span>
          <div>
            <strong>
              {filtered.reduce(
                (sum, workout) =>
                  sum +
                  workout.sets.filter((set) => set.set_type !== "warmup")
                    .length,
                0,
              )}
            </strong>
            <small>protokolliert</small>
          </div>
        </div>
        <div className="stat-item">
          <span>
            <Trophy size={16} />
            Neue Rekorde
          </span>
          <div>
            <strong>{String(recordSets.length).padStart(2, "0")}</strong>
            <small>PR-Sätze</small>
          </div>
        </div>
      </div>

      <div className="analytics-selection">
        <div>
          <span className="eyebrow">IM FOKUS</span>
          <h2>Deine Stärke im Verlauf.</h2>
        </div>
        <Field label="Übung auswählen">
          <select
            value={exerciseId}
            onChange={(event) => setExerciseId(event.target.value)}
          >
            {data.exercises.map((exercise) => (
              <option key={exercise.id} value={exercise.id}>
                {exercise.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="analytics-charts">
        <section className="panel analytics-chart-panel">
          <PanelTitle title="Geschätztes 1RM" meta={selectedExercise?.name} />
          <div className="analytics-chart-metric">
            <strong>
              {bestEstimate == null ? "–" : number(bestEstimate)}
              <span> kg</span>
            </strong>
            <div>
              <span>Beste Schätzung im Zeitraum</span>
              {change !== null && (
                <span className={change >= 0 ? "positive" : "muted"}>
                  {change > 0 ? "+" : ""}
                  {number(change)} kg zwischen erster und letzter Einheit
                </span>
              )}
            </div>
          </div>
          {strengthData.length ? (
            <div
              className="analytics-chart"
              role="img"
              aria-label={`Geschätztes 1RM für ${selectedExercise?.name} über ${strengthData.length} Trainings. Höchster Wert ${number(bestEstimate)} Kilogramm.`}
            >
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={strengthData}
                  margin={{ top: 15, right: 15, bottom: 5, left: -16 }}
                >
                  <CartesianGrid
                    stroke="var(--border)"
                    vertical={false}
                    strokeDasharray="3 5"
                  />
                  <XAxis
                    dataKey="date"
                    tick={axisStyle}
                    axisLine={false}
                    tickLine={false}
                    minTickGap={30}
                    dy={9}
                  />
                  <YAxis
                    tick={axisStyle}
                    axisLine={false}
                    tickLine={false}
                    domain={["auto", "auto"]}
                    tickFormatter={(value) => number(value, 0)}
                  />
                  <Tooltip
                    content={
                      <ChartTooltip
                        valueKey="estimated1RM"
                        label="Geschätztes 1RM"
                      />
                    }
                  />
                  <Line
                    dataKey="estimated1RM"
                    type="monotone"
                    stroke="var(--accent)"
                    strokeWidth={2.7}
                    dot={{
                      r: 3.5,
                      fill: "var(--accent)",
                      stroke: "var(--surface)",
                      strokeWidth: 2,
                    }}
                    activeDot={{ r: 6, stroke: "var(--surface)", strokeWidth: 3 }}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="analytics-chart-empty">
              <Empty
                icon={ChartNoAxesCombined}
                title="Hier beginnt deine Kurve."
                text={
                  selectedExercise?.equipment === "bodyweight"
                    ? "Ohne Zusatzgewicht ist kein gewichtsbasiertes 1RM sinnvoll. Im Trainingsverlauf findest du deine Wiederholungen."
                    : "Für diese Übung gibt es im gewählten Zeitraum noch keine Arbeitssätze mit Gewicht."
                }
              />
            </div>
          )}
          <p className="chart-footnote">
            Epley: Gewicht × (1 + Wiederholungen / 30). Je Einheit zählt der
            beste Arbeitssatz. Eine Schätzung, kein getestetes Maximalgewicht.
          </p>
        </section>
        <section className="panel analytics-chart-panel">
          <PanelTitle title="Trainingsvolumen">
            <div className="filter-tabs compact" aria-label="Volumenansicht">
              <button
                className={volumeMode === "total" ? "active" : ""}
                aria-pressed={volumeMode === "total"}
                onClick={() => setVolumeMode("total")}
              >
                Gesamt
              </button>
              <button
                className={volumeMode === "exercise" ? "active" : ""}
                aria-pressed={volumeMode === "exercise"}
                onClick={() => setVolumeMode("exercise")}
              >
                Diese Übung
              </button>
            </div>
          </PanelTitle>
          <div className="analytics-chart-metric">
            <strong>
              {number(
                volumeData.reduce((sum, item) => sum + item.volume, 0) / 1000,
              )}
              <span> t</span>
            </strong>
            <div>
              <span>
                {volumeMode === "total"
                  ? "Alle Übungen"
                  : selectedExercise?.name}
              </span>
              <span>{volumeData.length} Trainings im Zeitraum</span>
            </div>
          </div>
          {volumeData.length ? (
            <div
              className="analytics-chart"
              role="img"
              aria-label={`Trainingsvolumen aus ${volumeData.length} Einheiten in Kilogramm.`}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={volumeData}
                  margin={{ top: 15, right: 10, bottom: 5, left: -13 }}
                >
                  <CartesianGrid
                    stroke="var(--border)"
                    vertical={false}
                    strokeDasharray="3 5"
                  />
                  <XAxis
                    dataKey="date"
                    tick={axisStyle}
                    axisLine={false}
                    tickLine={false}
                    minTickGap={30}
                    dy={9}
                  />
                  <YAxis
                    tick={axisStyle}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(value) => `${number(value / 1000)}k`}
                  />
                  <Tooltip
                    cursor={{ fill: "#ffffff05" }}
                    content={<ChartTooltip valueKey="volume" label="Volumen" />}
                  />
                  <Bar
                    dataKey="volume"
                    fill="var(--accent)"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={32}
                    activeBar={{ fill: "var(--accent)" }}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="analytics-chart-empty">
              <Empty
                icon={TrendingUp}
                title="Platz für deinen Fortschritt."
                text="Sobald du ein passendes Training abschließt, erscheint hier dein bewegtes Gewicht."
              />
            </div>
          )}
          <p className="chart-footnote">
            Gewicht × absolvierte Wiederholungen aller Arbeitssätze.
            Aufwärmsätze sind ausgeschlossen.
          </p>
        </section>
      </div>

      <section className="panel analytics-records">
        <PanelTitle
          title="Deine persönlichen Bestleistungen"
          meta="Gesamte Trainingshistorie"
        >
          <Trophy size={19} className="orange" />
        </PanelTitle>
        {records.length ? (
          <div className="insights-table-scroll">
            <table className="records-table">
              <thead>
                <tr>
                  <th scope="col">Übung</th>
                  <th scope="col">Bester Satz</th>
                  <th scope="col">Geschätztes 1RM</th>
                  <th scope="col">Erreicht am</th>
                  <th scope="col">
                    <span className="sr-only">Details</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {records.map((record) => (
                  <tr
                    key={record.exercise_id}
                    className={
                      record.exercise_id === Number(exerciseId) ? "focused" : ""
                    }
                  >
                    <td>
                      <span className="record-inline-icon">
                        <Trophy size={15} />
                      </span>
                      <strong>{record.exercise_name}</strong>
                    </td>
                    <td>
                      {number(record.weight)} kg{" "}
                      <span className="muted">× {record.completed_reps}</span>
                    </td>
                    <td className="record-estimate">
                      {number(record.estimate)}{" "}
                      <span className="muted">kg</span>
                    </td>
                    <td className="muted">
                      {date(record.date, { year: "numeric" })}
                    </td>
                    <td>
                      <Link
                        to={`/history?workout=${record.workoutId}`}
                        className="icon-button"
                        aria-label={`${record.exercise_name}: Rekordtraining öffnen`}
                      >
                        <ArrowUpRight size={17} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            icon={Trophy}
            title="Deine erste Bestmarke wartet."
            text="Schließe ein Training mit Gewicht ab. Dein bester Arbeitssatz pro Übung erscheint dann hier."
          />
        )}
      </section>
    </>
  );
}

function ChartTooltip({ active, payload, valueKey, label }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="insights-tooltip">
      <span>{point.fullDate}</span>
      <strong>{number(point[valueKey])} kg</strong>
      <span>{label}</span>
      <small>{point.routine}</small>
    </div>
  );
}
