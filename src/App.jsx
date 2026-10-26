import React, { useCallback, useEffect, useState } from "react";
import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { ArrowUpRight, CalendarDays, ChartNoAxesCombined, Check, ChevronRight, Dumbbell, House, ListChecks, Play, RefreshCw, X } from "lucide-react";
import { Button, Empty, ErrorBox } from "./components";
import { useWorkout } from "./context/WorkoutContext";
import ThemePicker from "./components/ThemePicker";
import FloatingWorkoutBar from "./components/FloatingWorkoutBar";
import HomeDashboard from "./pages/HomeDashboard";
import ActiveWorkoutPage from "./pages/ActiveWorkoutPage";
import RoutinesPage from "./pages/RoutinesPage";
import HistoryPage from "./pages/HistoryPage";
import AnalyticsPage from "./pages/AnalyticsPage";

const navigation = [
  { to: "/", name: "Startseite", short: "Home", icon: House, end: true },
  { to: "/workout", name: "Workout", short: "Workout", icon: Dumbbell },
  { to: "/routines", name: "Routinen", short: "Routinen", icon: ListChecks },
  { to: "/history", name: "Verlauf", short: "Verlauf", icon: CalendarDays },
  { to: "/analytics", name: "Statistiken", short: "Statistik", icon: ChartNoAxesCombined },
];

export default function App() {
  const { programs, exercises, history, activeSession, loading, error, storageError, refresh, dispatch } = useWorkout();
  const [toast, setToast] = useState("");
  const navigate = useNavigate();
  const location = useLocation();
  const notify = useCallback((message) => setToast(message), []);
  const current = navigation.find((item) => item.end ? location.pathname === "/" : location.pathname.startsWith(item.to));
  const floatingVisible = !!activeSession && ["/", "/routines", "/history", "/analytics"].includes(location.pathname);
  useEffect(() => {
    window.scrollTo(0, 0);
    document.title = `${current?.name || "Liftin’"} · Liftin’`;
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
  return (
    <div className={`app-shell liftin-shell ${floatingVisible ? "has-live-workout" : ""}`}>
      <a className="skip-link" href="#main-content">Zum Inhalt springen</a>
      <aside className="sidebar md:w-64">
        <Link to="/" className="brand" aria-label="Liftin’ Startseite"><span className="brand-mark"><Dumbbell size={25} strokeWidth={2.5} /></span><span>liftin<span className="brand-apostrophe">’</span></span></Link>
        <span className="workspace-tag">Dein Training. Dein Tempo.</span>
        <nav aria-label="Hauptnavigation">
          <div className="nav-heading">TRAINING</div>
          {navigation.map((item) => <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}><item.icon size={20} strokeWidth={1.8} /><span>{item.name}</span>{item.to === "/workout" && activeSession && <i className="nav-live-dot" />}</NavLink>)}
        </nav>
        <div className="sidebar-bottom">
          {activeProgram && <Link className="sidebar-program" to="/routines"><span>AKTUELLES PROGRAMM</span><strong>{activeProgram.name}</strong><span>{activeProgram.routines.length} Einheiten in Rotation <ArrowUpRight size={14} /></span></Link>}
          <ThemePicker />
          <div className="local-status"><span className="status-dot" /><div><strong>{error ? "Verbindung unterbrochen" : "Dein persönlicher Trainingsraum"}</strong><span>Workouts lokal auf diesem Gerät</span></div></div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb"><Link className="breadcrumb-home" to="/">Liftin’</Link><ChevronRight size={14} /><span>{current?.name || "Trainingsraum"}</span></div>
          <div className="mobile-brand"><Link to="/" aria-label="Liftin’ Startseite">liftin<span>’</span></Link></div>
          <div className="topbar-right"><div className="mobile-theme"><ThemePicker compact /></div><span className="local-pill"><span className="status-dot" />{loading ? "Daten werden geladen" : error ? "Verbindung prüfen" : "Bereit für deinen nächsten Satz"}</span><span className="avatar" aria-label="Persönlicher Trainingsraum">DU</span></div>
        </header>
        <main id="main-content" className="main-content" tabIndex={-1}>
          {storageError && <ErrorBox error={typeof storageError === "string" ? storageError : "Browserspeicher nicht verfügbar. Lass diesen Tab bis zum Trainingsabschluss geöffnet."} />}
          {loading && programs.length === 0 && !activeSession ? <div className="loading-skeleton" role="status" aria-label="Trainingsdaten werden geladen"><div /><div /><div /></div> : error && !programs.length && !activeSession ? <div className="load-state"><ErrorBox error={error} /><Button icon={RefreshCw} onClick={() => refresh().catch(() => {})}>Erneut verbinden</Button><p className="muted">Frontend und Backend gemeinsam mit npm run dev starten.</p></div> : <>
            {error && <div className="connection-warning"><ErrorBox error={error} /><button className="text-link" onClick={() => refresh().catch(() => {})}>Erneut verbinden</button></div>}
            <Routes>
              <Route path="/" element={<HomeDashboard />} />
              <Route path="/workout" element={<ActiveWorkoutPage />} />
              <Route path="/routines" element={<RoutinesPage {...shared} />} />
              <Route path="/history" element={<HistoryPage {...shared} />} />
              <Route path="/analytics" element={<AnalyticsPage {...shared} />} />
              <Route path="/programs" element={<Navigate to="/routines" replace />} />
              <Route path="/exercises" element={<Navigate to="/routines?tab=exercises" replace />} />
              <Route path="*" element={<Empty title="Diese Seite gibt es nicht." text="Dein nächstes Training wartet auf der Startseite."><Link className="button" to="/">Zur Startseite</Link></Empty>} />
            </Routes>
          </>}
        </main>
        <footer className="app-footer"><span>Jede Wiederholung zählt.</span><span>LIFTIN’ · TRAINING MIT FORTSCHRITT</span></footer>
      </div>
      {floatingVisible && <FloatingWorkoutBar />}
      <nav className="bottom-tab-bar" aria-label="Mobile Hauptnavigation">{navigation.map((item) => <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => `bottom-tab ${isActive ? "active" : ""}`}><span className="tab-icon"><item.icon size={22} strokeWidth={1.8} />{item.to === "/workout" && activeSession && <i className="nav-live-dot" />}</span><span>{item.short}</span></NavLink>)}</nav>
      {toast && <div className="toast" role="status"><Check size={18} />{toast}<button aria-label="Hinweis schließen" onClick={() => setToast("")}><X size={16} /></button></div>}
    </div>
  );
}
