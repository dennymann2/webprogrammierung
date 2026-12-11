import React, { useCallback, useEffect, useState } from "react";
import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { CalendarDays, ChartNoAxesCombined, Check, Dumbbell, House, ListChecks, RefreshCw, X } from "lucide-react";
import { useWorkout } from "./context/WorkoutContext";
import FloatingWorkoutBar from "./components/FloatingWorkoutBar";
import { LiAlert, LiButton, LiIcon } from "./design/primitives";
import "./design/app-shell.css";
import HomeDashboard from "./pages/HomeDashboard";
import ActiveWorkoutPage from "./pages/ActiveWorkoutPage";
import RoutinesPage from "./pages/RoutinesPage";
import HistoryPage from "./pages/HistoryPage";
import AnalyticsPage from "./pages/AnalyticsPage";

const DesignSystemPage = React.lazy(() => import("./design/DesignSystemPage"));

// Labels follow the glossary in DESIGN.md §6.
const navigation = [
  { to: "/", name: "Heute", icon: House, end: true },
  { to: "/workout", name: "Training", icon: Dumbbell },
  { to: "/routines", name: "Programme", icon: ListChecks },
  { to: "/history", name: "Verlauf", icon: CalendarDays },
  { to: "/analytics", name: "Statistik", icon: ChartNoAxesCombined },
];

function Wordmark() {
  // „gain“ kräftig, „master“ leichter: Training und Wissen. Das Amber-Quadrat ist das einzige Signal im Logo.
  return <Link to="/" className="li-wordmark" aria-label="Gainmaster – Heute">gain<span className="li-wordmark__master">master</span><i className="li-wordmark__mark" aria-hidden="true" /></Link>;
}

export default function App() {
  const { programs, exercises, history, activeSession, loading, error, storageError, refresh, dispatch } = useWorkout();
  const [toast, setToast] = useState("");
  const navigate = useNavigate();
  const location = useLocation();
  const notify = useCallback((message) => setToast(message), []);
  const current = navigation.find((item) => item.end ? location.pathname === "/" : location.pathname.startsWith(item.to));
  const liveVisible = !!activeSession && ["/", "/routines", "/history", "/analytics"].includes(location.pathname);
  useEffect(() => {
    window.scrollTo(0, 0);
    document.title = `${current?.name || (location.pathname === "/system" ? "Design System" : "Gainmaster")} · Gainmaster`;
  }, [location.pathname, current?.name]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 4500);
    return () => clearTimeout(timer);
  }, [toast]);
  const startWorkout = useCallback((routine) => {
    dispatch({ type: "START_WORKOUT", payload: { routineId: routine.id } });
    navigate("/workout");
  }, [dispatch, navigate]);
  const shared = { data: { programs, exercises, workouts: history }, refresh, notify, startWorkout, activeWorkout: activeSession };
  const activeProgram = programs.find((program) => program.is_active);
  const nextRoutine = activeProgram?.routines?.[Number(activeProgram.next_routine_index || 0) % (activeProgram.routines.length || 1)];
  // The design system reference renders outside the shell so nothing leaks in.
  if (location.pathname === "/system") return <React.Suspense fallback={null}><DesignSystemPage /></React.Suspense>;
  const retry = () => refresh().catch(() => {});
  return (
    <div className={`li-shell ${liveVisible ? "li-shell--live" : ""}`}>
      <a className="li-root li-shell__skip" href="#main-content">Zum Inhalt springen</a>
      <aside className="li-root li-shell__sidebar">
        <Wordmark />
        <nav className="li-shell__nav" aria-label="Hauptnavigation">
          {navigation.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className="li-nav-item">
              <LiIcon icon={item.icon} />{item.name}
            </NavLink>
          ))}
        </nav>
        {activeProgram && (
          <Link className="li-shell__program" to="/routines">
            <span className="li-label">Programm</span>
            <span className="li-title-s">{activeProgram.name}</span>
            {nextRoutine && <span className="li-body-s">Als Nächstes: {nextRoutine.name}</span>}
          </Link>
        )}
      </aside>
      <header className="li-root li-shell__mobilebar">
        <Wordmark />
      </header>

      <main id="main-content" className="li-shell__main" tabIndex={-1}>
        {storageError && <div className="li-root"><LiAlert variant="danger" label="Speicher">{typeof storageError === "string" ? storageError : "Browserspeicher nicht verfügbar. Lass diesen Tab bis zum Trainingsende offen."}</LiAlert></div>}
        {loading && programs.length === 0 && !activeSession ? (
          <p className="li-root li-label" role="status">Daten werden geladen</p>
        ) : error && !programs.length && !activeSession ? (
          <div className="li-root li-shell__state">
            <LiAlert variant="danger" label="Fehler">Server nicht erreichbar. Starte <code>npm run dev</code> und lade die Seite neu.</LiAlert>
            <LiButton icon={RefreshCw} onClick={retry}>Erneut verbinden</LiButton>
          </div>
        ) : <>
          {error && <div className="li-root li-shell__state"><LiAlert variant="danger" label="Verbindung">Änderungen werden lokal gehalten, bis der Server wieder erreichbar ist.</LiAlert><LiButton variant="ghost" icon={RefreshCw} onClick={retry}>Erneut verbinden</LiButton></div>}
          <Routes>
            <Route path="/" element={<HomeDashboard />} />
            <Route path="/workout" element={<ActiveWorkoutPage />} />
            <Route path="/routines" element={<RoutinesPage {...shared} />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/programs" element={<Navigate to="/routines" replace />} />
            <Route path="/exercises" element={<Navigate to="/routines?tab=exercises" replace />} />
            <Route path="*" element={
              <div className="li-root li-empty">
                <h1 className="li-title-l">Seite nicht gefunden</h1>
                <p className="li-body-s">Diese Adresse gibt es in Gainmaster nicht.</p>
                <Link className="li-button" to="/">Zu Heute</Link>
              </div>
            } />
          </Routes>
        </>}
      </main>

      {liveVisible && <FloatingWorkoutBar />}
      <nav className="li-root li-shell__tabs" aria-label="Mobile Hauptnavigation">
        {navigation.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end} className="li-shell__tab">
            <LiIcon icon={item.icon} size={24} />{item.name}
          </NavLink>
        ))}
      </nav>
      {toast && (
        <div className="li-root li-shell__toast">
          <div className="li-toast" role="status"><LiIcon icon={Check} />{toast}<button type="button" aria-label="Hinweis schließen" onClick={() => setToast("")}><LiIcon icon={X} size={16} /></button></div>
        </div>
      )}
    </div>
  );
}
