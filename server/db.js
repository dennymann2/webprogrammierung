/**
 * @fileoverview Öffnet die lokale SQLite-Datenbank und gleicht Schema und
 * Startdaten ab. Tests können über GAINMASTER_DB_PATH eine eigene Datenbank
 * wählen.
 */

import Database from "better-sqlite3";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { existsSync, mkdirSync } from "node:fs";
import { ROUTINE_DEFAULTS } from "./validators.js";
import { epley } from "./progression.js";
import { applyAnswer } from "./knowledge.js";
import { KNOWLEDGE_CARDS } from "./knowledge-cards.js";

// Bestehende Installationen behalten ihre Daten: Liegt noch eine liftin.db (Name vor
// der Umbenennung in Gainmaster) und keine gainmaster.db, wird sie weiterverwendet.
function defaultDatabasePath() {
  const serverDirectory = dirname(fileURLToPath(import.meta.url));
  const current = resolve(serverDirectory, "gainmaster.db");
  const previous = resolve(serverDirectory, "liftin.db");
  return !existsSync(current) && existsSync(previous) ? previous : current;
}
const databasePath =
  process.env.GAINMASTER_DB_PATH ||
  process.env.LIFTIN_DB_PATH ||
  defaultDatabasePath();
if (databasePath !== ":memory:")
  mkdirSync(dirname(resolve(databasePath)), { recursive: true });

/** Gemeinsame SQLite-Verbindung für Abfragen und Transaktionen der API. */
export const db = new Database(databasePath);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
db.pragma("busy_timeout = 5000");

