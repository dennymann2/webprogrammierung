<div align="center">

<img src="public/favicon.svg" alt="" width="64" height="64">

# Gainmaster

**Krafttraining planen, Sätze per Fingertipp loggen und das nächste Arbeitsgewicht automatisch berechnen lassen.**

[![Plattformtest](https://github.com/dennymann2/webprogrammierung/actions/workflows/compatibility.yml/badge.svg)](https://github.com/dennymann2/webprogrammierung/actions/workflows/compatibility.yml)
![Node.js 22.12+](https://img.shields.io/badge/Node.js-22.12%2B-5fa04e)
![React 19](https://img.shields.io/badge/React-19-61dafb)
![Express 5](https://img.shields.io/badge/Express-5-555)
![SQLite](https://img.shields.io/badge/SQLite-better--sqlite3-0f80cc)

![Startseite von Gainmaster mit 3D-Langhantel und dem nächsten Training](docs/screenshots/startseite.jpg)

</div>

Gainmaster ist eine Single-Page-Application für alle, die nach einem festen Programm trainieren. Wer im Studio Zettel oder Notiz-App nutzt, muss nach jedem Training selbst ausrechnen, ob das Gewicht steigt. Gainmaster speichert jeden Satz und wendet die Progressionsregel der Übung an. Beim nächsten Training steht das passende Gewicht schon da. Dazu kommen Verlauf, Statistik, ein Wissensbereich mit 40 belegten Beiträgen und animierte 3D-Modelle der Übungen.

Projekt im Modul Web Programmierung, DHBW, IV. Quartal 2026.

## Inhalt

- [Schnellstart](#schnellstart)
- [Funktionen](#funktionen)
- [Prüfungsanforderungen](#prüfungsanforderungen)
- [Technologien](#technologien)
- [Architektur](#architektur)
- [Projektstruktur](#projektstruktur)
- [Befehle](#befehle)
- [Konfiguration](#konfiguration)
- [Tests und Qualität](#tests-und-qualität)
- [Fehlerbehebung](#fehlerbehebung)
- [Weitere Dokumentation](#weitere-dokumentation)

## Schnellstart

Voraussetzungen: [Node.js](https://nodejs.org/) 22.12 oder neuer (empfohlen 24 LTS), Git, freie Ports **5173** und **3001**.

```bash
git clone https://github.com/dennymann2/webprogrammierung.git
cd webprogrammierung
npm install
npm run dev
```

Dann **http://127.0.0.1:5173** öffnen. `npm run dev` startet Frontend (Vite) und Backend (Express) gemeinsam. Beim ersten Start legt das Backend `server/gainmaster.db` mit Demodaten an: zwei Programme, zwölf Übungen, acht Trainings der letzten vier Wochen und 40 Wissensbeiträge. Ein API-Schlüssel oder Internetzugang ist nicht nötig. Beenden mit **Strg+C**.

## Funktionen

| Bereich | Was du damit machst |
| --- | --- |
| **Heute** (Startseite) | Siehst das nächste Training mit Übungen, Sätzen und Gewichten und startest es mit einem Klick. Eine Anleitung erklärt die Bedienung. |
| **Training** | Tippst nach jedem Satz auf „Satz loggen“. Der Pausentimer startet automatisch, Scheibenrechner und Aufwärmsätze helfen beim Beladen der Stange. Ein Neuladen der Seite verliert nichts. |
| **Programme** | Stellst Routinen zusammen und wählst je Übung eine Progressionsregel: linear, Double Progression, AMRAP oder konstant. Eingaben werden sofort geprüft. |
| **Übungssuche und Generator** | Suchst Übungen in der öffentlichen Wger-Datenbank und lässt dir ein Programm vorschlagen, per OpenAI oder lokalem Regelwerk. |
| **Verlauf** | Findest jedes Training in einer Kalender-Heatmap mit Volumen, besten Sätzen und Rekorden. |
| **Statistik** | Verfolgst geschätztes 1RM, Arbeitsgewicht und Volumen je Übung als Diagramm. |
| **Wissen** | Durchsuchst 40 Beiträge zur Trainingslehre mit Quellenangabe, filterbar nach Thema. |
| **3D-Ansichten** | Siehst zwölf Übungen als drehbare Animation im Trainingstempo, mit hervorgehobenen Zielmuskeln. |

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/training.jpg" alt="Laufendes Training mit drei geloggten Sätzen und Pausentimer"></td>
    <td width="50%"><img src="docs/screenshots/statistik.jpg" alt="Statistik mit Kennzahlen und 1RM-Verlauf"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/3d-ansicht.jpg" alt="3D-Ansicht des Kreuzhebens mit Wiedergabe-Steuerung"></td>
    <td align="center"><img src="docs/screenshots/mobil.jpg" alt="Startseite auf dem Smartphone mit unterer Navigation" width="60%"></td>
  </tr>
</table>

## Prüfungsanforderungen

| Anforderung | Umsetzung | Wo im Code |
| --- | --- | --- |
| Lauffähigkeit | `npm install` und `npm run dev` starten Frontend und Backend, die Datenbank richtet sich selbst ein | `package.json`, `server/db.js` |
| Build-Fähigkeit | `npm run build` erzeugt die produktionsreife App in `dist/` | `vite.config.js` |
| Landing Page | Startseite mit Zweck, nächster Einheit und aufklappbarer Anleitung | `src/pages/HomeDashboard.jsx` |
| Dynamisches Element | Sätze loggen, Pausentimer, Filter, Diagramme und 3D-Modelle ändern die Ansicht ohne Neuladen | `src/pages/ActiveWorkoutPage.jsx` |
| Komponentenstruktur | Wiederverwendbare Komponenten, eigenes Design-System mit Primitives | `src/components/`, `src/design/primitives.jsx` |
| State Management | Globaler Zustand mit `useReducer` und Context, Speicherung des laufenden Trainings | `src/context/` |
| Routing | Sechs Bereiche mit React Router, Deep-Links wie `/history?day=…` | `src/App.jsx` |
| Datenbank (Bonus) | SQLite über ein Express-Backend, Trainingsabschluss als Transaktion | `server/db.js`, `server/index.js` |
| Externe API (Bonus) | Wger-Übungssuche und OpenAI-Programmgenerator, jeweils mit Offline-Rückfall | `server/external.js` |
| Validierung (Bonus) | Prüfung beim Tippen im Formular und erneut auf dem Server, deutsche Fehlermeldungen je Feld | `src/utils/routineValidation.js`, `server/validators.js` |
| Responsiveness | Obere Navigation ab 900 px, darunter Tab-Leiste, getestet bis 375 px | `src/forge.css`, `src/design/app-shell.css` |

## Technologien

| Schicht | Einsatz |
| --- | --- |
| Frontend | React 19, React Router 7, Vite 7 |
| Styling | Eigenes Design-System aus CSS-Variablen ([`DESIGN.md`](DESIGN.md)), Tailwind CSS 4 für Basisstile und die Programmliste |
| 3D | Three.js, wird erst beim Öffnen einer 3D-Ansicht geladen |
| Backend | Node.js mit Express 5 |
| Datenbank | SQLite über better-sqlite3 |
| Externe Dienste | Wger-API, optional OpenAI Responses API |
| Tests | Node.js Test Runner, GitHub Actions auf Windows, macOS und Linux |

## Architektur

```mermaid
flowchart LR
  subgraph Browser
    UI[React-Komponenten] -->|dispatch| R[workoutReducer]
    R --> C[WorkoutContext]
    C --> UI
    C <-->|Sicherung| LS[(localStorage)]
  end
  C -->|fetch /api| V[Vite-Proxy]
  V --> E[Express-API]
  E --> VAL[validators.js]
  E --> P[progression.js]
  E <--> DB[(SQLite)]
  E -.-> W[Wger-API]
  E -.-> O[OpenAI]
```

Ein Tipp auf „Satz loggen“ löst die Aktion `LOG_SET` aus. Der Reducer berechnet den neuen Zustand, die Komponenten zeichnen sich neu, und der Context sichert das laufende Training in `localStorage`. Beim Abschluss schickt `api()` das Training an `POST /api/workouts/complete`. Der Server prüft die Daten, speichert Training und Sätze in einer Transaktion und berechnet die Gewichte für das nächste Mal.

## Projektstruktur

```text
├── src/
│   ├── App.jsx              Routing und App-Rahmen
│   ├── main.jsx             Einstieg, Router und Context
│   ├── lib.js               API-Client, Formatierung, Hilfsfunktionen
│   ├── pages/               Eine Datei je Bereich (Heute, Training, Programme …)
│   ├── components/          Wiederverwendbare Teile nach Bereich gruppiert
│   ├── context/             Globaler Zustand: WorkoutContext und workoutReducer
│   ├── design/              Design-System: Tokens, Komponenten, Primitives
│   ├── models/              3D-Szene, Figur, Hantel und Wiedergabetempo
│   └── utils/               Reine Funktionen: Statistik, Gym-Mathematik, Validierung
├── server/
│   ├── index.js             Express-API und Trainingsabschluss
│   ├── db.js                SQLite-Schema und Demodaten
│   ├── progression.js       Progressionsregeln und Epley-1RM
│   ├── validators.js        Serverseitige Prüfung aller Eingaben
│   ├── external.js          Wger-Suche und Programmgenerator
│   └── knowledge*.js        Wissensbeiträge und Lernlogik
├── tests/                   Unit- und Integrationstests
├── scripts/                 Prüfskripte für Build, Start und externe Dienste
├── public/                  Favicon und Vorschaubilder der 3D-Modelle
└── docs/                    Weiterführende Dokumentation und Screenshots
```

## Befehle

| Befehl | Wirkung |
| --- | --- |
| `npm run dev` | Startet Frontend und Backend für die Entwicklung |
| `npm run build` | Erzeugt die Produktionsversion in `dist/` |
| `npm start` | Liefert Build und API gemeinsam unter http://localhost:3001 aus |
| `npm test` | Führt alle automatischen Tests aus |
| `npm run test:coverage` | Zeigt zusätzlich die Testabdeckung |
| `npm run check:build` | Vergleicht `dist/` mit einem frischen Neubau |
| `npm run check:services` | Prüft die Wger-Livesuche und den Programmgenerator |

## Konfiguration

Gainmaster läuft ohne Konfiguration. Optional lässt sich `.env.example` nach `.env` kopieren:

| Variable | Zweck | Standard |
| --- | --- | --- |
| `OPENAI_API_KEY` | Programmvorschläge über OpenAI statt des lokalen Generators | leer |
| `OPENAI_MODEL` | Modell für die Programmgenerierung | `gpt-5-mini` |
| `GAINMASTER_DB_PATH` | Speicherort der Datenbank | `server/gainmaster.db` |
| `PORT` | Port des Backends | `3001` |

Der API-Schlüssel bleibt auf dem Server und darf kein `VITE_`-Präfix erhalten. Für `npm run dev` muss der Port bei 3001 bleiben, weil der Vite-Proxy dorthin weiterleitet.

## Tests und Qualität

```bash
npm test
```

Die Tests laufen ohne Browser, Internet und API-Schlüssel. Sie decken API und Datenbank, Validierung, Progression, Rekorde, Trainingszustand, Statistik, Gym-Mathematik und die 3D-Bewegungen ab. Die Integrationstests nutzen eine eigene temporäre Datenbank, die lokale Datenbank bleibt unberührt.

- **GitHub Actions** prüft Start, Tests und Build bei jedem Push auf `main` unter Windows, macOS und Linux.
- **3D-Modelle:** Tests stellen sicher, dass Geräte und Gliedmaßen nicht ineinanderlaufen und die Gelenkwinkel in den Sollbereichen aus Bewegungsstudien liegen.
- **Sicherheit:** vorbereitete SQL-Statements, serverseitige Prüfung jeder Eingabe, Origin-Prüfung für schreibende Anfragen und eine Content-Security-Policy. Details in [`docs/technik.md`](docs/technik.md#sicherheit).

## Fehlerbehebung

| Problem | Lösung |
| --- | --- |
| „Port 5173 is already in use“ | Ein anderer Dev-Server läuft noch. Beenden oder Terminal schließen und neu starten. |
| „Server nicht erreichbar“ in der App | Das Backend auf Port 3001 läuft nicht. `npm run dev` neu starten, nicht nur `vite`. |
| Fehler bei `npm install` | Node-Version mit `node -v` prüfen, mindestens 22.12. |
| Demo zurücksetzen | Server beenden, `server/gainmaster.db` samt `-wal`- und `-shm`-Datei löschen, neu starten. |
| Kein Internet im Raum | Kein Problem: Übungssuche und Generator greifen auf lokale Daten zurück und kennzeichnen das. |

## Weitere Dokumentation

- [`docs/api.md`](docs/api.md): alle Endpunkte mit Beispielanfragen und Fehlerformat
- [`docs/technik.md`](docs/technik.md): Progressionsregeln, Sicherheit, 3D-Modelle, Aktualisierung und Verifikation
- [`DESIGN.md`](DESIGN.md): Design-System mit Farben, Typografie und Komponenten, live unter `/system`

Bei der Entwicklung wurden KI-Werkzeuge zur Unterstützung eingesetzt, wie es die Prüfungsvorgaben ausdrücklich erlauben.
