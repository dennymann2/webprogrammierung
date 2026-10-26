# Liftin'

Eine vollständige lokale Trainings-App mit React, Vite, Tailwind CSS, Express und SQLite. Programme planen, Arbeitssätze protokollieren, Pausen stoppen und den Fortschritt anhand der Trainingshistorie verfolgen. Die Gewichte für das nächste Training passen sich automatisch an die tatsächlich erreichten Wiederholungen an.

## Starten

Voraussetzung: **Node.js ab 22.12** und npm. `better-sqlite3` verwendet ein natives Modul; falls für die lokale Node-Version kein vorgefertigtes Paket verfügbar ist, werden die Build-Werkzeuge der jeweiligen Plattform benötigt.

```bash
npm install
npm run dev
```

Danach die App unter **http://localhost:5173** öffnen. Ein Befehl startet über `concurrently` das Vite-Frontend auf Port **5173** und das Express-Backend auf Port **3001**. Der Vite-Proxy leitet `/api` an `http://localhost:3001` weiter.

Beim ersten Backend-Start entsteht automatisch `server/liftin.db`. Tabellen und Demo-Daten werden ohne zusätzliche Einrichtung angelegt: zwei komplette Programme, zwölf Übungen und acht Trainings mit Sätzen aus den letzten vier Wochen. Bestehende Daten bleiben bei einem Neustart erhalten.

```bash
npm run build
npm start
```

Der Produktionsstart liefert die gebaute SPA und die API gemeinsam unter **http://localhost:3001** aus. `npm run build` erzeugt das Frontend in `dist/`.

```bash
npm test
```

Die Integrationstests starten die API auf einem freien lokalen Port und verwenden eine temporäre Datenbank. Sie prüfen Seed-Daten, Validierung, Progression, PRs, Programmrotation und das unveränderte Datenmodell nach abgelehnten Trainings. Die persönliche lokale Datenbank wird dabei nicht verwendet.

## Konfiguration

Die App funktioniert ohne Schlüssel und ohne externe Dienste. Optionale Einstellungen können in einer lokalen `.env` stehen; `.env.example` enthält eine Vorlage.

```dotenv
# Optional: KI-Programme über OpenAI statt des lokalen Generators.
OPENAI_API_KEY=
OPENAI_MODEL=gpt-5.6-terra

# Optional: anderer Speicherort für SQLite.
LIFTIN_DB_PATH=./server/liftin.db

# Optional: Backend-Port für den Produktionsstart.
PORT=3001
```

Für `npm run dev` den Backend-Port bei **3001** belassen, damit er mit dem konfigurierten Vite-Proxy übereinstimmt. Der API-Schlüssel bleibt ausschließlich auf dem Server und darf keinen `VITE_`-Präfix erhalten.

Zum Zurücksetzen der Demo den Server beenden, `server/liftin.db` und gegebenenfalls die zugehörigen Dateien `server/liftin.db-wal` / `server/liftin.db-shm` entfernen und neu starten. Dadurch gehen gespeicherte Trainings und Änderungen verloren.

## Aufbau

- `src/`: React-SPA mit Trainingsansicht, Programmen, Übungskatalog, Historie und Analytics; Tailwind und CSS übernehmen die Gestaltung.
- `src/pages/RoutinesPage.jsx`: Reiter für Programme & Routinen, Übungsbibliothek sowie die beiden externen Schnittstellen (Wger Explorer, AI Generator).
- `src/pages/HistoryPage.jsx`: Activity-Heatmap (`src/components/history/ActivityCalendar.jsx`) mit Tagesfilter und Session-Cards (`WorkoutSessionCard.jsx`) mit Dauer, Volumen, Sätzen, besten Sätzen je Übung und goldenen PR-Badges. Filter und Deep-Links stehen in der URL (`?day=2026-10-21`, `?workout=3`).
- `src/pages/AnalyticsPage.jsx`: Übungsauswahl (`?exercise=1`), vier KPI-Karten (Epley-1RM, Max Weight, bestes Satz-Volumen, Progressions-Trend über 4 Wochen), das eigene SVG-Liniendiagramm `src/components/analytics/ExerciseProgressChart.jsx` (1RM, Arbeitsgewicht, Volumen; Hover- und Tastatur-Tooltips) und die Muskelgruppen-Verteilung der letzten 30 Tage.
- `src/utils/workoutStats.js`: reine Auswertungsfunktionen für Verlauf und Statistik; `src/utils/workoutMath.js`: Epley, Greedy-Scheibenrechner und Warm-up-Generator.
- `src/context/WorkoutContext.jsx` und `workoutReducer.js`: globaler Zustand per `useReducer`, Pausentimer und Speicherung des laufenden Trainings.
- `src/components/routines/RoutineExerciseModal.jsx`: Formular für neue Routinen, eigene Übungen und Progressionsregeln mit Echtzeit-Validierung (`src/utils/routineValidation.js`) und Banner für serverseitige HTTP-400-Fehler.
- `server/db.js`: SQLite-Schema, Fremdschlüssel und einmaliges Seeding. Programme enthalten Routinen, Routinen enthalten konfigurierte Übungen; abgeschlossene Trainings und deren Sätze werden getrennt gespeichert.
- `server/index.js`: Express-API und transaktionaler Trainingsabschluss mit automatischer Progression und PR-Erkennung.
- `server/progression.js`: nachvollziehbare Progressionsregeln und Epley-Berechnung.
- `server/validators.js`: strikte serverseitige Prüfung und deutsche Fehlermeldungen je Eingabefeld.
- `server/external.js`: Wger-Anbindung und KI- beziehungsweise regelbasierte Programmgenerierung.
- `tests/api.test.js`: Integrationstests gegen eine echte Express-Instanz und eine isolierte SQLite-Datenbank.