db.exec(`
  CREATE TABLE IF NOT EXISTS programs (
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
    is_active INTEGER NOT NULL DEFAULT 0 CHECK(is_active IN (0,1)), next_routine_index INTEGER NOT NULL DEFAULT 0
  );
  CREATE UNIQUE INDEX IF NOT EXISTS one_active_program ON programs(is_active) WHERE is_active = 1;
  CREATE TABLE IF NOT EXISTS routines (
    id INTEGER PRIMARY KEY AUTOINCREMENT, program_id INTEGER NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
    name TEXT NOT NULL, day_order INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS exercises (
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL COLLATE NOCASE UNIQUE,
    muscle_group TEXT NOT NULL CHECK(muscle_group IN ('Chest','Back','Legs','Shoulders','Arms','Core')),
    equipment TEXT NOT NULL CHECK(equipment IN ('barbell','dumbbell','machine','cable','bodyweight')),
    bar_weight REAL NOT NULL DEFAULT 0 CHECK(bar_weight BETWEEN 0 AND 50)
  );
  CREATE TABLE IF NOT EXISTS routine_exercises (
    id INTEGER PRIMARY KEY AUTOINCREMENT, routine_id INTEGER NOT NULL REFERENCES routines(id) ON DELETE CASCADE,
    exercise_id INTEGER NOT NULL REFERENCES exercises(id), sort_order INTEGER NOT NULL DEFAULT 0,
    target_sets INTEGER NOT NULL DEFAULT 3 CHECK(target_sets BETWEEN 1 AND 15),
    target_reps_min INTEGER NOT NULL DEFAULT 8 CHECK(target_reps_min BETWEEN 1 AND 100),
    target_reps_max INTEGER NOT NULL DEFAULT 12 CHECK(target_reps_max BETWEEN target_reps_min AND 100),
    current_weight REAL NOT NULL DEFAULT 0 CHECK(current_weight BETWEEN 0 AND 500),
    rest_success_sec INTEGER NOT NULL DEFAULT 90, rest_fail_sec INTEGER NOT NULL DEFAULT 180,
    progression_type TEXT NOT NULL DEFAULT 'double' CHECK(progression_type IN ('linear','double','amrap','none')),
    weight_increment REAL NOT NULL DEFAULT 2.5 CHECK(weight_increment BETWEEN 0.5 AND 25),
    deload_threshold INTEGER NOT NULL DEFAULT 2, deload_percent REAL NOT NULL DEFAULT 10,
    failure_streak INTEGER NOT NULL DEFAULT 0, UNIQUE(routine_id,exercise_id)
  );
  CREATE TABLE IF NOT EXISTS workout_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT, routine_id INTEGER REFERENCES routines(id) ON DELETE SET NULL,
    routine_name TEXT NOT NULL, started_at TEXT NOT NULL, completed_at TEXT NOT NULL,
    duration_sec INTEGER NOT NULL, total_volume REAL NOT NULL, notes TEXT NOT NULL DEFAULT '',
    request_id TEXT UNIQUE, response_json TEXT
  );
  CREATE TABLE IF NOT EXISTS set_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT, workout_log_id INTEGER NOT NULL REFERENCES workout_logs(id) ON DELETE CASCADE,
    exercise_id INTEGER NOT NULL REFERENCES exercises(id), exercise_name TEXT NOT NULL,
    set_number INTEGER NOT NULL, set_type TEXT NOT NULL CHECK(set_type IN ('warmup','working','amrap','dropset')),
    weight REAL NOT NULL CHECK(weight BETWEEN 0 AND 500), target_reps INTEGER NOT NULL,
    completed_reps INTEGER NOT NULL CHECK(completed_reps BETWEEN 0 AND 100), rpe REAL,
    is_pr INTEGER NOT NULL DEFAULT 0 CHECK(is_pr IN (0,1)), UNIQUE(workout_log_id,exercise_id,set_number)
  );
  CREATE INDEX IF NOT EXISTS idx_workout_completed ON workout_logs(completed_at);
  CREATE INDEX IF NOT EXISTS idx_set_workout ON set_logs(workout_log_id);
  CREATE INDEX IF NOT EXISTS idx_set_exercise ON set_logs(exercise_id);

  -- Pausenwissen: Lernkarten, Lernstand je Karte und jede einzelne Antwort.
  CREATE TABLE IF NOT EXISTS knowledge_cards (
    id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT NOT NULL UNIQUE,
    topic TEXT NOT NULL CHECK(topic IN ('progression','hypertrophy','strength','technique','recovery')),
    exercise_id INTEGER REFERENCES exercises(id) ON DELETE SET NULL,
    muscle_group TEXT CHECK(muscle_group IS NULL OR muscle_group IN ('Chest','Back','Legs','Shoulders','Arms','Core')),
    trigger TEXT NOT NULL DEFAULT 'any' CHECK(trigger IN ('any','fail')),
    question TEXT NOT NULL CHECK(length(question) BETWEEN 10 AND 200),
    options_json TEXT NOT NULL CHECK(json_valid(options_json) AND json_array_length(options_json) BETWEEN 2 AND 4),
    correct_index INTEGER NOT NULL CHECK(correct_index BETWEEN 0 AND 3),
    explanation TEXT NOT NULL CHECK(length(explanation) BETWEEN 20 AND 600),
    source_type TEXT NOT NULL CHECK(source_type IN ('meta_analysis','study','position_stand','textbook')),
    source TEXT NOT NULL CHECK(length(source) BETWEEN 3 AND 160)
  );
  CREATE TABLE IF NOT EXISTS knowledge_progress (
    card_id INTEGER PRIMARY KEY REFERENCES knowledge_cards(id) ON DELETE CASCADE,
    box INTEGER NOT NULL CHECK(box BETWEEN 1 AND 5),
    correct_count INTEGER NOT NULL DEFAULT 0 CHECK(correct_count >= 0),
    wrong_count INTEGER NOT NULL DEFAULT 0 CHECK(wrong_count >= 0),
    last_correct INTEGER NOT NULL CHECK(last_correct IN (0,1)),
    last_answered_at TEXT NOT NULL, due_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS knowledge_answers (
    id INTEGER PRIMARY KEY AUTOINCREMENT, card_id INTEGER NOT NULL REFERENCES knowledge_cards(id) ON DELETE CASCADE,
    exercise_id INTEGER REFERENCES exercises(id) ON DELETE SET NULL,
    context TEXT NOT NULL CHECK(context IN ('rest','rest_fail','library')),
    workout_request_id TEXT, choice INTEGER NOT NULL CHECK(choice BETWEEN 0 AND 3),
    is_correct INTEGER NOT NULL CHECK(is_correct IN (0,1)),
    box_before INTEGER CHECK(box_before IS NULL OR box_before BETWEEN 1 AND 5),
    box_after INTEGER NOT NULL CHECK(box_after BETWEEN 1 AND 5),
    answered_at TEXT NOT NULL, request_id TEXT NOT NULL UNIQUE, response_json TEXT
  );
  -- Eine Karte zählt pro Training nur einmal.
  CREATE UNIQUE INDEX IF NOT EXISTS one_answer_per_card_per_training
    ON knowledge_answers(workout_request_id, card_id) WHERE workout_request_id IS NOT NULL;
  CREATE INDEX IF NOT EXISTS idx_answers_answered ON knowledge_answers(answered_at);
`);
// Umbenennung Liftin' → Gainmaster: den mitgelieferten Programmnamen in bestehenden Datenbanken nachziehen.
db.prepare("UPDATE programs SET name = ? WHERE name = ?").run(
  "Gainmaster Upper/Lower Split",
  "Liftin' Upper/Lower Split",
);
// Sachliche Beschreibungen statt Werbesätzen – nur, wenn der mitgelieferte Text noch unverändert ist.
const updateDescription = db.prepare("UPDATE programs SET description = ? WHERE description = ?");
updateDescription.run(
  "Drei Trainings pro Woche im Wechsel von Workout A und B, fünf Grundübungen mit 5 × 5 und linearer Steigerung.",
  "Drei Einheiten pro Woche. Fünf Grundübungen. Stärke, die bleibt.",
);
updateDescription.run(
  "Vier Trainingstage, Ober- und Unterkörper im Wechsel, Double Progression im Wiederholungsbereich.",
  "Vier Trainingstage mit Double Progression für ausgewogenen Muskelaufbau.",
);
// Älteren Datenbanken fehlt die Beschreibung für importierte Übungen.
if (
  !db
    .prepare("PRAGMA table_info(exercises)")
    .all()
    .some((column) => column.name === "description")
)
  db.exec(
    "ALTER TABLE exercises ADD COLUMN description TEXT NOT NULL DEFAULT ''",
  );

