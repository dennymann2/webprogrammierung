/**
 * @fileoverview Verbindet den Trainingszustand mit Browser und API.
 * Komponenten lösen Aktionen aus, die Zustandsübergänge selbst liegen in
 * workoutReducer.js.
 */

import React, { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { api } from "../lib.js";
import { hydrateWorkoutState, initialState, LEGACY_WORKOUT_STORAGE_KEY, PREVIOUS_WORKOUT_STORAGE_KEY, serializeWorkoutSession, WORKOUT_STORAGE_KEY, workoutReducer } from "./workoutReducer.js";

/** Gemeinsamer Zustand für alle Seiten innerhalb des WorkoutProvider. */
const WorkoutContext = createContext(null);
// Aktionen, die das laufende Workout verändern. Während des Speicherns werden sie gesperrt.
const sessionMutationActions = new Set([
  "START_WORKOUT", "CYCLE_SET_STATUS", "LOG_SET", "UPDATE_SET_DETAILS", "INJECT_WARMUP_SETS",
  "ADD_SET", "REMOVE_SET", "UPDATE_SESSION_NOTES", "CANCEL_WORKOUT",
]);
const storageMessage = "Dein Browser kann das laufende Training gerade nicht sichern. Lass diesen Tab bis zum Speichern geöffnet.";

// Dieselbe ID muss auch bei einem erneuten Speicherversuch erhalten bleiben.
// getRandomValues ist auch ohne randomUUID in älteren Browsern verfügbar.
function createRequestId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function readStorage() {
  if (typeof window === "undefined") return { state: initialState, storageError: null };
  try {
    const parse = (key) => {
      // Zugriffsfehler (z. B. gesperrter Speicher im privaten Modus) sollen den
      // äußeren catch erreichen. Kaputtes JSON allein wird ignoriert, damit eine
      // ältere Sitzung unter dem Legacy-Schlüssel trotzdem wiederhergestellt wird.
      const raw = window.localStorage.getItem(key);
      try { return JSON.parse(raw); } catch { return null; }
    };
    const saved = parse(WORKOUT_STORAGE_KEY) ?? parse(PREVIOUS_WORKOUT_STORAGE_KEY);
    return { state: hydrateWorkoutState(saved, parse(LEGACY_WORKOUT_STORAGE_KEY)), storageError: null };
  } catch {
    return { state: initialState, storageError: storageMessage };
  }
}

/**
 * Hält die Sitzung über Seitenwechsel hinweg verfügbar. Sichert Änderungen im
 * Browser und koordiniert das Laden und Abschließen von Trainings.
 * @param {{children: React.ReactNode}} props Untergeordnete Komponenten mit
 *     Zugriff auf das Training.
 * @return {!React.ReactElement}
 */
export function WorkoutProvider({ children }) {
  // Lazy Initializer: localStorage wird nur beim ersten Rendern gelesen, nicht bei jedem.
  const [restored] = useState(readStorage);
  const [state, reducerDispatch] = useReducer(workoutReducer, restored.state);
  // stateRef ist der synchrone „Kopf“ aller Aktionen – nicht bloß ein Spiegel des
  // gerenderten Zustands. Ein nebenläufiger Render kann älter sein als bereits
  // eingereihte Aktionen und darf den Zustand deshalb nicht zurückdrehen.
  const stateRef = useRef(state);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [storageError, setStorageError] = useState(restored.storageError);
  const [isCompleting, setIsCompleting] = useState(false);
  // Laufende Nummer der Bootstrap-Anfragen: Nur die jüngste Antwort darf den Zustand setzen.
  const bootstrapSequence = useRef(0);
  // Läuft gerade ein Speichervorgang? Enthält request_id und Promise des Abschlusses.
  const completion = useRef(null);

  const persist = useCallback((next) => {
    try {
      if (next.activeSession) window.localStorage.setItem(WORKOUT_STORAGE_KEY, JSON.stringify({ version: 2, activeSession: next.activeSession, restTimer: next.restTimer }));
      else window.localStorage.removeItem(WORKOUT_STORAGE_KEY);
      // Die alten Einträge erst löschen, wenn der neue erfolgreich geschrieben wurde.
      window.localStorage.removeItem(PREVIOUS_WORKOUT_STORAGE_KEY);
      window.localStorage.removeItem(LEGACY_WORKOUT_STORAGE_KEY);
      setStorageError(null);
    } catch {
      setStorageError(storageMessage);
    }
  }, []);

  const dispatch = useCallback((action) => {
    // Das Speichern kann die Workout-Seite überdauern. Bis der Server den
    // gesendeten Stand angenommen oder abgelehnt hat, bleibt die Sitzung
    // eingefroren – sonst würden Änderungen nach dem Absenden still verloren gehen.
    if (completion.current && completion.current.requestId === stateRef.current.activeSession?.request_id && sessionMutationActions.has(action.type)) return stateRef.current;
    // Der Zeitstempel wird hier und nicht im Reducer gesetzt: So bleibt der
    // Reducer rein (keine Date.now()-Aufrufe) und liefert in Tests reproduzierbare Ergebnisse.
    const timed = { ...action, now: action.now ?? Date.now() };
    if (timed.type === "START_WORKOUT" && !timed.requestId)
      timed.requestId = createRequestId();
    const previous = stateRef.current;
    // Der Reducer läuft hier einmal synchron vor, damit der neue Zustand sofort
    // bekannt ist. React ruft ihn über reducerDispatch erneut mit derselben
    // Aktion auf – weil er rein ist, kommt exakt dasselbe Ergebnis heraus.
    const next = workoutReducer(previous, timed);
    stateRef.current = next;
    // Synchrones Schreiben sichert einen gerade angetippten Satz, noch bevor React
    // seine Effects ausführt – auch wenn der Tab im selben Moment geschlossen wird.
    if (next.activeSession !== previous.activeSession || next.restTimer !== previous.restTimer) persist(next);
    reducerDispatch(timed);
    return next;
  }, [persist]);

  const refresh = useCallback(async () => {
    const sequence = ++bootstrapSequence.current;
    setLoading(true);
    try {
      const data = await api("/bootstrap");
      if (sequence === bootstrapSequence.current) {
        dispatch({ type: "LOAD_BOOTSTRAP_DATA", payload: data });
        setError(null);
      }
      return data;
    } catch (err) {
      if (sequence === bootstrapSequence.current) setError(err);
      throw err;
    } finally {
      if (sequence === bootstrapSequence.current) setLoading(false);
    }
  }, [dispatch]);

  const completeWorkout = useCallback(() => {
    if (completion.current) return completion.current.promise;
    let body;
    try { body = serializeWorkoutSession(stateRef.current.activeSession); }
    catch (err) { return Promise.reject(err); }
    setIsCompleting(true);
    const request = (async () => {
      let response;
      try {
        response = await api("/workouts/complete", { method: "POST", body });
      } catch (err) {
        // 409 mit gespeichertem Training: Der Server hatte einen früheren Versuch
        // bereits angenommen (Antwort ging z. B. offline verloren), danach wurde
        // weiter geändert. Das gespeicherte Training gilt; sonst bliebe die
        // Sitzung mit jedem neuen Versuch in einem 409 stecken.
        if (err.status !== 409 || !err.data?.saved) throw err;
        response = { ...err.data.saved, notice: "Dieses Training war bereits gespeichert. Änderungen danach wurden nicht übernommen." };
      }
      // Jede vor diesem Abschluss gestartete Bootstrap-Anfrage ist jetzt veraltet.
      bootstrapSequence.current += 1;
      dispatch({ type: "COMPLETE_WORKOUT_SUCCESS", payload: response, requestId: body.request_id });
      // Das Training ist gespeichert, auch wenn das anschließende Neuladen kurz offline scheitert.
      await refresh().catch(() => {});
      return response;
    })();
    completion.current = { requestId: body.request_id, promise: request };
    const release = () => { completion.current = null; setIsCompleting(false); };
    request.then(release, release);
    return request;
  }, [dispatch, refresh]);

  // Erstes Laden der Daten beim Mount; Fehler zeigt App.jsx über `error` an.
  useEffect(() => { refresh().catch(() => {}); }, [refresh]);
  useEffect(() => { persist(stateRef.current); }, [persist]);
  // Pausentimer: Solange er läuft, tickt jede Sekunde eine Aktion. Die
  // Restzeit wird im Reducer aus dem festen Endzeitpunkt `endsAt` berechnet,
  // nicht durch Herunterzählen – Browser drosseln setInterval in
  // Hintergrund-Tabs, der Timer bliebe sonst zurück. visibilitychange/focus
  // korrigieren die Anzeige sofort, wenn der Tab wieder sichtbar wird.
  useEffect(() => {
    if (!state.restTimer.isRunning) return undefined;
    const tick = () => dispatch({ type: "TICK_REST_TIMER" });
    const interval = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    // Cleanup: Endet der Timer (isRunning → false) oder wird der Provider
    // entfernt, räumt React Intervall und Listener ab. Ohne clearInterval liefen
    // nach jedem neuen Timer mehrere Intervalle parallel und die Zeit liefe doppelt schnell.
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("focus", tick);
    };
  }, [state.restTimer.isRunning, dispatch]);
  // Letzte Sicherung beim Verlassen der Seite (pagehide feuert auch auf iOS zuverlässig).
  useEffect(() => {
    const save = () => persist(stateRef.current);
    window.addEventListener("pagehide", save);
    return () => window.removeEventListener("pagehide", save);
  }, [persist]);

  // useMemo: Ein neues Kontextobjekt nur bei echten Änderungen, damit nicht jeder
  // Render des Providers alle Konsumenten neu rendert.
  const value = useMemo(() => ({ ...state, state, dispatch, loading, error, storageError, isCompleting, refresh, completeWorkout }), [state, dispatch, loading, error, storageError, isCompleting, refresh, completeWorkout]);
  return <WorkoutContext.Provider value={value}>{children}</WorkoutContext.Provider>;
}

/**
 * Liest den gemeinsamen Trainingszustand der aktuellen Komponente.
 * @return {!Object} Zustand, Lade- und Fehleranzeigen sowie Aktionen zum
 *     Aktualisieren und Abschließen.
 * @throws {Error} Bei einem Aufruf außerhalb des WorkoutProvider.
 */
export function useWorkout() {
  const context = useContext(WorkoutContext);
  if (!context) throw new Error("useWorkout muss innerhalb eines WorkoutProvider verwendet werden.");
  return context;
}

export { initialState, workoutReducer } from "./workoutReducer.js";
