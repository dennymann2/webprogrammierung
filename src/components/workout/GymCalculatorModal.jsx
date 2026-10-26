import React, { useId, useMemo, useState } from "react";
import { Calculator, Flame, ListPlus, TriangleAlert } from "lucide-react";
import { Button, Modal } from "../../components";
import { BAR_OPTIONS, PLATE_STYLES, calculatePlates, formatKg, generateWarmupSets } from "../../utils/workoutMath";

const QUICK_STEPS = [-5, -2.5, 2.5, 5];
const COLLAR = 10;
const SHAFT = 200;
const PLATE_GAP = 2;

/** Side view of the loaded bar. Plates stack from the collar outwards on both sleeves. */
export function BarbellGraphic({ plates, barWeight }) {
  const stack = plates.reduce((sum, plate) => sum + PLATE_STYLES[plate].width + PLATE_GAP, 0);
  const sleeve = Math.max(110, stack + 18);
  const width = sleeve * 2 + COLLAR * 2 + SHAFT;
  const height = 190;
  const mid = height / 2;
  const leftCollar = sleeve;
  const rightCollar = sleeve + COLLAR + SHAFT;
  const placed = (fromX, direction) => {
    let x = fromX;
    return plates.map((plate, index) => {
      const style = PLATE_STYLES[plate];
      const left = direction < 0 ? x - style.width : x;
      x += direction * (style.width + PLATE_GAP);
      return { plate, style, left, key: `${direction}-${index}` };
    });
  };
  const sides = [...placed(leftCollar - PLATE_GAP, -1), ...placed(rightCollar + COLLAR + PLATE_GAP, 1)];
  const description = plates.length
    ? `Langhantel ${formatKg(barWeight)} kg mit ${plates.map((plate) => `${formatKg(plate)} kg`).join(", ")} pro Seite`
    : `Leere Langhantel, ${formatKg(barWeight)} kg`;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full max-h-52" role="img" aria-label={description}>
      <defs>
        <linearGradient id="lw-steel" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e4e4e7" />
          <stop offset=".5" stopColor="#a1a1aa" />
          <stop offset="1" stopColor="#52525b" />
        </linearGradient>
      </defs>
      <rect x="4" y={mid - 8} width={width - 8} height="16" rx="3" fill="url(#lw-steel)" />
      <rect x={leftCollar + COLLAR} y={mid - 5} width={SHAFT} height="10" fill="#71717a" />
      <rect x={leftCollar + COLLAR + SHAFT * 0.2} y={mid - 5} width={SHAFT * 0.6} height="10" fill="#52525b" opacity=".6" />
      {[leftCollar, rightCollar].map((x) => <rect key={x} x={x} y={mid - 20} width={COLLAR} height="40" rx="2" fill="#d4d4d8" />)}
      {sides.map(({ plate, style, left, key }) => {
        const centerX = left + style.width / 2;
        return (
          <g key={key}>
            <rect x={left} y={mid - style.height / 2} width={style.width} height={style.height} rx="3" fill={style.color} stroke="rgb(0 0 0 / .45)" strokeWidth="1" />
            <text x={centerX} y={mid} fill={style.ink} fontSize={style.width >= 12 ? 10 : 8} fontWeight="700" textAnchor="middle" dominantBaseline="central" transform={`rotate(-90 ${centerX} ${mid})`} style={{ fontFamily: "var(--mono)" }}>
              {formatKg(plate)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function PlateSummary({ groups }) {
  if (!groups.length) return <span className="text-sm text-zinc-400">Keine Scheiben – nur die Stange.</span>;
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Scheiben pro Seite">
      {groups.map(({ weight, count }) => (
        <li key={weight} className="flex items-center gap-2 rounded-full border border-white/10 bg-white/5 py-1 pr-3 pl-1.5 text-sm text-zinc-200">
          <span className="size-4 rounded-full ring-1 ring-black/40" style={{ background: PLATE_STYLES[weight].color }} aria-hidden="true" />
          <span className="font-mono tabular-nums">{count} × {formatKg(weight)}</span>
          <span className="text-zinc-500">kg</span>
        </li>
      ))}
    </ul>
  );
}

const shortPlates = (weight, bar) => {
  if (bar <= 0) return null;
  const { groups, valid } = calculatePlates(weight, bar);
  if (!valid) return null;
  return groups.length ? groups.map(({ weight: plate, count }) => `${count > 1 ? `${count}×` : ""}${formatKg(plate)}`).join(" + ") : null;
};

/**
 * Two tools in one sheet: a greedy plate calculator with a drawn barbell and a
 * warm-up generator that can inject its sets into the running exercise.
 */
export default function GymCalculatorModal({
  exerciseName,
  initialWeight = 60,
  initialBarWeight = 20,
  initialTab = "plates",
  barbell = true,
  existingWarmups = 0,
  maxWarmups = 4,
  onInjectWarmups,
  onClose,
}) {
  const tabId = useId();
  const [tab, setTab] = useState(barbell ? initialTab : "warmup");
  const [weight, setWeight] = useState(Number(initialWeight) || 0);
  const knownBar = BAR_OPTIONS.some((option) => option.weight === Number(initialBarWeight));
  const [barWeight, setBarWeight] = useState(barbell ? (knownBar ? Number(initialBarWeight) : 20) : 0);
  const result = useMemo(() => calculatePlates(weight, barWeight), [weight, barWeight]);
  const warmups = useMemo(() => generateWarmupSets(weight, barWeight).slice(0, Math.max(0, maxWarmups)), [weight, barWeight, maxWarmups]);
  const tabs = barbell
    ? [{ id: "plates", label: "Scheibenrechner", icon: Calculator }, { id: "warmup", label: "Warm-up", icon: Flame }]
    : [{ id: "warmup", label: "Warm-up", icon: Flame }];
  const nudge = (delta) => setWeight((value) => Math.min(500, Math.max(0, Math.round((Number(value) + delta) * 4) / 4)));

  return (
    <Modal title={exerciseName ? `Gym-Rechner · ${exerciseName}` : "Gym-Rechner"} onClose={onClose} wide>
      <div className="flex flex-col gap-5">
        {tabs.length > 1 && (
          <div role="tablist" aria-label="Werkzeug" className="grid grid-cols-2 gap-1 rounded-xl bg-zinc-950/60 p-1">
            {tabs.map(({ id, label, icon: Icon }) => (
              <button key={id} type="button" role="tab" id={`${tabId}-${id}`} aria-selected={tab === id} aria-controls={`${tabId}-${id}-panel`}
                className={`flex min-h-11 items-center justify-center gap-2 rounded-lg text-sm font-semibold ${tab === id ? "bg-[var(--accent)] text-white" : "text-zinc-300 hover:bg-white/5"}`}
                onClick={() => setTab(id)}>
                <Icon size={16} aria-hidden="true" />{label}
              </button>
            ))}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
          <label className="flex flex-col gap-2">
            <span className="text-[11px] font-semibold tracking-[.08em] text-zinc-400 uppercase">{tab === "plates" ? "Zielgewicht" : "Arbeitsgewicht"} · kg</span>
            <div className="flex items-stretch gap-1.5">
              {QUICK_STEPS.slice(0, 2).map((step) => <QuickButton key={step} step={step} onClick={() => nudge(step)} />)}
              <input className="min-w-0 flex-1 text-center font-mono text-xl font-semibold tabular-nums" type="number" inputMode="decimal" min="0" max="500" step="0.25"
                value={weight} onChange={(event) => setWeight(event.target.value === "" ? "" : Math.min(500, Math.max(0, Number(event.target.value))))} />
              {QUICK_STEPS.slice(2).map((step) => <QuickButton key={step} step={step} onClick={() => nudge(step)} />)}
            </div>
          </label>
          {barbell && (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-[11px] font-semibold tracking-[.08em] text-zinc-400 uppercase">Stange</legend>
              <div className="grid grid-cols-3 gap-1 rounded-xl bg-zinc-950/60 p-1">
                {BAR_OPTIONS.map((option) => (
                  <button key={option.weight} type="button" aria-pressed={barWeight === option.weight} title={option.label}
                    className={`min-h-11 rounded-lg px-3 text-xs font-semibold ${barWeight === option.weight ? "bg-white/12 text-zinc-50 ring-1 ring-[var(--accent)]" : "text-zinc-400 hover:bg-white/5"}`}
                    onClick={() => setBarWeight(option.weight)}>
                    <span className="block font-mono text-sm tabular-nums">{option.weight} kg</span>
                    <span className="block text-[10px] font-normal text-zinc-500">{option.label.replace(/^\d+ kg /, "")}</span>
                  </button>
                ))}
              </div>
            </fieldset>
          )}
        </div>

        {tab === "plates" && barbell && (
          <section role="tabpanel" id={`${tabId}-plates-panel`} aria-labelledby={`${tabId}-plates`} className="flex flex-col gap-4">
            <div className="rounded-2xl border border-white/8 bg-[radial-gradient(ellipse_at_center,rgb(255_255_255/.05),transparent_70%)] px-2 py-4">
              <BarbellGraphic plates={result.plates} barWeight={barWeight} />
            </div>
            {!result.valid ? (
              <p className="flex items-center gap-2 text-sm text-amber-300"><TriangleAlert size={16} aria-hidden="true" />Das Zielgewicht liegt unter dem Stangengewicht von <span className="font-mono tabular-nums">{formatKg(barWeight)} kg</span>.</p>
            ) : (
              <>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-sm text-zinc-400">Pro Seite <strong className="font-mono text-lg text-zinc-50 tabular-nums">{formatKg(result.perSide)} kg</strong></span>
                  <span className="text-sm text-zinc-400">Gesamt <strong className="font-mono text-lg text-zinc-50 tabular-nums">{formatKg(result.loadedWeight)} kg</strong></span>
                </div>
                <PlateSummary groups={result.groups} />
                {result.remainderPerSide > 0.001 && (
                  <p className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-200" role="status">
                    <TriangleAlert size={16} className="mt-0.5" aria-hidden="true" />
                    <span>Mit <span className="font-mono tabular-nums">1,25 kg</span> als kleinster Scheibe nicht exakt ladbar. Es fehlen <span className="font-mono tabular-nums">{formatKg(result.remainderPerSide * 2)} kg</span> – geladen sind <span className="font-mono tabular-nums">{formatKg(result.loadedWeight)} kg</span>.</span>
                  </p>
                )}
              </>
            )}
          </section>
        )}

        {tab === "warmup" && (
          <section role="tabpanel" id={`${tabId}-warmup-panel`} aria-labelledby={`${tabId}-warmup`} className="flex flex-col gap-4">
            <p className="text-sm leading-relaxed text-zinc-400">
              {barbell ? "Leere Stange × 10, dann " : ""}<span className="font-mono tabular-nums">50 % × 5</span>, <span className="font-mono tabular-nums">70 % × 3</span> und <span className="font-mono tabular-nums">85 % × 1</span> deines Arbeitsgewichts, kaufmännisch auf <span className="font-mono tabular-nums">2,5 kg</span> gerundet.
            </p>
            {warmups.length ? (
              <ol className="flex flex-col divide-y divide-white/6 rounded-2xl border border-white/8">
                {warmups.map((set, index) => (
                  <li key={index} className="flex items-center gap-3 px-4 py-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full border-2 border-zinc-700 bg-zinc-800/90 font-mono text-sm text-zinc-300">W</span>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm text-zinc-50"><span className="font-mono tabular-nums">{formatKg(set.weight)} kg × {set.targetReps}</span></div>
                      <div className="text-[11px] text-zinc-500">{set.label}{shortPlates(set.weight, barWeight) && <> · pro Seite <span className="font-mono tabular-nums">{shortPlates(set.weight, barWeight)}</span></>}</div>
                    </div>
                  </li>
                ))}
                <li className="flex items-center gap-3 px-4 py-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] font-mono text-sm font-semibold text-white">A</span>
                  <div className="text-sm text-zinc-50">Arbeitssätze mit <span className="font-mono tabular-nums">{formatKg(weight)} kg</span></div>
                </li>
              </ol>
            ) : (
              <p className="rounded-xl border border-white/8 p-4 text-sm text-zinc-400">Das Arbeitsgewicht ist zu leicht für sinnvolle Aufwärmsätze. Mach ein paar lockere Wiederholungen ohne Zusatzgewicht.</p>
            )}
            {onInjectWarmups && (
              <>
                {existingWarmups > 0 && <p className="text-xs text-zinc-500">Diese Übung hat bereits <span className="font-mono tabular-nums">{existingWarmups}</span> Aufwärmsätze. Neue Sätze werden zusätzlich vorangestellt.</p>}
                <Button type="button" icon={ListPlus} disabled={!warmups.length} onClick={() => onInjectWarmups(warmups.map(({ weight: setWeight, targetReps }) => ({ weight: setWeight, targetReps })))}>
                  Aufwärmsätze in Übung einfügen
                </Button>
              </>
            )}
          </section>
        )}
      </div>
    </Modal>
  );
}

function QuickButton({ step, onClick }) {
  return (
    <button type="button" className="min-h-12 min-w-12 rounded-xl border border-white/10 bg-white/5 px-2 font-mono text-xs text-zinc-200 tabular-nums hover:bg-white/10"
      aria-label={`${step > 0 ? "Plus" : "Minus"} ${formatKg(Math.abs(step))} kg`} onClick={onClick}>
      {step > 0 ? "+" : "−"}{formatKg(Math.abs(step))}
    </button>
  );
}