const joinedExercises =
  db.prepare(`SELECT re.*, e.name, e.muscle_group, e.equipment, e.bar_weight
  FROM routine_exercises re JOIN exercises e ON e.id = re.exercise_id WHERE re.routine_id = ? ORDER BY re.sort_order, re.id`);

/**
 * Lädt eine Routine mit den Übungsdaten in Trainingsreihenfolge.
 * @param {number} id Primärschlüssel der Routine.
 * @return {?Object} Routine mit Vorgaben oder null bei unbekannter ID.
 */
export function getRoutine(id) {
  const routine = db.prepare("SELECT * FROM routines WHERE id = ?").get(id);
  return routine ? { ...routine, exercises: joinedExercises.all(id) } : null;
}

/**
 * Lädt die Programme mit ihren nach Trainingstag sortierten Routinen.
 * @return {!Array<!Object>} Programme in aufsteigender ID-Reihenfolge.
 */
export function getPrograms() {
  return db
    .prepare("SELECT * FROM programs ORDER BY id")
    .all()
    .map((program) => ({
      ...program,
      is_active: Boolean(program.is_active),
      routines: db
        .prepare(
          "SELECT id FROM routines WHERE program_id = ? ORDER BY day_order, id",
        )
        .all(program.id)
        .map((row) => getRoutine(row.id)),
    }));
}
const workoutSets = db.prepare(
  "SELECT * FROM set_logs WHERE workout_log_id = ? ORDER BY id",
);

/**
 * Lädt ein abgeschlossenes Training einschließlich der damals erfassten Sätze.
 * @param {number} id ID des Trainingsprotokolls.
 * @return {?Object} Training mit Rekordmarkierungen oder null bei unbekannter
 *     ID.
 */
export function getWorkout(id) {
  const row = db
    .prepare(
      "SELECT id, routine_id, routine_name, started_at, completed_at, duration_sec, total_volume, notes, request_id FROM workout_logs WHERE id = ?",
    )
    .get(id);
  return row
    ? {
        ...row,
        sets: workoutSets
          .all(id)
          .map((set) => ({ ...set, is_pr: Boolean(set.is_pr) })),
      }
    : null;
}

/**
 * Lädt die Historie mit allen Satzprotokollen.
 * @return {!Array<!Object>} Trainings nach Abschlusszeit, neuestes zuerst.
 */
export function getWorkouts() {
  return db
    .prepare("SELECT id FROM workout_logs ORDER BY completed_at DESC, id DESC")
    .all()
    .map(({ id }) => getWorkout(id));
}

