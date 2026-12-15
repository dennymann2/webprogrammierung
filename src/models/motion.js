/**
 * @fileoverview Zeitlicher Ablauf einer Wiederholung. Wie im Training dauert
 * die nachgebende (exzentrische) Phase länger als die überwindende
 * (konzentrische), und an den Umkehrpunkten hält die Bewegung kurz an. Das
 * Modul lädt kein Three.js, damit die Wiedergabe ohne Szene planbar bleibt.
 */

// Startphase, ob die erste Bewegung überwindend ist, Dauer der ersten
// Bewegung, Halt, Dauer des Rückwegs und Halt in Sekunden. Die Phase 0 bis 1
// entspricht der Posenfunktion in athlete.js.
const repetitions = {
  "Squat": [0, false, 2, .35, 1.3, .7],
  "Bench Press": [0, false, 1.9, .4, 1.2, .6],
  "Deadlift": [1, true, 1.5, .6, 1.6, .7],
  "Overhead Press": [0, true, 1.3, .5, 1.7, .5],
  "Barbell Row": [0, true, 1, .45, 1.6, .45],
  "Pull-ups": [0, true, 1.4, .4, 1.9, .6],
  "Incline Dumbbell Press": [0, false, 1.9, .4, 1.2, .6],
  "Romanian Deadlift": [0, false, 2.2, .35, 1.4, .6],
  "Lat Pulldown": [0, true, 1.1, .45, 1.8, .45],
  "Leg Press": [0, false, 2, .35, 1.3, .6],
  "Lateral Raise": [0, true, 1.3, .35, 1.9, .45],
  "Barbell Curl": [0, true, 1.1, .35, 1.9, .45],
};

// Überwindend: kräftiges Anfahren und Abbremsen vor dem Umkehrpunkt.
const drive = u => u < .5 ? 2*u*u : 1 - 2*(1 - u)**2;
// Nachgebend: gleichmäßig kontrolliert mit weichem Ein- und Auslauf.
const control = u => (1 - Math.cos(Math.PI * u)) / 2;

/**
 * Beschreibt den Ablauf einer Wiederholung für eine Übung.
 * @param {string} name Übungsname aus dem Katalog.
 * @return {{duration: number, at: function(number): number,
 *     timeOf: function(number): number}} Dauer eines Zyklus in Sekunden,
 *     Phase zu einem Zeitpunkt und Zeitpunkt auf der ersten Bewegung, an dem
 *     eine Phase erreicht ist.
 */
export function repetition(name) {
  const [start, lift, out, peak, back, rest] = repetitions[name] ?? [0, false, 1.6, .4, 1.6, .4];
  const away = u => start ? 1 - u : u;
  const first = lift ? drive : control, second = lift ? control : drive;
  const duration = out + peak + back + rest;
  function at(seconds) {
    let time = ((seconds % duration) + duration) % duration;
    if (time < out) return away(first(time / out));
    time -= out;
    if (time < peak) return away(1);
    time -= peak;
    if (time < back) return away(1 - second(time / back));
    return away(0);
  }
  function timeOf(phase) {
    const target = Math.min(1, Math.max(0, start ? 1 - phase : phase));
    // Die Kurven steigen monoton, deshalb genügt eine Intervallhalbierung.
    let low = 0, high = 1;
    for (let i = 0; i < 30; i++) {
      const mid = (low + high) / 2;
      if (first(mid) < target) low = mid; else high = mid;
    }
    return (low + high) / 2 * out;
  }
  return {duration, at, timeOf};
}
