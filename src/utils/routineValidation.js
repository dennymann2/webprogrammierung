/**
 * @fileoverview Prüft Formulareingaben während der Bearbeitung. Die API prüft
 * beim Speichern alle Felder unabhängig davon erneut.
 */

export const WEIGHT_STEP_MESSAGE = "Das Gewicht muss in Schritten von 0,25 kg angegeben werden.";
export const INCREMENT_STEP_MESSAGE = "Die Steigerung muss in Schritten von 0,25 kg angegeben werden.";
export const DOUBLE_RANGE_MESSAGE =
  "Bei Double Progression muss die maximale Wiederholungszahl größer als das Minimum sein (z.B. 8 bis 12).";

const NAME_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N}\s'’().,&+\-/·–—]*$/u;

export const PROGRESSION_FIELDS = [
  "current_weight",
  "target_sets",
  "target_reps_min",
  "target_reps_max",
  "progression_type",
  "weight_increment",
  "rest_success_sec",
  "rest_fail_sec",
  "deload_threshold",
  "deload_percent",
];

/**
 * Liest eine Dezimalzahl mit Komma oder Punkt. Leere Eingaben bleiben von
 * einer ausdrücklich eingegebenen Null unterscheidbar.
 * @param {(number|string)} value Unformatierter Feldwert.
 * @return {number} Gelesene Zahl oder NaN bei leerer oder ungültiger Eingabe.
 */
export function parseNumber(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : Number.NaN;
  const text = String(value ?? "").trim().replace(",", ".");
  if (!text || !/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return Number.NaN;
  const number = Number(text);
  return Number.isFinite(number) ? number : Number.NaN;
}

const formatBound = (value) => new Intl.NumberFormat("de-DE", { maximumFractionDigits: 2 }).format(value);
const isQuarter = (value) => Math.abs(value * 4 - Math.round(value * 4)) < 1e-8;

function range(value, min, max, { integer = false, label, unit = "" }) {
  const parsed = parseNumber(value);
  const suffix = unit ? ` ${unit}` : "";
  if (String(value ?? "").trim() === "") return `${label} ist ein Pflichtfeld.`;
  if (Number.isNaN(parsed)) return `${label} muss eine Zahl sein.`;
  if (integer && !Number.isInteger(parsed)) return `${label} muss eine ganze Zahl sein.`;
  if (parsed < min || parsed > max) return `${label} muss zwischen ${formatBound(min)} und ${formatBound(max)}${suffix} liegen.`;
  return null;
}

/**
 * Prüft Länge und Zeichenvorrat nach Entfernen äußerer Leerzeichen.
 * @param {string} value Eingetragener Name.
 * @param {!Object=} options Feldbezeichnung und Längengrenzen, sonst 3 bis 60
 *     Zeichen.
 * @return {?string} Fehlermeldung oder null bei gültigem Namen.
 */
export function validateName(value, { label = "Name", min = 3, max = 60 } = {}) {
  const text = String(value ?? "").trim();
  if (!text) return `${label} ist ein Pflichtfeld.`;
  if (text.length < min || text.length > max)
    return `${label} muss ${min} bis ${max} Zeichen lang sein (aktuell ${text.length}).`;
  if (!NAME_PATTERN.test(text)) return "Bitte nur Buchstaben, Zahlen, Leerzeichen und einfache Satzzeichen verwenden.";
  return null;
}

/**
 * Prüft Zahlenbereiche, Gewichtsschritte und Abhängigkeiten zwischen
 * Wiederholungsziel und Progressionsart.
 * @param {!Object} values Aktuelle Feldwerte aus dem Formular.
 * @return {!Object<string, string>} Fehlermeldungen nach Feldname, bei Erfolg
 *     leer.
 */
export function validateProgression(values) {
  const errors = {};
  const set = (field, message) => {
    if (message) errors[field] = message;
  };
  set("current_weight", range(values.current_weight, 0, 500, { label: "Gewicht", unit: "kg" }));
  if (!errors.current_weight && !isQuarter(parseNumber(values.current_weight)))
    errors.current_weight = WEIGHT_STEP_MESSAGE;
  set("target_sets", range(values.target_sets, 1, 15, { integer: true, label: "Sätze" }));
  set("target_reps_min", range(values.target_reps_min, 1, 100, { integer: true, label: "Minimum" }));
  set("target_reps_max", range(values.target_reps_max, 1, 100, { integer: true, label: "Maximum" }));
  if (!errors.target_reps_min && !errors.target_reps_max) {
    const min = parseNumber(values.target_reps_min);
    const max = parseNumber(values.target_reps_max);
    if (values.progression_type === "double" && min >= max) errors.target_reps_max = DOUBLE_RANGE_MESSAGE;
    else if (min > max) errors.target_reps_max = "Das Maximum muss mindestens dem Minimum entsprechen.";
  }
  if (!["linear", "double", "amrap", "none"].includes(values.progression_type))
    errors.progression_type = "Bitte eine Progressionsregel auswählen.";
  set("weight_increment", range(values.weight_increment, 0.5, 25, { label: "Steigerung", unit: "kg" }));
  if (!errors.weight_increment && !isQuarter(parseNumber(values.weight_increment)))
    errors.weight_increment = INCREMENT_STEP_MESSAGE;
  set("rest_success_sec", range(values.rest_success_sec, 10, 600, { integer: true, label: "Pause", unit: "Sekunden" }));
  if (values.rest_fail_sec !== undefined)
    set("rest_fail_sec", range(values.rest_fail_sec, 0, 1800, { integer: true, label: "Pause nach Fehlversuch", unit: "Sekunden" }));
  if (values.deload_threshold !== undefined)
    set("deload_threshold", range(values.deload_threshold, 1, 20, { integer: true, label: "Deload-Schwelle" }));
  if (values.deload_percent !== undefined)
    set("deload_percent", range(values.deload_percent, 1, 90, { label: "Deload", unit: "%" }));
  return errors;
}

/**
 * Konvertiert die bereits geprüften Eingaben in das Datenformat der API.
 * @param {!Object} values Formularwerte der Progression.
 * @return {!Object} Trainingsvorgaben mit numerischen Werten und
 *     Progressionsart.
 */
export function progressionPayload(values) {
  const payload = {};
  for (const field of PROGRESSION_FIELDS) {
    if (values[field] === undefined) continue;
    payload[field] = field === "progression_type" ? values[field] : parseNumber(values[field]);
  }
  return payload;
}