// Neue Übungsvorgaben beginnen immer ohne Fehlversuche. Die Spalten sind
// fest vorgegeben, alle vom Benutzer beeinflussbaren Werte werden gebunden.
export const insertConfig = db.prepare(`
  INSERT INTO routine_exercises (
    routine_id, exercise_id, sort_order, target_sets, target_reps_min,
    target_reps_max, current_weight, rest_success_sec, rest_fail_sec,
    progression_type, weight_increment, deload_threshold, deload_percent, failure_streak
  ) VALUES (
    @routine_id, @exercise_id, @sort_order, @target_sets, @target_reps_min,
    @target_reps_max, @current_weight, @rest_success_sec, @rest_fail_sec,
    @progression_type, @weight_increment, @deload_threshold, @deload_percent, 0
  )
`);

/**
 * Speichert Routine und Übungsvorgaben in einer Transaktion. Ohne vorgegebene
 * Position wird die Routine ans Programm angehängt.
 * @param {!Object} data Geprüfter Name, Programm-ID, Übungen und optional
 *     day_order.
 * @return {!Object} Gespeicherte Routine mit den neu vergebenen IDs.
 */
export const createRoutine = db.transaction((data) => {
  const max = db
    .prepare(
      "SELECT COALESCE(MAX(day_order), -1) AS last FROM routines WHERE program_id = ?",
    )
    .get(data.program_id);
  const routineId = Number(
    db
      .prepare(
        "INSERT INTO routines(program_id, name, day_order) VALUES (?, ?, ?)",
      )
      .run(data.program_id, data.name, data.day_order ?? max.last + 1)
      .lastInsertRowid,
  );
  data.exercises.forEach((exercise, sort_order) =>
    insertConfig.run({
      ...ROUTINE_DEFAULTS,
      ...exercise,
      failure_streak: 0,
      routine_id: routineId,
      sort_order,
    }),
  );
  return getRoutine(routineId);
});

/**
 * Legt das Programm und alle Routinen gemeinsam an. Das bisher aktive Programm
 * bleibt ausgewählt.
 * @param {!Object} data Name, optionale Beschreibung und geordnete Routinen.
 * @return {!Object} Neu angelegtes, zunächst inaktives Programm.
 */
export const createProgram = db.transaction((data) => {
  const id = Number(
    db
      .prepare(
        "INSERT INTO programs(name,description,is_active,next_routine_index) VALUES (?,?,0,0)",
      )
      .run(data.name, data.description || "").lastInsertRowid,
  );
  data.routines.forEach((routine, day_order) =>
    createRoutine({ ...routine, program_id: id, day_order }),
  );
  return getPrograms().find((program) => program.id === id);
});

