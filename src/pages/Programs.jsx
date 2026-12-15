import React, { useCallback, useState } from "react";
import { Check, ChevronDown, Dumbbell, Pencil, Play, Plus, Sparkles, Zap } from "lucide-react";
import { api, number, progressionRule } from "../lib";
import { Button, ErrorBox, ExerciseRow, PageTitle } from "../components";
import RoutineExerciseModal from "../components/routines/RoutineExerciseModal";

const reps = (exercise) =>
  exercise.target_reps_min === exercise.target_reps_max ? exercise.target_reps_min : `${exercise.target_reps_min}–${exercise.target_reps_max}`;

/**
 * Verwaltet die Programmwahl und die Trainingstage eines Programms.
 * @param {!Object} props Programme, aktive Sitzung und Aktionen für Start,
 *     Generator, Rückmeldungen und Aktualisierung.
 * @return {!React.ReactElement}
 */
export default function Programs({ data, refresh, notify, startWorkout, activeWorkout, onOpenGenerator }) {
  const [modal, setModal] = useState(null);
  const [expanded, setExpanded] = useState(() => {
    const active = data.programs.find((program) => program.is_active);
    return active?.routines[active.next_routine_index % active.routines.length]?.id ?? null;
  });
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const close = useCallback(() => setModal(null), []);
  const locked = !!activeWorkout;

  const activate = async (program) => {
    setBusy(program.id);
    setError(null);
    try {
      await api(`/programs/${program.id}/activate`, { method: "POST" });
      await refresh();
      notify(`${program.name} ist jetzt aktiv. Dein nächstes Training ist bereit.`);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <PageTitle title="Programme" subtitle="Das aktive Programm bestimmt das nächste Training. Jeder Trainingstag lässt sich hier direkt starten oder bearbeiten.">
        <Button className="secondary" icon={Sparkles} onClick={onOpenGenerator}>Mit KI generieren</Button>
      </PageTitle>
      <ErrorBox error={error} />
      {locked && <p className="locked-note small"><Zap size={14} />Training „{activeWorkout.routineName}“ läuft. Programme und Routinen sind bis zum Abschluss schreibgeschützt.</p>}
      <div className="program-list">
        {data.programs.map((program) => {
          const nextIndex = program.routines.length ? program.next_routine_index % program.routines.length : -1;
          return (
            <section className={`program-panel panel ${program.is_active ? "is-active" : ""}`} key={program.id} aria-labelledby={`program-${program.id}`}>
              <div className="program-header">
                <div className="program-heading">
                  <span className="program-symbol"><Dumbbell size={27} /></span>
                  <div>
                    <div className="flex gap-3 items-center wrap">
                      <h2 id={`program-${program.id}`}>{program.name}</h2>
                      {program.is_active && <span className="active-tag"><Check size={12} />Aktiv</span>}
                    </div>
                    <p className="muted">{program.description || `${program.routines.length} Trainingstage`}</p>
                  </div>
                </div>
                {!program.is_active && (
                  <Button className="secondary" busy={busy === program.id} disabled={locked || busy !== null} onClick={() => activate(program)}>Als aktiv setzen</Button>
                )}
              </div>
              <div className="routine-list">
                {program.routines.map((routine, index) => {
                  const open = expanded === routine.id;
                  const running = activeWorkout?.routineId === routine.id;
                  const sets = routine.exercises.reduce((sum, exercise) => sum + exercise.target_sets, 0);
                  return (
                    <div className={`routine-block ${open ? "is-open" : ""}`} key={routine.id}>
                      <div className="routine-row">
                        <button type="button" className="routine-summary" onClick={() => setExpanded(open ? null : routine.id)} aria-expanded={open} aria-controls={`routine-${routine.id}`}>
                          <span className="day-letter">{String.fromCodePoint(65 + index)}</span>
                          <span className="grow">
                            <strong>{routine.name}</strong>
                            <span>{routine.exercises.length} Übungen · {sets} Sätze</span>
                          </span>
                          {program.is_active && index === nextIndex && <span className="next-tag">ALS NÄCHSTES</span>}
                          <ChevronDown size={18} className={open ? "rotated" : ""} />
                        </button>
                        <div className="routine-row-actions">
                          <button type="button" className="icon-button" disabled={locked} onClick={() => setModal({ mode: "routine", program, routine })} aria-label={`${routine.name} bearbeiten`} title="Routine bearbeiten"><Pencil size={16} /></button>
                          <Button className={running ? "compact" : "secondary compact"} icon={Play} disabled={(locked && !running) || !routine.exercises.length} onClick={() => startWorkout(routine)} aria-label={`${routine.name} ${running ? "fortsetzen" : "starten"}`}>
                            {running ? "Fortsetzen" : "Starten"}
                          </Button>
                        </div>
                      </div>
                      {open && (
                        <div className="routine-detail" id={`routine-${routine.id}`}>
                          {routine.exercises.map((exercise, position) => (
                            <ExerciseRow
                              key={exercise.id}
                              exercise={exercise}
                              index={position}
                              trailing={
                                <div className="exercise-row-trailing">
                                  <span className={`rule-chip rule-${exercise.progression_type}`} title={`${exercise.target_sets} × ${reps(exercise)} · Steigerung ${number(exercise.weight_increment, 2)} kg`}>{progressionRule(exercise)}</span>
                                  <strong className="weight">{number(exercise.current_weight, 2)} <span>kg</span></strong>
                                  <button type="button" className="icon-button" disabled={locked} aria-label={`${exercise.name} bearbeiten`} onClick={() => setModal({ mode: "config", program, config: exercise })}><Pencil size={15} /></button>
                                </div>
                              }
                            />
                          ))}
                          <div className="routine-detail-footer">
                            <span className="small muted"><Zap size={14} />Progression wird nach jedem abgeschlossenen Training berechnet.</span>
                            <button type="button" className="text-link" disabled={locked} onClick={() => setModal({ mode: "exercise", program, routine })}><Plus size={15} />Übung hinzufügen</button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              <button type="button" className="add-routine" disabled={locked} onClick={() => setModal({ mode: "create", program })}>
                <Plus size={17} />Routine oder eigene Übung anlegen
              </button>
            </section>
          );
        })}
      </div>
      {modal && <RoutineExerciseModal {...modal} catalog={data.exercises} refresh={refresh} notify={notify} onClose={close} />}
    </>
  );
}
