import React, { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { api } from "../lib.js";
import { hydrateWorkoutState, initialState, LEGACY_WORKOUT_STORAGE_KEY, serializeWorkoutSession, WORKOUT_STORAGE_KEY, workoutReducer } from "./workoutReducer.js";

const WorkoutContext = createContext(null);
const sessionMutationActions = new Set([
  "START_WORKOUT", "CYCLE_SET_STATUS", "UPDATE_SET_DETAILS", "INJECT_WARMUP_SETS",
  "ADD_SET", "REMOVE_SET", "UPDATE_SESSION_NOTES", "CANCEL_WORKOUT",
]);
const storageMessage = "Dein Browser kann das laufende Training gerade nicht sichern. Lass diesen Tab bis zum Speichern geöffnet.";

function readStorage() {
  if (typeof window === "undefined") return { state: initialState, storageError: null };
  try {
    const parse = (key) => {
      // Storage access errors must reach the outer catch; malformed JSON alone
      // can safely be ignored so a legacy session can still be recovered.
      const raw = window.localStorage.getItem(key);
      try { return JSON.parse(raw); } catch { return null; }
    };
    return { state: hydrateWorkoutState(parse(WORKOUT_STORAGE_KEY), parse(LEGACY_WORKOUT_STORAGE_KEY)), storageError: null };
  } catch {
    return { state: initialState, storageError: storageMessage };
  }
}

export function WorkoutProvider({ children }) {
  const [restored] = useState(readStorage);
  const [state, reducerDispatch] = useReducer(workoutReducer, restored.state);
  const stateRef = useRef(state);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [storageError, setStorageError] = useState(restored.storageError);
  const [isCompleting, setIsCompleting] = useState(false);
  const bootstrapSequence = useRef(0);
  const completion = useRef(null);
  // This is the synchronous dispatch head, not a mirror of rendered state. A
  // concurrent render can be older than queued actions and must not rewind it.

  const persist = useCallback((next) => {
    try {
      if (next.activeSession) window.localStorage.setItem(WORKOUT_STORAGE_KEY, JSON.stringify({ version: 2, activeSession: next.activeSession, restTimer: next.restTimer }));
      else window.localStorage.removeItem(WORKOUT_STORAGE_KEY);
      // Remove the legacy entry only after the replacement was written successfully.
      window.localStorage.removeItem(LEGACY_WORKOUT_STORAGE_KEY);
      setStorageError(null);
    } catch {
      setStorageError(storageMessage);
    }
  }, []);

  const dispatch = useCallback((action) => {
    // Saving may outlive the workout page. Keep the submitted session immutable
    // across navigation until the server has accepted or rejected its snapshot.
    if (completion.current && completion.current.requestId === stateRef.current.activeSession?.request_id && sessionMutationActions.has(action.type)) return stateRef.current;
    const timed = { ...action, now: action.now ?? Date.now() };
    if (timed.type === "START_WORKOUT" && !timed.requestId)
      timed.requestId = globalThis.crypto?.randomUUID?.() ?? `session-${timed.now}-${Math.random().toString(36).slice(2)}`;
    const previous = stateRef.current;
    const next = workoutReducer(previous, timed);
    stateRef.current = next;
    // Synchronous write protects a just-tapped set even before React commits its effects.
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
      const response = await api("/workouts/complete", { method: "POST", body });
      // Any bootstrap started before this commit is now stale.
      bootstrapSequence.current += 1;
      dispatch({ type: "COMPLETE_WORKOUT_SUCCESS", payload: response, requestId: body.request_id });
      // Saving succeeded even when refreshing the dashboard is temporarily offline.
      await refresh().catch(() => {});
      return response;
    })();
    completion.current = { requestId: body.request_id, promise: request };
    const release = () => { completion.current = null; setIsCompleting(false); };
    request.then(release, release);
    return request;
  }, [dispatch, refresh]);

  useEffect(() => { refresh().catch(() => {}); }, [refresh]);
  useEffect(() => { persist(stateRef.current); }, [persist]);
  useEffect(() => {
    if (!state.restTimer.isRunning) return undefined;
    const tick = () => dispatch({ type: "TICK_REST_TIMER" });
    const interval = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("focus", tick);
    };
  }, [state.restTimer.isRunning, dispatch]);
  useEffect(() => {
    const save = () => persist(stateRef.current);
    window.addEventListener("pagehide", save);
    return () => window.removeEventListener("pagehide", save);
  }, [persist]);

  const value = useMemo(() => ({ ...state, state, dispatch, loading, error, storageError, isCompleting, refresh, completeWorkout }), [state, dispatch, loading, error, storageError, isCompleting, refresh, completeWorkout]);
  return <WorkoutContext.Provider value={value}>{children}</WorkoutContext.Provider>;
}

export function useWorkout() {
  const context = useContext(WorkoutContext);
  if (!context) throw new Error("useWorkout muss innerhalb eines WorkoutProvider verwendet werden.");
  return context;
}

export { initialState, workoutReducer } from "./workoutReducer.js";