function seed() {
  const catalog = [
    ["Squat", "Legs", "barbell", 20],
    ["Bench Press", "Chest", "barbell", 20],
    ["Deadlift", "Back", "barbell", 20],
    ["Overhead Press", "Shoulders", "barbell", 20],
    ["Barbell Row", "Back", "barbell", 20],
    ["Pull-ups", "Back", "bodyweight", 0],
    ["Incline Dumbbell Press", "Chest", "dumbbell", 0],
    ["Romanian Deadlift", "Legs", "barbell", 20],
    ["Lat Pulldown", "Back", "cable", 0],
    ["Leg Press", "Legs", "machine", 0],
    ["Lateral Raise", "Shoulders", "dumbbell", 0],
    ["Barbell Curl", "Arms", "barbell", 20],
  ];
  const insertExercise = db.prepare(
    "INSERT INTO exercises(name,muscle_group,equipment,bar_weight) VALUES (?,?,?,?)",
  );
  catalog.forEach((exercise) => insertExercise.run(...exercise));
  const linear = (exercise_id, current_weight, target_sets = 5) => ({
    exercise_id,
    current_weight,
    target_sets,
    target_reps_min: 5,
    target_reps_max: 5,
    progression_type: "linear",
    weight_increment: 2.5,
    rest_success_sec: 90,
    rest_fail_sec: 180,
  });
  const double = (
    exercise_id,
    current_weight,
    min = 8,
    max = 12,
    sets = 3,
  ) => ({
    exercise_id,
    current_weight,
    target_sets: sets,
    target_reps_min: min,
    target_reps_max: max,
    progression_type: "double",
    weight_increment: exercise_id === 11 ? 0.5 : 2.5,
  });
  const stronglifts = createProgram({
    name: "StrongLifts 5x5",
    description:
      "Drei Trainings pro Woche im Wechsel von Workout A und B, fünf Grundübungen mit 5 × 5 und linearer Steigerung.",
    routines: [
      {
        name: "Workout A · Squat & Bench",
        exercises: [linear(1, 85), linear(2, 57.5), linear(5, 55)],
      },
      {
        name: "Workout B · Deadlift & OHP",
        exercises: [
          linear(1, 85),
          linear(4, 40),
          { ...linear(3, 90, 1), weight_increment: 5 },
        ],
      },
    ],
  });
  db.prepare("UPDATE programs SET is_active = 1 WHERE id = ?").run(
    stronglifts.id,
  );
  createProgram({
    name: "Gainmaster Upper/Lower Split",
    description:
      "Vier Trainingstage, Ober- und Unterkörper im Wechsel, Double Progression im Wiederholungsbereich.",
    routines: [
      {
        name: "Upper A · Strength",
        exercises: [
          double(2, 55, 6, 10, 4),
          double(5, 50),
          double(4, 32.5),
          double(6, 0, 5, 10),
          double(12, 25, 10, 15),
        ],
      },
      {
        name: "Lower A · Squat",
        exercises: [
          double(1, 70, 6, 10, 4),
          double(8, 60),
          double(10, 120, 10, 15),
        ],
      },
      {
        name: "Upper B · Hypertrophy",
        exercises: [
          double(7, 22.5),
          double(9, 50),
          double(11, 7.5, 12, 20),
          double(5, 45, 10, 15),
          double(12, 22.5, 10, 15),
        ],
      },
      {
        name: "Lower B · Hinge",
        exercises: [
          double(3, 80, 5, 8),
          double(10, 130, 10, 15, 4),
          double(8, 55, 10, 12),
        ],
      },
    ],
  });

  const insertWorkout = db.prepare(
    "INSERT INTO workout_logs(routine_id,routine_name,started_at,completed_at,duration_sec,total_volume,notes) VALUES (?,?,?,?,?,?,?)",
  );
  const insertSet = db.prepare(
    "INSERT INTO set_logs(workout_log_id,exercise_id,exercise_name,set_number,set_type,weight,target_reps,completed_reps,rpe,is_pr) VALUES (?,?,?,?,?,?,?,?,?,?)",
  );
  const records = new Map();
  const daysAgo = [26, 23, 19, 16, 12, 9, 5, 2];
  daysAgo.forEach((days, index) => {
    const routine = stronglifts.routines[index % 2];
    const start = new Date();
    start.setDate(start.getDate() - days);
    start.setHours(index % 2 ? 18 : 17, index % 2 ? 15 : 40, 0, 0);
    const duration = (index % 2 ? 43 : 54) * 60 + index * 47;
    const completion = new Date(start.getTime() + duration * 1000);
    const cycle = Math.floor(index / 2);
    const weights = {
      1: 65 + index * 2.5,
      2: 47.5 + cycle * 2.5,
      3: 72.5 + cycle * 5,
      4: 30 + cycle * 2.5,
      5: 45 + cycle * 2.5,
    };
    const sets = [];
    routine.exercises.forEach((exercise) => {
      const weight = weights[exercise.exercise_id];
      const warmupWeight = Math.max(20, Math.round((weight * 0.5) / 2.5) * 2.5);
      sets.push({
        exercise,
        set_number: 1,
        set_type: "warmup",
        weight: warmupWeight,
        reps: 8,
        rpe: 4,
        is_pr: 0,
      });
      for (let set = 0; set < exercise.target_sets; set++) {
        const reps =
          index === 2 && exercise.exercise_id === 2 && set === 4 ? 4 : 5;
        const estimatedMax = epley(weight, reps);
        const is_pr =
          estimatedMax > (records.get(exercise.exercise_id) || 0) + 1e-8
            ? 1
            : 0;
        if (is_pr) records.set(exercise.exercise_id, estimatedMax);
        sets.push({
          exercise,
          set_number: set + 2,
          set_type: "working",
          weight,
          reps,
          rpe: Math.min(9, 7 + set * 0.25 + (index % 3) * 0.5),
          is_pr,
        });
      }
    });
    const totalVolume = sets
      .filter((set) => set.set_type !== "warmup")
      .reduce((sum, set) => sum + set.weight * set.reps, 0);
    const notes = {
      2: "Letzter Banksatz war schwer – nächstes Mal wiederholen.",
      7: "Guter Fokus heute. Technik fühlt sich stabil an.",
    };
    const workoutId = Number(
      insertWorkout.run(
        routine.id,
        routine.name,
        start.toISOString(),
        completion.toISOString(),
        duration,
        totalVolume,
        notes[index] ?? "",
      ).lastInsertRowid,
    );
    sets.forEach((set) =>
      insertSet.run(
        workoutId,
        set.exercise.exercise_id,
        set.exercise.name,
        set.set_number,
        set.set_type,
        set.weight,
        set.set_type === "warmup" ? 8 : 5,
        set.reps,
        set.rpe,
        set.is_pr,
      ),
    );
  });
}

