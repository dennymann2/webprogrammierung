# API-Referenz

Alle Endpunkte liegen unter `/api`. Im Entwicklungsmodus leitet Vite sie an `http://127.0.0.1:3001` weiter, im Produktionsstart liefert Express SPA und API gemeinsam unter `http://localhost:3001` aus.

| Methode | Pfad | Zweck |
| --- | --- | --- |
| GET | `/api/health` | Lebenszeichen des Servers |
| GET | `/api/bootstrap` | Programme, Routinen, Übungskatalog, Trainingshistorie und Wissensstand in einer Antwort |
| GET | `/api/workouts/:id` | Ein gespeichertes Training mit Sätzen |
| GET | `/api/analytics` | Auswertungsdaten für die Statistik |
| POST | `/api/exercises` | Eigene Übung anlegen |
| POST | `/api/routines` | Routine anlegen |
| PUT | `/api/routines/:id` | Routine vollständig ersetzen |
| POST | `/api/routines/:id/exercises` | Übung samt Progressionsregel hinzufügen |
| PATCH | `/api/routine-exercises/:id` | Gewicht, Sätze, Wiederholungen oder Regel ändern |
| POST | `/api/programs/:id/activate` | Programm aktivieren |
| DELETE | `/api/routines/:id` | Routine löschen |
| POST | `/api/workouts/complete` | Training abschließen, Progression und PRs berechnen |
| GET | `/api/external/wger` | Übungssuche über die Wger-API mit Offline-Rückfall |
| POST | `/api/ai/generate-routine` | Programmvorschlag per OpenAI oder lokalem Generator |
| POST | `/api/ai/save-program` | Vorschlag prüfen und speichern |
| GET | `/api/knowledge/library` | Wissensbeiträge mit Quellen |

## Beispiele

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

## Wissen

`GET /api/knowledge/library` liefert Thema, Frage, Erklärung, Quelle, Quellenart und ggf. Übungs-ID. Die Abfrage schreibt keinen Lernfortschritt.

## Frühere Quiz-API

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
