import React from "react";
import { muscleNames } from "../../lib";

/**
 * Skaliert die Balken relativ zur stärksten Muskelgruppe. Die danebenstehenden
 * Satzzahlen bleiben auch ohne Farbinformation lesbar.
 * @param {{rows: !Array<!Object>, total: number, days: (number|undefined)}}
 *     props Gruppen, Gesamtzahl der Sätze und optionaler Zeitraum in Tagen.
 * @return {!React.ReactElement}
 */
export default function MuscleVolumeBreakdown({ rows, total, days = 30 }) {
  const max = Math.max(1, ...rows.map((row) => row.sets));
  return (
    <section className="panel muscle-breakdown" aria-labelledby="muscle-breakdown-title">
      <header className="analytics-panel-head">
        <div>
          <span className="eyebrow">LETZTE {days} TAGE</span>
          <h2 id="muscle-breakdown-title">Volumen je Muskelgruppe</h2>
        </div>
        <span className="analytics-panel-meta"><strong>{total}</strong> Arbeitssätze</span>
      </header>
      {total === 0 ? (
        <p className="chart-note">In den letzten {days} Tagen wurden keine Arbeitssätze gespeichert.</p>
      ) : (
        <ul className="muscle-bars">
          {rows.map((row) => (
            <li key={row.group} className={row.sets === 0 ? "is-empty" : ""}>
              <span className="muscle-bar-label">{muscleNames[row.group] || row.group}</span>
              <span className="muscle-bar-track" aria-hidden="true">
                <span className="muscle-bar-fill" style={{ width: `${(row.sets / max) * 100}%` }} />
              </span>
              <span className="muscle-bar-value">
                <strong>{row.sets}</strong>
                <span className="sr-only"> Sätze, </span>
                <small>{Math.round(row.share * 100)} %</small>
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="chart-note">Gezählt werden abgeschlossene Arbeitssätze ohne Aufwärmen und Fehlversuche.</p>
    </section>
  );
}