/**
 * Mitgelieferte Karten bei jedem Start abgleichen (nach slug): Neue Karten kommen
 * auch in bestehende Datenbanken, Korrekturen am Text werden übernommen, der
 * Lernstand bleibt erhalten, weil er an der Karten-ID hängt.
 */
function syncKnowledgeCards() {
  const exerciseId = db.prepare("SELECT id FROM exercises WHERE name = ?");
  const upsert = db.prepare(`INSERT INTO knowledge_cards
    (slug, topic, exercise_id, muscle_group, trigger, question, options_json, correct_index, explanation, source_type, source)
    VALUES (@slug, @topic, @exercise_id, @muscle_group, @trigger, @question, @options_json, @correct_index, @explanation, @source_type, @source)
    ON CONFLICT(slug) DO UPDATE SET topic = excluded.topic, exercise_id = excluded.exercise_id,
      muscle_group = excluded.muscle_group, trigger = excluded.trigger, question = excluded.question,
      options_json = excluded.options_json, correct_index = excluded.correct_index,
      explanation = excluded.explanation, source_type = excluded.source_type, source = excluded.source`);
  for (const card of KNOWLEDGE_CARDS)
    upsert.run({
      slug: card.slug,
      topic: card.topic,
      exercise_id: card.exercise ? (exerciseId.get(card.exercise)?.id ?? null) : null,
      muscle_group: card.muscle_group,
      trigger: card.trigger,
      question: card.question,
      options_json: JSON.stringify(card.options),
      correct_index: card.correct_index,
      explanation: card.explanation,
      source_type: card.source_type,
      source: card.source,
    });
}

/**
 * Erzeugt für die Beispieldaten reproduzierbare Antworten. Die Lernstufen
 * berechnet dieselbe Funktion wie bei einer echten Antwort.
 */
function seedKnowledgeAnswers() {
  const cards = db.prepare("SELECT id, correct_index, options_json FROM knowledge_cards ORDER BY id").all();
  const trainings = db.prepare("SELECT request_id, completed_at FROM workout_logs ORDER BY completed_at").all();
  const progress = new Map();
  const insertAnswer = db.prepare(`INSERT INTO knowledge_answers
    (card_id, exercise_id, context, workout_request_id, choice, is_correct, box_before, box_after, answered_at, request_id)
    VALUES (?, NULL, 'rest', ?, ?, ?, ?, ?, ?, ?)`);
  // Fest vorgegebenes Muster statt Zufall: reproduzierbar, rund 80 % richtig.
  const wrong = new Set([2, 7, 11, 16, 21]);
  let answerIndex = 0;
  trainings.forEach((training, day) => {
    for (let slot = 0; slot < 3; slot += 1) {
      // Karten 0–5 kommen an mehreren Tagen dran und steigen dadurch in höhere Stufen.
      const card = cards[(day * 3 + slot) % 6 + (day >= 4 ? slot * 6 : 0)];
      if (!card) continue;
      const correct = !wrong.has(answerIndex);
      const options = JSON.parse(card.options_json);
      const choice = correct ? card.correct_index : (card.correct_index + 1) % options.length;
      const before = progress.get(card.id) ?? null;
      const after = applyAnswer(before, correct, training.completed_at);
      progress.set(card.id, after);
      insertAnswer.run(card.id, training.request_id, choice, correct ? 1 : 0, before?.box ?? null, after.box, training.completed_at, `seed-answer-${answerIndex + 1}`);
      answerIndex += 1;
    }
  });
  const saveProgress = db.prepare(`INSERT INTO knowledge_progress
    (card_id, box, correct_count, wrong_count, last_correct, last_answered_at, due_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)`);
  for (const [cardId, value] of progress)
    saveProgress.run(cardId, value.box, value.correct_count, value.wrong_count, value.last_correct, value.last_answered_at, value.due_at);
}

const freshDatabase = db.prepare("SELECT COUNT(*) AS count FROM programs").get().count === 0;
db.transaction(() => {
  if (freshDatabase) seed();
  syncKnowledgeCards();
  if (freshDatabase) seedKnowledgeAnswers();
})();

export default db;
