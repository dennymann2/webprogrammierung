/**
 * @fileoverview Wertet den geladenen Trainingsverlauf für Kalender und
 * Statistik aus. Die Auswertungen benötigen keine weiteren API-Aufrufe.
 */

import { localDay } from "../lib.js";
import { estimateOneRepMax } from "./workoutMath.js";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Feste Reihenfolge der Muskelgruppen, identisch mit dem CHECK-Constraint in server/db.js. */
export const MUSCLE_GROUPS = Object.freeze(["Chest", "Back", "Legs", "Shoulders", "Arms", "Core"]);

/**
 * Schließt Aufwärmsätze und Versuche ohne Wiederholung von der
 * Leistungsstatistik aus.
 * @param {!Object} set Gespeicherter Satz.
 * @return {boolean} Ob der Satz zur Leistungsstatistik beiträgt.
 */
export const isWorkSet = (set) => set.set_type !== "warmup" && set.completed_reps > 0;

/**
 * Bestimmt den lokalen Kalendertag, damit ein Wechsel des UTC-Datums das
 * Training nicht in einen anderen Tag verschiebt.
 * @param {(string|number|!Date)} d Zeitpunkt des Trainingsabschlusses.
 * @return {string} Lokaler Tag im Format YYYY-MM-DD.
 */
export const dayKey = localDay;

/**
 * Sortiert Trainings nach Abschlusszeit und bei Gleichstand nach ID.
 * @param {!Array<!Object>=} workouts Abgeschlossene Trainings mit Sätzen.
 * @return {!Array<!Object>} Neue Liste mit dem ältesten Training zuerst.
 */
export const chronological = (workouts = []) =>
  [...workouts].sort((a, b) => new Date(a.completed_at) - new Date(b.completed_at) || a.id - b.id);

/**
 * Vergleicht Arbeitssätze nach geschätztem Maximalgewicht. Bei Gleichstand
 * entscheiden Gewicht und dann Wiederholungszahl. So bleiben auch Übungen ohne
 * Zusatzgewicht vergleichbar.
 * @param {!Array<!Object>=} sets Protokollierte Sätze einer Übung.
 * @return {?Object} Bester Satz oder null ohne auswertbaren Satz.
 */
export function bestSet(sets = []) {
  let best = null;
  for (const set of sets) {
    if (!isWorkSet(set)) continue;
    if (!best) { best = set; continue; }
    const diff = estimateOneRepMax(set.weight, set.completed_reps) - estimateOneRepMax(best.weight, best.completed_reps);
    if (diff > 0 || (diff === 0 && (set.weight > best.weight || (set.weight === best.weight && set.completed_reps > best.completed_reps))))
      best = set;
  }
  return best;
}

/**
 * Gruppiert die Sätze nach dem ersten Auftreten der Übung. Die Gesamtzahl
 * enthält auch protokollierte Fehlversuche. Die Rekordmarkierung stammt vom
 * Server.
 * @param {!Object} workout Abgeschlossenes Training mit Satzprotokoll.
 * @return {!Object} Übungsübersicht mit besten Sätzen, Satzzahlen und
 *     Rekorden.
 */
export function summarizeWorkout(workout) {
  const byExercise = new Map();
  for (const set of workout.sets || []) {
    if (!byExercise.has(set.exercise_id))
      byExercise.set(set.exercise_id, { exerciseId: set.exercise_id, name: set.exercise_name, sets: [] });
    byExercise.get(set.exercise_id).sets.push(set);
  }
  const exercises = [...byExercise.values()].map((exercise) => {
    const sets = [...exercise.sets].sort((a, b) => a.set_number - b.set_number);
    return {
      ...exercise,
      sets,
      best: bestSet(sets),
      workingSets: sets.filter((set) => set.set_type !== "warmup").length,
      hasPR: sets.some((set) => set.is_pr && set.set_type !== "warmup"),
    };
  });
  return {
    exercises,
    // Gezählt werden alle protokollierten Arbeitssätze, auch Fehlversuche – so wie im Training abgehakt.
    workingSets: exercises.reduce((sum, exercise) => sum + exercise.workingSets, 0),
    prCount: exercises.filter((exercise) => exercise.hasPR).length,
    volume: Number(workout.total_volume) || 0,
    durationSec: Number(workout.duration_sec) || 0,
  };
}

/**
 * Skaliert die Farbintensität jedes Tages relativ zum höchsten Tagesvolumen
 * der gesamten Historie. Damit sind verschiedene Monate vergleichbar.
 * @param {!Array<!Object>=} workouts Abgeschlossene Trainings mit Sätzen.
 * @return {!Map<string, !Object>} Anzahl, Volumen, Trainings-IDs und Farbstufe
 *     je lokalem Datum.
 */
