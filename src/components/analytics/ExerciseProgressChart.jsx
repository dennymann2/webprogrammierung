import React, { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Trophy } from "lucide-react";
import { date, number } from "../../lib";
import { niceTicks } from "../../utils/workoutStats";

export const CHART_METRICS = Object.freeze({
  estimated1RM: { label: "Geschätztes 1RM", tab: "1RM", description: "Bestes Epley-1RM je Training" },
  workingWeight: { label: "Arbeitsgewicht", tab: "Arbeitsgewicht", description: "Schwerster Arbeitssatz je Training" },
  volume: { label: "Volumen pro Session", tab: "Volumen", description: "Gewicht × Wiederholungen aller Arbeitssätze" },
});

const MARGIN = { top: 18, right: 18, bottom: 30, left: 52 };
const kg = (value) => `${number(value)} kg`;

/**
 * Zeichnet Messpunkte im tatsächlichen zeitlichen Abstand. Die gemessene
 * Containerbreite bestimmt die SVG-Koordinaten, damit Schrift und Linien beim
 * Größenwechsel gleich groß bleiben.
 * @param {{sessions: !Array<!Object>, exerciseName: string}} props
 *     Chronologisch sortierte Messpunkte und Übungsname für die Beschriftung.
 * @return {!React.ReactElement}
 */
