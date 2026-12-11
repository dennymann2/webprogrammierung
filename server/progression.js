/** Epley-Schätzung des 1RM: w · (1 + r / 30). Fehlversuche (0 Wdh.) ergeben 0. */
export const epley = (weight, reps) =>
  reps > 0 ? weight * (1 + reps / 30) : 0;

const formatStep = (kg) =>
  new Intl.NumberFormat("de-DE", { maximumFractionDigits: 2 }).format(kg);

/**
 * Lineare Übungen mit identischem Schema (Sätze × Wiederholungen) teilen sich
 * innerhalb eines Programms ein Arbeitsgewicht (z. B. Squat in StrongLifts
 * Workout A und B). Der Aufrufer muss sicherstellen, dass beide
 * Konfigurationen zum selben Programm gehören.
 */
export const sharesProgression = (a, b) =>
  a.exercise_id === b.exercise_id &&
  a.progression_type === "linear" &&
  b.progression_type === "linear" &&
  a.target_sets === b.target_sets &&
  a.target_reps_min === b.target_reps_min &&
  a.target_reps_max === b.target_reps_max;

/**
 * Entscheidet nach einem Training über das nächste Arbeitsgewicht.
 * Grundlage ist die Vorgabe aus der Datenbank (`config`), nie die vom Client
 * gesendeten target_reps – sonst ließe sich die Progression manipulieren.
 * Reihenfolge der Prüfungen:
 *   1. „Keine“ Progression → Gewicht bleibt.
 *   2. Minimum in einem Arbeitssatz verfehlt → Fehlversuch zählen, ab dem
 *      Schwellwert Deload um deload_percent (nie unter das Stangengewicht).
 *   3. Leichter als das Arbeitsgewicht trainiert → Gewicht bleibt.
 *   4. Double Progression: Erst wenn alle Sätze das Maximum erreichen, steigt das Gewicht.
 *   5. Sonst Steigerung um weight_increment (AMRAP-Bonus: doppelt).
 * Die Funktion ist rein; geschrieben wird erst in der Transaktion in index.js.
 */
export function evaluateProgression(config, loggedSets) {
  const sets = loggedSets
    .filter((set) => set.set_type !== "warmup")
    .sort((a, b) => a.set_number - b.set_number);
  const oldWeight = config.current_weight;
  const maintain = (reason, failureStreak = config.failure_streak) => ({
    oldWeight,
    newWeight: oldWeight,
    failureStreak,
    action: "maintain",
    reason,
  });
  if (config.progression_type === "none")
    return maintain(
      "Manuelle Progression – dein Gewicht bleibt unverändert.",
      0,
    );
  if (sets.length < config.target_sets)
    return maintain("Es fehlen Arbeitssätze. Keine automatische Anpassung.");
  const minimumReached = sets.every(
    (set) => set.completed_reps >= config.target_reps_min,
  );
  if (!minimumReached) {
    const failureStreak = config.failure_streak + 1;
    if (failureStreak >= config.deload_threshold) {
      // Auf 2,5 kg runden (kleinster Scheibensprung). Bei leichten Gewichten
      // (7,5-kg-Kurzhantel − 10 % → wieder 7,5) bliebe sonst alles gleich: dann
      // mindestens einen Schritt zurück. Langhanteln nie unter das Stangengewicht.
      const step = Math.min(2.5, config.weight_increment);
      const floor = config.equipment === "barbell" ? Number(config.bar_weight) || 0 : 0;
      let target =
        Math.round((oldWeight * (1 - config.deload_percent / 100)) / 2.5) * 2.5;
      const rounded = target < oldWeight;
      if (!rounded) target = oldWeight - step;
      const newWeight = Math.max(floor, Math.round(target * 4) / 4);
      if (newWeight >= oldWeight)
        return maintain(
          "Deload nicht möglich: Das Mindestgewicht ist bereits erreicht.",
          0,
        );
      return {
        oldWeight,
        newWeight,
        failureStreak: 0,
        action: "deload",
        reason: rounded && newWeight === target
          ? `-${config.deload_percent} % Auto-Deload nach ${failureStreak} Fehlversuchen`
          : `Auto-Deload nach ${failureStreak} Fehlversuchen: −${formatStep(oldWeight - newWeight)} kg`,
      };
    }
    return maintain(
      `Wiederholungsziel verfehlt (${failureStreak}/${config.deload_threshold} bis zum Deload).`,
      failureStreak,
    );
  }
  // Wer das Ziel nur mit weniger Gewicht geschafft hat, hat die Vorgabe noch
  // nicht bestätigt. Kein Fehlversuch – aber auch keine Steigerung.
  if (sets.some((set) => set.weight < oldWeight - 1e-9))
    return maintain(
      "Leichter als das Arbeitsgewicht trainiert. Das Gewicht bleibt.",
    );
  if (
    config.progression_type === "double" &&
    !sets.every((set) => set.completed_reps >= config.target_reps_max)
  )
    return maintain(
      `Arbeite dich in allen Sätzen auf ${config.target_reps_max} Wiederholungen vor.`,
      0,
    );
  // Laut Vorgabe zählt nur ein AMRAP als letzter Arbeitssatz. Der Client fügt
  // zusätzliche Sätze deshalb vor dem AMRAP-Satz ein (ADD_SET im Reducer).
  const last = sets.at(-1);
  const amrapBonus =
    config.progression_type === "amrap" &&
    last.set_type === "amrap" &&
    last.completed_reps >= config.target_reps_min + 3;
  const increase = config.weight_increment * (amrapBonus ? 2 : 1);
  // Auf 0,25 kg runden und bei 500 kg deckeln – dieselben Grenzen wie in validators.js.
  const newWeight = Math.min(500, Math.round((oldWeight + increase) * 4) / 4);
  if (newWeight === oldWeight)
    return maintain(
      "Das maximale Trainingsgewicht von 500 kg ist erreicht.",
      0,
    );
  return {
    oldWeight,
    newWeight,
    failureStreak: 0,
    action: "increase",
    reason: amrapBonus
      ? `AMRAP-Bonus: mindestens ${config.target_reps_min + 3} Wiederholungen im letzten Satz.`
      : config.progression_type === "double"
        ? `Alle Sätze mit ${config.target_reps_max}+ Wiederholungen. Nächstes Mal bei ${config.target_reps_min} starten.`
        : `Alle ${config.target_sets} × ${config.target_reps_min} Sätze geschafft.`,
  };
}
