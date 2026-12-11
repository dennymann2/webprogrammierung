// Zwei Nachkommastellen: Gewichte gibt es in 0,25-kg-Schritten (101,25 kg nicht als „101,3“).
export const number = (n, digits = 2) =>
  new Intl.NumberFormat("de-DE", { maximumFractionDigits: digits }).format(
    Number(n) || 0,
  );
export const date = (value, opts = {}) =>
  new Date(value).toLocaleDateString("de-DE", {
    day: "numeric",
    month: "short",
    ...opts,
  });
export const time = (sec) =>
  `${Math.floor(Math.max(0, sec) / 60)}:${String(Math.floor(Math.max(0, sec) % 60)).padStart(2, "0")}`;
export const muscleNames = {
  Chest: "Brust",
  Back: "Rücken",
  Legs: "Beine",
  Shoulders: "Schultern",
  Arms: "Arme",
  Core: "Bauch",
};
// Pausenwissen: Themen und Quellenarten, wie sie in Karten und Statistik erscheinen.
export const knowledgeTopicNames = {
  progression: "Progression",
  hypertrophy: "Muskelaufbau",
  strength: "Kraft",
  technique: "Technik",
  recovery: "Regeneration",
};
export const sourceTypeNames = {
  meta_analysis: "Metaanalyse",
  study: "Studie",
  position_stand: "Positionspapier",
  textbook: "Fachbuch",
};
export const equipmentNames = {
  barbell: "Langhantel",
  dumbbell: "Kurzhantel",
  machine: "Maschine",
  cable: "Kabelzug",
  bodyweight: "Körpergewicht",
};
export const progressionNames = {
  linear: "Linear",
  double: "Double Progression",
  amrap: "AMRAP",
  none: "Konstant",
};
// Rule labels deliberately use the compact notation of the training plans
// ("+2.5 kg", "5x5") so they read the same as the plan templates.
const plain = (value) => new Intl.NumberFormat("de-DE", { maximumFractionDigits: 2 }).format(Number(value) || 0);
export function progressionRule(config) {
  const sets = plain(config.target_sets);
  const min = plain(config.target_reps_min);
  const max = plain(config.target_reps_max);
  const increment = plain(config.weight_increment);
  switch (config.progression_type) {
    case "linear":
      return `Linear: +${increment} kg nach ${sets} × ${min}`;
    case "double":
      return `Double Progression: ${min}–${max} Wdh., dann +${increment} kg`;
    case "amrap":
      return `AMRAP: ${min}+ Wdh. im letzten Satz`;
    default:
      return "Konstant: Gewicht bleibt";
  }
}
export const workoutVolume = (sets = []) =>
  sets
    .filter((s) => s.set_type !== "warmup")
    .reduce((sum, s) => sum + s.weight * s.completed_reps, 0);
export const epley = (set) => set.weight * (1 + set.completed_reps / 30);
export const localDay = (d) => {
  const v = new Date(d);
  return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, "0")}-${String(v.getDate()).padStart(2, "0")}`;
};
export const defaults = {
  target_sets: 3,
  target_reps_min: 8,
  target_reps_max: 12,
  current_weight: 20,
  rest_success_sec: 90,
  rest_fail_sec: 180,
  progression_type: "double",
  weight_increment: 2.5,
  deload_threshold: 2,
  deload_percent: 10,
};
export async function api(path, options = {}) {
  const res = await fetch(`/api${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(
      data.message ||
        Object.values(data.errors || {})[0] ||
        "Die Anfrage konnte nicht verarbeitet werden.",
    );
    error.errors = data.errors || { general: error.message };
    error.status = res.status;
    error.data = data;
    throw error;
  }
  return data;
}
