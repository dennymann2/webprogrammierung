import React from "react";
import { ArrowRight, CheckCheck, Trophy } from "lucide-react";
import { Button, Modal } from "../../components";
import { number } from "../../lib";
import { formatKg } from "../../utils/workoutMath";

const kg = (value) => formatKg(value, 1);

/** "↑ +2,5 kg – Alle 5x5 Sätze erreicht!" / "↓ -10 % Auto-Deload …" / "= …" */
export function progressionDetail(change) {
  const delta = Number(change.newWeight) - Number(change.oldWeight);
  const reason = String(change.reason ?? "").replace(/\.$/, "");
  if (change.action === "increase") return { arrow: "↑", text: `+${formatKg(delta)} kg – ${reason}`, tone: "text-[var(--accent)]" };
  if (change.action === "deload") return { arrow: "↓", text: reason, tone: "text-amber-300" };
  return { arrow: "=", text: reason, tone: "text-zinc-400" };
}

function Metric({ value, unit, label }) {
  return (
    <div className="flex flex-col items-center gap-1 px-2">
      <strong className="font-mono text-2xl font-semibold text-zinc-50 tabular-nums md:text-3xl">{value}<span className="ml-1 text-sm font-normal text-zinc-500">{unit}</span></strong>
      <span className="text-[11px] text-zinc-400">{label}</span>
    </div>
  );
}

/** Post-workout report: totals, new PRs and the auto-progression for every lift. */
export default function WorkoutSummaryModal({ summary, onClose }) {
  const workout = summary.workout ?? summary;
  const working = (workout.sets ?? []).filter((set) => set.set_type !== "warmup");
  const achieved = working.filter((set) => set.completed_reps >= set.target_reps).length;
  const prs = summary.newPRs ?? [];
  const changes = summary.progressionChanges ?? [];
  const minutes = Math.max(0, Math.round((Number(workout.duration_sec) || 0) / 60));

  return (
    <Modal title="Training gespeichert" onClose={onClose} wide>
      <div className="flex flex-col gap-6">
        <div className="flex flex-col items-center gap-2 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] text-[var(--accent)]"><CheckCheck size={30} aria-hidden="true" /></span>
          <h2 className="text-xl">Stark. Wieder einen Schritt weiter.</h2>
          <p className="text-sm text-zinc-400">{workout.routine_name} · alle erfassten Sätze sind im Logbuch.</p>
        </div>

        <div className="grid grid-cols-3 divide-x divide-white/8 border-y border-white/8 py-5">
          <Metric value={minutes} unit="min" label="Dauer" />
          <Metric value={formatKg(workout.total_volume, 0)} unit="kg" label="Gesamtvolumen" />
          <Metric value={`${achieved}/${working.length}`} label="Sätze geschafft" />
        </div>

        {prs.length > 0 && (
          <section aria-labelledby="summary-prs" className="flex flex-col gap-2">
            <h3 id="summary-prs" className="text-sm">Neue Personal Records</h3>
            <ul className="flex flex-col gap-2">
              {prs.map((pr) => (
                <li key={pr.set_id ?? `${pr.exercise_id}-${pr.set_number}`} className="flex items-center gap-3 rounded-xl border border-yellow-400/30 bg-yellow-400/8 px-3 py-2.5">
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-gradient-to-b from-yellow-300 to-amber-500 px-2 py-1 text-[11px] font-bold text-zinc-950 shadow-[0_0_12px_rgb(250_204_21/.35)]"><Trophy size={12} aria-hidden="true" />PR</span>
                  <span className="min-w-0 flex-1 truncate text-sm text-zinc-50">{pr.exerciseName ?? pr.exercise_name}</span>
                  <span className="text-right text-xs text-zinc-300"><span className="font-mono tabular-nums">{kg(pr.weight)} kg × {pr.reps}</span><span className="block text-[10px] text-zinc-500">e1RM <span className="font-mono tabular-nums">{number(pr.estimated1RM)} kg</span></span></span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {changes.length > 0 && (
          <section aria-labelledby="summary-progression" className="flex flex-col gap-2">
            <h3 id="summary-progression" className="text-sm">Auto-Progression fürs nächste Training</h3>
            <ul className="flex flex-col divide-y divide-white/6 rounded-2xl border border-white/8">
              {changes.map((change) => {
                const detail = progressionDetail(change);
                return (
                  <li key={change.exercise_id} className="flex flex-col gap-1 px-4 py-3">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <strong className="text-sm text-zinc-50">{change.exerciseName}:</strong>
                      <span className="font-mono text-sm text-zinc-200 tabular-nums">{kg(change.oldWeight)} kg <span className="text-zinc-500" aria-label="auf">➔</span> <span className={change.action === "maintain" ? "" : detail.tone}>{kg(change.newWeight)} kg</span></span>
                    </div>
                    <p className={`text-xs ${detail.tone}`}><span aria-hidden="true">({detail.arrow} </span>{detail.text}<span aria-hidden="true">)</span></p>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <Button icon={ArrowRight} onClick={onClose}>Zurück zur Startseite</Button>
      </div>
    </Modal>
  );
}
