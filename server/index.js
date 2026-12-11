import "dotenv/config";
import express from "express";
import { fileURLToPath } from "node:url";
import { resolve, dirname } from "node:path";
import { existsSync } from "node:fs";
import db, {
  getPrograms,
  getRoutine,
  getWorkout,
  getWorkouts,
  createRoutine,
} from "./db.js";
import {
  ROUTINE_DEFAULTS,
  validateExercise,
  validateRoutine,
  validateRoutineExercise,
  validateWorkout,
  routeId,
  positiveId,
} from "./validators.js";
import { evaluateProgression, epley, sharesProgression } from "./progression.js";
import { externalRouter } from "./external.js";
import { knowledgeRouter, knowledgeSummary } from "./knowledge-routes.js";

/**
 * Express-API von Gainmaster.
 *
 * Alle Datenbankzugriffe laufen über better-sqlite3. Die Bibliothek arbeitet
 * synchron: Eine Anfrage blockiert die DB nur für Millisekunden, und
 * Transaktionen können als normale Funktionen geschrieben werden – ohne
 * await-Lücken, in denen eine zweite Anfrage den halbfertigen Zustand sähe.
 */
export const app = express();
// Kein "X-Powered-By: Express" – verrät unnötig den Technologie-Stack.
app.disable("x-powered-by");

// DNS-Rebinding-Schutz: Eine fremde Domain, die auf 127.0.0.1 zeigt, schickt
// ihren eigenen Host-Header mit – und würde die Origin-Prüfung unten bestehen.
// Deshalb nur Anfragen an bekannte lokale Hostnamen annehmen. Wer den Server
// bewusst im Netz freigibt (HOST=0.0.0.0), schaltet die Prüfung damit ab.
const exposedToNetwork = ["0.0.0.0", "::"].includes(process.env.HOST);
const allowedHosts = new Set(["localhost", "127.0.0.1", "[::1]", process.env.HOST].filter(Boolean));
app.use((req, res, next) => {
  if (exposedToNetwork) return next();
  let hostname = "";
  try {
    hostname = new URL(`http://${req.headers.host}`).hostname;
  } catch {
    // Ungültiger Host-Header: unten abgelehnt.
  }
  if (allowedHosts.has(hostname)) return next();
  return res.status(421).json({ errors: { host: "Unbekannter Host. Die App ist nur lokal erreichbar." } });
});

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "same-origin");
  // Die gebaute SPA lädt nur eigene Dateien (Schriften sind gebündelt). Eingebettet
  // werden darf sie nirgends – das verhindert Clickjacking auf Löschen/Aktivieren.
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  );
  if (req.path.startsWith("/api/")) res.setHeader("Cache-Control", "no-store");
  // Lokale Ein-Personen-App ohne Login: Ohne diese Prüfung könnte jede fremde
  // Website per fetch() an http://localhost:3001 Daten schreiben (CSRF).
  // Schreibende Anfragen sind deshalb nur vom eigenen Host bzw. localhost erlaubt.
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && req.headers.origin) {
    try {
      const origin = new URL(req.headers.origin);
      const requestHost = new URL(`http://${req.headers.host}`).hostname;
      if (
        origin.hostname !== requestHost &&
        !(
          ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname) &&
          ["localhost", "127.0.0.1", "[::1]"].includes(requestHost)
        )
      ) {
        return res
          .status(403)
          .json({
            errors: {
              origin: "Anfragen von fremden Websites sind nicht erlaubt.",
            },
          });
      }
    } catch {
      return res
        .status(403)
        .json({ errors: { origin: "Ungültiger Anfrageursprung." } });
    }
  }
  next();
});
// Größenlimit schützt vor absichtlich riesigen Anfragen, die den Prozess blockieren würden.
app.use(express.json({ limit: "256kb" }));

function invalid(res, errors) {
  return res.status(400).json({ errors });
}
function validId(req, res) {
  const id = routeId(req.params.id);
  if (!id) invalid(res, { id: "Die ID muss eine positive ganze Zahl sein." });
  return id;
}
function notFound(res, resource) {
  return res
    .status(404)
    .json({ errors: { id: `${resource} wurde nicht gefunden.` } });
}
// Fachlicher Fehler mit Feld-Meldungen. Wird er in einer Transaktion geworfen,
// rollt SQLite alles zurück; die Fehler-Middleware am Ende macht daraus HTTP 400/409.
class RequestError extends Error {
  constructor(errors, status = 400, extra = {}) {
    super("Ungültige Anfrage");
    this.errors = errors;
    this.status = status;
    this.extra = extra;
  }
}

