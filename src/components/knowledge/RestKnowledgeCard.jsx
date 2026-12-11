import React from "react";
import { X } from "lucide-react";
import { useWorkout } from "../../context/WorkoutContext";
import { LiButton, LiPanel, LiSegments } from "../../design/primitives";
import { knowledgeTopicNames, sourceTypeNames } from "../../lib";
import "./knowledge.css";

const MAX_BOX = 5;
const dueDate = (iso) => new Date(iso).toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" });
/** Fünf Segmente für die Lernstufe; die gerade erreichte Stufe in Grün (richtig) oder Rot (falsch). */
function levelStates(box, result) {
  return Array.from({ length: MAX_BOX }, (_, index) => {
    if (index >= (box ?? 0)) return "off";
    if (result && index === box - 1) return result.correct ? "hit" : "miss";
    return "on";
  });
}

/**
 * Pausenwissen im Training: eine Frage pro Pause, drei Antworten, ein Tipp
 * antwortet. Danach Begründung, Quelle und neue Lernstufe. Kein Amber – das
 * bleibt „Satz loggen“ vorbehalten – und kein Punkte- oder Konfetti-Kram.
 */
export default function RestKnowledgeCard() {
  const { knowledgeCard, answerKnowledgeCard, dispatch } = useWorkout();
  if (!knowledgeCard) return null;
  const { card, status, choice, result, error } = knowledgeCard;
  const answered = status === "answered" && result;
  const box = answered ? result.box_after : card.box;
  const optionState = (index) => {
    if (!answered) return status === "grading" && index === choice ? "chosen" : undefined;
    if (index === result.correct_choice) return "hit";
    if (index === choice) return "miss";
    return "dim";
  };

  return (
    <LiPanel
      className="li-knowledge"
      label={`Wissen · ${knowledgeTopicNames[card.topic] ?? card.topic}`}
      action={<div className="li-knowledge__level"><LiSegments states={levelStates(box, answered ? result : null)} label={`Stufe ${box ?? 0} von ${MAX_BOX}`} /></div>}
      aria-label="Pausenwissen"
    >
      <div className="li-knowledge__body">
        <h3 className="li-title-s">{card.question}</h3>
        <div className="li-knowledge__options" role="group" aria-label="Antworten">
          {card.options.map((option, index) => (
            <button key={index} type="button" className="li-answer" data-state={optionState(index)} disabled={status !== "open"} aria-pressed={choice === index} onClick={() => answerKnowledgeCard(index)}>
              {option}
            </button>
          ))}
        </div>
        {error && <p className="li-field__error" role="alert">{error}</p>}
        {answered && (
          <div className="li-knowledge__result" aria-live="polite">
            <span className="li-label" data-state={result.correct ? "hit" : "miss"}>{result.correct ? "Richtig" : "Falsch"}</span>
            <p className="li-body-s">{result.explanation}</p>
            <p className="li-label li-knowledge__source">Quelle · {sourceTypeNames[result.source_type] ?? result.source_type} · {result.source}</p>
            <p className="li-body-s">Stufe {result.box_after} von {MAX_BOX} · wieder fällig {dueDate(result.due_at)}</p>
          </div>
        )}
        <LiButton variant="ghost" icon={X} onClick={() => dispatch({ type: "KNOWLEDGE_HIDE_FOR_SESSION" })}>Für dieses Training ausblenden</LiButton>
      </div>
    </LiPanel>
  );
}
