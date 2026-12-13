import React, { useMemo } from "react";
import { ChevronDown, Clock3, FileText, Layers, TrendingUp, Trophy } from "lucide-react";
import { number } from "../../lib";
import { formatDuration, summarizeWorkout } from "../../utils/workoutStats";

const SET_TYPES = { warmup: "Warm-up", working: "Arbeitssatz", amrap: "AMRAP", dropset: "Dropsatz" };

const formatSet = (set) => (set.weight > 0 ? `${set.completed_reps} × ${number(set.weight)} kg` : `${set.completed_reps} Wdh.`);

/**
 * Zeigt die besten Sätze eines Trainings und macht das vollständige
 * Satzprotokoll aufklappbar.
 * @param {{workout: !Object, highlighted: (boolean|undefined)}} props
 *     Abgeschlossenes Training und optionale Hervorhebung bei direktem Aufruf.
 * @return {!React.ReactElement}
 */
export default function WorkoutSessionCard({ workout, highlighted = false }) {
  const summary = useMemo(() => summarizeWorkout(workout), [workout]);
  const completed = new Date(workout.completed_at);
  return (
    <article id={`workout-${workout.id}`} className={`panel session-card ${highlighted ? "is-highlighted" : ""}`} aria-labelledby={`workout-${workout.id}-title`}>
      <header className="session-card-head">
        <div>
          <h3 id={`workout-${workout.id}-title`}>{workout.routine_name}</h3>
          <p>
            <time dateTime={workout.completed_at}>
              {completed.toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "short", year: "numeric" })}
              {" · "}
              {completed.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })} Uhr
            </time>
          </p>
        </div>
        {summary.prCount > 0 && (
          <span className="gold-badge is-large"><Trophy size={13} aria-hidden="true" />{summary.prCount === 1 ? "1 PR" : `${summary.prCount} PRs`}</span>
        )}
      </header>

      <dl className="session-metrics">
        <div><dt><Clock3 size={14} aria-hidden="true" />Dauer</dt><dd>{formatDuration(summary.durationSec)}</dd></div>
        <div><dt><TrendingUp size={14} aria-hidden="true" />Volumen</dt><dd>{number(summary.volume, 0)} <small>kg</small></dd></div>
        <div><dt><Layers size={14} aria-hidden="true" />Sätze</dt><dd>{summary.workingSets}</dd></div>
      </dl>

      <ul className="session-exercises">
        {summary.exercises.map((exercise) => (
          <li key={exercise.exerciseId}>
            <span className="session-exercise-name">{exercise.name}</span>
            <span className="session-best-set">{exercise.best ? formatSet(exercise.best) : "–"}</span>
            <span className="session-exercise-meta">
              {exercise.hasPR && <span className="gold-badge"><Trophy size={11} aria-hidden="true" />PR</span>}
              <span>{exercise.workingSets} {exercise.workingSets === 1 ? "Satz" : "Sätze"}</span>
            </span>
          </li>
        ))}
      </ul>

      {workout.notes && (
        <p className="session-notes"><FileText size={15} aria-hidden="true" /><span>{workout.notes}</span></p>
      )}

      {/* Natives <details>: aufklappbar per Tastatur und Screenreader, ohne eigenen State. */}
      <details className="session-sets">
        <summary>Alle Sätze anzeigen <ChevronDown size={15} aria-hidden="true" /></summary>
        {summary.exercises.map((exercise) => (
          <div key={exercise.exerciseId} className="session-set-group">
            <h4>{exercise.name}</h4>
            <table>
              <thead><tr><th scope="col">Satz</th><th scope="col">Gewicht</th><th scope="col">Wdh.</th><th scope="col">RPE</th><th scope="col"><span className="sr-only">Rekord</span></th></tr></thead>
              <tbody>
                {exercise.sets.map((set) => (
                  <tr key={set.id ?? `${set.exercise_id}-${set.set_number}`} className={set.set_type === "warmup" ? "is-warmup" : ""}>
                    <td>{set.set_number} <small>{SET_TYPES[set.set_type] || set.set_type}</small></td>
                    <td>{number(set.weight)} kg</td>
                    <td>{set.completed_reps} <small>/ {set.target_reps}</small></td>
                    <td>{set.rpe == null ? "–" : number(set.rpe)}</td>
                    <td>{set.is_pr && <span className="gold-badge"><Trophy size={11} aria-hidden="true" />PR</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </details>
    </article>
  );
}
