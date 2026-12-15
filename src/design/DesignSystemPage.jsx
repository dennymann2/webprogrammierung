import React, { useLayoutEffect, useRef, useState } from "react";
import { CalendarDays, ChartNoAxesCombined, Check, Dumbbell, House, ListChecks, Play, Timer, Trash2, Trophy } from "lucide-react";
import WorkoutSummaryModal from "../components/workout/WorkoutSummaryModal";
import { LiAlert, LiButton, LiDial, LiIcon, LiLabel, LiNudge, LiPanel, LiReadout, LiSegments, LiSetCells, LiStepper, LiTabs, LiTag } from "./primitives";
import "./system-page.css";

// In der statischen Vorschau bezeichnet jede Position einen festen Satz oder eine Woche.
function demoSegments(states) {
  return states.map((state, position) => ({ id: position + 1, state }));
}

// Beispieldaten im Format der API-Antwort nach dem Trainingsabschluss.
const sampleSummary = {
  workout: {
    routine_name: "Workout A",
    duration_sec: 3120,
    total_volume: 4250,
    sets: [...new Array(14).fill({ set_type: "working", completed_reps: 5, target_reps: 5 }), { set_type: "working", completed_reps: 4, target_reps: 5 }],
  },
  newPRs: [{ set_id: 1, exerciseName: "Squat", weight: 90, reps: 5, estimated1RM: 105 }],
  progressionChanges: [
    { exercise_id: 1, exerciseName: "Squat", oldWeight: 90, newWeight: 92.5, action: "increase", reason: "Alle Sätze geschafft." },
    { exercise_id: 2, exerciseName: "Bench Press", oldWeight: 57.5, newWeight: 57.5, action: "maintain", reason: "Ein Satz verfehlt, Gewicht bleibt." },
    { exercise_id: 3, exerciseName: "Barbell Row", oldWeight: 60, newWeight: 55, action: "deload", reason: "Dritter Fehlversuch in Folge: −10 %." },
  ],
};

const sections = [
  ["prinzipien", "Prinzipien"],
  ["farbe", "Farbe"],
  ["typografie", "Typografie"],
  ["abstand", "Abstand"],
  ["form", "Form und Linien"],
  ["bewegung", "Bewegung"],
  ["komponenten", "Komponenten"],
  ["muster", "Muster"],
  ["sprache", "Sprache"],
  ["verboten", "Nicht erlaubt"],
];

const colorGroups = [
  ["Material", ["bg-inset", "bg-canvas", "bg-panel", "bg-raised", "bg-hover", "line", "line-strong"]],
  ["Text", ["text-max", "text-primary", "text-secondary", "text-tertiary", "text-disabled"]],
  ["Signal", ["signal", "signal-hover", "signal-pressed", "signal-tint"]],
  ["Readouts", ["hit", "hit-tint", "miss", "miss-tint", "record", "record-tint"]],
];

const typeStyles = [
  ["numeric-hero", "142,5", "88–136 / 0,82 · 700 · 62,5 %"],
  ["numeric-xl", "1:42", "72 / 0,85 · 700 · 62,5 %"],
  ["numeric-l", "85", "44 / 0,9 · 700 · 62,5 %"],
  ["numeric-m", "57,5", "28 / 1 · 650 · 62,5 %"],
  ["numeric-s", "5 × 5 · 1.240 kg", "17 / 1,2 · 600 · 87,5 %"],
  ["title-l", "Statistik", "28–36 / 1 · 700 · 87,5 %"],
  ["title-m", "Workout A", "21 / 1,15 · 650 · 100 %"],
  ["title-s", "Bench Press", "16 / 1,3 · 600 · 100 %"],
  ["body", "Das Arbeitsgewicht steigt um 2,5 kg, sobald alle Sätze geschafft sind.", "15 / 1,5 · 400"],
  ["body-s", "Geschätzt nach Epley aus dem schwersten Satz.", "13 / 1,45 · 400"],
  ["label", "Arbeitsgewicht", "11 / 1,2 · 600 · 125 % · +0,14 em · Versalien"],
];

const spaces = [[1, 2], [2, 4], [3, 8], [4, 12], [5, 16], [6, 24], [7, 32], [8, 48], [9, 64], [10, 96]];

