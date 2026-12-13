import { useEffect, useState } from "react";
import { time } from "../lib";

/**
 * Aktualisiert nur die Zeitanzeige im Sekundentakt. Maßgeblich ist die
 * Startzeit, auch wenn der Browser das Intervall im Hintergrund drosselt.
 * @param {{startedAt: string}} props Trainingsbeginn als ISO-Zeitstempel.
 * @return {string} Verstrichene Minuten und Sekunden.
 */
export default function ElapsedTime({ startedAt }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);
  return time(Math.floor((now - new Date(startedAt).getTime()) / 1000));
}