// Prepared Statements werden einmal kompiliert und dann wiederverwendet. Die
// Werte gehen als Parameter (?) hinein, nie per String-Verkettung – das
// schließt SQL-Injection aus.
// Dieselbe Übung in anderen Routinen des Programms (ohne die übergebene Konfiguration).
const programSiblings = db.prepare(`SELECT re.* FROM routine_exercises re
  JOIN routines r ON r.id = re.routine_id
  WHERE r.program_id = ? AND re.exercise_id = ? AND re.id != ?`);
const updateProgressionState = db.prepare(
  "UPDATE routine_exercises SET current_weight = ?, failure_streak = ? WHERE id = ?",
);
function linkedConfigs(programId, config) {
  return programSiblings
    .all(programId, config.exercise_id, config.id)
    .filter((sibling) => sharesProgression(sibling, config));
}

// Doppelte Namen erkennen, auch bei Umlauten: SQLites NOCASE faltet nur ASCII
// („Ärm“ ≠ „ärm“). Der Katalog ist klein, daher wird in JavaScript verglichen.
const allExerciseNames = db.prepare("SELECT id, name FROM exercises");
const exerciseByName = {
  get: (name) => {
    const key = name.toLocaleLowerCase("de");
    return allExerciseNames.all().find((exercise) => exercise.name.toLocaleLowerCase("de") === key);
  },
};
const exerciseById = db.prepare("SELECT * FROM exercises WHERE id = ?");
function insertExercise(data) {
  const result = db
    .prepare(
      "INSERT INTO exercises(name,muscle_group,equipment,bar_weight,description) VALUES (@name,@muscle_group,@equipment,@bar_weight,@description)",
    )
    .run(data);
  return exerciseById.get(result.lastInsertRowid);
}
// Eine manuelle Gewichtsänderung auf alle Konfigurationen mit geteilter Progression übertragen.
function syncLinkedWeights(programId, config) {
  for (const sibling of linkedConfigs(programId, config))
    updateProgressionState.run(
      config.current_weight,
      config.failure_streak,
      sibling.id,
    );
}
const configColumns = Object.keys(ROUTINE_DEFAULTS).filter(
  (key) => key !== "failure_streak",
);
const updateConfig = db.prepare(
  `UPDATE routine_exercises SET ${configColumns.map((key) => `${key}=@${key}`).join(", ")}, sort_order=@sort_order WHERE id=@id`,
);
const insertConfig = db.prepare(
  `INSERT INTO routine_exercises (routine_id, exercise_id, sort_order, failure_streak, ${configColumns.join(",")})
  VALUES (@routine_id, @exercise_id, @sort_order, 0, ${configColumns.map((key) => `@${key}`).join(",")})`,
);

app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
app.get("/api/bootstrap", (_req, res) => {
  const programs = getPrograms();
  res.json({
    programs,
    // Flache Routinenliste zusätzlich zur Verschachtelung in den Programmen.
    routines: programs.flatMap((program) => program.routines),
    exercises: db.prepare("SELECT * FROM exercises ORDER BY id").all(),
    workouts: getWorkouts(),
    knowledge: knowledgeSummary(),
  });
});
app.get("/api/workouts/:id", (req, res) => {
  const id = validId(req, res);
  if (!id) return;
  const workout = getWorkout(id);
  return workout ? res.json(workout) : notFound(res, "Das Training");
});
app.get("/api/analytics", (_req, res) => {
  const workouts = getWorkouts();
  const records = db
    .prepare(
      `SELECT exercise_id, exercise_name,
    MAX(weight * (1 + completed_reps / 30.0)) AS estimated_1rm,
    MAX(weight) AS max_weight FROM set_logs WHERE set_type != 'warmup' AND completed_reps > 0 GROUP BY exercise_id`,
    )
    .all();
  res.json({
    workouts,
    records,
    totalVolume: workouts.reduce(
      (sum, workout) => sum + workout.total_volume,
      0,
    ),
  });
});

