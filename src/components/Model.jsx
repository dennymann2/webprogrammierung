import React, { useEffect, useRef, useState } from "react";
import { Dumbbell as DumbbellIcon, Box, Pause, Play, Rotate3D, RotateCcw } from "lucide-react";
import { LiButton, LiDialog } from "../design/primitives";
import { muscleNames } from "../lib";
import { repetition } from "../models/motion";

const exercises = new Set(["Squat", "Bench Press", "Deadlift", "Overhead Press", "Barbell Row", "Pull-ups", "Incline Dumbbell Press", "Romanian Deadlift", "Lat Pulldown", "Leg Press", "Lateral Raise", "Barbell Curl"]);
const slug = name => name ? name.toLowerCase().replaceAll(" ", "-") : "barbell";

/**
 * Öffnet das Übungsmodell bei Bedarf. Für Übungen ohne Modell bleibt in der
 * Vorschau ein Hantelsymbol, die separate Schaltfläche entfällt.
 * @param {{exercise: !Object, preview: (boolean|undefined)}} props
 *     Katalogübung und optionaler Vorschaumodus.
 * @return {?React.ReactElement}
 */
export function ExerciseView({exercise, preview}) {
  const [open, setOpen] = useState(false);
  const {name, muscle_group} = exercise;
  if (!exercises.has(name)) return preview ? <DumbbellIcon /> : null;
  return <>
    {preview ? <button className="model-preview" aria-label={name + " in 3D ansehen"} onClick={() => setOpen(true)}>
      <img alt="" src={"/models/" + slug(name) + ".webp"} /><Box size={14} />
    </button> : <LiButton variant="ghost" icon={Box} onClick={() => setOpen(true)}>3D-Ansicht</LiButton>}
    {open && <LiDialog title={name} onClose={() => setOpen(false)}>
      <Model exercise={name} />
      <p className="li-body-s">Schematische Bewegung · {muscleNames[muscle_group] || muscle_group}</p>
    </LiDialog>}
  </>;
}

/**
 * Lädt die drehbare Szene bei Bedarf. Bis WebGL bereitsteht oder falls die
 * Initialisierung scheitert, bleibt ein Standbild sichtbar.
 * @param {{exercise: (string|undefined)}} props Optionaler Übungsname. Ohne
 *     Übung erscheint die Langhantel.
 * @return {!React.ReactElement}
 */
export default function Model({exercise}) {
  const ref = useRef(null);
  const view = useRef({yaw:0, tilt:0, phase:1});
  const redraw = useRef(null);
  const drag = useRef(null);
  const [status, setStatus] = useState("loading");
  const [playing, setPlaying] = useState(false);
  const [phase, setPhase] = useState(1);

  useEffect(() => {
    let closed = false, model, observer;
    const canvas = ref.current;
    // Bei fehlendem WebGL bleibt das Standbild sichtbar. In diesem Fall
    // werden weder Three.js noch die Geometrien heruntergeladen.
    const context = canvas.getContext("webgl2", { alpha: true, antialias: true });
    if (!context) {
      setStatus("fallback");
      return;
    }
    // Fehlt die Schrift, zeichnet die Hantel mit der Ersatzschrift weiter.
    const font = exercise ? null : document.fonts.load('800 80px "Barlow Condensed"').catch(() => {});
    Promise.all([import("../models/scene"), font]).then(([{mount}]) => {
      // Der Dialog kann schon vor dem Ende des dynamischen Imports schließen.
      if (closed) return;
      model = mount(canvas, context, exercise);
      redraw.current = () => {
        const {yaw, tilt, phase} = view.current;
        model.draw(yaw, tilt, phase);
      };
      observer = new ResizeObserver(() => { model.resize(); redraw.current?.(); });
      observer.observe(canvas);
      model.resize();
      redraw.current();
      setStatus("ready");
    }).catch(() => { if (!closed) setStatus("fallback"); });
    return () => {
      closed = true;
      observer?.disconnect();
      redraw.current = null;
      model?.dispose();
    };
  }, [exercise]);

  function seek(value) {
    view.current.phase = value;
    setPhase(value);
    redraw.current?.();
  }
  useEffect(() => {
    if (!playing) return;
    // Die Wiederholung folgt einem Trainingstempo mit langsamerer
    // nachgebender Phase und kurzen Haltepunkten. Sie setzt an der gewählten
    // Position des Schiebereglers fort, ohne zum Anfang zurückzuspringen.
    const rep = repetition(exercise);
    const start = performance.now() - rep.timeOf(view.current.phase) * 1000;
    let frame;
    const tick = now => {
      seek(rep.at((now - start) / 1000));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, exercise]);

  function rotate(dx, dy) {
    view.current.yaw += dx;
    view.current.tilt = Math.max(-.85, Math.min(.85, view.current.tilt + dy));
    redraw.current?.();
  }
  return <div className={exercise ? "viewer motion" : "viewer"}>
    {status !== "ready" && <img alt={exercise || "Langhantel"} src={"/models/" + slug(exercise) + ".webp"} />}
    <canvas ref={ref} hidden={status === "fallback"} aria-label={(exercise || "Langhantel") + " mit Pfeiltasten drehen"} tabIndex={status === "ready" ? 0 : -1}
      onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = [e.clientX,e.clientY]; }}
      onLostPointerCapture={() => drag.current = null}
      onPointerMove={e => {
        if (!drag.current) return;
        rotate((e.clientX - drag.current[0]) * .013, (e.clientY - drag.current[1]) * .009);
        drag.current = [e.clientX,e.clientY];
      }}
      onKeyDown={e => {
        const delta = {ArrowLeft:[-.2,0], ArrowRight:[.2,0], ArrowUp:[0,-.1], ArrowDown:[0,.1]}[e.key];
        if (delta) { e.preventDefault(); rotate(...delta); }
      }} />
    {status === "fallback" && exercise && <p className="orbit">Standbild · WebGL nicht verfügbar</p>}
    {status === "ready" && <>
      <div className="orbit"><Rotate3D size={17}/> Zum Drehen ziehen
        <button aria-label="Ansicht zurücksetzen" onClick={() => rotate(-view.current.yaw, -view.current.tilt)}><RotateCcw size={15}/></button>
      </div>
      {exercise && <div className="playback">
        <LiButton icon={playing ? Pause : Play} aria-label={playing ? "Pause" : "Abspielen"} onClick={() => setPlaying(!playing)} />
        <input type="range" min="0" max="1" step=".01" aria-label="Bewegungsphase" value={phase} onChange={e => {setPlaying(false); seek(Number(e.target.value));}} />
      </div>}
    </>}
  </div>;
}
