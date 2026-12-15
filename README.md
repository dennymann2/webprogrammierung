# Gainmaster

Eine Fitness-App, mit der man neben physischen Gains auch sein Wissen erweitert. Lokale Full-Stack-Anwendung mit React, Vite, Express und SQLite: Programme planen, Arbeitssätze protokollieren, Pausen stoppen und den Fortschritt anhand der Trainingshistorie verfolgen. Die Gewichte für das nächste Training passen sich automatisch an die tatsächlich erreichten Wiederholungen an.

**Wissen** bündelt unter `/knowledge` die 40 vorhandenen Beiträge zur Trainingslehre mit Quellen. Suche und Themenfilter lassen sich kombinieren. In Satzpausen läuft nur der Timer.

**3D-Ansichten** gibt es für die zwölf mitgelieferten Übungen auf der Startseite, im Katalog und im Training sowie für die zugehörigen Technikbeiträge. Ziehen oder Pfeiltasten drehen das Modell. Mit Start, Pause und dem Schieberegler lässt sich die Bewegung betrachten. Die Modelle sind schematisch. Eigene Übungen bleiben ohne Animation nutzbar. Geräte ohne WebGL zeigen Standbilder.

![Gainmaster auf dem Desktop](docs/gainmaster-preview.png)

## Starten

Für Windows, macOS und Linux empfehlen wir **Node.js 24 LTS** mit npm 11 oder 12. Das Projekt setzt mindestens Node.js 22.12 voraus. Für die Erstinstallation werden Git, Internetzugriff auf npm und GitHub sowie ein beschreibbarer Projektordner benötigt. Die Ports **5173** und **3001** müssen frei sein.

```sh
git clone https://github.com/dennymann2/webprogrammierung.git
cd webprogrammierung
npm install
npm run dev
```

Danach **http://127.0.0.1:5173** im Browser öffnen. `npm run dev` startet das Vite-Frontend und das Express-Backend gemeinsam. Vite leitet `/api` an `http://127.0.0.1:3001` weiter. Zum Beenden im Terminal **Strg+C** drücken.

**Bestehende Installation aktualisieren**

Beende die App vor dem Update und führe im Projektordner `git pull --ff-only`, `npm install` und `npm run dev` aus. Die lokale Datenbank bleibt erhalten. Ab Version 13 liefert `better-sqlite3` die SQLite-Module für Windows, macOS und Linux auf x64 und ARM64 direkt mit. Auch das optionale macOS-Paket `fsevents` enthält sein fertiges Modul. Deshalb deaktiviert `allowScripts` in `package.json` die Installationsskripte für diese beiden Pakete und erlaubt das Skript der festgelegten `esbuild`-Version.

Beim ersten Backend-Start entsteht automatisch `server/gainmaster.db`. Tabellen und Demo-Daten werden ohne zusätzliche Einrichtung angelegt: zwei komplette Programme, zwölf Übungen, acht Trainings mit Sätzen aus den letzten vier Wochen, 40 Lernkarten und ein Demo-Lernstand. Bestehende Daten bleiben bei einem Neustart erhalten; eine vorhandene `server/liftin.db` aus der Zeit vor der Umbenennung wird weiterverwendet, neue Lernkarten kommen automatisch dazu.

```bash
npm run build
npm run check:build
npm start
```

Three.js wird erst beim Öffnen einer Modellansicht geladen. Geometrie, Renderer und Übungscode liegen in getrennten Dateien, damit Änderungen an der Übung die Bibliothek im Browsercache erhalten. Ohne WebGL 2 bleibt das Standbild sichtbar und der 3D-Download entfällt. Die Übungsszenen erzeugen ihr Studiolicht lokal aus der `RoomEnvironment` von Three.js, verwenden Neutral-Tone-Mapping und weiche Bodenschatten. Die Kamera rahmt jede Übung über den gesamten Bewegungsablauf ein. Die Standbilder unter `public/models/` stammen aus derselben Szene. Die Wiedergabe folgt einem Trainingstempo aus `src/models/motion.js`: Die nachgebende Phase dauert länger als die überwindende, an beiden Umkehrpunkten hält die Bewegung kurz an. Ein Test prüft, dass Geräte und Arme in keiner Phase in den Körper eindringen und die Sohlen bei der Beinpresse flach auf der Fußplatte liegen. Die Segmentlängen der Figur folgen den Proportionen nach Drillis und Contini (1966), die Umfänge den Mittelwerten von ANSUR II. Weitere Tests vergleichen die Gelenkwinkel in den Schlüsselpositionen mit Sollbereichen aus Bewegungsstudien und Referenzvideos.