app.post("/api/exercises", (req, res) => {
  const { data, errors } = validateExercise(req.body);
  if (Object.keys(errors).length) return invalid(res, errors);
  if (exerciseByName.get(data.name))
    return invalid(res, {
      name: "Eine Übung mit diesem Namen existiert bereits.",
    });
  res.status(201).json(insertExercise(data));
});
app.post("/api/routines", (req, res) => {
  const { data, errors } = validateRoutine(req.body);
  if (Object.keys(errors).length) return invalid(res, errors);
  if (!db.prepare("SELECT id FROM programs WHERE id = ?").get(data.program_id))
    return invalid(res, {
      program_id: "Das gewählte Programm existiert nicht.",
    });
  data.exercises.forEach((exercise, index) => {
    if (
      !db
        .prepare("SELECT id FROM exercises WHERE id = ?")
        .get(exercise.exercise_id)
    )
      errors[`exercises.${index}.exercise_id`] =
        "Die gewählte Übung existiert nicht.";
  });
  if (Object.keys(errors).length) return invalid(res, errors);
  const created = db.transaction(() => {
    const routine = createRoutine(data);
    // Wie bei PUT: Eine neue Routine mit geteilter linearer Progression gibt
    // ihr Gewicht an die Schwester-Routinen weiter. Sonst überschriebe das
    // nächste Training einer Schwester still das hier eingetragene Gewicht.
    for (const config of routine.exercises)
      syncLinkedWeights(routine.program_id, config);
    return routine;
  })();
  res.status(201).json(created);
});
// Komplette Routinenbearbeitung: umbenennen, umsortieren, ändern, hinzufügen und
// entfernen in einem Schritt und in einer Transaktion. Beibehaltene Übungen
// behalten ihren Fehlversuchszähler; die Trainingshistorie bleibt unberührt.
app.put("/api/routines/:id", (req, res) => {
  const id = validId(req, res);
  if (!id) return;
  const routine = getRoutine(id);
  if (!routine) return notFound(res, "Die Routine");
  const { data, errors } = validateRoutine(req.body, { requireProgram: false });
  if (Object.keys(errors).length) return invalid(res, errors);
  data.exercises.forEach((exercise, index) => {
    if (!exerciseById.get(exercise.exercise_id))
      errors[`exercises.${index}.exercise_id`] =
        "Die gewählte Übung existiert nicht.";
  });
  if (Object.keys(errors).length) return invalid(res, errors);
  db.transaction(() => {
    db.prepare("UPDATE routines SET name = ? WHERE id = ?").run(data.name, id);
    const existing = new Map(
      routine.exercises.map((exercise) => [exercise.exercise_id, exercise]),
    );
    const kept = new Set(data.exercises.map((exercise) => exercise.exercise_id));
    for (const exercise of routine.exercises)
      if (!kept.has(exercise.exercise_id))
        db.prepare("DELETE FROM routine_exercises WHERE id = ?").run(
          exercise.id,
        );
    data.exercises.forEach((exercise, sort_order) => {
      const previous = existing.get(exercise.exercise_id);
      let configId = previous?.id;
      if (previous) updateConfig.run({ ...exercise, sort_order, id: previous.id });
      else
        configId = Number(
          insertConfig.run({ ...exercise, sort_order, routine_id: id })
            .lastInsertRowid,
        );
      syncLinkedWeights(routine.program_id, {
        ...exercise,
        id: configId,
        failure_streak: previous?.failure_streak ?? 0,
      });
    });
  })();
  res.json(getRoutine(id));
});
// Eine Übung an eine Routine anhängen: einen Katalogeintrag oder eine neue
// eigene Übung, die in derselben Transaktion angelegt wird.
app.post("/api/routines/:id/exercises", (req, res) => {
  const id = validId(req, res);
  if (!id) return;
  const routine = getRoutine(id);
  if (!routine) return notFound(res, "Die Routine");
  const body = req.body && typeof req.body === "object" ? req.body : {};
  const { exercise: custom, ...config } = body;
  const result = validateRoutineExercise(config);
  const errors = { ...result.errors };
  let newExercise = null;
  if (custom !== undefined) {
    delete errors.exercise_id;
    const validated = validateExercise(custom);
    for (const [key, value] of Object.entries(validated.errors))
      errors[`exercise.${key}`] = value;
    // Kein Objekt übergeben → validateExercise liefert nur errors, kein data.
    if (validated.data && !validated.errors.name && exerciseByName.get(validated.data.name))
      errors["exercise.name"] = "Eine Übung mit diesem Namen existiert bereits.";
    newExercise = validated.data;
  } else if (!errors.exercise_id) {
    if (!positiveId(config.exercise_id) || !exerciseById.get(config.exercise_id))
      errors.exercise_id = "Die gewählte Übung existiert nicht.";
    else if (
      routine.exercises.some((item) => item.exercise_id === config.exercise_id)
    )
      errors.exercise_id = "Diese Übung ist bereits Teil der Routine.";
  }
  if (Object.keys(errors).length) return invalid(res, errors);
  db.transaction(() => {
    const exercise_id = newExercise
      ? insertExercise(newExercise).id
      : result.data.exercise_id;
    const configId = Number(
      insertConfig.run({
        ...result.data,
        exercise_id,
        routine_id: id,
        sort_order: routine.exercises.length,
      }).lastInsertRowid,
    );
    syncLinkedWeights(routine.program_id, {
      ...result.data,
      exercise_id,
      id: configId,
      failure_streak: 0,
    });
  })();
  res.status(201).json(getRoutine(id));
});
app.patch("/api/routine-exercises/:id", (req, res) => {
  const id = validId(req, res);
  if (!id) return;
  const existing = db
    .prepare("SELECT * FROM routine_exercises WHERE id = ?")
    .get(id);
  if (!existing) return notFound(res, "Die Routineübung");
  const { data, errors } = validateRoutineExercise(req.body, existing);
  if (Object.keys(errors).length) return invalid(res, errors);
  db.transaction(() => {
    db.prepare(
      `UPDATE routine_exercises SET target_sets=@target_sets, target_reps_min=@target_reps_min,
      target_reps_max=@target_reps_max, current_weight=@current_weight, rest_success_sec=@rest_success_sec,
      rest_fail_sec=@rest_fail_sec, progression_type=@progression_type, weight_increment=@weight_increment,
      deload_threshold=@deload_threshold, deload_percent=@deload_percent WHERE id=@id`,
    ).run({ ...data, id });
    // Eine geteilte lineare Übung behält im ganzen Programm ein Arbeitsgewicht.
    const { program_id } = db
      .prepare("SELECT program_id FROM routines WHERE id = ?")
      .get(existing.routine_id);
    syncLinkedWeights(program_id, {
      ...data,
      id,
      exercise_id: existing.exercise_id,
    });
  })();
  res.json(
    getRoutine(existing.routine_id).exercises.find(
      (exercise) => exercise.id === id,
    ),
  );
});
app.post("/api/programs/:id/activate", (req, res) => {
  const id = validId(req, res);
  if (!id) return;
  if (!db.prepare("SELECT id FROM programs WHERE id = ?").get(id))
    return notFound(res, "Das Programm");
  // Beide UPDATEs in einer Transaktion: Es gibt nie einen Moment mit null oder zwei aktiven Programmen.
  db.transaction(() => {
    db.prepare("UPDATE programs SET is_active = 0 WHERE is_active = 1").run();
    db.prepare("UPDATE programs SET is_active = 1 WHERE id = ?").run(id);
  })();
  res.json(getPrograms().find((program) => program.id === id));
});
app.delete("/api/routines/:id", (req, res) => {
  const id = validId(req, res);
  if (!id) return;
  const routine = getRoutine(id);
  if (!routine) return notFound(res, "Die Routine");
  const order = db
    .prepare("SELECT id FROM routines WHERE program_id = ? ORDER BY day_order, id")
    .all(routine.program_id)
    .map((row) => row.id);
  if (order.length <= 1)
    return invalid(res, {
      routine: "Die letzte Routine eines Programms kann nicht gelöscht werden.",
    });
  db.transaction(() => {
    const { next_routine_index: next } = db
      .prepare("SELECT next_routine_index FROM programs WHERE id = ?")
      .get(routine.program_id);
    // „Als Nächstes“ soll auf dieselbe Routine zeigen wie vorher: Liegt die
    // gelöschte davor, rückt alles eine Position nach vorn. War sie selbst die
    // nächste, ist es danach ihre Nachfolgerin (am Ende: wieder die erste).
    const removed = order.indexOf(id);
    const shifted = removed < next % order.length ? next - 1 : next;
    db.prepare("DELETE FROM routines WHERE id = ?").run(id);
    db.prepare("UPDATE programs SET next_routine_index = ? WHERE id = ?").run(
      shifted % (order.length - 1),
      routine.program_id,
    );
  })();
  res.status(204).end();
});

