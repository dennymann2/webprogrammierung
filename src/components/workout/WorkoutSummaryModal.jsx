import React from "react";
import { ArrowRight } from "lucide-react";
import { LiAlert, LiButton, LiDialog, LiReadout, LiTag } from "../../design/primitives";
import { number } from "../../lib";
import { formatKg } from "../../utils/workoutMath";
import "./workout-dialogs.css";

const kg = (value) => formatKg(value);
const trends = { increase: "up", deload: "down", maintain: "flat" };

/**
 * Formatiert die tatsächliche Gewichtsänderung und entfernt den abschließenden
 * Punkt der Begründung für die kompakte Anzeige.
 * @param {!Object} change Serverentscheidung mit altem und neuem Gewicht in
 *     kg.
 * @return {{delta: string, reason: string, trend: string}} Differenz mit
 *     Vorzeichen, Begründung und Richtung.
 */
export function progressionDetail(change) {
  const delta = Number(change.newWeight) - Number(change.oldWeight);
  const reason = String(change.reason ?? "").replace(/\.$/, "");
  const sign = { 1: "+", 0: "±", "-1": "−" }[Math.sign(delta)];
  return { delta: `${sign}${formatKg(Math.abs(delta))} kg`, reason, trend: trends[change.action] ?? "flat" };
}

/**
 * Zeigt nach dem Speichern Trainingsvolumen, persönliche Rekorde und die vom
 * Server berechneten Gewichtsänderungen.
 * @param {{summary: !Object, onClose: function()}} props Abschlussbericht und
 *     Aktion zum Schließen.
 * @return {!React.ReactElement}
 */
export default function WorkoutSummaryModal({ summary, onClose }) {
  const workout = summary.workout ?? summary;
  const working = (workout.sets ?? []).filter((set) => set.set_type !== "warmup");
  const achieved = working.filter((set) => set.completed_reps >= set.target_reps).length;
  const prs = summary.newPRs ?? [];
  const changes = summary.progressionChanges ?? [];
  const minutes = Math.max(0, Math.round((Number(workout.duration_sec) || 0) / 60));

  return (
    <LiDialog title={`Training gespeichert · ${workout.routine_name}`} onClose={onClose} wide>
      {summary.notice && <LiAlert label="Hinweis">{summary.notice}</LiAlert>}
      <div className="li-summary__metrics">
        <LiReadout label="Volumen" value={formatKg(workout.total_volume, 0)} unit="kg" size="xl" />
        <LiReadout label="Sätze geschafft" value={`${achieved}/${working.length}`} size="m" />
        <LiReadout label="Dauer" value={minutes} unit="min" size="m" />
      </div>


      {prs.length > 0 && (
        <section aria-labelledby="summary-prs" className="li-field">
          <h3 id="summary-prs" className="li-label">Neue Rekorde</h3>
          <ul className="li-rows">
            {prs.map((pr) => (
              <li key={pr.set_id ?? `${pr.exercise_id}-${pr.set_number}`} className="li-row">
                <span className="li-summary__name"><LiTag variant="record">PR</LiTag><span className="li-title-s">{pr.exerciseName ?? pr.exercise_name}</span></span>
                <span className="li-summary__value">
                  <span className="li-numeric-s">{kg(pr.weight)} kg × {pr.reps}</span>
                  <span className="li-body-s">e1RM {number(pr.estimated1RM)} kg</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {changes.length > 0 && (
        <section aria-labelledby="summary-progression" className="li-field">
          <h3 id="summary-progression" className="li-label">Nächstes Training</h3>
          <ul className="li-rows">
            {changes.map((change) => {
              const detail = progressionDetail(change);
              return (
                <li key={change.exercise_id} className="li-row">
                  <span>
                    <span className="li-title-s">{change.exerciseName}</span>
                    {detail.reason && <span className="li-body-s li-summary__reason">{detail.reason}</span>}
                  </span>
                  <span className="li-summary__value">
                    <span className="li-numeric-s">{kg(change.oldWeight)} → {kg(change.newWeight)} kg</span>
                    <span className="li-readout__delta" data-trend={detail.trend}>{detail.delta}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <div className="li-dialog__actions">
        <LiButton variant="primary" icon={ArrowRight} onClick={onClose}>Fertig</LiButton>
      </div>
    </LiDialog>
  );
}
