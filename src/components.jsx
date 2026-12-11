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
export function PanelTitle({ title, meta, children }) {
  return (
    <div className="panel-title">
      <h2>{title}</h2>
      {meta && <span className="muted small">{meta}</span>}
      {children}
    </div>
  );
}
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
export function PrBadge({ children = "Neuer PR" }) {
  return (
    <span className="pr-badge">
      <Trophy size={13} />
      {children}
    </span>
  );
}
