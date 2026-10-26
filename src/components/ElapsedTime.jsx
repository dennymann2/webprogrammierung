import { useEffect, useState } from "react";
import { time } from "../lib";

/** Minutes:seconds since `startedAt`. Ticks on its own so parents don't re-render every second. */
export default function ElapsedTime({ startedAt }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);
  return time(Math.floor((now - new Date(startedAt).getTime()) / 1000));
}