Der Produktionsstart liefert die gebaute SPA und die API gemeinsam unter **http://localhost:3001** aus. `npm run build` erzeugt das Frontend in `dist/`.

```bash
npm test
```

`npm run check:build` vergleicht alle Dateien in `dist/` mit einem separaten Neubau und meldet zusätzliche, fehlende oder abweichende Dateien. Der vorhandene Build bleibt dabei unverändert.

Die Integrationstests starten die API auf einem freien lokalen Port und verwenden eine temporäre Datenbank. Sie prüfen Seed-Daten, Validierung, Progression, PRs, Programmrotation und das unveränderte Datenmodell nach abgelehnten Trainings. Die persönliche lokale Datenbank wird dabei nicht verwendet.

### Testabdeckung und externe Dienste

- `npm run test:coverage` zeigt die Abdeckung der im Node-Testlauf geladenen Module. Die separat im Browser geprüften React-Ansichten sind darin nicht vollständig erfasst.
- `npm run check:services` prüft die Wger-Livesuche mit dem Suchwort „squat“ sowie den lokalen Plangenerator. Ein Rückgriff auf den Offline-Katalog gilt bei diesem Test als fehlgeschlagene Live-Suche.
- `npm run check:services -- --openai` prüft Wger und mit einem konfigurierten `OPENAI_API_KEY` die OpenAI-Anbindung. Dieser Aufruf kann Kosten verursachen. Die Anfrage enthält nur den vorgegebenen Beispielwunsch und den Übungskatalog. Der Test prüft die Herkunft und Speicherfähigkeit des Plans und verwendet eine eigene Datenbank im Arbeitsspeicher.

Die automatischen Tests und der Plattformtest auf GitHub benötigen keinen API-Schlüssel. Die Tests simulieren unter anderem ein Zeitlimit, eine abgelehnte Anfrage, unvollständige Antworten und fehlerhafte Trainingspläne.

## Konfiguration

Die App funktioniert ohne Schlüssel und ohne externe Dienste. Die Datei `.env.example` enthält eine Vorlage für die optionale lokale Konfiguration in `.env`. Ein vorhandenes `OPENAI_MODEL` hat Vorrang vor dem Standardmodell. Das gewählte Modell muss strukturierte Antworten über die Responses API unterstützen.

```dotenv
# Optional: KI-Programme über OpenAI statt des lokalen Generators.
OPENAI_API_KEY=
OPENAI_MODEL=gpt-5-mini

# Optional: anderer Speicherort für SQLite (LIFTIN_DB_PATH wird weiterhin gelesen).
GAINMASTER_DB_PATH=./server/gainmaster.db

# Optional: Backend-Port für den Produktionsstart.
PORT=3001
```

Für `npm run dev` den Backend-Port bei **3001** belassen, damit er mit dem konfigurierten Vite-Proxy übereinstimmt. Der API-Schlüssel bleibt ausschließlich auf dem Server und darf keinen `VITE_`-Präfix erhalten.

Zum Zurücksetzen der Demo den Server beenden, `server/gainmaster.db` (bzw. eine ältere `server/liftin.db`) und gegebenenfalls die zugehörigen `-wal`- und `-shm`-Dateien entfernen und neu starten. Dadurch gehen gespeicherte Trainings und Änderungen verloren.

## Aufbau

