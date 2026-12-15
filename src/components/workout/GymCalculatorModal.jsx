import React, { useId, useMemo, useState } from "react";
import { ListPlus } from "lucide-react";
import { LiAlert, LiButton, LiChoice, LiDialog, LiTabs } from "../../design/primitives";
import { BAR_OPTIONS, PLATE_STYLES, calculatePlates, formatKg, generateWarmupSets } from "../../utils/workoutMath";
import "./workout-dialogs.css";

const QUICK_STEPS = [-5, -2.5, 2.5, 5];
const COLLAR = 10;
const SHAFT = 200;
const PLATE_GAP = 2;

/**
 * Spiegelt die Scheibenfolge einer Seite auf beide Enden der Hantel. Die
 * Scheibenfarben orientieren sich an den Wettkampffarben.
 * @param {{plates: !Array<number>, barWeight: number}} props Scheibengewichte
 *     von innen nach außen und Gewicht der Stange in kg.
 * @return {!React.ReactElement}
 */
export function BarbellGraphic({ plates, barWeight }) {
  const stack = plates.reduce((sum, plate) => sum + PLATE_STYLES[plate].width + PLATE_GAP, 0);
  const sleeve = Math.max(110, stack + 18);
  const width = sleeve * 2 + COLLAR * 2 + SHAFT;
  const height = 190;
  const mid = height / 2;
  const leftCollar = sleeve;
  const rightCollar = sleeve + COLLAR + SHAFT;
  const placed = (fromX, direction) => {
    let x = fromX;
    return plates.map((plate, index) => {
      const style = PLATE_STYLES[plate];
      const left = direction < 0 ? x - style.width : x;
      x += direction * (style.width + PLATE_GAP);
      return { plate, style, left, key: `${direction}-${index}` };
    });
  };
  const sides = [...placed(leftCollar - PLATE_GAP, -1), ...placed(rightCollar + COLLAR + PLATE_GAP, 1)];
  const perSide = plates.map((plate) => formatKg(plate) + " kg").join(", ");
  const description = plates.length
    ? `Langhantel ${formatKg(barWeight)} kg mit ${perSide} pro Seite`
    : `Leere Langhantel, ${formatKg(barWeight)} kg`;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="li-barbell" role="img" aria-label={description}>
      <rect className="li-barbell__sleeve" x="4" y={mid - 8} width={width - 8} height="16" />
      <rect className="li-barbell__shaft" x={leftCollar + COLLAR} y={mid - 5} width={SHAFT} height="10" />
      {[leftCollar, rightCollar].map((x) => <rect key={x} className="li-barbell__collar" x={x} y={mid - 20} width={COLLAR} height="40" />)}
      {sides.map(({ plate, style, left, key }) => {
        const centerX = left + style.width / 2;
        return (
          <g key={key}>
            <rect x={left} y={mid - style.height / 2} width={style.width} height={style.height} fill={style.color} />
            <text x={centerX} y={mid} fill={style.ink} fontSize={style.width >= 12 ? 10 : 8} fontWeight="700" textAnchor="middle" dominantBaseline="central" transform={`rotate(-90 ${centerX} ${mid})`}>
              {formatKg(plate)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function PlateSummary({ groups }) {
  if (!groups.length) return <p className="li-body-s">Keine Scheiben, nur die Stange.</p>;
  return (
    <ul className="li-rows" aria-label="Scheiben pro Seite">
      {groups.map(({ weight, count }) => (
        <li key={weight} className="li-row">
          <span className="li-calc__plate"><span className="li-calc__swatch" style={{ background: PLATE_STYLES[weight].color }} aria-hidden="true" />{formatKg(weight)} kg</span>
          <span className="li-numeric-s">× {count}</span>
        </li>
      ))}
    </ul>
  );
}

const shortPlates = (weight, bar) => {
  if (bar <= 0) return null;
  const { groups, valid } = calculatePlates(weight, bar);
  if (!valid) return null;
  return groups.length ? groups.map(({ weight: plate, count }) => `${count > 1 ? count + "×" : ""}${formatKg(plate)}`).join(" + ") : null;
};

/**
 * Berechnet die Scheibenbelegung oder eine Folge von Aufwärmsätzen. Im
 * laufenden Training können die Sätze direkt übernommen werden.
 * @param {!Object} props Startwerte in kg, Geräteart, gewählter Rechner,
 *     Satzgrenzen sowie Aktionen zum Übernehmen und Schließen.
 * @return {!React.ReactElement}
 */
export default function GymCalculatorModal({
  exerciseName,
  initialWeight = 60,
  initialBarWeight = 20,
  initialTab = "plates",
  barbell = true,
  existingWarmups = 0,
  maxWarmups = 4,
  onInjectWarmups,
  onClose,
}) {
  const weightId = useId();
  const [tab, setTab] = useState(barbell ? initialTab : "warmup");
  const [weight, setWeight] = useState(Number(initialWeight) || 0);
  // Ein eigenes Stangengewicht der Übung (z. B. 12,5-kg-Trapbar) kommt als weitere Option dazu,
  // statt still mit 20 kg zu rechnen.
  const exerciseBar = Number(initialBarWeight) > 0 ? Number(initialBarWeight) : 20;
  const barOptions = BAR_OPTIONS.some((option) => option.weight === exerciseBar)
    ? BAR_OPTIONS
    : [{ weight: exerciseBar, label: `${formatKg(exerciseBar)} kg Übung` }, ...BAR_OPTIONS];
  const [barWeight, setBarWeight] = useState(barbell ? exerciseBar : 0);
  const result = useMemo(() => calculatePlates(weight, barWeight), [weight, barWeight]);
  const warmups = useMemo(() => generateWarmupSets(weight, barWeight).slice(0, Math.max(0, maxWarmups)), [weight, barWeight, maxWarmups]);
  const nudge = (delta) => setWeight((value) => Math.min(500, Math.max(0, Math.round((Number(value) + delta) * 4) / 4)));

  return (
    <LiDialog title={exerciseName ? `Rechner · ${exerciseName}` : "Rechner"} onClose={onClose} wide>
      {barbell && <LiTabs label="Werkzeug" value={tab} onChange={setTab} tabs={[{ value: "plates", label: "Scheiben" }, { value: "warmup", label: "Aufwärmen" }]} />}

      <div className="li-calc__inputs">
        <div className="li-field">
          <label className="li-label" htmlFor={weightId}>{tab === "plates" ? "Zielgewicht" : "Arbeitsgewicht"} · kg</label>
          <div className="li-calc__weight">
            {QUICK_STEPS.slice(0, 2).map((step) => <QuickButton key={step} step={step} onClick={() => nudge(step)} />)}
            <input id={weightId} className="li-input li-numeric-s" type="number" inputMode="decimal" min="0" max="500" step="0.25"
              value={weight} onChange={(event) => setWeight(event.target.value === "" ? "" : Math.min(500, Math.max(0, Number(event.target.value))))} />
            {QUICK_STEPS.slice(2).map((step) => <QuickButton key={step} step={step} onClick={() => nudge(step)} />)}
          </div>
        </div>
        {barbell && (
          <LiChoice legend="Stange" value={barWeight} onChange={setBarWeight}
            options={barOptions.map((option) => ({ value: option.weight, label: `${formatKg(option.weight)} kg`, ariaLabel: option.label }))} />
        )}
      </div>

      {tab === "plates" && barbell && (
        <section role="tabpanel" aria-label="Scheiben" className="li-calc__panel">
          <BarbellGraphic plates={result.plates} barWeight={barWeight} />
          {!result.valid ? (
            <p className="li-field__error">Das Zielgewicht liegt unter dem Stangengewicht von {formatKg(barWeight)} kg.</p>
          ) : (
            <>
              <div className="li-calc__totals">
                <div className="li-readout"><span className="li-label">Pro Seite</span><span className="li-readout__value"><span className="li-numeric-m">{formatKg(result.perSide)}</span><span className="li-unit">kg</span></span></div>
                <div className="li-readout"><span className="li-label">Gesamt</span><span className="li-readout__value"><span className="li-numeric-m">{formatKg(result.loadedWeight)}</span><span className="li-unit">kg</span></span></div>
              </div>
              <PlateSummary groups={result.groups} />
              {result.remainderPerSide > 0.001 && (
                <LiAlert label="Hinweis">Mit 1,25 kg als kleinster Scheibe nicht exakt ladbar. Es fehlen {formatKg(result.remainderPerSide * 2)} kg, geladen sind {formatKg(result.loadedWeight)} kg.</LiAlert>
              )}
            </>
          )}
        </section>
      )}

      {tab === "warmup" && (
        <section role="tabpanel" aria-label="Aufwärmen" className="li-calc__panel">
          <p className="li-body-s">{barbell ? "Leere Stange × 10, dann " : ""}50 % × 5, 70 % × 3 und 85 % × 1 des Arbeitsgewichts, auf 2,5 kg gerundet.</p>
          {warmups.length ? (
            <ol className="li-rows">
              {warmups.map((set) => (
                <li key={set.label} className="li-row">
                  <span>
                    <span className="li-numeric-s">{formatKg(set.weight)} kg × {set.targetReps}</span>
                    <span className="li-body-s li-summary__reason">{set.label}{shortPlates(set.weight, barWeight) && ` · pro Seite ${shortPlates(set.weight, barWeight)}`}</span>
                  </span>
                  <span className="li-label">Aufw.</span>
                </li>
              ))}
              <li className="li-row">
                <span className="li-numeric-s">Danach Arbeitssätze mit {formatKg(weight)} kg</span>
              </li>
            </ol>
          ) : (
            <p className="li-body-s">Das Arbeitsgewicht ist zu leicht für Aufwärmsätze. Ein paar lockere Wdh. ohne Zusatzgewicht reichen.</p>
          )}
          {onInjectWarmups && (
            <div className="li-dialog__actions">
              {existingWarmups > 0 && <p className="li-body-s">Die Übung hat schon {existingWarmups} Aufwärmsätze. Neue Sätze kommen zusätzlich davor.</p>}
              <LiButton variant="primary" icon={ListPlus} disabled={!warmups.length} onClick={() => onInjectWarmups(warmups.map(({ weight: setWeight, targetReps }) => ({ weight: setWeight, targetReps })))}>
                Aufwärmsätze einfügen
              </LiButton>
            </div>
          )}
        </section>
      )}
    </LiDialog>
  );
}

function QuickButton({ step, onClick }) {
  return (
    <LiButton aria-label={`${step > 0 ? "Plus" : "Minus"} ${formatKg(Math.abs(step))} kg`} onClick={onClick}>
      {step > 0 ? "+" : "−"}{formatKg(Math.abs(step))}
    </LiButton>
  );
}