const principles = [
  ["Eine Zahl führt.", "Jede Ansicht hat genau eine dominante Anzeige. Alles andere ist sichtbar zweitrangig."],
  ["Farbe ist ein Signal, kein Thema.", "Graphit ist das Material. Amber heißt jetzt. Grün, Rot und Cyan zeigen Ergebnisse."],
  ["Hardware, nicht Papier.", "Eckige Formen, 1-px-Linien, keine Schatten, keine Verläufe."],
  ["Glance im Training, dicht in der Auswertung.", "Gleiche Tokens, zwei Dichten: groß im aktiven Training, kompakt in Verlauf und Statistik."],
  ["Wie ein Coach mit Klemmbrett.", "Zahlen zuerst, keine Slogans, keine Ausrufezeichen. Hervorhebung nur für echte Rekorde."],
];

const copy = [
  ["Du wirst stärker. Hier ist der Beweis.", "Statistik"],
  ["Workout A jetzt starten", "Training starten"],
  ["Bereit für den nächsten Satz?", "Kein Training aktiv"],
  ["Die Anfrage konnte nicht verarbeitet werden.", "Server nicht erreichbar. Starte npm run dev und lade die Seite neu."],
  ["Insgesamt bewegt 29,68 Tonnen", "VOLUMEN GESAMT 29,7 t"],
];

const banned = [
  "Tailwind-Standardpaletten oder Hex-Werte außerhalb von tokens.css",
  "Abgerundete Karten mit dünnem weißem Rand",
  "Schatten, Verläufe, Glow, Blur",
  "Karten in Karten, Icon-Kacheln in Listen",
  "Eyebrow-Labels über Seitentiteln",
  "Zweizeilige Headlines mit farbiger zweiter Zeile",
  "Dekorative Nummerierung 01, 02, 03",
  "Pulsierende Punkte und Status-Pills ohne Aussage",
  "Mehrere Tags pro Zeile",
  "Motivations-Floskeln, rhetorische Fragen, Ausrufezeichen",
  "Mehr als ein amberfarben gefülltes Element pro Ansicht",
  "Wählbare Akzentfarben",
];

// Die Vorschau liest die aktuellen Werte direkt aus dem Stylesheet.
function useTokenValues(names) {
  const ref = useRef(null);
  const [values, setValues] = useState({});
  useLayoutEffect(() => {
    const style = getComputedStyle(ref.current);
    setValues(Object.fromEntries(names.map((name) => [name, style.getPropertyValue(`--li-color-${name}`).trim()])));
  }, [names]);
  return [ref, values];
}
const allColors = colorGroups.flatMap(([, names]) => names);

