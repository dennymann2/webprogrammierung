# Gainmaster Instrument — Design System

Gainmaster is a strength-training log that also grows your knowledge: physical gains and training science side by side. It looks and behaves like a **training instrument**: a sports watch, a lab readout, a piece of gym hardware. It is not a lifestyle app and not a dashboard template. Every screen exists to show one number you need right now, and to log the next one with the fewest taps. Rest periods are idle time, so that is where learning happens.

**Wordmark:** lowercase `gain` (weight 750, `text-max`) + `master` (weight 450, `text-secondary`) in Saira semi width, followed by a 6px amber square (`--li-wordmark-mark-size`). Body and mind in one word; the square is the logo's only signal color.

This document is the contract for every UI change. If a value or pattern is not here, it does not exist yet: add it here first, then use it.

| File | Role |
| --- | --- |
| `DESIGN.md` | Rules, reasoning, do/don't (this file) |
| `src/design/tokens.css` | Every visual value as a `--li-*` custom property |
| `src/design/components.css` | Text styles and component classes (`.li-*`) |
| `src/design/primitives.jsx` | React wrappers for the components |
| `/system` (route in the app) | Living reference: every token and component rendered |
| `.impeccable.md` | Short design context for impeccable skills; points here |

Decisions locked with the product owner on 2026-10-26: direction **Instrument**, **dark only**, **amber dial** signal, **Saira**, **0px corners**, **two densities**, **no accent picker**, voice **dry coach**.

---

## 1. Principles

