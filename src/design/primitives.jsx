/**
 * @fileoverview Gemeinsame Bedienelemente des Designsystems. Die aufrufenden
 * Komponenten halten die ausgewählten Werte und verarbeiten Änderungen.
 */

import React, { useEffect, useRef } from "react";
import { X } from "lucide-react";
import "./components.css";

const kg = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 1 });
const cx = (...parts) => parts.filter(Boolean).join(" ");

/**
 * Zeichnet ein dekoratives Lucide-Symbol mit einheitlicher Strichstärke.
 * @param {!Object} props Symbolkomponente, Größe in Pixeln und weitere
 *     SVG-Attribute.
 * @return {!React.ReactElement}
 */
export function LiIcon({ icon: IconComponent, size = 20, ...props }) {
  return <IconComponent size={size} strokeWidth={1.5} strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true" {...props} />;
}

/**
 * Bietet eine Schaltfläche mit optionalem Symbol. Bei reinen
 * Symbolschaltflächen liefert der Aufrufer den zugänglichen Namen.
 * @param {!Object} props Variante, Größe, Symbol, Inhalt und native
 *     Button-Attribute.
 * @return {!React.ReactElement}
 */
export function LiButton({ variant, size, block, icon, children, className, ...props }) {
  const iconOnly = icon && !children;
  return (
    <button
      type="button"
      className={cx("li-button", variant && `li-button--${variant}`, size === "large" && "li-button--large", block && "li-button--block", iconOnly && "li-button--icon", className)}
      {...props}
    >
      {icon && <LiIcon icon={icon} size={size === "large" ? 24 : 20} />}
      {children}
    </button>
  );
}

/**
 * Gruppiert Inhalte mit optionaler Überschrift und zugehöriger Aktion.
 * @param {!Object} props Kopfzeile, Hervorhebung, Inhalt und
 *     Abschnittsattribute.
 * @return {!React.ReactElement}
 */