function workoutRequestFingerprint(data) {
  // Kanonische Form der tatsächlich gespeicherten Eingabe. Ein erneuter Versuch
  // mit anders sortierten Sätzen ist in Ordnung; dieselbe request_id mit
  // anderen Ergebnissen darf aber nie still Änderungen verschlucken.
  return JSON.stringify({
    routine_id: data.routine_id,
    started_at: data.started_at,
    notes: data.notes,
    sets: data.sets
      .map((set) => ({
        exercise_id: set.exercise_id,
        set_number: set.set_number,
        set_type: set.set_type,
        weight: set.weight,
        target_reps: set.target_reps,
        completed_reps: set.completed_reps,
        rpe: set.rpe ?? null,
      }))
      .sort(
        (a, b) => a.exercise_id - b.exercise_id || a.set_number - b.set_number,
      ),
  });
}

/**
 * Trainingsabschluss mit Auto-Progression – das Herzstück der API.
 *
 * `db.transaction(fn)` von better-sqlite3 führt fn zwischen BEGIN und COMMIT
 * aus. Wirft fn einen Fehler, folgt automatisch ein ROLLBACK. Damit gilt
 * „alles oder nichts“ für diese zusammengehörigen Schritte:
 *   1. Idempotenz prüfen (request_id schon gespeichert?)
 *   2. Vollständigkeit prüfen (alle Arbeitssätze jeder Übung vorhanden?)
 *   3. Workout und Sätze speichern, PRs erkennen
 *   4. Progression berechnen und neue Gewichte schreiben
 *   5. Programm zur nächsten Routine rotieren
 * Ohne Transaktion könnte z. B. ein Absturz nach Schritt 3 ein gespeichertes
 * Training ohne Gewichtserhöhung hinterlassen, oder ein doppelt gesendeter
 * Request würde die Progression zweimal anwenden.
 */
