/**
 * Reine Gym-Arithmetik für Scheibenrechner, Warm-up-Generator und Auswertungen.
 *
 * Die Funktionen haben keine Seiteneffekte und kennen weder React noch den
 * Server. Dadurch lassen sie sich direkt mit `node --test` prüfen
 * (tests/workout-math.test.js) und überall wiederverwenden.
 */

/** Verfügbare Hantelscheiben in kg, absteigend – Grundlage für den Greedy-Algorithmus. */
export const PLATE_SIZES = Object.freeze([25, 20, 15, 10, 5, 2.5, 1.25]);

export const BAR_OPTIONS = Object.freeze([
  { weight: 20, label: "20 kg Standard" },
  { weight: 15, label: "15 kg Women's" },
  { weight: 10, label: "10 kg EZ-Curl" },
]);

/** Offizielle IPF-Scheibenfarben; `ink` hält die Beschriftung auf hellen Scheiben lesbar. */
export const PLATE_STYLES = Object.freeze({
  25: { color: "#DC2626", ink: "#FFFFFF", height: 168, width: 22 },
  20: { color: "#2563EB", ink: "#FFFFFF", height: 156, width: 20 },
  15: { color: "#EAB308", ink: "#18181B", height: 140, width: 18 },
  10: { color: "#16A34A", ink: "#FFFFFF", height: 120, width: 15 },
  5: { color: "#F4F4F5", ink: "#18181B", height: 92, width: 12 },
  2.5: { color: "#3F3F46", ink: "#FFFFFF", height: 74, width: 10 },
  1.25: { color: "#A1A1AA", ink: "#18181B", height: 60, width: 8 },
});

// Alle Scheiben sind Vielfache von 0,25 kg. Gerechnet wird deshalb in
// Viertelkilo-Einheiten (ganze Zahlen): 1,25 kg = 5 Einheiten. So entstehen
// keine Gleitkommafehler wie 0.1 + 0.2 !== 0.3 während der Subtraktion.
const QUARTER = 4;
const toQuarters = (kg) => Math.round(Number(kg) * QUARTER);

/**
 * Geschätztes 1RM nach Epley: round(w · (1 + r / 30)).
 * Gerundet auf ganze kg, weil die Formel nur eine Schätzung ist und
 * Nachkommastellen eine Genauigkeit vortäuschen würden. 0 Wiederholungen
 * (Fehlversuch) ergeben 0 – ein misslungener Satz ist kein Kraftnachweis.
 */
export function estimateOneRepMax(weight, reps) {
  const w = Number(weight), r = Number(reps);
  if (!(w > 0) || !(r > 0)) return 0;
  return Math.round(w * (1 + r / 30));
}

/**
 * Kaufmännisches Runden auf die nächste Stufe (x,5 rundet auf).
 * `Math.round(61.25 / 2.5)` liefert wegen 24.499999… fälschlich 24; das
 * kleine Epsilon gleicht diese Binärdarstellungs-Ungenauigkeit aus.
 */
export function roundToStep(value, step = 2.5) {
  const n = Number(value);
  if (!Number.isFinite(n) || !(step > 0)) return 0;
  return Math.floor(n / step + 0.5 + 1e-9) * step;
}

/**
 * Scheibenrechner mit Greedy-Algorithmus: pro Seite wird immer die schwerste
 * Scheibe aufgelegt, die noch in das Restgewicht passt.
 *
 * Warum Greedy genügt: Die Scheibengrößen bilden – wie Euro-Münzen – ein
 * „kanonisches“ System. Für solche Systeme liefert die gierige Wahl immer die
 * Lösung mit den wenigsten Scheiben, ohne die teurere dynamische
 * Programmierung (O(n) statt O(n · Gewicht)). Ein Test vergleicht das für
 * jedes ladbare Gewicht bis 500 kg mit einer DP-Referenz. Zusätzlich liegen
 * so die schweren Scheiben innen am Kragen, genau wie man im Studio auflädt.
 *
 * Rückgabe: Scheiben (innen → außen), gruppierte Darstellung, tatsächlich
 * ladbares Gewicht und der nicht ladbare Rest pro Seite.
 */