export function LiPanel({ label, title, action, signal, children, className, ...props }) {
  return (
    <section className={cx("li-panel", signal && "li-panel--signal", className)} {...props}>
      {(label || title || action) && (
        <header className="li-panel__head">
          {title ? <h2 className="li-title-m">{title}</h2> : <span className="li-label">{label}</span>}
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

/**
 * Verwendet für kurze Beschriftungen das angegebene HTML-Element.
 * @param {!Object} props Inhalt und optionaler Elementtyp, standardmäßig span.
 * @return {!React.ReactElement}
 */
export function LiLabel({ children, as: Tag = "span", ...props }) {
  return <Tag className="li-label" {...props}>{children}</Tag>;
}

/**
 * Formatiert Zahlen mit deutschem Dezimalkomma und lässt bereits formatierte
 * Werte unverändert.
 * @param {!Object} props Messwert, Einheit, Größenstufe und optionale
 *     Trendangaben.
 * @return {!React.ReactElement}
 */
export function LiReadout({ label, value, unit, size = "l", delta, trend, caption }) {
  return (
    <div className="li-readout">
      {label && <span className="li-label">{label}</span>}
      <span className="li-readout__value">
        <span className={`li-numeric-${size}`}>{typeof value === "number" ? kg.format(value) : value}</span>
        {unit && <span className="li-unit">{unit}</span>}
      </span>
      {delta && <span className="li-readout__delta" data-trend={trend}>{delta}</span>}
      {caption && <span className="li-body-s">{caption}</span>}
    </div>
  );
}

/**
 * Fasst mehrere farbige Segmente für Hilfstechnologien zu einer beschrifteten
 * Grafik zusammen.
 * @param {!Object} props Zustände der Segmente und gemeinsame Textalternative.
 * @return {!React.ReactElement}
 */
export function LiSegments({ states, label }) {
  return (
    <div className="li-segments" role="img" aria-label={label}>
      {states.map((state, i) => <span key={i} data-state={state} />)}
    </div>
  );
}

/**
 * Stellt die Wiederholungen der Sätze als einzeln auswählbare Felder dar.
 * @param {!Object} props Sätze mit Wiederholungszahl und Zustand sowie
 *     optionale Auswahlfunktion für den nullbasierten Index.
 * @return {!React.ReactElement}
 */
export function LiSetCells({ sets, onSelect }) {
  return (
    <div className="li-set-cells">
      {sets.map((set, i) => (
        <button key={i} type="button" className="li-set-cell" data-state={set.state} aria-label={`Satz ${i + 1}: ${set.reps} Wdh., ${stateNames[set.state]}`} onClick={() => onSelect?.(i)}>
          {set.reps}
        </button>
      ))}
    </div>
  );
}
const stateNames = { planned: "geplant", active: "aktuell", hit: "geschafft", miss: "verfehlt", skipped: "übersprungen" };

/**
 * Kennzeichnet einen kurzen Status innerhalb einer Textzeile.
 * @param {!Object} props Darstellungsvariante und Beschriftung.
 * @return {!React.ReactElement}
 */
export function LiTag({ variant, children }) {
  return <span className={cx("li-tag", variant && `li-tag--${variant}`)}>{children}</span>;
}

/**
 * Meldet dringende Fehler als Alarm und allgemeine Hinweise als Status.
 * @param {!Object} props Variante, Kurzbezeichnung und Meldung.
 * @return {!React.ReactElement}
 */
export function LiAlert({ variant, label, children }) {
  return (
    <div className={cx("li-alert", variant && `li-alert--${variant}`)} role={variant === "danger" ? "alert" : "status"}>
      <span className="li-label">{label}</span>
      <p className="li-body">{children}</p>
    </div>
  );
}

/**
 * Verändert einen angezeigten Zahlenwert in begrenzten Schritten.
 * @param {!Object} props Bezeichnung, Wert, Einheit, Schrittweite, Grenzen und
 *     Rückruf für den neuen Wert.
 * @return {!React.ReactElement}
 */
export function LiStepper({ label, value, unit, step = 1, min = 0, max = Infinity, onChange }) {
  const format = (n) => kg.format(n);
  // Rundung auf Hundertstel verhindert Abweichungen nach vielen Schritten.
  const set = (next) => onChange(Math.min(max, Math.max(min, Math.round(next * 100) / 100)));
  return (
    <div className="li-field">
      <span className="li-label">{label}</span>
      <div className="li-stepper">
        <button type="button" aria-label={`${label} verringern`} onClick={() => set(value - step)}>−</button>
        <span className="li-stepper__value" aria-live="polite">
          <span><span className="li-numeric-l">{format(value)}</span>{unit && <span className="li-unit">{unit}</span>}</span>
        </span>
        <button type="button" aria-label={`${label} erhöhen`} onClick={() => set(value + step)}>+</button>
      </div>
    </div>
  );
}

/**
 * Erhöht oder verringert einen an anderer Stelle angezeigten Wert.
 * @param {!Object} props Bezeichnung, Wert, Einheit, Schrittweite, Grenzen und
 *     Änderungsfunktion.
 * @return {!React.ReactElement}
 */
export function LiNudge({ label, unit, value, step, min = 0, max = Infinity, onChange }) {
  const amount = `${kg.format(step)}${unit ? ` ${unit}` : ""}`;
  const set = (next) => onChange(Math.min(max, Math.max(min, Math.round(next * 100) / 100)));
  return (
    <div className="li-field">
      <span className="li-label">{label}</span>
      <div className="li-nudge">
        <LiButton aria-label={`${label} um ${amount} verringern`} disabled={value - step < min} onClick={() => set(value - step)}>−{kg.format(step)}</LiButton>
        <LiButton aria-label={`${label} um ${amount} erhöhen`} disabled={value + step > max} onClick={() => set(value + step)}>+{kg.format(step)}</LiButton>
      </div>
    </div>
  );
}

/**
 * Visualisiert die verbleibende Pause. Ohne mittige Zeitanzeige übernimmt der
 * Aufrufer die zugängliche Zeitansage.
 * @param {!Object} props Restzeit und Gesamtdauer in Sekunden, Größe,
 *     Strichstärke und Anzeigezustand.
 * @return {!React.ReactElement}
 */
export function LiDial({ remaining, total, size = 200, stroke = 6, center = true, done = false }) {
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const progress = done ? 1 : total ? remaining / total : 0;
  const mmss = `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")}`;
  return (
    <div className="li-dial" data-state={done ? "done" : undefined} role={center ? "timer" : undefined} aria-label={center ? `Pause ${mmss}` : undefined} aria-hidden={center ? undefined : true}>
      <svg width={size} height={size} aria-hidden="true">
        <circle className="li-dial__track" cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} />
        <circle className="li-dial__value" cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} strokeDasharray={circumference} strokeDashoffset={circumference * (1 - progress)} />
      </svg>
      {center && (
        <div className="li-dial__center">
          <span className="li-label">Pause</span>
          <span className="li-numeric-xl">{mmss}</span>
        </div>
      )}
    </div>
  );
}

/**
 * Öffnet einen modalen Dialog und stellt beim Entfernen den vorherigen Fokus
 * wieder her. Escape und Klicks auf den Hintergrund lösen onClose aus.
 * @param {!Object} props Titel, Breitenvariante, Inhalt und Aktion zum
 *     Schließen.
 * @return {!React.ReactElement}
 */
export function LiDialog({ title, wide, onClose, children }) {
  const ref = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const previous = document.activeElement;
    const dialog = ref.current;
    dialog.showModal();
    const cancel = (event) => {
      event.preventDefault();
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
    <dialog ref={ref} className={cx("li-dialog", wide && "li-dialog--wide")} aria-label={title} onClick={(event) => { if (event.target === ref.current) onClose(); }}>
      <header className="li-dialog__head">
        <h2 className="li-title-s">{title}</h2>
        <LiButton variant="ghost" icon={X} aria-label="Schließen" onClick={onClose} />
      </header>
      <div className="li-dialog__body">{children}</div>
    </dialog>
  );
}

/**
 * Meldet den Wert der ausgewählten Option an den Aufrufer.
 * @param {!Object} props Gruppenbeschriftung, Optionen mit Wert und Text,
 *     Auswahl, Änderungsfunktion und Breitenvariante.
 * @return {!React.ReactElement}
 */
export function LiChoice({ legend, options, value, onChange, fill }) {
  return (
    <fieldset className="li-field">
      <legend className="li-label">{legend}</legend>
      <div className={cx("li-choice", fill && "li-choice--fill")}>
        {options.map((option) => (
          <button key={String(option.value)} type="button" className="li-choice__option" aria-pressed={option.value === value} aria-label={option.ariaLabel} disabled={option.disabled} onClick={() => onChange(option.value)}>
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * Kennzeichnet die aktive Registerkarte und meldet den gewählten Wert an die
 * übergeordnete Ansicht.
 * @param {!Object} props Registerkarten, aktuelle Auswahl, Änderungsfunktion
 *     und zugängliche Beschriftung.
 * @return {!React.ReactElement}
 */
export function LiTabs({ tabs, value, onChange, label }) {
  return (
    <div className="li-tabs" role="tablist" aria-label={label}>
      {tabs.map((tab) => (
        <button key={tab.value} type="button" role="tab" className="li-tab" aria-selected={tab.value === value} onClick={() => onChange(tab.value)}>
          {tab.label}
        </button>
      ))}
    </div>
  );
}
