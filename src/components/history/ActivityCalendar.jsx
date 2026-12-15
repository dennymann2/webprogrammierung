import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { number } from "../../lib";
import { dayKey, monthGrid } from "../../utils/workoutStats";

const WEEKDAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

/**
 * Stellt das Trainingsvolumen je Kalendertag in vier Intensitätsstufen dar.
 * Die Auswahl eines Tages filtert den Verlauf auf der übergeordneten Seite.
 * @param {!Object} props Angezeigter Monat, Aktivität nach lokalem Datum,
 *     Tagesauswahl und Aktionen zur Navigation.
 * @return {!React.ReactElement}
 */
export default function ActivityCalendar({ month, onMonthChange, activity, selectedDay, onSelectDay, onShowAll, onToday }) {
  const today = dayKey(new Date());
  const cells = monthGrid(month);
  const firstDay = cells.findIndex(Boolean);
  const label = month.toLocaleDateString("de-DE", { month: "long", year: "numeric" });
  const monthDays = cells.filter(Boolean).map((day) => activity.get(dayKey(day))).filter(Boolean);
  const monthCount = monthDays.reduce((sum, day) => sum + day.count, 0);
  const monthVolume = monthDays.reduce((sum, day) => sum + day.volume, 0);
  const shift = (direction) => onMonthChange(new Date(month.getFullYear(), month.getMonth() + direction, 1));

  return (
    <section className="panel activity-calendar" aria-labelledby="activity-calendar-title">
      <header className="activity-calendar-head">
        <div>
          <span className="eyebrow">AKTIVITÄT</span>
          <h2 id="activity-calendar-title" aria-live="polite">{label}</h2>
        </div>
        <div>
          <button type="button" className="icon-button" onClick={() => shift(-1)} aria-label="Vorheriger Monat"><ChevronLeft size={19} /></button>
          <button type="button" className="icon-button" onClick={() => shift(1)} aria-label="Nächster Monat"><ChevronRight size={19} /></button>
        </div>
      </header>

      <div className="activity-month-stats">
        <span><strong>{monthCount}</strong> {monthCount === 1 ? "Training" : "Trainings"}</span>
        <span><strong>{number(monthVolume / 1000, 1)}</strong> t bewegt</span>
      </div>

      <div className="activity-weekdays" aria-hidden="true">{WEEKDAYS.map((day) => <span key={day}>{day}</span>)}</div>
      <div className="activity-grid">
        {cells.map((day, index) => {
          if (!day) {
            const blankDate = new Date(month.getFullYear(), month.getMonth(), index - firstDay + 1);
            return <span key={dayKey(blankDate)} className="activity-blank" />;
          }
          const key = dayKey(day);
          const entry = activity.get(key);
          const isSelected = selectedDay === key;
          const classes = ["activity-day"];
          if (entry) classes.push("is-trained", "level-" + entry.level);
          if (isSelected) classes.push("is-selected");
          if (key === today) classes.push("is-today");
          const noun = entry?.count === 1 ? "Training" : "Trainings";
          const description = entry
            ? `${entry.count} ${noun}, ${number(entry.volume, 0)} kg`
            : "kein Training";
          return (
            <button
              key={key}
              type="button"
              className={classes.join(" ")}
              onClick={() => onSelectDay(isSelected ? null : key)}
              aria-pressed={isSelected}
              aria-current={key === today ? "date" : undefined}
              aria-label={`${day.toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" })}: ${description}`}
            >
              <span>{day.getDate()}</span>
              {entry?.count > 1 && <i aria-hidden="true">{entry.count}</i>}
            </button>
          );
        })}
      </div>

      <footer className="activity-calendar-foot">
        <span className="activity-legend" aria-hidden="true">
          weniger {[1, 2, 3, 4].map((level) => <i key={level} className={`level-${level}`} />)} mehr Volumen
        </span>
        <span className="activity-actions">
          <button type="button" className="text-link" onClick={onToday}>Heute</button>
          <button type="button" className="text-link" onClick={onShowAll} disabled={!selectedDay}>Alle anzeigen</button>
        </span>
      </footer>
    </section>
  );
}