Die Anwendung ist eine **lokale Demo für eine Person**. Es gibt keine Anmeldung oder Benutzertrennung. Für eine öffentliche Mehrbenutzerinstallation müssen unter anderem Authentifizierung, Zugriffsrechte und eine passende Betriebsumgebung ergänzt werden.

## API-Beispiele

`GET /api/bootstrap` liefert Programme mit verschachtelten Routinen und Übungskonfigurationen, den Übungskatalog sowie historische Workouts mit Sätzen. Die IDs in den folgenden Beispielen müssen aus dieser Antwort übernommen werden.

```bash
curl http://localhost:3001/api/bootstrap

curl -X POST http://localhost:3001/api/exercises \
  -H 'Content-Type: application/json' \
  -d '{"name":"Cable Face Pull","muscle_group":"Shoulders","equipment":"cable","bar_weight":0}'

curl -X PATCH http://localhost:3001/api/routine-exercises/1 \
  -H 'Content-Type: application/json' \
  -d '{"current_weight":80,"target_sets":5,"target_reps_min":5,"target_reps_max":5,"progression_type":"linear","weight_increment":2.5}'
```

Eine neue Routine wird mit `POST /api/routines` angelegt. `PUT /api/routines/:id` ersetzt Name, Reihenfolge und Übungen einer Routine in einem Schritt; `POST /api/routines/:id/exercises` fügt eine Katalogübung (`exercise_id`) oder eine neue eigene Übung (`exercise: { name, muscle_group, equipment }`) samt Progressionsregel hinzu. Sie gehört zu einem vorhandenen Programm und enthält die Konfigurationen vorhandener Übungen:

```json
{
  "program_id": 1,
  "name": "Zusatztraining",
  "exercises": [
    {
      "exercise_id": 2,
      "target_sets": 3,
      "target_reps_min": 8,
      "target_reps_max": 12,
      "current_weight": 40,
      "progression_type": "double",
      "weight_increment": 2.5
    }
  ]
}
```

`POST /api/workouts/complete` nimmt das komplette Training entgegen. Jede Übung der Routine muss mit mindestens der konfigurierten Anzahl an Arbeitssätzen enthalten sein. Das folgende Beispiel zeigt die Struktur eines einzelnen Satzes; `sets` muss für einen gültigen Abschluss um alle übrigen Sätze ergänzt werden:

```json
{
  "routine_id": 1,
  "started_at": "2026-10-23T08:00:00.000Z",
  "notes": "Gute Technik, nächstes Mal steigern.",
  "request_id": "eindeutige-id-des-trainings",
  "sets": [
    {
      "exercise_id": 1,
      "set_number": 1,
      "set_type": "working",
      "weight": 80,
      "target_reps": 5,
      "completed_reps": 5,
      "rpe": 8
    }
  ]
}
```

Die Antwort enthält `workout` mit den gespeicherten Sätzen, `progressionChanges` mit altem und neuem Gewicht samt Begründung sowie `newPRs`. Ein wiederholter Aufruf mit derselben `request_id` speichert das Training nicht erneut und wendet die Progression nicht doppelt an.

Ungültige Daten ergeben **HTTP 400** mit konkreten deutschen Meldungen:

```json
{
  "errors": {
      "current_weight": "Gewicht muss in 0.25-kg-Schritten angegeben werden"
  }
}
```

Übungs- und Routinennamen haben 3–60 Zeichen und dürfen keine Injection-Zeichen enthalten. Gewichte liegen zwischen 0 und 500 kg in 0,25-kg-Schritten, Sätze zwischen 1 und 15, Wiederholungsgrenzen zwischen 1 und 100 mit `min <= max` (bei Double Progression `min < max`), Steigerungen zwischen 0,5 und 25 kg und die Pause nach erfolgreichen Sätzen zwischen 10 und 600 Sekunden. Das Frontend prüft dieselben Regeln bereits während der Eingabe.

## Automatische Progression

Der Trainingsabschluss speichert Workout, Sätze, neue Gewichte, Fehlversuche und die Programmrotation in einer SQLite-Transaktion. Ungültige oder unvollständige Trainings ändern den Zustand nicht. Aufwärmsätze zählen weder für die Progressionsentscheidung noch für PRs.