- `src/`: React-SPA mit Trainingsansicht, Programmen, Übungskatalog, Historie und Analytics.
- `DESIGN.md` und `src/design/`: eigenes Design-System „Instrument“ (Tokens, Komponenten, React-Primitives). Unter `/system` ist jede Komponente live zu sehen. App-Rahmen und Trainingsansicht nutzen es bereits; Startseite, Programme, Verlauf und Statistik sind noch im vorherigen Stil (Tailwind und CSS) und folgen.
- `src/pages/RoutinesPage.jsx`: Reiter für Programme & Routinen, Übungsbibliothek sowie die beiden externen Schnittstellen (Wger Explorer, AI Generator).
- `src/pages/HistoryPage.jsx`: Activity-Heatmap (`src/components/history/ActivityCalendar.jsx`) mit Tagesfilter und Session-Cards (`WorkoutSessionCard.jsx`) mit Dauer, Volumen, Sätzen, besten Sätzen je Übung und PR-Badges. Filter und Deep-Links stehen in der URL (`?day=2026-10-21`, `?workout=3`).
- `src/pages/AnalyticsPage.jsx`: Übungsauswahl (`?exercise=1`), vier KPI-Karten (Epley-1RM, Max Weight, bestes Satz-Volumen, Progressions-Trend über 4 Wochen), das eigene SVG-Liniendiagramm `src/components/analytics/ExerciseProgressChart.jsx` (1RM, Arbeitsgewicht, Volumen; Hover- und Tastatur-Tooltips) und die Muskelgruppen-Verteilung der letzten 30 Tage.
- `src/utils/workoutStats.js`: reine Auswertungsfunktionen für Verlauf und Statistik; `src/utils/workoutMath.js`: Epley, Greedy-Scheibenrechner und Warm-up-Generator.
- `src/context/WorkoutContext.jsx` und `workoutReducer.js`: globaler Zustand per `useReducer`, Pausentimer und Speicherung des laufenden Trainings.
- `src/components/routines/RoutineExerciseModal.jsx`: Formular für neue Routinen, eigene Übungen und Progressionsregeln mit Echtzeit-Validierung (`src/utils/routineValidation.js`) und Banner für serverseitige HTTP-400-Fehler.
- `server/db.js`: SQLite-Schema, Fremdschlüssel und einmaliges Seeding. Programme enthalten Routinen, Routinen enthalten konfigurierte Übungen; abgeschlossene Trainings und deren Sätze werden getrennt gespeichert.
- `server/index.js`: Express-API und transaktionaler Trainingsabschluss mit automatischer Progression und PR-Erkennung.
- `server/progression.js`: nachvollziehbare Progressionsregeln und Epley-Berechnung.
- `server/validators.js`: strikte serverseitige Prüfung und deutsche Fehlermeldungen je Eingabefeld.
- `server/external.js`: Wger-Anbindung und KI- beziehungsweise regelbasierte Programmgenerierung.
- `server/knowledge.js`: reine Lernlogik für Pausenwissen (Leitner-Stufen, Fälligkeit, Kartenauswahl, Wissensstand); `server/knowledge-routes.js`: die zugehörigen Endpunkte; `server/knowledge-cards.js`: die 40 mitgelieferten Karten mit Quellen.
- `src/pages/KnowledgePage.jsx` liest Beiträge über `GET /api/knowledge/library`. Die älteren Quiz-Endpunkte bleiben für bestehende Clients erhalten.
- `src/components/Model.jsx` lädt Three.js und die prozeduralen Modelle in `src/models/` bei Bedarf. Die Standbilder liegen unter `public/models/`.
- `tests/api.test.js`: Integrationstests gegen eine echte Express-Instanz und eine isolierte SQLite-Datenbank.

## Design-System und bewusste Abweichungen von der Vorgabe

Die ursprüngliche Vorgabe sah fünf wählbare Akzentfarben, abgerundete Zink-Karten, eine 256-px-Seitenleiste ab 768 px und eine Glas-Tab-Leiste vor. Diese Teile wurden bewusst durch das Design-System in `DESIGN.md` ersetzt:

- Orange markiert Aktionen und die aktuelle Auswahl. Grün, Rot und Cyan kennzeichnen erreichte Ziele, Fehlversuche und Rekorde.
- Barlow Condensed für Titel, Saira für Messwerte und DM Sans für Navigation und Fließtext.
- Ab 900 px steht die Navigation oben. Auf kleineren Geräten sind die sechs Bereiche über die untere Leiste erreichbar.

## Sicherheit

