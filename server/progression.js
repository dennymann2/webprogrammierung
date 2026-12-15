/**
 * @fileoverview Berechnet Gewichtsänderungen unabhängig von der Speicherung.
 * Alle Gewichte sind in Kilogramm angegeben.
 */

/**
 * Schätzt das Gewicht für eine Wiederholung nach Epley. Für den
 * Rekordvergleich bleibt die Schätzung ungerundet.
 * @param {number} weight Gewicht des Satzes in kg.
 * @param {number} reps Geschaffte Wiederholungen.
 * @return {number} Geschätztes Maximum in kg, bei einem Fehlversuch 0.
 */
export const epley = (weight, reps) =>
  reps > 0 ? weight * (1 + reps / 30) : 0;

const formatStep = (kg) =>
  new Intl.NumberFormat("de-DE", { maximumFractionDigits: 2 }).format(kg);

/**
 * Prüft, ob zwei lineare Vorgaben für dieselbe Übung das Arbeitsgewicht
 * teilen. Der Aufrufer grenzt die Auswahl vorher auf ein Programm ein.
 * @param {!Object} a Vorgabe der aktuellen Routine.
 * @param {!Object} b Vergleichsvorgabe einer weiteren Routine.
 * @return {boolean} Ob Übung, Satzzahl und Wiederholungsbereich übereinstimmen
 *     und beide Vorgaben linear sind.
 */
export const sharesProgression = (a, b) =>
  a.exercise_id === b.exercise_id &&
  a.progression_type === "linear" &&
  b.progression_type === "linear" &&
  a.target_sets === b.target_sets &&
  a.target_reps_min === b.target_reps_min &&
  a.target_reps_max === b.target_reps_max;

/**
 * Bestimmt das nächste Arbeitsgewicht anhand der gespeicherten Vorgaben. Die
 * vom Client gemeldeten Zielwerte haben darauf keinen Einfluss.
 *
 * Fehlende Arbeitssätze lassen den Stand unverändert. Bei vollständigen Sätzen
 * wird zuerst das Wiederholungsminimum geprüft. Erst danach entscheiden
 * Gewicht, oberes Wiederholungsziel und gegebenenfalls der letzte AMRAP-Satz
 * über eine Steigerung. Die aufrufende Transaktion speichert das Ergebnis.
 * @param {!Object} config Übungsvorgabe aus der Datenbank samt
 *     Fehlversuchszähler.
 * @param {!Array<!Object>} loggedSets Erfasste Sätze einer Übung in beliebiger
 *     Reihenfolge. Aufwärmsätze werden ausgefiltert.
 * @return {{oldWeight: number, newWeight: number, failureStreak: number,
 *     action: string, reason: string}} Bisheriges und neues Gewicht, neuer
 *     Zähler, Entscheidung und Begründung.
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
  if (!minimumReached) return missedTarget(config, oldWeight, maintain);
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
    reason: increaseReason(config, amrapBonus),
  };
}

function missedTarget(config, oldWeight, maintain) {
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

function increaseReason(config, amrapBonus) {
  if (amrapBonus)
    return `AMRAP-Bonus: mindestens ${config.target_reps_min + 3} Wiederholungen im letzten Satz.`;
  if (config.progression_type === "double")
    return `Alle Sätze mit ${config.target_reps_max}+ Wiederholungen. Nächstes Mal bei ${config.target_reps_min} starten.`;
  return `Alle ${config.target_sets} × ${config.target_reps_min} Sätze geschafft.`;
}
