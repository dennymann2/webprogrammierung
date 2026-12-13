/**
 * @fileoverview Gemeinsame Darstellungs- und Formularelemente für die
 * Verwaltung von Übungen und Programmen.
 */

import React, { useEffect, useRef } from "react";
import {
  ArrowRight,
  Dumbbell,
  X,
  AlertCircle,
  Check,
  LoaderCircle,
  TrendingUp,
  Trophy,
} from "lucide-react";
import { number, muscleNames } from "./lib";

/**
 * Blendet dekorative Symbole für Hilfstechnologien standardmäßig aus.
 * @param {!Object} props Symbolkomponente, Größe in Pixeln und weitere
 *     SVG-Attribute.
 * @return {!React.ReactElement}
 */
export function Icon({ icon: IconComponent, size = 20, ...props }) {
  return (
    <IconComponent
      size={size}
      strokeWidth={1.8}
      aria-hidden="true"
      {...props}
    />
  );
}

/**
 * Sperrt die Schaltfläche während einer laufenden Anfrage und ersetzt das
 * Symbol durch eine Ladeanzeige.
 * @param {!Object} props Inhalt, Symbol, Ladezustand und native
 *     Button-Attribute.
 * @return {!React.ReactElement}
 */
export function Button({
  children,
  icon,
  className = "",
  busy,
  disabled,
  ...props
}) {
  return (
    <button
      className={`button ${className}`}
      disabled={busy || disabled}
      {...props}
    >
      {busy ? (
        <LoaderCircle size={18} className="spin" />
      ) : (
        icon && <Icon icon={icon} size={18} />
      )}
      {children}
    </button>
  );
}

/**
 * Ordnet Seitentitel und zugehörige Aktionen im Seitenkopf an.
 * @param {!Object} props Titel, optionale Zusatzzeilen und Aktionen.
 * @return {!React.ReactElement}
 */