export function activityByDay(workouts = []) {
  const days = new Map();
  for (const workout of workouts) {
    const key = dayKey(workout.completed_at);
    const day = days.get(key) || { count: 0, volume: 0, workoutIds: [] };
    day.count += 1;
    day.volume += Number(workout.total_volume) || 0;
    day.workoutIds.push(workout.id);
    days.set(key, day);
  }
  const max = Math.max(0, ...[...days.values()].map((day) => day.volume));
  for (const day of days.values())
    day.level = max > 0 ? Math.max(1, Math.ceil((day.volume / max) * 4)) : 1;
  return days;
}

/**
 * Erzeugt vollständige Kalenderwochen mit Montag als erstem Wochentag.
 * @param {!Date} month Beliebiges lokales Datum im gewünschten Monat.
 * @return {!Array<?Date>} Kalendertage mit null für Felder außerhalb des
 *     Monats.
 */
export function monthGrid(month) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const offset = (first.getDay() + 6) % 7; // getDay(): 0 = Sonntag → auf Montag = 0 umrechnen
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = Math.ceil((offset + daysInMonth) / 7) * 7;
  return Array.from({ length: cells }, (_, index) => {
    const day = index - offset + 1;
    return day >= 1 && day <= daysInMonth ? new Date(month.getFullYear(), month.getMonth(), day) : null;
  });
}

function weightedWorkSets(workout, exerciseId) {
  return (workout.sets || []).filter((set) =>
    set.exercise_id === exerciseId && isWorkSet(set) && set.weight > 0);
}

/**
 * Berechnet pro Training das beste geschätzte Maximalgewicht, das höchste
 * Arbeitsgewicht und das Gesamtvolumen der Übung. Einheiten ohne gewerteten
 * Satz mit Zusatzgewicht entfallen, damit Trainingspausen die Kurve nicht auf
 * null ziehen.
 * @param {!Array<!Object>} workouts Abgeschlossene Trainings mit Sätzen.
 * @param {number} exerciseId ID der Übung im Katalog.
 * @return {!Array<!Object>} Messpunkte in zeitlich aufsteigender Reihenfolge.
 */
export function exerciseSessions(workouts, exerciseId) {
  const sessions = [];
  for (const workout of chronological(workouts)) {
    const sets = weightedWorkSets(workout, exerciseId);
    if (!sets.length) continue;
    const best = bestSet(sets);
    sessions.push({
      workoutId: workout.id,
      date: workout.completed_at,
      routineName: workout.routine_name,
      estimated1RM: Math.max(...sets.map((set) => estimateOneRepMax(set.weight, set.completed_reps))),
      workingWeight: Math.max(...sets.map((set) => set.weight)),
      volume: sets.reduce((sum, set) => sum + set.weight * set.completed_reps, 0),
      bestSet: { weight: best.weight, reps: best.completed_reps },
      sets: sets.length,
      hasPR: sets.some((set) => set.is_pr),
    });
  }
  return sessions;
}

function exerciseRecords(workouts, exerciseId) {
  let oneRm = null, heaviest = null, bestVolume = null;
  for (const workout of chronological(workouts)) {
    const sets = weightedWorkSets(workout, exerciseId);
    for (const set of sets) {
      const entry = { weight: set.weight, reps: set.completed_reps, date: workout.completed_at, workoutId: workout.id };
      const estimate = estimateOneRepMax(set.weight, set.completed_reps);
      const volume = set.weight * set.completed_reps;
      // Strikt größer: Bei Gleichstand bleibt der zuerst erreichte Rekord stehen – wie bei der PR-Erkennung im Server.
      if (!oneRm || estimate > oneRm.value) oneRm = { ...entry, value: estimate };
      if (!heaviest || set.weight > heaviest.value) heaviest = { ...entry, value: set.weight };
      if (!bestVolume || volume > bestVolume.value) bestVolume = { ...entry, value: volume };
    }
  }
  return { estimated1RM: oneRm, maxWeight: heaviest, bestSetVolume: bestVolume };
}

/**
 * Ermittelt die Rekorde einer Übung und den Trend des Arbeitsgewichts. Als
 * Vergleich dient die letzte Einheit vor dem Zeitfenster, ersatzweise die
 * erste darin. Ohne zweiten Messpunkt bleibt der Trend null.
 * @param {!Array<!Object>} workouts Abgeschlossene Trainings mit Sätzen.
 * @param {number} exerciseId ID der Übung im Katalog.
 * @param {!Object=} options Stichtag now in Millisekunden seit 1970 und
 *     Fensterlänge windowDays in Tagen, standardmäßig 28.
 * @return {?Object} Verlauf, Rekorde und Trend oder null ohne Messpunkte.
 */