const completeWorkout = db.transaction((data) => {
  // Idempotenz: Das Frontend schickt pro Training eine eindeutige request_id.
  // Kommt sie erneut (Netzwerk-Retry, Doppelklick), wird die gespeicherte
  // Antwort zurückgegeben statt ein zweites Training anzulegen.
  if (data.request_id) {
    const previous = db
      .prepare(
        "SELECT routine_id, response_json FROM workout_logs WHERE request_id = ?",
      )
      .get(data.request_id);
    if (previous) {
      const response = JSON.parse(previous.response_json);
      // routine_id ist NULL, wenn die Routine inzwischen gelöscht wurde (ON DELETE SET NULL);
      // der Fingerabdruck der gespeicherten Antwort enthält die ursprüngliche ID weiterhin.
      if (
        (previous.routine_id !== null && previous.routine_id !== data.routine_id) ||
        workoutRequestFingerprint(response.workout) !==
          workoutRequestFingerprint(data)
      ) {
        throw new RequestError(
          {
            request_id:
              "Diese Anfrage-ID wurde bereits mit anderen Trainingsdaten verwendet. Das ursprüngliche Training bleibt gespeichert.",
          },
          409,
          // Das gespeicherte Ergebnis mitschicken, damit der Client die Sitzung abschließen kann.
          { saved: response },
        );
      }
      return { response, replay: true };
    }
  }
  const routine = getRoutine(data.routine_id);
  if (!routine)
    throw new RequestError({
      routine_id: "Die gewählte Routine existiert nicht.",
    });
  if (!routine.exercises.length)
    throw new RequestError({
      routine_id: "Diese Routine enthält keine Übungen.",
    });
  const exerciseIds = new Set(
    routine.exercises.map((exercise) => exercise.exercise_id),
  );
  const errors = {};
  data.sets.forEach((set, index) => {
    if (!exerciseIds.has(set.exercise_id))
      errors[`sets.${index}.exercise_id`] =
        "Diese Übung gehört nicht zur gewählten Routine.";
  });
  routine.exercises.forEach((exercise) => {
    const work = data.sets.filter(
      (set) =>
        set.exercise_id === exercise.exercise_id && set.set_type !== "warmup",
    );
    if (work.length < exercise.target_sets)
      errors[`sets.${exercise.exercise_id}`] =
        `${exercise.name}: Bitte alle ${exercise.target_sets} Arbeitssätze abschließen (fehlgeschlagene Sätze können 0 Wiederholungen haben).`;
  });
  // Fehler werfen statt zurückgeben: Das bricht die Transaktion ab, bevor irgendetwas geschrieben wurde.
  if (Object.keys(errors).length) throw new RequestError(errors);
  // Zeitpunkt, Dauer und Volumen berechnet der Server selbst – Client-Werte wären manipulierbar.
  const completed_at = new Date().toISOString();
  const duration_sec = Math.max(
    0,
    Math.round((Date.parse(completed_at) - Date.parse(data.started_at)) / 1000),
  );
  const total_volume =
    Math.round(
      data.sets
        .filter((set) => set.set_type !== "warmup")
        .reduce((sum, set) => sum + set.weight * set.completed_reps, 0) * 100,
    ) / 100;
  const id = Number(
    db
      .prepare(
        `INSERT INTO workout_logs(routine_id,routine_name,started_at,completed_at,duration_sec,total_volume,notes,request_id)
    VALUES (@routine_id,@routine_name,@started_at,@completed_at,@duration_sec,@total_volume,@notes,@request_id)`,
      )
      .run({
        ...data,
        routine_name: routine.name,
        completed_at,
        duration_sec,
        total_volume,
      }).lastInsertRowid,
  );
  const insertSet =
    db.prepare(`INSERT INTO set_logs(workout_log_id,exercise_id,exercise_name,set_number,set_type,weight,target_reps,completed_reps,rpe,is_pr)
    VALUES (@workout_log_id,@exercise_id,@exercise_name,@set_number,@set_type,@weight,@target_reps,@completed_reps,@rpe,@is_pr)`);
  const progressionChanges = [];
  const newPRs = [];
  routine.exercises.forEach((exercise) => {
    const sets = data.sets
      .filter((set) => set.exercise_id === exercise.exercise_id)
      .sort((a, b) => a.set_number - b.set_number);
    // PR-Erkennung: bisher bestes Epley-1RM dieser Übung über die gesamte Historie.
    let record = db
      .prepare(
        `SELECT COALESCE(MAX(weight * (1 + completed_reps / 30.0)),0) AS value FROM set_logs
      WHERE exercise_id = ? AND set_type != 'warmup' AND completed_reps > 0`,
      )
      .get(exercise.exercise_id).value;
    sets.forEach((set) => {
      const estimated1RM = epley(set.weight, set.completed_reps);
      // Nur echte Verbesserungen zählen (Epsilon gegen Gleitkomma-Rauschen);
      // Aufwärmsätze sind nie ein Rekord.
      const is_pr =
        set.set_type !== "warmup" && estimated1RM > record + 1e-8 ? 1 : 0;
      const setId = Number(
        insertSet.run({
          ...set,
          workout_log_id: id,
          exercise_name: exercise.name,
          is_pr,
        }).lastInsertRowid,
      );
      if (is_pr) {
        // Rekord sofort anheben: Ein späterer Satz derselben Einheit muss diesen neuen Wert schlagen.
        record = estimated1RM;
        newPRs.push({
          exercise_id: exercise.exercise_id,
          exerciseName: exercise.name,
          exercise_name: exercise.name,
          set_id: setId,
          set_number: set.set_number,
          weight: set.weight,
          reps: set.completed_reps,
          estimated1RM: Math.round(estimated1RM * 100) / 100,
        });
      }
    });
    // Auto-Progression (Regeln in progression.js). Das neue Gewicht gilt auch für
    // verknüpfte Routinen, z. B. Squat in StrongLifts Workout A und B.
    const change = evaluateProgression(exercise, sets);
    for (const config of [exercise, ...linkedConfigs(routine.program_id, exercise)])
      updateProgressionState.run(
        change.newWeight,
        change.failureStreak,
        config.id,
      );
    progressionChanges.push({
      exercise_id: exercise.exercise_id,
      exerciseName: exercise.name,
      ...change,
    });
  });
  const program = db
    .prepare("SELECT * FROM programs WHERE id = ?")
    .get(routine.program_id);
  // Rotation: Nach der letzten Routine (Modulo) beginnt das Programm wieder bei der ersten.
  if (program.is_active) {
    const count = db
      .prepare("SELECT COUNT(*) AS count FROM routines WHERE program_id = ?")
      .get(program.id).count;
    db.prepare("UPDATE programs SET next_routine_index = ? WHERE id = ?").run(
      (program.next_routine_index + 1) % count,
      program.id,
    );
  }
  // Die komplette Antwort wird mitgespeichert, damit ein Retry exakt dieselbe Antwort erhält.
  const workout = getWorkout(id);
  const response = { ...workout, workout, progressionChanges, newPRs };
  db.prepare("UPDATE workout_logs SET response_json = ? WHERE id = ?").run(
    JSON.stringify(response),
    id,
  );
  return { response, replay: false };
});

