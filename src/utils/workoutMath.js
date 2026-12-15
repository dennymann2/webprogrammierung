/**
 * @fileoverview Berechnet Scheibenbelegung, Aufwärmsätze und Kraftwerte. Alle
 * Gewichte sind in Kilogramm angegeben.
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
 * Schätzt das Gewicht für eine Wiederholung nach Epley. Die Anzeige rundet auf
 * ganze Kilogramm, der Rekordvergleich auf dem Server bleibt ungerundet.
 * @param {number} weight Gewicht des Satzes in kg.
 * @param {number} reps Geschaffte Wiederholungen.
 * @return {number} Geschätztes Maximum in kg oder 0 ohne positiven
 *     Belastungswert.
 */
export function estimateOneRepMax(weight, reps) {
  const w = Number(weight), r = Number(reps);
  if (!Number.isFinite(w) || !Number.isFinite(r) || w <= 0 || r <= 0) return 0;
  return Math.round(w * (1 + r / 30));
}

/**
 * Rundet auf das nächste Vielfache der Schrittweite. Ein kleiner Ausgleich
 * verhindert das Abrunden knapp unter einer rechnerisch exakten Schrittmitte.
 * @param {number} value Zu rundendes Gewicht.
 * @param {number=} step Positive Schrittweite in kg, standardmäßig 2, 5.
 * @return {number} Gerundeter Wert oder 0 bei ungültiger Eingabe.
 */
export function roundToStep(value, step = 2.5) {
  const n = Number(value);
  if (!Number.isFinite(n) || !Number.isFinite(Number(step)) || step <= 0) return 0;
  return Math.floor(n / step + 0.5 + 1e-9) * step;
}

/**
 * Verteilt das Zusatzgewicht symmetrisch. Pro Seite wird zuerst die schwerste
 * noch passende Scheibe aufgelegt. Für die Standardscheiben prüft ein
 * Referenztest, dass bis 500 kg die kleinste Scheibenzahl erreicht wird. Für
 * abweichende Scheibensätze gilt diese Garantie nicht.
 * @param {number} targetWeight Gewünschtes Gesamtgewicht einschließlich
 *     Stange.
 * @param {number=} barWeight Gewicht der leeren Stange, standardmäßig 20 kg.
 * @param {!Array<number>=} plateSizes Verfügbare Scheibengrößen in kg. Jede
 *     Größe darf mehrfach vorkommen.
 * @return {!Object} Scheiben je Seite von innen nach außen, gruppierte
 *     Stückzahlen, Gewicht je Seite, Gesamtgewicht, Rest je Seite und
 *     Gültigkeit.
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
    if (!Number.isFinite(unit) || unit <= 0) continue;
    // Dieselbe Scheibe darf mehrfach aufgelegt werden (z. B. 2 × 25 kg).
    while (remaining >= unit) {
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
 * Plant nach der leeren Stange Sätze bei 50, 70 und 85 Prozent des
 * Arbeitsgewichts. Gerundete Stufen entfallen, wenn sie sich wiederholen oder
 * das Arbeitsgewicht erreichen.
 * @param {number} workingWeight Zielgewicht des ersten Arbeitssatzes in kg.
 * @param {number=} barWeight Gewicht der leeren Stange in kg, 0 für Übungen
 *     ohne Stange.
 * @return {!Array<!Object>} Aufwärmsätze mit aufsteigendem Gewicht und
 *     Wiederholungsziel.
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

/**
 * Fasst die Progressionsregel für die Übungskarte zusammen.
 * @param {!Object} exercise Vorgabe mit Progressionsart, Zielbereich und
 *     Steigerung.
 * @return {string} Kurzbezeichnung wie „Linear +2, 5 kg“.
 */
export function progressionRuleLabel(exercise) {
  const increment = Number(exercise.weight_increment) || 2.5;
  const reps = exercise.target_reps_min === exercise.target_reps_max
    ? `${exercise.target_reps_min}` : `${exercise.target_reps_min}–${exercise.target_reps_max}`;
  switch (exercise.progression_type) {
    case "linear": return `Linear +${formatKg(increment)} kg`;
    case "double": return `Double ${reps} Wdh.`;
    case "amrap": return `AMRAP +${formatKg(increment)} kg`;
    default: return "Konstant";
  }
}

/**
 * Formatiert einen Gewichtswert mit deutschem Dezimalkomma.
 * @param {number} value Gewicht in kg.
 * @param {number=} minimumFractionDigits Mindestzahl der Nachkommastellen von
 *     0 bis 2.
 * @return {string} Zahlenwert ohne Einheit mit bis zu zwei Nachkommastellen.
 */
export const formatKg = (value, minimumFractionDigits = 0) =>
  new Intl.NumberFormat("de-DE", { minimumFractionDigits, maximumFractionDigits: 2 }).format(Number(value) || 0);

/**
 * Rundet die Restzeit auf ganze Sekunden und begrenzt sie nach unten auf null.
 * @param {number} seconds Verbleibende Sekunden.
 * @return {string} Minuten und Sekunden mit mindestens zwei Stellen je Feld.
 */
export const formatCountdown = (seconds) => {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
};