| Modus | Verhalten |
| --- | --- |
| Linear | Erreichen alle Arbeitssätze mindestens die unteren Zielwiederholungen, steigt das Gewicht um `weight_increment`. Andernfalls steigt die Anzahl aufeinanderfolgender Fehlversuche. |
| Double | Das Gewicht steigt erst, wenn alle Arbeitssätze die obere Wiederholungsgrenze erreichen. Im Bereich zwischen Minimum und Maximum bleibt es gleich. |
| AMRAP | Erreichen alle Arbeitssätze das Minimum und der letzte Arbeitssatz ist ein AMRAP-Satz mit mindestens drei zusätzlichen Wiederholungen, verdoppelt sich die Steigerung. Ohne Bonus gilt bei erfolgreichem Training die normale Steigerung. |
| Keine | Das Gewicht bleibt unverändert. |

Beim konfigurierten Grenzwert für aufeinanderfolgende Fehlversuche wird das Gewicht um `deload_percent` reduziert, auf 2,5 kg gerundet und der Fehlversuchszähler zurückgesetzt. Erfolgreiche Sätze setzen den Zähler entsprechend der gewählten Regel zurück.

Kommt eine linear progressierte Übung mit identischem Schema (Sätze × Wiederholungen) in mehreren Routinen desselben Programms vor, teilen sich diese Einträge ein Arbeitsgewicht und einen Fehlversuchszähler. Beispiel: Die Kniebeuge in StrongLifts Workout A und B steigt nach jeder Einheit, unabhängig davon, welches Workout trainiert wurde. Manuelle Gewichtsänderungen im Routine-Editor werden ebenso übernommen. Double-Progression-Übungen bleiben pro Routine getrennt, damit unterschiedliche Wiederholungsbereiche eigene Gewichte behalten.

PRs verwenden den geschätzten Epley-1RM: **Gewicht × (1 + Wiederholungen / 30)**. Nur ein Wert über dem bisherigen Maximum ist ein neuer Rekord. Nach einem abgeschlossenen Training rotiert das Programm zur nächsten Routine; nach der letzten Routine beginnt es wieder mit der ersten.

## Externe Dienste und Offline-Verhalten

```bash
curl 'http://localhost:3001/api/external/wger?query=squat'

curl -X POST http://localhost:3001/api/ai/generate-routine \
  -H 'Content-Type: application/json' \
  -d '{"prompt":"3 Tage Push Pull Legs mit Fokus auf Bankdrücken","daysPerWeek":3,"equipment":"all","goal":"muscle"}'
```

`goal` ist `strength` (Kraft / Powerlifting), `muscle` (Hypertrophie) oder `fullbody` (Ganzkörper). Die Antwort enthält nur eine Vorschau (`draft`) und speichert noch nichts. `POST /api/ai/save-program` mit `{ "program": draft, "activate": true }` prüft den Plan erneut, speichert ihn und setzt ihn als aktives Programm.

Die Übungssuche fragt live die öffentliche Wger-API ab (`/api/v2/exerciseinfo/?name__search=…&language=2`; der frühere Endpunkt `/exercise/search/` wurde von Wger entfernt). Ist sie nicht erreichbar, liefert der Server gekennzeichnete lokale Ergebnisse. Die App bleibt nutzbar, wenn im Prüfungsraum keine Internetverbindung besteht.

Mit `OPENAI_API_KEY` versucht die Programmgenerierung ein strukturiertes Programm über OpenAI zu erstellen. Ohne Schlüssel oder bei einem API-Fehler übernimmt ein regelbasierter Generator, der Trainingshäufigkeit, Ziel und Ausrüstung berücksichtigt. Die Herkunft beziehungsweise der Fallback wird in der Antwort und in der Oberfläche kenntlich gemacht. Auch automatisch erzeugte Programme werden vor dem Speichern serverseitig geprüft.

## Verifikation

- `npm install`, gemeinsamer Entwicklungsstart, Vite-Proxy und Produktionsbuild geprüft.
- 63 automatisierte Tests (Integration, Reducer, Formularvalidierung, Gym-Arithmetik und Auswertungen) für Datenbank, API, Validierung, Progression, PRs, Idempotenz, Offline-Fallback, 1RM/KPIs, Heatmap und Muskelgruppen. Ein Test belegt, dass der Greedy-Scheibenrechner für jedes Gewicht bis 500 kg die minimale Scheibenanzahl liefert.
- Im Browser geprüft: komplettes Training mit 15 Arbeitssätzen, Wiederaufnahme nach Neuladen, Speicherung, drei neue PRs, Gewichtserhöhung und Rotation zum nächsten Training; außerdem eigene Übung, neuer Trainingstag, Programmgenerator und Kalenderdetails.
- Responsive Ansichten für Desktop, Tablet und Smartphone mit Tastaturfokus und reduzierter Bewegung.
- Die Wger-Livesuche liefert echte Ergebnisse; ohne Verbindung greift der markierte Fallback. OpenAI wurde ohne bezahlten Live-Aufruf über simulierte Antworten geprüft; der lokale Generator funktioniert ohne API-Schlüssel.

Offizielle Schnittstellendokumentation: [Wger API](https://wger.readthedocs.io/en/latest/api/api.html), [OpenAI Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs?api-mode=responses).
