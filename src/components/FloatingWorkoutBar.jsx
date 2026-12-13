import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useWorkout } from "../context/WorkoutContext";
import { LiIcon } from "../design/primitives";
import { time } from "../lib";
import ElapsedTime from "./ElapsedTime";

/**
 * Bietet auf anderen Seiten einen direkten Rückweg zum laufenden Training.
 * @return {?React.ReactElement} Leiste mit Dauer und Pause oder null ohne
 *     Sitzung.
 */
export default function FloatingWorkoutBar() {
  const { activeSession, restTimer } = useWorkout();
  if (!activeSession) return null;
  return (
    <aside className="li-root li-livebar" aria-label="Laufendes Training">
      <div className="li-livebar__name">
        <span className="li-label">Training läuft</span>
        <span className="li-title-s">{activeSession.routineName}</span>
      </div>
      <div className="li-readout">
        <span className="li-label">Dauer</span>
        <span className="li-numeric-m"><ElapsedTime startedAt={activeSession.startedAt} /></span>
      </div>
      {restTimer.isRunning ? (
        <div className="li-readout li-livebar__rest">
          <span className="li-label">Pause</span>
          <span className="li-numeric-m">{time(restTimer.remainingSec)}</span>
        </div>
      ) : <span />}
      <Link to="/workout" className="li-button">Zum Training<LiIcon icon={ArrowRight} /></Link>
    </aside>
  );
}
