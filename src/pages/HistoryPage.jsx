import React, { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CalendarDays, X } from "lucide-react";
import { Empty, PageTitle } from "../components";
import ActivityCalendar from "../components/history/ActivityCalendar";
import WorkoutSessionCard from "../components/history/WorkoutSessionCard";
import { useWorkout } from "../context/WorkoutContext";
import { activityByDay, dayKey } from "../utils/workoutStats";
import "../history.css";

const monthStart = (value) => {
  const d = new Date(value);
  return new Date(d.getFullYear(), d.getMonth(), 1);
};
const sameMonth = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
const longDay = (key) => new Date(`${key}T12:00:00`).toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

/**
 * Zeigt den Trainingsverlauf mit Monatskalender. Tagesfilter und direkt
 * ausgewähltes Training stammen aus der URL.
 * @return {!React.ReactElement}
 */
export default function HistoryPage() {
  const { history } = useWorkout();
  const [searchParams, setSearchParams] = useSearchParams();
  const sorted = useMemo(
    () => [...history].sort((a, b) => new Date(b.completed_at) - new Date(a.completed_at) || b.id - a.id),
    [history],
  );
  const activity = useMemo(() => activityByDay(history), [history]);

  // Filter und Deep-Link stehen in der URL (?day=… bzw. ?workout=… von Startseite
  // und Statistik). So funktionieren Zurück-Button und geteilte Links ohne Extra-State.
  const linkedId = Number(searchParams.get("workout"));
  const linked = sorted.find((workout) => workout.id === linkedId);
  const selectedDay = searchParams.get("day") || (linked ? dayKey(linked.completed_at) : null);
  const [month, setMonth] = useState(() => monthStart(linked?.completed_at || new Date()));

  // Ein Deep-Link kann eintreffen, nachdem die Seite schon offen ist (oder bevor
  // die Daten geladen sind): Monat nachziehen und die Karte in den Blick scrollen.
  const linkedAt = linked?.completed_at;
  useEffect(() => {
    if (!linkedAt) return undefined;
    const target = monthStart(linkedAt);
    setMonth((current) => (sameMonth(current, target) ? current : target));
    const frame = requestAnimationFrame(() => {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      document.getElementById(`workout-${linkedId}`)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
    });
    return () => cancelAnimationFrame(frame);
  }, [linkedId, linkedAt]);

  const selectDay = (key) => {
    setSearchParams(key ? { day: key } : {});
    if (key) setMonth(monthStart(`${key}T12:00:00`));
  };
  const visible = selectedDay ? sorted.filter((workout) => dayKey(workout.completed_at) === selectedDay) : sorted;

  // In der Gesamtansicht gruppieren Monatsüberschriften die Liste.
  const groups = [];
  for (const workout of visible) {
    const label = new Date(workout.completed_at).toLocaleDateString("de-DE", { month: "long", year: "numeric" });
    if (groups.at(-1)?.label !== label) groups.push({ label, workouts: [] });
    groups.at(-1).workouts.push(workout);
  }

  return (
    <div className="history-page">
      <PageTitle
        title="Verlauf"
        subtitle="Alle gespeicherten Trainings mit Sätzen und Rekorden. Ein Tag im Kalender filtert die Liste."
      />
      <div className="history-grid">
        <aside className="history-aside">
          <ActivityCalendar
            month={month}
            onMonthChange={setMonth}
            activity={activity}
            selectedDay={selectedDay}
            onSelectDay={selectDay}
            onShowAll={() => selectDay(null)}
            onToday={() => setMonth(monthStart(new Date()))}
          />
        </aside>

        <section className="history-list" aria-labelledby="history-list-title">
          <header className="history-list-head">
            <div>
              <h2 id="history-list-title">{selectedDay ? longDay(selectedDay) : "Alle Trainings"}</h2>
              <span>{visible.length} {visible.length === 1 ? "Training" : "Trainings"}</span>
            </div>
            {selectedDay && (
              <button type="button" className="filter-chip" onClick={() => selectDay(null)}>
                Alle anzeigen <X size={14} aria-hidden="true" />
              </button>
            )}
          </header>

          {visible.length === 0 ? (
            <Empty
              icon={CalendarDays}
              title={selectedDay ? "Kein Training an diesem Tag" : "Noch keine Trainings"}
              text={selectedDay ? "Wähle einen markierten Tag oder zeig alle Trainings an." : "Nach dem ersten abgeschlossenen Training erscheint es hier mit allen Sätzen."}
            >
              {selectedDay
                ? <button type="button" className="button secondary" onClick={() => selectDay(null)}>Alle anzeigen</button>
                : <Link className="button" to="/">Zum nächsten Training</Link>}
            </Empty>
          ) : (
            groups.map((group) => (
              <div key={group.label} className="history-month-group">
                {!selectedDay && <h3 className="history-month-label">{group.label}</h3>}
                {group.workouts.map((workout) => (
                  <WorkoutSessionCard key={workout.id} workout={workout} highlighted={workout.id === linkedId} />
                ))}
              </div>
            ))
          )}
        </section>
      </div>
    </div>
  );
}
