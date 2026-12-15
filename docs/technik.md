# Technische Details

Ergänzt die [README](../README.md) um Hintergründe zu Progression, Sicherheit, externen Diensten, Design und 3D-Modellen.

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

## Sicherheit

- Alle SQL-Werte gehen als Parameter in vorbereitete Statements. Die einzigen Template-Strings in SQL setzen feste Spaltennamen aus `ROUTINE_DEFAULTS` ein, nie Eingaben.
- Jede Eingabe wird serverseitig geprüft (`server/validators.js`). Freitext wird erst nach der Längenprüfung bereinigt, damit übergroße Eingaben den Server nicht blockieren.
- Bei schreibenden Browseranfragen müssen Protokoll, Host und Port der Origin mit dem Server übereinstimmen. Der Vite-Entwicklungsserver sperrt SQLite-Dateien inklusive Journalen. Nur lokale Hostnamen werden angenommen (Schutz gegen DNS-Rebinding); mit `HOST=0.0.0.0` lässt sich der Server bewusst im Netz freigeben.
- Die ausgelieferte Seite sendet eine Content-Security-Policy und darf nicht eingebettet werden.
- Wger- und KI-Endpunkte haben Zeitlimits und Ratenbegrenzungen; der API-Schlüssel bleibt auf dem Server.

Die Anwendung ist eine **lokale Demo für eine Person**. Es gibt keine Anmeldung oder Benutzertrennung. Für eine öffentliche Mehrbenutzerinstallation müssen unter anderem Authentifizierung, Zugriffsrechte und eine passende Betriebsumgebung ergänzt werden.

## Design-System und bewusste Abweichungen von der Vorgabe

Die ursprüngliche Vorgabe sah fünf wählbare Akzentfarben, abgerundete Zink-Karten, eine 256-px-Seitenleiste ab 768 px und eine Glas-Tab-Leiste vor. Diese Teile wurden bewusst durch das Design-System in `DESIGN.md` ersetzt:

- Orange markiert Aktionen und die aktuelle Auswahl. Grün, Rot und Cyan kennzeichnen erreichte Ziele, Fehlversuche und Rekorde.
- Barlow Condensed für Titel, Saira für Messwerte und DM Sans für Navigation und Fließtext.
- Ab 900 px steht die Navigation oben. Auf kleineren Geräten sind die sechs Bereiche über die untere Leiste erreichbar.

## 3D-Modelle

Three.js wird erst beim Öffnen einer Modellansicht geladen. Geometrie, Renderer und Übungscode liegen in getrennten Dateien, damit Änderungen an der Übung die Bibliothek im Browsercache erhalten. Ohne WebGL 2 bleibt das Standbild sichtbar und der 3D-Download entfällt. Die Übungsszenen erzeugen ihr Studiolicht lokal aus der `RoomEnvironment` von Three.js, verwenden Neutral-Tone-Mapping und weiche Bodenschatten. Die Kamera rahmt jede Übung über den gesamten Bewegungsablauf ein. Die Standbilder unter `public/models/` stammen aus derselben Szene. Die Wiedergabe folgt einem Trainingstempo aus `src/models/motion.js`: Die nachgebende Phase dauert länger als die überwindende, an beiden Umkehrpunkten hält die Bewegung kurz an. Ein Test prüft, dass Geräte und Arme in keiner Phase in den Körper eindringen und die Sohlen bei der Beinpresse flach auf der Fußplatte liegen. Die Segmentlängen der Figur folgen den Proportionen nach Drillis und Contini (1966), die Umfänge den Mittelwerten von ANSUR II. Weitere Tests vergleichen die Gelenkwinkel in den Schlüsselpositionen mit Sollbereichen aus Bewegungsstudien und Referenzvideos.

## Aktualisieren und Datenbank

**Bestehende Installation aktualisieren**

Beende die App vor dem Update und führe im Projektordner `git pull --ff-only`, `npm install` und `npm run dev` aus. Die lokale Datenbank bleibt erhalten. Ab Version 13 liefert `better-sqlite3` die SQLite-Module für Windows, macOS und Linux auf x64 und ARM64 direkt mit. Auch das optionale macOS-Paket `fsevents` enthält sein fertiges Modul. Deshalb deaktiviert `allowScripts` in `package.json` die Installationsskripte für diese beiden Pakete und erlaubt das Skript der festgelegten `esbuild`-Version.

Beim ersten Backend-Start entsteht automatisch `server/gainmaster.db`. Tabellen und Demo-Daten werden ohne zusätzliche Einrichtung angelegt: zwei komplette Programme, zwölf Übungen, acht Trainings mit Sätzen aus den letzten vier Wochen, 40 Lernkarten und ein Demo-Lernstand. Bestehende Daten bleiben bei einem Neustart erhalten; eine vorhandene `server/liftin.db` aus der Zeit vor der Umbenennung wird weiterverwendet, neue Lernkarten kommen automatisch dazu.

## Verifikation

- `npm install`, gemeinsamer Entwicklungsstart, Vite-Proxy und Produktionsbuild geprüft.
- Automatisierte Tests (Integration, Progression, Reducer, Formularvalidierung, Gym-Arithmetik und Auswertungen) für Datenbank, API, Validierung, Progression und Deload-Grenzen, PRs, Idempotenz, Rotation, Offline-Fallback, Sicherheits-Header, 1RM/KPIs, Heatmap und Muskelgruppen. Ein Test belegt, dass der Greedy-Scheibenrechner für jedes Gewicht bis 500 kg die minimale Scheibenanzahl liefert.
- Im Browser geprüft: komplettes Training mit 15 Arbeitssätzen, Wiederaufnahme nach Neuladen, Speicherung, drei neue PRs, Gewichtserhöhung und Rotation zum nächsten Training; außerdem eigene Übung, neuer Trainingstag, Programmgenerator und Kalenderdetails.
- Responsive Ansichten für Desktop, Tablet und Smartphone mit Tastaturfokus und reduzierter Bewegung.
- Die Wger-Livesuche liefert echte Ergebnisse; ohne Verbindung greift der markierte Fallback. OpenAI wurde ohne bezahlten Live-Aufruf über simulierte Antworten geprüft; der lokale Generator funktioniert ohne API-Schlüssel.

Offizielle Schnittstellendokumentation: [Wger API](https://wger.readthedocs.io/en/latest/api/api.html), [OpenAI Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs?api-mode=responses).
