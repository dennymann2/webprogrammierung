import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Dumbbell, Timer } from "lucide-react";
import { useWorkout } from "../context/WorkoutContext";
import { time } from "../lib";

export default function FloatingWorkoutBar() {
  const { activeSession, restTimer } = useWorkout();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);
  if (!activeSession) return null;
  const seconds = Math.max(0, Math.floor((now - new Date(activeSession.startedAt).getTime()) / 1000));
  return (
    <aside className="floating-workout" aria-label="Laufendes Workout">
      <div className="live-symbol"><Dumbbell size={21} /></div>
      <div className="live-name"><span><i /> Workout läuft</span><strong>{activeSession.routineName}</strong></div>
      <div className="live-times"><span className="font-mono tabular-nums">{time(seconds)}<small> Trainingszeit</small></span>{restTimer.isRunning && <span className="live-rest"><Timer size={13} /><span className="font-mono tabular-nums">{time(restTimer.remainingSec)}</span><small> Pause</small></span>}</div>
      <Link to="/workout" className="button compact"><span>Zurück zum Workout</span><ArrowRight size={17} /></Link>
    </aside>
  );
}