- Alle SQL-Werte gehen als Parameter in vorbereitete Statements. Die einzigen Template-Strings in SQL setzen feste Spaltennamen aus `ROUTINE_DEFAULTS` ein, nie Eingaben.
- Jede Eingabe wird serverseitig geprüft (`server/validators.js`). Freitext wird erst nach der Längenprüfung bereinigt, damit übergroße Eingaben den Server nicht blockieren.
- Bei schreibenden Browseranfragen müssen Protokoll, Host und Port der Origin mit dem Server übereinstimmen. Der Vite-Entwicklungsserver sperrt SQLite-Dateien inklusive Journalen. Nur lokale Hostnamen werden angenommen (Schutz gegen DNS-Rebinding); mit `HOST=0.0.0.0` lässt sich der Server bewusst im Netz freigeben.
- Die ausgelieferte Seite sendet eine Content-Security-Policy und darf nicht eingebettet werden.
- Wger- und KI-Endpunkte haben Zeitlimits und Ratenbegrenzungen; der API-Schlüssel bleibt auf dem Server.

Die Anwendung ist eine **lokale Demo für eine Person**. Es gibt keine Anmeldung oder Benutzertrennung. Für eine öffentliche Mehrbenutzerinstallation müssen unter anderem Authentifizierung, Zugriffsrechte und eine passende Betriebsumgebung ergänzt werden.

## API-Beispiele

`GET /api/bootstrap` liefert Programme mit verschachtelten Routinen und Übungskonfigurationen, zusätzlich eine flache Routinenliste, den Übungskatalog, historische Workouts mit Sätzen und den Wissensstand. Die IDs in den folgenden Beispielen müssen aus dieser Antwort übernommen werden.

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

### Wissen

`GET /api/knowledge/library` liefert Thema, Frage, Erklärung, Quelle, Quellenart und ggf. Übungs-ID. Die Abfrage schreibt keinen Lernfortschritt.

### Frühere Quiz-API

```bash
# Nächste Karte für eine laufende Pause (ohne Lösung und Begründung)
curl 'http://localhost:3001/api/knowledge/next?context=rest&exercise_id=1&workout_request_id=mein-training-001'

# Antwort werten: 201 mit richtig/falsch, Begründung, Quelle und neuer Stufe
curl -X POST http://localhost:3001/api/knowledge/cards/12/answers \
  -H 'Content-Type: application/json' \
  -d '{"choice":1,"context":"rest","exercise_id":1,"workout_request_id":"mein-training-001","request_id":"antwort-0001"}'

curl http://localhost:3001/api/knowledge/summary
```

Der Quiz-Endpunkt für die nächste Karte enthält keine Lösung. `choice` muss eine der angezeigten Antworten sein, `context` ist `rest`, `rest_fail` oder `library`; Pausenkarten brauchen die `workout_request_id` des laufenden Trainings. Dieselbe `request_id` liefert die gespeicherte Antwort erneut (200), mit anderer Wahl ergibt sie 409. Jede Karte zählt pro Training einmal, höchstens fünf Karten pro Training werden gewertet (sonst 409).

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
- Automatisierte Tests (Integration, Progression, Reducer, Formularvalidierung, Gym-Arithmetik und Auswertungen) für Datenbank, API, Validierung, Progression und Deload-Grenzen, PRs, Idempotenz, Rotation, Offline-Fallback, Sicherheits-Header, 1RM/KPIs, Heatmap und Muskelgruppen. Ein Test belegt, dass der Greedy-Scheibenrechner für jedes Gewicht bis 500 kg die minimale Scheibenanzahl liefert.
- Im Browser geprüft: komplettes Training mit 15 Arbeitssätzen, Wiederaufnahme nach Neuladen, Speicherung, drei neue PRs, Gewichtserhöhung und Rotation zum nächsten Training; außerdem eigene Übung, neuer Trainingstag, Programmgenerator und Kalenderdetails.
- Responsive Ansichten für Desktop, Tablet und Smartphone mit Tastaturfokus und reduzierter Bewegung.
- Die Wger-Livesuche liefert echte Ergebnisse; ohne Verbindung greift der markierte Fallback. OpenAI wurde ohne bezahlten Live-Aufruf über simulierte Antworten geprüft; der lokale Generator funktioniert ohne API-Schlüssel.

Offizielle Schnittstellendokumentation: [Wger API](https://wger.readthedocs.io/en/latest/api/api.html), [OpenAI Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs?api-mode=responses).