app.post("/api/workouts/complete", (req, res) => {
  const { data, errors } = validateWorkout(req.body);
  if (Object.keys(errors).length) return invalid(res, errors);
  const { response, replay } = completeWorkout(data);
  // 201 = neu angelegt, 200 = bereits gespeichertes Training erneut geliefert.
  res.status(replay ? 200 : 201).json(response);
});

app.use("/api", externalRouter);
app.use("/api", knowledgeRouter);
app.use("/api", (_req, res) =>
  res
    .status(404)
    .json({ errors: { route: "Dieser API-Endpunkt existiert nicht." } }),
);
// Produktionsmodus: gebaute SPA ausliefern. Jede unbekannte Nicht-API-Route
// bekommt index.html, damit React Router Direktaufrufe wie /history bedienen kann.
const distPath = resolve(dirname(fileURLToPath(import.meta.url)), "../dist");
if (existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get("/{*splat}", (_req, res) =>
    res.sendFile(resolve(distPath, "index.html")),
  );
}
// Zentrale Fehlerbehandlung (Express erkennt sie an den vier Parametern).
// Interne Details landen nur im Server-Log, nie in der Antwort an den Browser.
app.use((error, _req, res, _next) => {
  if (error instanceof RequestError)
    return res.status(error.status).json({ ...error.extra, errors: error.errors });
  if (error.type === "entity.parse.failed")
    return invalid(res, { body: "Der Anfrageinhalt enthält ungültiges JSON." });
  if (error.type === "entity.too.large")
    return res
      .status(413)
      .json({ errors: { body: "Die Anfrage ist zu groß." } });
  console.error("[Gainmaster API]", error.message);
  return res
    .status(500)
    .json({
      errors: {
        server:
          "Die Anfrage konnte nicht gespeichert werden. Bitte versuche es erneut.",
      },
    });
});

// Nur bei direktem Start (node server/index.js) lauschen. Die Tests importieren
// `app` und starten sie selbst auf einem freien Port mit eigener Datenbank.
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const port = Number(process.env.PORT) || 3001;
  const host = process.env.HOST || "127.0.0.1";
  const server = app.listen(port, host, (error) => {
    if (error) {
      console.error(
        `Gainmaster API konnte auf ${host}:${port} nicht starten: ${error.message}`,
      );
      db.close();
      process.exit(1);
    }
    console.log(`Gainmaster API läuft unter http://${host}:${port}`);
  });
  // Sauberes Beenden: offene Verbindungen abschließen und SQLite schließen (WAL wird zurückgeschrieben).
  const shutdown = () =>
    server.close(() => {
      db.close();
      process.exit(0);
    });
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

export default app;
