/** Pure gym arithmetic shared by the plate calculator and the warm-up generator. */

export const PLATE_SIZES = Object.freeze([25, 20, 15, 10, 5, 2.5, 1.25]);

export const BAR_OPTIONS = Object.freeze([
  { weight: 20, label: "20 kg Standard" },
  { weight: 15, label: "15 kg Women's" },
  { weight: 10, label: "10 kg EZ-Curl" },
]);

/** Official IPF plate colours; `ink` keeps the label readable on light plates. */
export const PLATE_STYLES = Object.freeze({
  25: { color: "#DC2626", ink: "#FFFFFF", height: 168, width: 22 },
  20: { color: "#2563EB", ink: "#FFFFFF", height: 156, width: 20 },
  15: { color: "#EAB308", ink: "#18181B", height: 140, width: 18 },
  10: { color: "#16A34A", ink: "#FFFFFF", height: 120, width: 15 },
  5: { color: "#F4F4F5", ink: "#18181B", height: 92, width: 12 },
  2.5: { color: "#3F3F46", ink: "#FFFFFF", height: 74, width: 10 },
  1.25: { color: "#A1A1AA", ink: "#18181B", height: 60, width: 8 },
});

// All plates are multiples of 0.25 kg, so the greedy loop runs on integers.
const QUARTER = 4;
const toQuarters = (kg) => Math.round(Number(kg) * QUARTER);

/** Commercial rounding to the nearest step (x.5 rounds up), robust against 61.25 / 2.5 = 24.499… */
export function roundToStep(value, step = 2.5) {
  const n = Number(value);
  if (!Number.isFinite(n) || !(step > 0)) return 0;
  return Math.floor(n / step + 0.5 + 1e-9) * step;
}

/**
 * Greedy plate loading per side for `targetWeight` on a bar of `barWeight`.
 * Returns the plates (heaviest first, inner to outer), the weight actually
 * loadable and the unloadable remainder per side.
 */
export function calculatePlates(targetWeight, barWeight = 20, plateSizes = PLATE_SIZES) {
  const target = Number(targetWeight);
  const bar = Number(barWeight);
  if (!Number.isFinite(target) || !Number.isFinite(bar) || target < bar)
    return { plates: [], groups: [], perSide: 0, loadedWeight: bar, remainderPerSide: 0, valid: false };
  let remaining = Math.floor(toQuarters(target - bar) / 2);
  const plates = [];
  for (const size of [...plateSizes].sort((a, b) => b - a)) {
    const unit = toQuarters(size);
    while (unit > 0 && remaining >= unit) {
      plates.push(size);
      remaining -= unit;
    }
  }
  const perSide = plates.reduce((sum, plate) => sum + plate, 0);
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
    // Includes an odd quarter kilo that cannot be split across both sides.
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
 * Empty bar × 10, then 50 % × 5, 70 % × 3, 85 % × 1 of the working weight,
 * each rounded to 2.5 kg. Sets that would not be lighter than the working
 * weight or heavier than the previous warm-up are dropped as redundant.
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

/** Short badge for an exercise's progression rule, e.g. "Linear +2.5 kg". */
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

export const formatKg = (value, minimumFractionDigits = 0) =>
  new Intl.NumberFormat("de-DE", { minimumFractionDigits, maximumFractionDigits: 2 }).format(Number(value) || 0);

/** Countdown as MM:SS, e.g. 84 → "01:24". */
export const formatCountdown = (seconds) => {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
};
