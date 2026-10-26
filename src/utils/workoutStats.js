/**
 * Reine Auswertungsfunktionen für Verlauf (/history) und Statistik (/analytics).
 *
 * Alles hier ist bewusst frei von React: Die Seiten rufen die Funktionen in
 * useMemo auf, und die Tests in tests/workout-stats.test.js prüfen dieselben
 * Funktionen ohne Browser. Eingabe sind immer die Workouts aus /api/bootstrap
 * (inklusive `sets`), es werden keine zusätzlichen Serverabfragen benötigt.
 */
import { localDay } from "../lib.js";
import { estimateOneRepMax } from "./workoutMath.js";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Feste Reihenfolge der Muskelgruppen, identisch mit dem CHECK-Constraint in server/db.js. */
export const MUSCLE_GROUPS = Object.freeze(["Chest", "Back", "Legs", "Shoulders", "Arms", "Core"]);

/**
 * Ein Arbeitssatz ist jeder Satz außer dem Aufwärmen, in dem tatsächlich
 * Wiederholungen geschafft wurden. Fehlversuche mit 0 Wiederholungen bewegen
 * kein Gewicht und würden 1RM, Volumen und Satzzählung verfälschen.
 */
export const isWorkSet = (set) => set.set_type !== "warmup" && set.completed_reps > 0;

/** Lokaler Kalendertag "YYYY-MM-DD" – nicht UTC, sonst rutschen späte Trainings auf den Folgetag. */
export const dayKey = localDay;

/** Chronologisch aufsteigend; bei identischem Zeitstempel entscheidet die ID. */
export const chronological = (workouts = []) =>
  [...workouts].sort((a, b) => new Date(a.completed_at) - new Date(b.completed_at) || a.id - b.id);

/**
 * Bester Satz einer Übung innerhalb einer Einheit.
 * Verglichen wird über das geschätzte 1RM, damit 8 × 60 kg und 5 × 65 kg
 * fair gegeneinander antreten. Bei Gleichstand gewinnt das höhere Gewicht,
 * danach die höhere Wiederholungszahl. Körpergewichtsübungen (0 kg) haben
 * alle ein 1RM von 0 – dort entscheidet allein die Wiederholungszahl.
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
 * Fasst ein Workout für die Session-Card zusammen: Übungen in der Reihenfolge
 * ihres ersten Satzes, jeweils mit bestem Satz, Anzahl Arbeitssätze und der
 * Information, ob in dieser Einheit ein PR gefallen ist. `is_pr` setzt der
 * Server beim Speichern (siehe server/index.js), hier wird es nur gelesen.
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
 * Tageszusammenfassung für die Activity-Heatmap. `level` (1–4) skaliert die
 * Farbintensität relativ zum volumenstärksten Trainingstag der gesamten
 * Historie, damit dieselbe Farbe in jedem Monat dieselbe Belastung bedeutet.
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
 * Monatsraster mit Wochenbeginn Montag. Liefert immer volle Wochen; Tage
 * außerhalb des Monats sind `null`, damit das Grid sauber ausgerichtet bleibt.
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

/**
 * Verlauf einer Übung über alle Workouts, chronologisch – eine Zeile pro
 * Einheit mit den drei Diagramm-Metriken:
 * - estimated1RM: bestes Epley-1RM der Einheit
 * - workingWeight: schwerstes Arbeitsgewicht (Topsatz) der Einheit
 * - volume: Σ Gewicht × Wiederholungen aller Arbeitssätze dieser Übung
 * Einheiten ohne Arbeitssatz mit Gewicht werden übersprungen, sonst fiele die
 * Kurve bei einem verpassten Training auf 0.
 */
export function exerciseSessions(workouts, exerciseId) {
  const sessions = [];
  for (const workout of chronological(workouts)) {
    const sets = (workout.sets || []).filter((set) => set.exercise_id === exerciseId && isWorkSet(set) && set.weight > 0);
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

/**
 * Kennzahlen der vier KPI-Karten. Erwartet die Ausgabe von exerciseSessions.
 * - Geschätztes 1RM (Epley): round(w · (1 + r / 30)), Maximum aller Arbeitssätze
 * - Max Weight: max(w)
 * - Bestes Satz-Volumen: max(w · r) eines einzelnen Satzes
 * - Progression: aktuelles Arbeitsgewicht und Trend in % über `windowDays`.
 *   Basis ist die letzte Einheit vor Beginn des Fensters; gibt es keine, die
 *   erste Einheit im Fenster. So misst der Trend echte vier Wochen, auch wenn
 *   am Stichtag selbst nicht trainiert wurde.
 */
export function exerciseKpis(workouts, exerciseId, { now = Date.now(), windowDays = 28 } = {}) {
  const sessions = exerciseSessions(workouts, exerciseId);
  if (!sessions.length) return null;
  let oneRm = null, heaviest = null, bestVolume = null;
  for (const workout of chronological(workouts)) {
    for (const set of workout.sets || []) {
      if (set.exercise_id !== exerciseId || !isWorkSet(set) || set.weight <= 0) continue;
      const entry = { weight: set.weight, reps: set.completed_reps, date: workout.completed_at, workoutId: workout.id };
      const estimate = estimateOneRepMax(set.weight, set.completed_reps);
      const volume = set.weight * set.completed_reps;
      // Strikt größer: Bei Gleichstand bleibt der zuerst erreichte Rekord stehen – wie bei der PR-Erkennung im Server.
      if (!oneRm || estimate > oneRm.value) oneRm = { ...entry, value: estimate };
      if (!heaviest || set.weight > heaviest.value) heaviest = { ...entry, value: set.weight };
      if (!bestVolume || volume > bestVolume.value) bestVolume = { ...entry, value: volume };
    }
  }
  const current = sessions.at(-1);
  const windowStart = now - windowDays * DAY_MS;
  const before = sessions.filter((session) => Date.parse(session.date) < windowStart).at(-1);
  const baseline = before || sessions.find((session) => Date.parse(session.date) >= windowStart);
  const trendPercent = baseline && baseline !== current && baseline.workingWeight > 0
    ? ((current.workingWeight - baseline.workingWeight) / baseline.workingWeight) * 100
    : null;
  return {
    sessions,
    estimated1RM: oneRm,
    maxWeight: heaviest,
    bestSetVolume: bestVolume,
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
 * Arbeitssätze je Muskelgruppe in den letzten `days` Tagen. Die Muskelgruppe
 * stammt aus dem Übungskatalog, weil set_logs nur ID und Namen speichert.
 * Alle sechs Gruppen werden immer zurückgegeben (auch mit 0), damit Lücken im
 * Trainingsplan sichtbar werden. Sortiert absteigend nach Sätzen; bei
 * Gleichstand gilt die feste Reihenfolge aus MUSCLE_GROUPS.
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
 * „Schöne“ Achsenwerte (1, 2, 2,5 oder 5 × 10^n) für das SVG-Diagramm.
 * Der Bereich wird nach außen auf ganze Schritte gerundet, damit die oberste
 * und unterste Gitterlinie die Datenpunkte immer einschließen.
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

/** Dauer in Sekunden → "48 Min." bzw. "1 Std. 05 Min.". */
export function formatDuration(seconds) {
  const minutes = Math.max(0, Math.round((Number(seconds) || 0) / 60));
  if (minutes < 60) return `${minutes} Min.`;
  return `${Math.floor(minutes / 60)} Std. ${String(minutes % 60).padStart(2, "0")} Min.`;
}