export function exerciseKpis(workouts, exerciseId, { now = Date.now(), windowDays = 28 } = {}) {
  const sessions = exerciseSessions(workouts, exerciseId);
  if (!sessions.length) return null;
  const current = sessions.at(-1);
  const windowStart = now - windowDays * DAY_MS;
  const before = sessions.findLast((session) => Date.parse(session.date) < windowStart);
  const baseline = before || sessions.find((session) => Date.parse(session.date) >= windowStart);
  const trendPercent = baseline && baseline !== current && baseline.workingWeight > 0
    ? ((current.workingWeight - baseline.workingWeight) / baseline.workingWeight) * 100
    : null;
  return {
    sessions,
    ...exerciseRecords(workouts, exerciseId),
    progress: {
      workingWeight: current.workingWeight,
      date: current.date,
      baselineWeight: baseline && baseline !== current ? baseline.workingWeight : null,
      baselineDate: baseline && baseline !== current ? baseline.date : null,
      trendPercent,
    },
  };
}

/**
 * Ordnet Arbeitssätze anhand des Übungskatalogs den Muskelgruppen zu. Gruppen
 * ohne Sätze bleiben sichtbar. Bei Gleichstand gilt die Reihenfolge aus
 * MUSCLE_GROUPS.
 * @param {!Array<!Object>} workouts Abgeschlossene Trainings mit Sätzen.
 * @param {!Array<!Object>} exercises Katalog mit ID und Muskelgruppe.
 * @param {!Object=} options Stichtag now in Millisekunden seit 1970 und
 *     Zeitraum days in Tagen, standardmäßig 30.
 * @return {{rows: !Array<!Object>, total: number}} Nach Satzzahl absteigend
 *     sortierte Gruppen mit Anteilen und Gesamtzahl der Sätze.
 */
export function muscleGroupBreakdown(workouts, exercises, { now = Date.now(), days = 30 } = {}) {
  const groupOf = new Map(exercises.map((exercise) => [exercise.id, exercise.muscle_group]));
  const counts = new Map(MUSCLE_GROUPS.map((group) => [group, 0]));
  const since = now - days * DAY_MS;
  for (const workout of workouts) {
    const time = Date.parse(workout.completed_at);
    if (time < since || time > now) continue;
    for (const set of workout.sets || []) {
      const group = groupOf.get(set.exercise_id);
      if (isWorkSet(set) && counts.has(group)) counts.set(group, counts.get(group) + 1);
    }
  }
  const total = [...counts.values()].reduce((sum, value) => sum + value, 0);
  const rows = MUSCLE_GROUPS.map((group, order) => ({ group, sets: counts.get(group), order, share: total ? counts.get(group) / total : 0 }))
    .sort((a, b) => b.sets - a.sets || a.order - b.order);
  return { rows, total };
}

/**
 * Erweitert den Wertebereich auf gut lesbare Achsenschritte, die alle
 * Messpunkte einschließen.
 * @param {number} min Kleinster Messwert.
 * @param {number} max Größter Messwert.
 * @param {number=} count Angestrebte Anzahl der Intervalle.
 * @return {!Array<number>} Aufsteigende Werte für die Gitterlinien.
 */
export function niceTicks(min, max, count = 4) {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0, 1];
  if (min === max) {
    const pad = Math.abs(min) * 0.1 || 1;
    min -= pad;
    max += pad;
  }
  const raw = (max - min) / Math.max(1, count);
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * magnitude).find((candidate) => candidate >= raw);
  const start = Math.floor(min / step) * step;
  const end = Math.ceil(max / step) * step;
  const ticks = [];
  // Ganzzahlige Schleife statt `+= step`, damit sich keine Gleitkommafehler aufsummieren.
  for (let i = 0; start + i * step <= end + step / 1e6; i += 1) ticks.push(Math.round((start + i * step) * 1e6) / 1e6);
  return ticks;
}

/**
 * Formatiert die Trainingsdauer für die Verlaufsansicht.
 * @param {number} seconds Dauer in Sekunden.
 * @return {string} Minuten und gegebenenfalls Stunden.
 */
export function formatDuration(seconds) {
  const minutes = Math.max(0, Math.round((Number(seconds) || 0) / 60));
  if (minutes < 60) return `${minutes} Min.`;
  return `${Math.floor(minutes / 60)} Std. ${String(minutes % 60).padStart(2, "0")} Min.`;
}
