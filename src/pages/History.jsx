import React, { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Dumbbell,
  FileText,
  TrendingUp,
  Trophy,
  X,
} from "lucide-react";
import { Empty, PageTitle, PanelTitle, PrBadge } from "../components";
import { date, localDay, number } from "../lib";
import "../insights.css";

const monthStart = (value) => {
  const result = new Date(value);
  result.setDate(1);
  result.setHours(0, 0, 0, 0);
  return result;
};
const sameMonth = (value, month) => {
  const d = new Date(value);
  return (
    d.getFullYear() === month.getFullYear() && d.getMonth() === month.getMonth()
  );
};
const setNames = {
  warmup: "Warm-up",
  working: "Arbeitssatz",
  amrap: "AMRAP",
  dropset: "Dropsatz",
};

export default function History({ data }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedId = Number(searchParams.get("workout"));
  const sorted = useMemo(
    () =>
      [...data.workouts].sort(
        (a, b) =>
          new Date(b.completed_at) - new Date(a.completed_at) || b.id - a.id,
      ),
    [data.workouts],
  );
  const selected = sorted.find((workout) => workout.id === selectedId);
  const [month, setMonth] = useState(() =>
    monthStart(selected?.completed_at || new Date()),
  );
  const [selectedDay, setSelectedDay] = useState(null);

  // Browser back/forward and dashboard deep links keep the calendar in view.
  useEffect(() => {
    if (selected) {
      setMonth((current) =>
        sameMonth(selected.completed_at, current)
          ? current
          : monthStart(selected.completed_at),
      );
      setSelectedDay((current) =>
        current && current !== localDay(selected.completed_at) ? null : current,
      );
    }
  }, [selected?.id]);

  const monthWorkouts = sorted.filter((workout) =>
    sameMonth(workout.completed_at, month),
  );
  const visibleWorkouts = selectedDay
    ? monthWorkouts.filter(
        (workout) => localDay(workout.completed_at) === selectedDay,
      )
    : monthWorkouts;
  const dayCounts = new Map();
  for (const workout of monthWorkouts) {
    const key = localDay(workout.completed_at);
    dayCounts.set(key, (dayCounts.get(key) || 0) + 1);
  }
  const firstWeekday = (month.getDay() + 6) % 7;
  const daysInMonth = new Date(
    month.getFullYear(),
    month.getMonth() + 1,
    0,
  ).getDate();
  const cellCount = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;
  const monthLabel = month.toLocaleDateString("de-DE", {
    month: "long",
    year: "numeric",
  });
  const monthVolume = monthWorkouts.reduce(
    (sum, workout) => sum + workout.total_volume,
    0,
  );
  const monthPRs = monthWorkouts
    .flatMap((workout) => workout.sets)
    .filter((set) => set.is_pr && set.set_type !== "warmup").length;

  function changeMonth(direction) {
    setMonth(new Date(month.getFullYear(), month.getMonth() + direction, 1));
    setSelectedDay(null);
    setSearchParams({});
  }
  function chooseDay(day) {
    const key = localDay(day);
    const next = selectedDay === key ? null : key;
    setSelectedDay(next);
    const workout = next
      ? monthWorkouts.find((item) => localDay(item.completed_at) === next)
      : null;
    setSearchParams(workout ? { workout: String(workout.id) } : {});
  }

  return (
    <>
      <PageTitle
        eyebrow="DEIN TRAININGSTAGEBUCH"
        title={
          <>
            Jedes Training.<span className="orange"> Ein Schritt weiter.</span>
          </>
        }
        subtitle="Deine Einheiten, Sätze und Bestleistungen – alles an einem Ort."
      />
      <div className="stats-strip">
        <div className="stat-item">
          <span>
            <Dumbbell size={16} />
            Trainings im Monat
          </span>
          <div>
            <strong>{String(monthWorkouts.length).padStart(2, "0")}</strong>
            <small>
              {month.toLocaleDateString("de-DE", { month: "long" })}
            </small>
          </div>
        </div>
        <div className="stat-item">
          <span>
            <TrendingUp size={16} />
            Bewegtes Gewicht
          </span>
          <div>
            <strong>{number(monthVolume / 1000)}</strong>
            <small>t Gesamtvolumen</small>
          </div>
        </div>
        <div className="stat-item">
          <span>
            <Clock3 size={16} />
            Trainingszeit
          </span>
          <div>
            <strong>
              {number(
                monthWorkouts.reduce(
                  (sum, workout) => sum + workout.duration_sec,
                  0,
                ) / 3600,
              )}
            </strong>
            <small>Stunden</small>
          </div>
        </div>
        <div className="stat-item">
          <span>
            <Trophy size={16} />
            Neue Rekorde
          </span>
          <div>
            <strong>{String(monthPRs).padStart(2, "0")}</strong>
            <small>PR-Sätze</small>
          </div>
        </div>
      </div>

      <div className="history-layout">
        <aside className="history-sidebar">
          <section
            className="panel history-calendar"
            aria-label="Trainingskalender"
          >
            <div className="calendar-heading">
              <h2 aria-live="polite">{monthLabel}</h2>
              <div>
                <button
                  className="icon-button"
                  onClick={() => changeMonth(-1)}
                  aria-label="Vorheriger Monat"
                >
                  <ChevronLeft size={19} />
                </button>
                <button
                  className="icon-button"
                  onClick={() => changeMonth(1)}
                  aria-label="Nächster Monat"
                >
                  <ChevronRight size={19} />
                </button>
              </div>
            </div>
            <div className="calendar-weekdays" aria-hidden="true">
              {["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map((day) => (
                <span key={day}>{day}</span>
              ))}
            </div>
            <div className="calendar-grid">
              {Array.from({ length: cellCount }, (_, index) => {
                const dayNumber = index - firstWeekday + 1;
                if (dayNumber < 1 || dayNumber > daysInMonth)
                  return <span key={index} className="calendar-blank" />;
                const day = new Date(
                  month.getFullYear(),
                  month.getMonth(),
                  dayNumber,
                );
                const key = localDay(day),
                  count = dayCounts.get(key) || 0,
                  today = key === localDay(new Date());
                return (
                  <button
                    key={index}
                    className={`calendar-day ${count ? "trained" : ""} ${today ? "today" : ""} ${selectedDay === key ? "selected" : ""}`}
                    onClick={() => chooseDay(day)}
                    aria-pressed={selectedDay === key}
                    aria-current={today ? "date" : undefined}
                    aria-label={`${day.toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" })}, ${count} Trainings`}
                  >
                    <span>{dayNumber}</span>
                    {count > 0 && <i aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
            <div className="calendar-legend">
              <span>
                <i />
                Training abgeschlossen
              </span>
              <button
                className="text-link"
                onClick={() => {
                  setMonth(monthStart(new Date()));
                  setSelectedDay(null);
                  setSearchParams({});
                }}
              >
                Heute
              </button>
            </div>
          </section>
          <p className="history-sidebar-note">
            <CalendarDays size={17} />
            <span>
              Wähle einen Tag, um seine Trainings zu sehen. Deine Historie
              bleibt auch bei Programmwechseln erhalten.
            </span>
          </p>
        </aside>

        <div className="history-main">
          <section className="panel history-log">
            <PanelTitle
              title={
                selectedDay
                  ? date(`${selectedDay}T12:00:00`, { month: "long" })
                  : "Deine Einheiten"
              }
              meta={`${visibleWorkouts.length} Trainings`}
            >
              {selectedDay && (
                <button
                  className="text-link"
                  onClick={() => setSelectedDay(null)}
                >
                  Alle Tage <X size={14} />
                </button>
              )}
            </PanelTitle>
            {visibleWorkouts.length ? (
              <div className="history-log-list">
                {visibleWorkouts.map((workout) => (
                  <button
                    key={workout.id}
                    className={`history-log-row ${selectedId === workout.id ? "selected" : ""}`}
                    onClick={() =>
                      setSearchParams({ workout: String(workout.id) })
                    }
                    aria-pressed={selectedId === workout.id}
                  >
                    <span className="history-date-tile">
                      <strong>
                        {new Date(workout.completed_at).getDate()}
                      </strong>
                      <span>
                        {new Date(workout.completed_at)
                          .toLocaleDateString("de-DE", { month: "short" })
                          .replace(".", "")}
                      </span>
                    </span>
                    <span className="history-row-main">
                      <strong>{workout.routine_name}</strong>
                      <span>
                        {Math.round(workout.duration_sec / 60)} Min. <i>·</i>{" "}
                        {
                          new Set(workout.sets.map((set) => set.exercise_id))
                            .size
                        }{" "}
                        Übungen{" "}
                        {workout.sets.some((set) => set.is_pr) && (
                          <span className="history-pr-mark">
                            <Trophy size={12} /> PR
                          </span>
                        )}
                      </span>
                    </span>
                    <span className="history-row-volume">
                      {number(workout.total_volume / 1000)}
                      <small> t</small>
                    </span>
                    <ChevronRight size={16} className="muted" />
                  </button>
                ))}
              </div>
            ) : (
              <Empty
                icon={CalendarDays}
                title={
                  selectedDay
                    ? "Heute war Erholung angesagt."
                    : "Noch keine Einheiten in diesem Monat."
                }
                text={
                  selectedDay
                    ? "An diesem Tag ist kein Training gespeichert. Wähle einen anderen Tag oder starte deine nächste Einheit."
                    : "Blättere zu einem anderen Monat oder lege mit deinem nächsten Training los."
                }
              >
                <Link className="button secondary" to="/">
                  Zum nächsten Training
                </Link>
              </Empty>
            )}
          </section>
          {selected ? (
            <WorkoutDetail workout={selected} />
          ) : (
            visibleWorkouts.length > 0 && (
              <div className="history-select-hint">
                <FileText size={18} />
                <span>
                  Wähle ein Training für alle Sätze und Bestleistungen.
                </span>
              </div>
            )
          )}
        </div>
      </div>
    </>
  );
}

function WorkoutDetail({ workout }) {
  const grouped = new Map();
  for (const set of workout.sets) {
    if (!grouped.has(set.exercise_id))
      grouped.set(set.exercise_id, { name: set.exercise_name, sets: [] });
    grouped.get(set.exercise_id).sets.push(set);
  }
  return (
    <section
      className="panel workout-history-detail"
      aria-label="Trainingsdetails"
    >
      <div className="history-detail-heading">
        <div>
          <span className="eyebrow">TRAININGSDETAILS</span>
          <h2>{workout.routine_name}</h2>
          <p className="small muted">
            {date(workout.completed_at, {
              weekday: "long",
              month: "long",
              year: "numeric",
            })}{" "}
            <span>·</span> {Math.round(workout.duration_sec / 60)} Minuten{" "}
            <span>·</span> {number(workout.total_volume)} kg Volumen
          </p>
        </div>
        <Dumbbell size={24} className="orange" />
      </div>
      {[...grouped].map(([id, exercise]) => (
        <div className="history-exercise" key={id}>
          <div className="history-exercise-title">
            <h3>{exercise.name}</h3>
            <span>
              {exercise.sets.filter((set) => set.set_type !== "warmup").length}{" "}
              Arbeitssätze
            </span>
          </div>
          <div className="insights-table-scroll">
            <table className="history-sets">
              <thead>
                <tr>
                  <th scope="col">Satz</th>
                  <th scope="col">Gewicht</th>
                  <th scope="col">Wdh.</th>
                  <th scope="col">RPE</th>
                  <th scope="col">
                    <span className="sr-only">Rekord</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {[...exercise.sets]
                  .sort((a, b) => a.set_number - b.set_number)
                  .map((set) => (
                    <tr
                      key={set.id}
                      className={set.set_type === "warmup" ? "warmup" : ""}
                    >
                      <td>
                        <span>{set.set_number}</span>
                        <small>{setNames[set.set_type]}</small>
                      </td>
                      <td>
                        {number(set.weight)} <span className="muted">kg</span>
                      </td>
                      <td>
                        {set.completed_reps}{" "}
                        <span className="muted">/ {set.target_reps}</span>
                      </td>
                      <td>{set.rpe == null ? "–" : number(set.rpe)}</td>
                      <td>{set.is_pr && <PrBadge>PR</PrBadge>}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
      {workout.notes && (
        <div className="history-notes">
          <FileText size={17} />
          <div>
            <strong>Deine Notiz</strong>
            <p>{workout.notes}</p>
          </div>
        </div>
      )}
    </section>
  );
}