1. **One number leads.** Every view has exactly one dominant readout (the weight for the current set, the week's volume, the 1RM). Everything else is visibly secondary. If two things compete, one gets demoted.
2. **Color is a signal, not a theme.** Graphite is the material. Amber means *now / act here*. Green, red and cyan are readouts of results. Nothing is colored to "make it pop".
3. **Hardware, not paper.** Square corners, 1px lines, no shadows, no gradients, no glow. Depth comes from a lighter surface plus a line.
4. **Glance when training, dense when reviewing.** The active workout is read at arm's length with chalky hands. History and statistics are read seated. They use different densities from the same tokens.
5. **Say it like a coach with a clipboard.** Numbers first, no slogans, no exclamation marks. Praise is earned: only a real record gets a highlight.

---

## 2. Tokens

### 2.1 Naming

```
--li-{category}-{role}-{variant}
```

- **Base** (`--li-graphite-700`, `--li-amber-500`, `--li-space-5`): raw palette and scales. Components never read these.
- **Semantic** (`--li-color-signal`, `--li-color-text-secondary`, `--li-type-numeric-l-size`): what a value *means*. This is what CSS uses.
- **Component** (`--li-set-cell-size`, `--li-dial-stroke`): a knob only one component needs.

Rules:
- No raw hex, rgb or px in component or page CSS. If a value is missing, add a token.
- Never reference a base token outside `tokens.css`.
- New tokens follow the pattern above and get a line in this document.

### 2.2 Color

**Material: graphite.** A cool, slightly blue neutral built for this app. It replaces Tailwind's `zinc`, which is a tell of generated UI.

| Token | Value | Use |
| --- | --- | --- |
| `--li-color-bg-inset` | graphite-1000 `#07090C` | Inputs, steppers, wells: things you type into |
| `--li-color-bg-canvas` | graphite-950 `#0B0D11` | Page background |
| `--li-color-bg-panel` | graphite-900 `#11141A` | Panels, sidebar |
| `--li-color-bg-raised` | graphite-850 `#171B22` | Selected nav, menus, dialogs |
| `--li-color-bg-hover` | graphite-800 `#1E232C` | Hover on rows and buttons |
| `--li-color-line` | graphite-700 `#2A303B` | Default 1px line, row separators |
| `--li-color-line-strong` | graphite-600 `#3A414E` | Control borders, table header rule |
| `--li-color-segment-off` | graphite-800 | Unfilled segments and dial track |
| `--li-color-text-max` | graphite-50 `#F5F6F8` | Readout numbers, titles |
| `--li-color-text-primary` | graphite-100 `#E3E6EB` | Body text |
| `--li-color-text-secondary` | graphite-300 `#A0A8B5` | Supporting text (7.7:1 on panel) |
| `--li-color-text-tertiary` | graphite-400 `#7A8393` | Labels, units, captions (4.8:1 on panel, AA) |
| `--li-color-text-disabled` | graphite-500 `#535B6A` | Disabled only. Fails AA on purpose, so never use it for information |

**Signal: amber dial** `#FFB000` (10.1:1 on panel).

| Token | Use |
| --- | --- |
| `--li-color-signal` | The current set, the primary action, active tab underline, focus ring |
| `--li-color-signal-hover` / `-pressed` | Primary button states |
| `--li-color-signal-tint` | Background of the active row only |
| `--li-color-text-on-signal` | Text on amber (graphite-950, 10.6:1) |

Signal budget: **one filled amber element per view** (usually the primary button). Amber outlines and text may appear on the current item. If more than ~5% of a screen is amber, something is wrong.

**Readouts.** These colors only describe a result the user produced.

| Token | Meaning | Example |
| --- | --- | --- |
| `--li-color-hit` `#5ED38C` | Target met | Set completed at planned reps, positive delta |
| `--li-color-miss` `#FF5F52` | Target missed, or destructive | Set below planned reps, negative delta, delete |
| `--li-color-record` `#3DE0C8` | New personal record | PR tag, PR point in a chart |

Each has a `-tint` for backgrounds. Text on tints uses the full color, never black or gray.

What color never does:
- No colored icons, no colored section headers, no colored chart series for decoration.
- No user-selectable accent. Color has a fixed meaning, so it cannot be a preference.
- No gradients, glows, or translucent colored overlays.

One exception: things that depict real physical objects keep their real colors. The plate calculator draws plates in their competition colors (red 25, blue 20, yellow 15, green 10, white 5), defined in `PLATE_STYLES`.

### 2.3 Typography

One family: **Saira Variable** (`@fontsource-variable/saira/wdth.css`), weights 100–900, width 50–125%. The width axis does the job of three fonts:

- **Condensed (62.5%)**: big numbers. Fits "142,5" large in a narrow column, like a scoreboard.
- **Semi (87.5%) / Normal (100%)**: titles, body, buttons.
- **Wide (125%)**: small uppercase labels, like engraved panel labels.

`font-variant-numeric: tabular-nums` is on for the whole app (set on `.li-root`), so columns of weights and timers never jitter.

| Style | Size / leading | Weight | Width | Use |
| --- | --- | --- | --- | --- |
| `numeric-hero` | 88–136 / 0.82 | 700 | 62.5% | Weight of the current set (glance density only) |
| `numeric-xl` | 72 / 0.85 | 700 | 62.5% | Rest timer, the one key number of a page |
| `numeric-l` | 44 / 0.9 | 700 | 62.5% | Primary readouts in panels |
| `numeric-m` | 28 / 1 | 650 | 62.5% | Secondary readouts, exercise weight in lists |
| `numeric-s` | 17 / 1.2 | 600 | 87.5% | Numbers inside body text and tables |
| `title-l` | 28–36 / 1 | 700 | 87.5% | Page title, one per page |
| `title-m` | 21 / 1.15 | 650 | 100% | Panel and section titles |
| `title-s` | 16 / 1.3 | 600 | 100% | Exercise name in rows, dialog titles |
| `body` | 15 / 1.5 | 400 | 100% | Default text |
| `body-s` | 13 / 1.45 | 400 | 100% | Supporting text, hints |
| `label` | 11 / 1.2, +0.14em, caps | 600 | 125% | Field labels, column headers, units in context |

Rules:
- 11px is the floor. Nothing smaller.
- A number and its unit are separate elements: `85` in a numeric style, `kg` in `.li-unit`. The unit is never bold, never the same size.
- German decimals use a comma: `57,5 kg`. Format with `Intl.NumberFormat("de-DE")`.
- No italics. No serif. No letter-spaced lowercase.
- Labels are not eyebrows. A label names the data directly below it ("ARBEITSGEWICHT"). It is never a decorative kicker above a page headline.

### 2.4 Space and size

4px base unit. Use the scale, never in-between values.

| Token | px | Typical use |
| --- | --- | --- |
| `space-1` | 2 | Segment gap |
| `space-2` | 4 | Number to unit, tight icon gap |
| `space-3` | 8 | Inside controls, label to value |
| `space-4` | 12 | Row padding, between related items |
| `space-5` | 16 | Panel padding (dense), mobile gutter |
| `space-6` | 24 | Panel padding (glance), desktop gutter, between panels |
| `space-7` | 32 | Between sections |
| `space-8` | 48 | Page top padding |
| `space-9` | 64 | Large separations |
| `space-10` | 96 | Hero readout breathing room |

Touch targets: minimum 44px (`--li-touch-min`). In glance density, controls are 52px and primary actions 64px.

### 2.5 Shape, lines and elevation

- **Corners: 0.** Everything is square: panels, buttons, inputs, tags, set cells, dialogs, toasts.
- **The only round shapes are geometric data**: the rest timer dial and chart points. Not avatars, not buttons, not status dots.
- **Lines** are 1px (`--li-border-width`). 2px (`--li-border-width-strong`) is reserved for the active state: the current set cell and the selected tab underline.
- **No shadows.** Elevation = surface step + line. Canvas → panel → raised. A dialog is `bg-raised` with `line-strong` on a `bg-scrim`.
- **No nesting.** A panel never contains another panel. Inside a panel, structure comes from rows separated by lines (`.li-rows`), not from boxes.

### 2.6 Motion

Instrument motion is fast, linear-feeling and never bouncy.

| Token | Value | Use |
| --- | --- | --- |
| `duration-instant` | 80ms | Press feedback |
| `duration-fast` | 140ms | Hover, segment fill, tab change |
| `duration-base` | 220ms | Dialog and panel enter |
| `duration-slow` | 400ms | Dial sweep steps |
| `ease-out` | `cubic-bezier(0.2,0,0,1)` | Default |
| `ease-linear` | linear | Timers only |

Allowed: segments filling one by one, the dial sweeping, a row background changing on log. Not allowed: count-up number animations, bouncing, scale-on-hover, pulsing dots, skeleton shimmer, page transitions. `prefers-reduced-motion` sets every duration to 0.

### 2.7 Layout and grid

- Desktop (≥ 900px): fixed sidebar `232px`, content max `1200px`, 12 columns, 24px gutter.
- Mobile (< 900px): 4 columns, 16px gutter, bottom tab bar `64px`, no sidebar.
- Content aligns to the left edge of the grid. No centered hero blocks, no centered empty states.
- Asymmetric splits are preferred: 8/4 or 7/5 columns. Avoid 6/6 and avoid identical tiles in a row.

### 2.8 Density

Set `data-density` on a page root.

| | `glance` (active workout) | `dense` (default: history, statistics, routines) |
| --- | --- | --- |
| Control height | 52px | 36px |
| Large control | 64px | 44px |
| Row height | 56px | 40px |
| Panel padding | 24px | 16px |
| Set cell | 52px | 36px |

### 2.9 Icons

- **Lucide**, `strokeWidth={1.5}`, `strokeLinecap="square"`, `strokeLinejoin="miter"` so line ends match the square corners.
- Sizes 16, 20 or 24 only.
- Icons label actions and navigation. They are never decoration: no icon next to every heading, no icon in front of every stat, **never an icon inside a box or tile**.
- One icon per meaning across the app (Play = start, Check = log, Timer = rest, Trophy = record).

---

## 3. Components

Grouped like SBB Lyne. Every component lists anatomy, variants, states and rules. Class names are in `components.css`, React wrappers in `primitives.jsx`.

### Action

**Button** `.li-button`
- Variants: `--primary` (amber fill; once per view), default (1px line), `--ghost` (text only, for tertiary actions), `--danger` (red text and line; only for destructive actions).
- Modifiers: `--large` (primary actions in glance density), `--block`, `--icon` (square, icon only, requires `aria-label`).
- States: hover (surface step), active (pressed color), focus (amber ring), disabled via `aria-disabled` plus an explanation nearby. Prefer keeping buttons enabled and explaining on click.
- Label: verb first, 1–3 words, sentence case, no punctuation: "Training starten", "Satz loggen", "Löschen".

### Container

**Panel** `.li-panel`
- Anatomy: `__head` (label or `title-m` left, one optional action right), content.
- Variants: default, `--signal` (amber line; only for the panel that holds the current action).
- Never nest panels. Never put a panel inside a row.

**Rows** `.li-rows` / `.li-row`
- The default way to show a list: exercise lists, history entries, PRs.
- Separated by 1px lines. No backgrounds per row, no icon tiles.
- `data-state="active"` gives the amber tint for the current exercise.

**Dialog** `LiDialog` / `.li-dialog`
- Native `<dialog>`: `bg-raised`, `line-strong`, square, on `bg-scrim` (no blur). 560px, `wide` 720px. Head with `title-s` and a ghost close button; Escape and backdrop click close it; focus returns to the trigger.
- Actions stack full width in `.li-dialog__actions`, primary first. Max one primary.

### Display

**Readout** `.li-readout`
- Anatomy: label (what), value + unit (how much), optional delta (`data-trend="up|down|flat"`), optional caption (when / how computed).
- Size follows importance: one `numeric-l` or larger per panel, the rest `numeric-m` or smaller.

**Segments** `.li-segments`
- A row of equal blocks for progress: sets done, weeks in a program, volume vs target.
- States per segment: off, `on` (white), `active` (amber), `hit` (green), `miss` (red).
- Replaces rounded progress bars and percentages where the count is small (≤ 24).

**Set cell** `.li-set-cell`
- One square per planned set. Shows reps.
- States: planned (line), `active` (2px amber), `hit` (green fill, reps), `miss` (red tint, actual reps), `skipped` (dashed).
- Tap to log or edit. Size follows density.

**Dial** `.li-dial`
- Round progress ring for the rest timer only. Track `segment-off`, value amber, center `numeric-xl` mm:ss.

**Table** `.li-table`
- Dense data in history and statistics. Header row in `label` style with a `line-strong` rule. Numbers right-aligned (`data-align="end"`), tabular.

**Chart** (rules for `ExerciseProgressChart`, `MuscleVolumeBreakdown`)
- Line in `text-primary`, 1.5px, no area fill. Gridlines `line`. Axis text `label` style.
- Latest point: amber square. PR points: cyan. Nothing else is colored.
- Bars are flat, square-topped, `text-secondary`; the highlighted bar is amber.

### Form

**Field** `.li-field`: visible `label` above, input, optional hint or error below. Placeholders show an example value, never the label.
**Input** `.li-input`: inset background, 1px `line-strong`, amber border on focus, red with `aria-invalid`.
**Stepper** `.li-stepper`: − / value / + where the value is shown inside the control (set inspector: weight in 1,25-kg steps, reps).
**Nudge** `LiNudge`: a − / + button pair for a value that is already shown elsewhere as a readout. Used on the current-set console so the weight appears once, as the hero number, not twice.
**Choice** `LiChoice` / `.li-choice`: one-of-n square buttons in a fieldset (set type, RPE, bar weight). Selected = amber line, amber tint, max text. `fill` stretches options to equal width.

### Indicator

**Tag** `.li-tag`: square, `label` typography. Variants: neutral, `--signal` (Als Nächstes / Aktiv), `--record` (PR), `--hit`, `--miss`. **Max one tag per row.** If you need two, one of them is text.
**Alert** `.li-alert`: inline message with a `label` ("FEHLER", "HINWEIS") and one sentence. `--danger` uses the red tint. No left accent stripe.
**Toast** `.li-toast`: inverted (white on graphite text), bottom-left on desktop and above the tab bar on mobile, 4.5s, one line: "Satz gespeichert".

### Knowledge

**Answer** `.li-answer`: one full-width row per answer option, `control-height`, 1px line, left-aligned text. One tap answers; there is no submit button. States after answering: `hit` (correct option: green line and tint), `miss` (the chosen wrong option: red line and tint), `dim` (the rest). **Never amber**: the amber fill stays with "Satz loggen".
**Knowledge card** `RestKnowledgeCard`: a panel (no signal line) with label "WISSEN · THEMA", a 5-segment level meter on the right, the question in `title-s`, the answers, and after answering a "RICHTIG"/"FALSCH" label (text plus color), the explanation, "QUELLE · Art · Zitat" and "Stufe 3 von 5 · wieder fällig Mo 14.12.".

### Navigation

**Nav item** `.li-nav-item`: icon + label. Current page: `bg-raised`, max text, and a 6px amber square in front.
**Tabs** `.li-tabs` / `.li-tab`: text tabs with a 2px amber underline on the selected one. No pill backgrounds, no "API" badges in tabs.
**Bottom tab bar** (mobile, < 900px): 5 items, icon + label, solid `bg-panel` with a top line. Current item in max text with a 2px amber line on the tab's top edge.
**Live bar** `.li-livebar`: while a training runs, every other page shows one bar (name, duration, rest, "Zum Training") with an amber line. It is the only place outside the training page that shows the running time.

---

## 4. Patterns

### Log a set (glance)
1. The console (panel with amber line) is about the first unlogged set of the training. Label: "Satz 2 von 5", title: exercise name.
2. Weight is the `numeric-hero` readout, reps `×5` in `numeric-xl` amber, red as soon as reps are set below target.
3. Two nudge pairs adjust before logging: weight ±2,5 kg, reps ±1. No keyboard.
4. "Satz loggen" (the view's one amber fill) dispatches `LOG_SET`: stores weight and reps and starts the rest (normal or after-miss).
5. The cell fills green (hit) or red tint (miss) with the actual reps, the next cell gets the 2px amber outline, the progress segment updates.
6. Shortcut for experienced users: tapping a cell cycles target → one rep less → … → 0 → open. Tapping the weight under a cell opens the set inspector (dialog).
7. When every set is logged the console turns into the finish panel and "Training abschließen" becomes the amber fill.

### Rest timer
- Fixed bar at the bottom of the content (above the tab bar on mobile): 56px dial, label, `numeric-l` time, "−15 s", "+15 s", "Überspringen".
- Label says which rest it is: "Pause" or "Pause nach Fehlversuch".
- At 0:00 the dial turns white, the label reads "Pause vorbei" and the ghost button becomes "Schließen". No sound or vibration.

### Personal record
- The only celebratory moment. Tag `PR` in cyan, the new value with delta: "Squat 90 kg · +5 kg".
- No confetti, no trophy illustration, no exclamation mark.

### Progression
- The next planned weight shows its change as a delta readout: `+2,5 kg` in green, `−10 %` deload in red, `±0` in tertiary.

### Pausenwissen (learning in the rest)
- Every rest that starts loads one card (`GET /api/knowledge/next`), chosen for the exercise just trained; after a missed set, cards marked `trigger: fail` are preferred. At most 5 cards count per training.
- The card sits under the console (side column ≥ 1100px, after the console on mobile). An unanswered card stays until it is answered; an answered card is replaced at the next rest. "Für dieses Training ausblenden" hides cards until the training ends.
- The server grades the answer and only then reveals the right option, the explanation and the source. Leitner boxes 1–5: right moves one box up (next review after 1, 2, 4, 8, 16 days), wrong goes back to box 1 (due tomorrow). Box 5 = "sicher".
- Knowledge progress is shown like strength progress: a readout ("12 / 40 Karten sicher") and segments (green = sicher, white = in Wiederholung, off = neu). No XP, no streaks, no levels as badges.

### Empty state
- Left-aligned. Title names the space, one sentence says what will appear, one button. "Noch keine Trainings · Nach dem ersten Training stehen hier Volumen und Rekorde. · Training starten".
- No illustration, no centered icon.

### Loading
- Show the layout immediately with values as `—`. No shimmer skeletons, no spinners for under 1s.
- For longer loads, a segment bar in the panel head stepping through.

### Errors
- Say what happened and what to do, in one or two sentences, inside `.li-alert--danger`. Never show raw server messages.
- "Server nicht erreichbar. Starte `npm run dev` und lade die Seite neu."

---

## 5. Screen templates

| Screen | Density | Leading readout | Structure |
| --- | --- | --- | --- |
| Heute (Startseite) | dense | Next training and its weights | Title = date, one sentence of purpose. 8 cols: next training panel (`--signal`) with exercise rows and the primary button. 4 cols: week (count, 7-day segments, week volume), Wissensstand (sicher / total, segments). Full width: "So funktioniert Gainmaster" with three live demos (set cell, progression rule, knowledge card) and the tools; Rekorde rows |
| Training (aktiv) | glance | Weight of the current set (`numeric-hero`) | Title + duration, progress segments. ≥ 1100px: exercise panels left, sticky 380px column right (console, Volumen/Geschafft, finish/discard). Below: console first, then exercises. Rest timer fixed at the bottom |
| Programme | dense | — | Tabs (Programme / Übungen / Wger / Generator), program as panel, workouts as rows inside, no nested cards |
| Verlauf | dense | Trainings this month | Activity grid (squares), then a table of sessions |
| Statistik | dense | Estimated 1RM of the selected exercise | Exercise tabs, one `numeric-xl` readout + chart (8 cols), secondary readouts as rows (4 cols) |

---

## 6. Voice and writing

**Tone: dry coach.** Short, factual, numbers first. You, the user, are addressed with "du", but sparingly. The interface doesn't motivate, cheer or philosophize.

Rules:
- No slogans and no filler: delete "Jede Wiederholung zählt.", "Dein Training. Dein Tempo.", "Du wirst stärker. Hier ist der Beweis."
- No exclamation marks, no emoji, no rhetorical questions ("Bereit für den nächsten Satz?").
- Headlines name the thing: "Statistik", "Verlauf", "Workout A". Not a sentence with a period.
- No colored second line under a headline.
- Numbers: `85 kg` (no-break space), `57,5 kg`, `5 × 5`, `3 × 8–10`, `1:42` (mm:ss), `Mo 26.10.`, `KW 44`, `+2,5 kg`, `−10 %`.
- Buttons: verb first, infinitive: "Training starten", "Satz loggen", "Pause überspringen", "Programm speichern".
- Confirmations are past participles: "Satz gespeichert", "Programm aktiviert".

How each kind of text works (based on the GOV.UK content design guidance, the Mailchimp content style guide and Nielsen Norman Group on UI copy, checked 2026-12-11):

| Text | Rule | Before → after |
| --- | --- | --- |
| Page title | Names the screen or its content and makes sense on its own. Never a slogan, never two sentences. | "Du wirst stärker. Hier ist der Beweis." → "Statistik" |
| Eyebrow above a page title | Not used. A label may only name the data directly below it inside a panel ("LETZTE 30 TAGE"). | "DIE BASIS DEINES TRAININGS" → removed |
| Subtitle | One or two factual sentences: what is on this screen, or what you can do here. Most important information first. No adjectives that judge or hype. | "Wähle deinen Plan und sieh, wie er sich steigert." → "Das aktive Programm bestimmt das nächste Training." |
| Empty state | Title names the state, body says when content appears or what to do, then one action. No jokes, no "Hier beginnt …". | "Hier beginnt deine Kurve." → "Noch keine Daten" |
| Button | Verb first, 1–3 words, says what happens. No "OK", no bare "Löschen" in confirmations. | "Zum nächsten Training" → "Zu Heute" |
| "du" / "dein" | "du" for direct instructions only. No possessive on headings or labels. | "Deine Programme" → "Programme" |

Test for every line: would it still make sense to someone who sees the screen for the first time, and does it say something a number or label beside it doesn't already say? If not, delete it.

Glossary (use exactly these words):

| Term | Means | Don't use |
| --- | --- | --- |
| Training | One session in the gym | Workout (as a generic noun), Session, Einheit |
| Workout A / B | A named day in a program | Routine |
| Programm | A set of workouts in rotation | Routinen, Plan |
| Übung | An exercise | Exercise |
| Satz | One set | Set |
| Wdh. | Repetitions | Reps, Wiederholungen in tight spaces |
| Arbeitsgewicht | Planned weight for work sets | Zielgewicht, Gewicht (ambiguous) |
| Rekord / PR | Personal record | Bestleistung |
| Karte | One knowledge card | Flashcard, Quizfrage |
| Pausenwissen | The learning feature | Quiz, Lernmodus |
| Wissensstand | Knowledge progress | Score, XP |
| Stufe 1–5 | Leitner box of a card | Level |
| fällig / sicher | Due for review / box 5 | gemeistert |
| Quelle | Source of a card's claim | Referenz |
| Pause | Rest between sets | Ruhezeit |
| Volumen | kg × Wdh. summed | Gesamtvolumen bewegt |

Before → after, from the current app:

| Before | After |
| --- | --- |
| "Dein Training." + "Plane dein Krafttraining, tracke jeden Satz und sieh deinen Fortschritt." | "Montag, 26.10." + panel titled "Workout A" |
| "Next up in deinem Programm" | Label "ALS NÄCHSTES" |
| "Workout A jetzt starten" | "Training starten" |
| "Bereit für den nächsten Satz?" / "Gerade kein Workout aktiv" | "Kein Training aktiv" |
| "Du wirst stärker. Hier ist der Beweis." | "Statistik" |
| "Die Anfrage konnte nicht verarbeitet werden." | "Server nicht erreichbar. Starte `npm run dev` und lade die Seite neu." |
| "Insgesamt bewegt 29,68 Tonnen" | Label "VOLUMEN GESAMT", readout "29,7 t" |
| Footer "Jede Wiederholung zählt." | Remove the footer |

---

## 7. Accessibility

- Text contrast ≥ 4.5:1 for everything that carries information (all text tokens except `text-disabled`). Readout colors are ≥ 5.7:1 on every surface.
- Color is never the only signal: hit/miss set cells also show the actual reps, trend deltas carry a sign (+/−), PRs carry the "PR" tag.
- Focus: amber 2px ring with a 2px canvas gap (`--li-focus-ring`) on every interactive element.
- Touch targets ≥ 44px. Glance density targets ≥ 52px.
- Steppers have `aria-label`s ("Gewicht verringern") and announce the new value via `aria-live="polite"`.
- `prefers-reduced-motion` turns all motion off through the duration tokens.
- Language is German: `<html lang="de">`, exercise names stay in English.

---

## 8. Not allowed in Gainmaster

These come from the impeccable anti-pattern list plus what was actually found in this codebase. Each one alone makes the UI look generated.

- Tailwind default palettes (`zinc`, `slate`, `blue-500` …) or any hex not in `tokens.css`
- Rounded cards with a thin white border; rounded anything, apart from the dial and chart points
- Shadows, gradients, glows, blurred backgrounds, glassmorphism
- Cards inside cards; icon tiles in lists; an icon on every heading
- Eyebrow labels above page headlines ("DEIN FORTSCHRITT IN ZAHLEN")
- Two-line headlines with a colored second line
- Decorative numbering (01, 02, 03) on rows that already have an order
- Pulsing or "live" dots, status pills that say nothing ("Alles synchronisiert")
- Stat rows where 3–4 tiles have identical weight
- Several tags per row ("AKTIV" + "ALS NÄCHSTES" + "API")
- Motivational filler copy, rhetorical questions, exclamation marks
- More than one amber-filled element per view
- User-selectable accent colors
- Font sizes below 11px, mixed font families, italic or serif display type
- Centered empty states with a big icon
- Gamified learning: XP, points, streak flames, "Level up", badges for cards, "Richtig!" with an exclamation mark
- Cyan or amber for knowledge: cyan stays reserved for strength records, amber for the current action
- A card's answer or explanation in the client before the user answered

---

## 9. Working with Claude

When asking Claude (or any agent) to build UI in this repo:
1. It reads this file and `src/design/tokens.css` first.
2. It uses `.li-*` classes or `primitives.jsx`, never new ad-hoc styles.
3. If something is missing, it proposes the token or component addition here before using it.
4. After a UI change it checks the `/system` page still renders and runs the impeccable `audit` / `critique` skills against Section 8.

## 10. Migration status

Done (2026-10-26):

1. **App shell** (`App.jsx`, `design/app-shell.css`): sidebar with wordmark, glossary nav labels, program block; mobile header and bottom tabs; live bar; toast; load and error states. Removed: footer, breadcrumb top bar, "DU" avatar, status pills, `ThemePicker` and `ThemeContext`. Legacy `--accent` is pinned to the signal amber, so unmigrated pages already use it.
2. **Training (aktiv)** (`ActiveWorkoutPage.jsx`, `training.css`, `components/workout/*`): glance console with `LOG_SET`, square set cells (`SetCell`, was `SetCircle`), exercise panels without chips or numbering, rest timer with dial, set inspector, plate and warm-up calculator, summary, confirm dialogs (`LiDialog`).

3. **Heute** (`HomeDashboard.jsx`, `home.css`, migrated 2026-12-11 together with the rename to Gainmaster and Pausenwissen).

Still to do, in this order (delete legacy CSS as you go):

4. Programme
5. Verlauf and Statistik (tables, charts)
6. Remove `@fontsource/dm-sans`, `@fontsource/manrope`, the legacy variables in `shell.css`, and the dead shell selectors left in `styles.css` media queries (`.sidebar`, `.topbar`, `.main-content` …)