function luminance(hex) {
  const value = hex.replace("#", "");
  if (value.length !== 6) return null;
  const channels = [0, 2, 4].map((i) => Number.parseInt(value.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}
function contrast(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  if (la == null || lb == null) return null;
  return ((Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)).toFixed(1).replace(".", ",");
}

function Section({ id, title, intro, children }) {
  return (
    <section id={id} className="ds-section" aria-labelledby={`${id}-title`}>
      <header>
        <h2 id={`${id}-title`} className="li-title-l">{title}</h2>
        {intro && <p className="li-body-s">{intro}</p>}
      </header>
      {children}
    </section>
  );
}

/**
 * Zeigt die Gestaltungsregeln und interaktive Beispiele unabhängig vom
 * Trainingszustand.
 * @return {!React.ReactElement}
 */
export default function DesignSystemPage() {
  const [colorRef, colors] = useTokenValues(allColors);
  const [weight, setWeight] = useState(85);
  const [reps, setReps] = useState(5);
  const [tab, setTab] = useState("1rm");
  const [replay, setReplay] = useState(0);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [sets, setSets] = useState([
    { id: 1, reps: 5, state: "hit" },
    { id: 2, reps: 5, state: "hit" },
    { id: 3, reps: 5, state: "active" },
    { id: 4, reps: 5, state: "planned" },
    { id: 5, reps: 5, state: "planned" },
  ]);
  const logSet = () => {
    setSets((current) => {
      const index = current.findIndex((set) => set.state === "active");
      if (index === -1) return current;
      return current.map((set, i) => {
        if (i === index) return { ...set, reps, state: reps >= 5 ? "hit" : "miss" };
        if (i === index + 1) return { ...set, state: "active" };
        return set;
      });
    });
  };
  const doneSets = sets.filter((set) => set.state === "hit" || set.state === "miss").length;

  return (
    <div className="li-root ds" data-density="dense" ref={colorRef}>
      <nav className="ds-toc" aria-label="Design-System-Navigation">
        <a className="li-nav-item" href="/"><LiIcon icon={House} />Zur App</a>
        <LiLabel>Gainmaster Instrument</LiLabel>
        {sections.map(([id, name]) => <a key={id} className="li-nav-item" href={`#${id}`}>{name}</a>)}
      </nav>

      <main className="ds-main">
        <div className="ds-intro">
          <LiLabel>Design System · v1 · 26.10.2026</LiLabel>
          <h1 className="li-title-l">Gainmaster Instrument</h1>
          <p className="li-body">Gainmaster sieht aus und verhält sich wie ein Trainingsinstrument: eine Sportuhr, ein Messgerät, Hardware aus dem Gym. Diese Seite rendert jeden Token und jede Komponente live aus <code className="ds-token">src/design/</code>. Regeln und Begründungen stehen in DESIGN.md.</p>
        </div>

        <Section id="prinzipien" title="Prinzipien">
          <ol className="ds-list">
            {principles.map(([title, text], i) => (
              <li key={title} className="ds-principle">
                <span className="li-numeric-m">{i + 1}</span>
                <div><h3 className="li-title-s">{title}</h3><p className="li-body-s">{text}</p></div>
              </li>
            ))}
          </ol>
        </Section>

        <Section id="farbe" title="Farbe" intro="Werte werden live aus tokens.css gelesen. Kontrast gegen bg-panel.">
          {colorGroups.map(([group, names]) => (
            <div key={group} className="ds-sub">
              <h3 className="li-title-m">{group}</h3>
              <div className="ds-grid">
                {names.map((name) => {
                  const ratio = name.includes("text") || ["signal", "hit", "miss", "record"].includes(name) ? contrast(colors[name] || "", colors["bg-panel"] || "") : null;
                  return (
                    <div key={name} className="ds-swatch">
                      <div className="ds-swatch__chip" style={{ background: `var(--li-color-${name})` }} />
                      <span className="ds-token">--li-color-{name}</span>
                      <code>{colors[name]}{ratio && ` · ${ratio}:1`}</code>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </Section>

        <Section id="typografie" title="Typografie" intro="Saira Variable. Die Breitenachse ersetzt drei Schriften: kondensiert für Zahlen, normal für Text, breit für Labels.">
          <div>
            {typeStyles.map(([name, sample, spec]) => (
              <div key={name} className="ds-type-row">
                <div><div className="ds-token">.li-{name}</div><div className="ds-spec">{spec}</div></div>
                <div className={`li-${name}`}>{sample}</div>
              </div>
            ))}
          </div>
        </Section>

        <Section id="abstand" title="Abstand" intro="4-px-Raster. Nur Werte aus der Skala.">
          <div className="ds-sub">
            {spaces.map(([n, px]) => (
              <div key={n} className="ds-space-row">
                <span className="ds-token">--li-space-{n}</span>
                <span className="ds-spec">{px}</span>
                <span className="ds-space-bar" style={{ width: `var(--li-space-${n})` }} />
              </div>
            ))}
          </div>
        </Section>

        <Section id="form" title="Form und Linien" intro="0 px Radius überall. Rund ist nur, was geometrisch rund ist: die Pausenuhr und Diagrammpunkte. Tiefe entsteht durch eine hellere Fläche plus Linie, nie durch Schatten.">
          <div className="ds-split">
            <div className="ds-sub">
              <div className="li-panel"><LiLabel>bg-panel · line</LiLabel></div>
              <div className="li-panel" style={{ background: "var(--li-color-bg-raised)", borderColor: "var(--li-color-line-strong)" }}><LiLabel>bg-raised · line-strong</LiLabel></div>
              <div className="li-panel li-panel--signal"><LiLabel>Panel mit Signal-Linie: hält die aktuelle Aktion</LiLabel></div>
            </div>
            <LiDial remaining={102} total={180} />
          </div>
        </Section>

        <Section id="bewegung" title="Bewegung" intro="Schnell, linear wirkend, ohne Federn. Segmente füllen sich nacheinander. Keine Hochzähl-Animationen, kein Pulsieren.">
          <div className="ds-sub" key={replay}>
            <LiSegments label="Sätze 3 von 5" segments={demoSegments(["hit", "hit", "active", "off", "off"])} />
            <LiSegments label="Programmwoche 6 von 12" segments={demoSegments([...new Array(5).fill("on"), "active", ...new Array(6).fill("off")])} />
            <div><LiButton onClick={() => setReplay((n) => n + 1)}>Neu abspielen</LiButton></div>
          </div>
        </Section>

        <Section id="komponenten" title="Komponenten" intro="Gruppiert wie SBB Lyne: Action, Container, Display, Form, Indicator, Navigation.">
          <div className="ds-sub">
            <h3 className="li-title-m">Action · Button</h3>
            <div className="ds-row">
              <LiButton variant="primary" icon={Play}>Training starten</LiButton>
              <LiButton>Programm bearbeiten</LiButton>
              <LiButton variant="ghost">Überspringen</LiButton>
              <LiButton variant="danger" icon={Trash2}>Löschen</LiButton>
              <LiButton icon={Timer} aria-label="Pause starten" />
              <LiButton aria-disabled="true">Speichern</LiButton>
            </div>
          </div>

          <div className="ds-sub">
            <h3 className="li-title-m">Display · Readout</h3>
            <div className="ds-grid">
              <LiReadout label="Geschätztes 1RM" value={96} unit="kg" delta="+4,5 kg in 4 Wochen" trend="up" caption="Epley · 5 × 82,5 kg · 21.10." />
              <LiReadout label="Volumen KW 44" value={12.4} unit="t" size="m" delta="−1,8 t" trend="down" />
              <LiReadout label="Trainings" value="3" unit="/ 4" size="m" delta="±0" trend="flat" />
            </div>
          </div>

          <div className="ds-sub">
            <h3 className="li-title-m">Display · Set cells</h3>
            <LiSetCells sets={[{ id: 1, reps: 5, state: "hit" }, { id: 2, reps: 4, state: "miss" }, { id: 3, reps: 5, state: "active" }, { id: 4, reps: 5, state: "planned" }, { id: 5, reps: 5, state: "skipped" }]} />
            <p className="li-body-s">geschafft · verfehlt (tatsächliche Wdh.) · aktuell · geplant · übersprungen</p>
          </div>

          <div className="ds-sub">
            <h3 className="li-title-m">Display · Rows and table</h3>
            <div className="ds-split">
              <ul className="li-rows">
                <li className="li-row" data-state="active"><div><div className="li-title-s">Squat</div><div className="li-body-s">5 × 5 · Pause 3:00</div></div><span><span className="li-numeric-m">85</span><span className="li-unit">kg</span></span></li>
                <li className="li-row"><div><div className="li-title-s">Bench Press</div><div className="li-body-s">5 × 5 · Pause 3:00</div></div><span><span className="li-numeric-m">57,5</span><span className="li-unit">kg</span></span></li>
                <li className="li-row"><div><div className="li-title-s">Barbell Row</div><div className="li-body-s">5 × 5 · Pause 2:00</div></div><span><span className="li-numeric-m">55</span><span className="li-unit">kg</span></span></li>
              </ul>
              <table className="li-table">
                <thead><tr><th>Datum</th><th>Workout</th><th data-align="end">Volumen</th></tr></thead>
                <tbody>
                  <tr><td>Mo 26.10.</td><td>A</td><td data-align="end">4.250 kg</td></tr>
                  <tr><td>Fr 23.10.</td><td>B <LiTag variant="record">PR</LiTag></td><td data-align="end">3.980 kg</td></tr>
                  <tr><td>Mi 21.10.</td><td>A</td><td data-align="end">4.125 kg</td></tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="ds-sub">
            <h3 className="li-title-m">Form · Field, input, stepper</h3>
            <div className="ds-grid">
              <label className="li-field"><span className="li-label">Programmname</span><input className="li-input" placeholder="StrongLifts 5×5" /><span className="li-field__hint">Erscheint in der Seitenleiste.</span></label>
              <label className="li-field"><span className="li-label">Pause</span><input className="li-input" defaultValue="0:00" aria-invalid="true" /><span className="li-field__error">Pause muss mindestens 0:30 sein.</span></label>
              <LiStepper label="Gewicht" value={weight} unit="kg" step={2.5} onChange={setWeight} />
            </div>
          </div>

          <div className="ds-sub">
            <h3 className="li-title-m">Indicator · Tag, alert, toast</h3>
            <div className="ds-row">
              <LiTag>Pausiert</LiTag>
              <LiTag variant="signal">Als Nächstes</LiTag>
              <LiTag variant="record">PR</LiTag>
              <LiTag variant="hit">Geschafft</LiTag>
              <LiTag variant="miss">Verfehlt</LiTag>
            </div>
            <div className="ds-split">
              <LiAlert variant="danger" label="Fehler">Server nicht erreichbar. Starte npm run dev und lade die Seite neu.</LiAlert>
              <div><span className="li-toast"><LiIcon icon={Check} />Satz gespeichert</span></div>
            </div>
          </div>

          <div className="ds-sub">
            <h3 className="li-title-m">Navigation · Nav items, tabs</h3>
            <div className="ds-split">
              <div style={{ background: "var(--li-color-bg-panel)", padding: "var(--li-space-4)" }}>
                <span className="li-nav-item" aria-current="page"><LiIcon icon={House} />Heute</span>
                <span className="li-nav-item"><LiIcon icon={Dumbbell} />Training</span>
                <span className="li-nav-item"><LiIcon icon={ListChecks} />Programme</span>
                <span className="li-nav-item"><LiIcon icon={CalendarDays} />Verlauf</span>
                <span className="li-nav-item"><LiIcon icon={ChartNoAxesCombined} />Statistik</span>
              </div>
              <LiTabs label="Messwert" value={tab} onChange={setTab} tabs={[{ value: "1rm", label: "1RM" }, { value: "weight", label: "Arbeitsgewicht" }, { value: "volume", label: "Volumen" }]} />
            </div>
          </div>
        </Section>

        <Section id="muster" title="Muster" intro="Satz loggen in der Glance-Dichte. Werte anpassen, dann loggen.">
          <div className="ds-split">
            <div data-density="glance">
              <LiPanel signal label={`Squat · Satz ${Math.min(doneSets + 1, sets.length)} von ${sets.length}`}>
                <div className="ds-glance">
                  <div className="ds-glance__set">
                    <span><span className="li-numeric-hero">{new Intl.NumberFormat("de-DE").format(weight)}</span><span className="li-unit">kg</span></span>
                    <span className="li-numeric-xl" style={{ color: reps < 5 ? "var(--li-color-miss)" : "var(--li-color-signal)" }}>×{reps}</span>
                  </div>
                  <LiSetCells sets={sets} />
                  <div className="ds-steppers">
                    <LiNudge label="Gewicht" unit="kg" value={weight} step={2.5} max={500} onChange={setWeight} />
                    <LiNudge label="Wdh." value={reps} step={1} max={100} onChange={setReps} />
                  </div>
                  <LiButton variant="primary" size="large" block icon={Check} onClick={logSet} aria-disabled={doneSets === sets.length}>Satz loggen</LiButton>
                </div>
              </LiPanel>
            </div>
            <LiPanel label="Rekord">
              <div className="ds-sub">
                <div className="ds-row"><LiTag variant="record">PR</LiTag><span className="li-title-s">Squat</span></div>
                <LiReadout value={90} unit="kg" size="xl" delta="+5 kg" trend="up" caption="5 × 90 kg · vorher 85 kg am 21.10." />
                <p className="li-body-s"><LiIcon icon={Trophy} size={16} /> Einzige feierliche Stelle der App. Kein Konfetti, kein Ausrufezeichen.</p>
                <LiButton onClick={() => setSummaryOpen(true)}>Zusammenfassung zeigen</LiButton>
              </div>
            </LiPanel>
          </div>
          {summaryOpen && <WorkoutSummaryModal summary={sampleSummary} onClose={() => setSummaryOpen(false)} />}
        </Section>

        <Section id="sprache" title="Sprache" intro="Trockener Coach. Zahlen zuerst, keine Slogans, keine Ausrufezeichen.">
          <table className="li-table">
            <thead><tr><th>Vorher</th><th>Nachher</th></tr></thead>
            <tbody>{copy.map(([before, after]) => <tr key={before}><td className="ds-dont">{before}</td><td className="ds-do">{after}</td></tr>)}</tbody>
          </table>
        </Section>

        <Section id="verboten" title="Nicht erlaubt" intro="Jeder Punkt allein lässt die Oberfläche generiert aussehen.">
          <ul className="ds-list">{banned.map((item) => <li key={item} className="li-body">{item}</li>)}</ul>
        </Section>
      </main>
    </div>
  );
}