export default function ExerciseProgressChart({ sessions, exerciseName }) {
  const [metric, setMetric] = useState("estimated1RM");
  const [active, setActive] = useState(null);
  const [width, setWidth] = useState(0);
  const frameRef = useRef(null);
  const gradientId = `progress-fill-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const config = CHART_METRICS[metric];

  useLayoutEffect(() => {
    const frame = frameRef.current;
    if (!frame) return undefined;
    const measure = () => setWidth(Math.round(frame.getBoundingClientRect().width));
    measure();
    // Cleanup trennt den Observer beim Unmount, sonst hielte er die Komponente im Speicher.
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  const height = width && width < 520 ? 230 : 290;
  const geometry = useMemo(() => {
    if (!width || !sessions.length) return null;
    const plotW = Math.max(1, width - MARGIN.left - MARGIN.right);
    const plotH = height - MARGIN.top - MARGIN.bottom;
    const values = sessions.map((session) => session[metric]);
    const ticks = niceTicks(Math.min(...values), Math.max(...values), 4);
    const [yMin, yMax] = [ticks[0], ticks.at(-1)];
    const times = sessions.map((session) => Date.parse(session.date));
    const [t0, t1] = [times[0], times.at(-1)];
    const x = (time) => MARGIN.left + (t1 === t0 ? plotW / 2 : ((time - t0) / (t1 - t0)) * plotW);
    const y = (value) => MARGIN.top + plotH - ((value - yMin) / (yMax - yMin || 1)) * plotH;
    const points = sessions.map((session, index) => ({ x: x(times[index]), y: y(values[index]), value: values[index], session }));
    const line = points.map((point, index) => `${index ? "L" : "M"}${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(" ");
    const baseline = MARGIN.top + plotH;
    const area = points.length > 1 ? `${line} L${points.at(-1).x.toFixed(1)},${baseline} L${points[0].x.toFixed(1)},${baseline} Z` : "";
    // Datumslabels ohne Überlappung: Die Breite jedes Labels wird aus der
    // Zeichenzahl geschätzt (Monospace, 11 px ≈ 6,7 px je Zeichen). Das erste
    // Label ist linksbündig, das letzte rechtsbündig, alle anderen zentriert.
    // Das letzte Datum wird immer gezeigt und verdrängt notfalls Vorgänger.
    const anchorOf = (index) => (points.length < 2 ? "middle" : index === 0 ? "start" : index === points.length - 1 ? "end" : "middle");
    const extent = (point, index) => {
      const w = date(point.session.date).length * 6.7;
      const anchor = anchorOf(index);
      const left = anchor === "start" ? point.x : anchor === "end" ? point.x - w : point.x - w / 2;
      return { point, anchor, left, right: left + w };
    };
    const xLabels = [];
    points.forEach((point, index) => {
      const label = extent(point, index);
      if (index === points.length - 1) while (xLabels.length && xLabels.at(-1).right + 12 > label.left) xLabels.pop();
      if (!xLabels.length || xLabels.at(-1).right + 12 <= label.left) xLabels.push(label);
    });
    return { plotW, plotH, ticks, y, points, line, area, baseline, xLabels };
  }, [width, height, sessions, metric]);

  const latest = sessions.at(-1);
  const first = sessions[0];
  const delta = sessions.length > 1 ? latest[metric] - first[metric] : null;
  // Nach einem Übungswechsel kann der alte Index ins Leere zeigen – dann kein Tooltip.
  const activePoint = (active != null && geometry?.points[active]) || null;

  // Fadenkreuz: Der Zeiger muss keinen 8-px-Punkt treffen, sondern rastet auf
  // den Datenpunkt mit dem nächstgelegenen x-Wert ein.
  function trackPointer(event) {
    if (!geometry) return;
    const rect = event.currentTarget.ownerSVGElement.getBoundingClientRect();
    const pointerX = event.clientX - rect.left;
    let nearest = 0;
    geometry.points.forEach((point, index) => {
      if (Math.abs(point.x - pointerX) < Math.abs(geometry.points[nearest].x - pointerX)) nearest = index;
    });
    setActive(nearest);
  }
  function handleKey(event) {
    if (!geometry) return;
    const last = geometry.points.length - 1;
    const moves = { ArrowLeft: -1, ArrowRight: 1 };
    if (event.key in moves) setActive((current) => Math.min(last, Math.max(0, (current ?? last) + moves[event.key])));
    else if (event.key === "Home") setActive(0);
    else if (event.key === "End") setActive(last);
    else if (event.key === "Escape") setActive(null);
    else return;
    event.preventDefault();
  }

  const tooltipSide = activePoint && (activePoint.x < 110 ? "start" : activePoint.x > width - 110 ? "end" : "center");

  return (
    <section className="panel progress-chart" aria-labelledby={`${gradientId}-title`}>
      <header className="progress-chart-head">
        <div>
          <span className="eyebrow">VERLAUF · {exerciseName}</span>
          <h2 id={`${gradientId}-title`}>{config.label}</h2>
        </div>
        <div className="metric-switch" role="group" aria-label="Metrik wählen">
          {Object.entries(CHART_METRICS).map(([key, item]) => (
            <button key={key} type="button" className={metric === key ? "active" : ""} aria-pressed={metric === key} onClick={() => { setMetric(key); setActive(null); }}>
              {item.tab}
            </button>
          ))}
        </div>
      </header>

      <div className="progress-chart-readout">
        <strong>{number(latest[metric])}<small> kg</small></strong>
        <div>
          <span>Letztes Training · {date(latest.date, { year: "numeric" })}</span>
          {delta !== null && (
            <span className={delta > 0 ? "is-up" : delta < 0 ? "is-down" : ""}>
              {delta > 0 ? "+" : delta < 0 ? "−" : "±"}{number(Math.abs(delta), 1)} kg seit {date(first.date)}
            </span>
          )}
        </div>
      </div>

      <div
        ref={frameRef}
        className="progress-chart-frame"
        tabIndex={0}
        onKeyDown={handleKey}
        onFocus={() => setActive((current) => current ?? (geometry ? geometry.points.length - 1 : null))}
        onBlur={() => setActive(null)}
        aria-label={`${config.label} für ${exerciseName}, ${sessions.length} Trainings. Mit den Pfeiltasten durch die Datenpunkte wechseln.`}
        aria-describedby={`${gradientId}-live`}
      >
        {geometry && (
          <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" className="progress-fill-top" />
                <stop offset="100%" className="progress-fill-bottom" />
              </linearGradient>
            </defs>
            {geometry.ticks.map((tick) => (
              <g key={tick} className="progress-grid">
                <line x1={MARGIN.left} x2={width - MARGIN.right} y1={geometry.y(tick)} y2={geometry.y(tick)} />
                <text x={MARGIN.left - 10} y={geometry.y(tick)} dy="0.35em" textAnchor="end">{number(tick, 1)}</text>
              </g>
            ))}
            {geometry.xLabels.map(({ point, anchor }) => (
              <text key={point.session.workoutId} className="progress-x-label" x={point.x} y={height - 8} textAnchor={anchor}>
                {date(point.session.date)}
              </text>
            ))}
            {geometry.area && <path className="progress-area" d={geometry.area} fill={`url(#${gradientId})`} />}
            {geometry.points.length > 1 && <path className="progress-line" d={geometry.line} />}
            {activePoint && <line className="progress-crosshair" x1={activePoint.x} x2={activePoint.x} y1={MARGIN.top} y2={geometry.baseline} />}
            {geometry.points.map((point, index) => (
              <circle key={point.session.workoutId} className={`progress-dot ${index === active ? "is-active" : ""}`} cx={point.x} cy={point.y} r={index === active ? 6 : 4} />
            ))}
            {/* Unsichtbare Fläche über dem Plotbereich: großes Trefferziel für Maus und Touch. */}
            <rect
              className="progress-hit"
              x={MARGIN.left - 12}
              y={MARGIN.top}
              width={geometry.plotW + 24}
              height={geometry.plotH}
              onPointerMove={trackPointer}
              onPointerDown={trackPointer}
              onPointerLeave={() => setActive(null)}
            />
          </svg>
        )}
        {activePoint && (
          <div className={`progress-tooltip is-${tooltipSide}`} style={{ left: activePoint.x, top: activePoint.y }} role="presentation">
            <strong>{kg(activePoint.value)}</strong>
            <span>{config.label}</span>
            <small>{date(activePoint.session.date, { weekday: "short", year: "numeric" })} · {activePoint.session.routineName}</small>
            <small>Bester Satz {activePoint.session.bestSet.reps} × {kg(activePoint.session.bestSet.weight)}</small>
            {activePoint.session.hasPR && <span className="gold-badge"><Trophy size={11} /> PR</span>}
          </div>
        )}
      </div>
      <p className="sr-only" id={`${gradientId}-live`} aria-live="polite">
        {activePoint ? `${date(activePoint.session.date, { year: "numeric" })}: ${kg(activePoint.value)}` : ""}
      </p>
      {sessions.length === 1 && <p className="chart-note">Der Verlauf erscheint ab dem zweiten Training.</p>}
      <p className="chart-note">{config.description}. Aufwärmsätze und Fehlversuche sind ausgeschlossen.</p>

      {/* Tabellen ignorieren width: 1px – erst der Wrapper blendet sie ohne Seiten-Overflow aus. */}
      <div className="sr-only">
        <table>
          <caption>{config.label} für {exerciseName}</caption>
          <thead><tr><th scope="col">Datum</th><th scope="col">Routine</th><th scope="col">{config.label}</th></tr></thead>
          <tbody>
            {sessions.map((session) => (
              <tr key={session.workoutId}><td>{date(session.date, { year: "numeric" })}</td><td>{session.routineName}</td><td>{kg(session[metric])}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