export function PageTitle({ eyebrow, title, children, subtitle }) {
  return (
    <div className="page-title">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

/**
 * Beschriftet einen Abschnitt und gruppiert die zugehörigen Aktionen.
 * @param {!Object} props Titel, Zusatzinformation und Aktionen.
 * @return {!React.ReactElement}
 */
export function PanelTitle({ title, meta, children }) {
  return (
    <div className="panel-title">
      <h2>{title}</h2>
      {meta && <span className="muted small">{meta}</span>}
      {children}
    </div>
  );
}

/**
 * Erklärt eine leere Ansicht und bietet Platz für den nächsten Schritt.
 * @param {!Object} props Titel, Erklärung, Symbol und optionale Aktionen.
 * @return {!React.ReactElement}
 */
export function Empty({ title, text, children, icon: EmptyIcon = Dumbbell }) {
  return (
    <div className="empty">
      <EmptyIcon size={32} />
      <h3>{title}</h3>
      <p>{text}</p>
      {children}
    </div>
  );
}

/**
 * Zeigt einen einzelnen Fehlertext oder die Feldfehler der API als Alarm.
 * @param {!Object} props Fehlertext oder Fehlerobjekt.
 * @return {?React.ReactElement}
 */
export function ErrorBox({ error }) {
  if (!error) return null;
  return (
    <div className="error-box" role="alert">
      <AlertCircle size={18} />
      <div>
        {typeof error === "string"
          ? error
          : Object.entries(error.errors || { general: error.message }).map(
              ([key, value]) => <div key={key}>{value}</div>,
            )}
      </div>
    </div>
  );
}

/**
 * Verbindet eine Eingabe mit ihrer Beschriftung. Feldfehler haben Vorrang vor
 * dem normalen Hinweis.
 * @param {!Object} props Beschriftung, Eingabeelement, Fehlermeldung und
 *     Hinweis.
 * @return {!React.ReactElement}
 */
export function Field({ label, error, children, hint, className = "" }) {
  return (
    <label className={`field ${className}`}>
      <span>{label}</span>
      {children}
      {error ? (
        <small className="field-error">{error}</small>
      ) : (
        hint && <small>{hint}</small>
      )}
    </label>
  );
}

/**
 * Ordnet das Übungssymbol über die Muskelgruppe einer Darstellungsvariante zu.
 * @param {!Object} props Muskelgruppe und optionale Vergrößerung.
 * @return {!React.ReactElement}
 */
export function ExerciseGlyph({ group = "Legs", large }) {
  return (
    <div
      className={`exercise-glyph ${large ? "large" : ""}`}
      data-group={group}
    >
      <Dumbbell size={large ? 25 : 21} strokeWidth={1.6} />
    </div>
  );
}

/**
 * Zeigt eine Übung mit ihren Trainingsvorgaben in der Routinenliste.
 * @param {!Object} props Übung, Position und optionales Element am Zeilenende.
 * @return {!React.ReactElement}
 */
export function ExerciseRow({ exercise, index, trailing }) {
  return (
    <div className="exercise-row">
      <span className="row-number">{String(index + 1).padStart(2, "0")}</span>
      <ExerciseGlyph group={exercise.muscle_group} />
      <div className="grow">
        <strong>{exercise.name}</strong>
        <span className="small muted">
          {muscleNames[exercise.muscle_group]} · {exercise.target_sets} ×{" "}
          {exercise.target_reps_min === exercise.target_reps_max
            ? exercise.target_reps_min
            : `${exercise.target_reps_min}–${exercise.target_reps_max}`}{" "}
          Wiederholungen
        </span>
      </div>
      {trailing || (
        <strong className="weight">
          {number(exercise.current_weight)} <span>kg</span>
        </strong>
      )}
    </div>
  );
}

/**
 * Öffnet ein Formular als modalen Dialog. Beim Schließen erhält das zuvor
 * aktive Element den Fokus zurück.
 * @param {!Object} props Titel, Inhalt, Breitenvariante und Aktion zum
 *     Schließen.
 * @return {!React.ReactElement}
 */
export function Modal({ title, children, onClose, wide = false }) {
  const ref = useRef(null),
    closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const previous = document.activeElement;
    const dialog = ref.current;
    dialog.showModal();
    const cancel = (e) => {
      e.preventDefault();
      closeRef.current();
    };
    dialog.addEventListener("cancel", cancel);
    document.body.style.overflow = "hidden";
    return () => {
      dialog.removeEventListener("cancel", cancel);
      document.body.style.overflow = "";
      previous?.focus?.();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={`modal ${wide ? "wide" : ""}`}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="modal-header">
        <h2>{title}</h2>
        <button
          className="icon-button"
          onClick={onClose}
          aria-label="Schließen"
        >
          <X size={22} />
        </button>
      </div>
      <div className="modal-body">{children}</div>
    </dialog>
  );
}

/**
 * Stellt altes und neues Arbeitsgewicht mit der Begründung gegenüber.
 * @param {!Object} props Gewichtsentscheidung der API für eine Übung.
 * @return {!React.ReactElement}
 */
export function ChangeBadge({ change }) {
  return (
    <div className={`change-badge ${change.action}`}>
      <TrendingUp size={17} />
      <div>
        <strong>{change.exerciseName}</strong>
        <span>
          {number(change.oldWeight)} → {number(change.newWeight)} kg ·{" "}
          {change.reason}
        </span>
      </div>
    </div>
  );
}

/**
 * Stellt den Trainingsfortschritt als beschrifteten Balken dar.
 * @param {{value: number}} props Fortschritt in Prozent von 0 bis 100.
 * @return {!React.ReactElement}
 */
export function Progress({ value }) {
  return (
    <div
      className="progress-track"
      role="progressbar"
      aria-label="Trainingsfortschritt"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value)}
    >
      <div style={{ width: `${Math.min(100, value)}%` }} />
    </div>
  );
}

/**
 * Markiert einen persönlichen Rekord.
 * @param {!Object} props Optionale Beschriftung anstelle von „Neuer PR“.
 * @return {!React.ReactElement}
 */
export function PrBadge({ children = "Neuer PR" }) {
  return (
    <span className="pr-badge">
      <Trophy size={13} />
      {children}
    </span>
  );
}