export function calculatePlates(targetWeight, barWeight = 20, plateSizes = PLATE_SIZES) {
  const target = Number(targetWeight);
  const bar = Number(barWeight);
  if (!Number.isFinite(target) || !Number.isFinite(bar) || target < bar)
    return { plates: [], groups: [], perSide: 0, loadedWeight: bar, remainderPerSide: 0, valid: false };
  // Beide Seiten müssen symmetrisch beladen werden: Restgewicht halbieren und
  // abrunden – ein ungerades Viertelkilo lässt sich nicht aufteilen.
  let remaining = Math.floor(toQuarters(target - bar) / 2);
  const plates = [];
  for (const size of [...plateSizes].sort((a, b) => b - a)) {
    const unit = toQuarters(size);
    // `while` statt `if`: Dieselbe Scheibe darf mehrfach aufgelegt werden (z. B. 2 × 25 kg).
    while (unit > 0 && remaining >= unit) {
      plates.push(size);
      remaining -= unit;
    }
  }
  const perSide = plates.reduce((sum, plate) => sum + plate, 0);
  // Gleiche aufeinanderfolgende Scheiben zusammenfassen: [25, 25, 10] → 2 × 25, 1 × 10.
  const groups = plates.reduce((list, plate) => {
    const last = list.at(-1);
    if (last?.weight === plate) last.count += 1;
    else list.push({ weight: plate, count: 1 });
    return list;
  }, []);
  return {
    plates,
    groups,
    perSide,
    loadedWeight: bar + perSide * 2,
    // Enthält auch das ungerade Viertelkilo, das nicht auf beide Seiten passt.
    remainderPerSide: (target - bar) / 2 - perSide,
    valid: true,
  };
}

const WARMUP_SCHEME = Object.freeze([
  { factor: 0.5, reps: 5 },
  { factor: 0.7, reps: 3 },
  { factor: 0.85, reps: 1 },
]);

/**
 * Warm-up-Pyramide: leere Stange × 10, dann 50 % × 5, 70 % × 3, 85 % × 1 des
 * Arbeitsgewichts, jeweils auf 2,5 kg gerundet (kleinste übliche Steigerung
 * mit zwei 1,25-kg-Scheiben). Die Wiederholungen sinken, während das Gewicht
 * steigt, damit das Aufwärmen nicht ermüdet. Sätze, die nicht leichter als
 * das Arbeitsgewicht oder nicht schwerer als der vorige Satz wären, entfallen
 * – bei leichten Gewichten würden sonst doppelte Sätze entstehen.
 */
export function generateWarmupSets(workingWeight, barWeight = 20) {
  const work = Number(workingWeight);
  const bar = Math.max(0, Number(barWeight) || 0);
  if (!Number.isFinite(work) || work <= 0) return [];
  const sets = [];
  if (bar > 0 && bar < work) sets.push({ weight: bar, targetReps: 10, label: "Leere Stange", percent: null });
  for (const { factor, reps } of WARMUP_SCHEME) {
    const weight = Math.max(bar, roundToStep(work * factor, 2.5));
    const previous = sets.at(-1)?.weight ?? 0;
    if (weight > previous && weight < work)
      sets.push({ weight, targetReps: reps, label: `${Math.round(factor * 100)} %`, percent: factor * 100 });
  }
  return sets;
}

/** Kurzes Badge für die Progressionsregel einer Übung, z. B. "Linear +2,5 kg". */
export function progressionRuleLabel(exercise) {
  const increment = Number(exercise.weight_increment) || 2.5;
  const reps = exercise.target_reps_min === exercise.target_reps_max
    ? `${exercise.target_reps_min}` : `${exercise.target_reps_min}–${exercise.target_reps_max}`;
  switch (exercise.progression_type) {
    case "linear": return `Linear +${formatKg(increment)} kg`;
    case "double": return `Double ${reps} Reps`;
    case "amrap": return `AMRAP +${formatKg(increment)} kg`;
    default: return "Konstant";
  }
}

/** Deutsches Zahlenformat mit bis zu zwei Nachkommastellen: 102.5 → "102,5". */
export const formatKg = (value, minimumFractionDigits = 0) =>
  new Intl.NumberFormat("de-DE", { minimumFractionDigits, maximumFractionDigits: 2 }).format(Number(value) || 0);

/** Countdown als MM:SS, z. B. 84 → "01:24". Negative Restzeiten werden als 00:00 angezeigt. */
export const formatCountdown = (seconds) => {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
};
