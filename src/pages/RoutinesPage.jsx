import React, { useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { Bot, Globe2, Library, ListChecks } from "lucide-react";
import Programs from "./Programs";
import Exercises from "./Exercises";
import WgerExplorer from "../components/routines/WgerExplorer";
import AiRoutineGenerator from "../components/routines/AiRoutineGenerator";
import "../routines.css";

const TABS = [
  { id: "programs", label: "Programme", short: "Programme", icon: ListChecks },
  { id: "exercises", label: "Übungen", short: "Übungen", icon: Library },
  { id: "wger", label: "Wger-Suche", short: "Wger", icon: Globe2, external: true },
  { id: "ai", label: "KI-Generator", short: "KI", icon: Bot, external: true },
];

/**
 * Wählt über die URL zwischen Programmen, Katalog, Suche und Generator.
 * @param {!Object} props Gemeinsame Trainingsdaten und Aktionen der
 *     Unterseiten.
 * @return {!React.ReactElement}
 */
export default function RoutinesPage(props) {
  const [params, setParams] = useSearchParams();
  // Ältere Links öffnen den Generator über den Parameter „tool“.
  const legacyAi = params.get("tool") === "ai";
  const requested = legacyAi ? "ai" : params.get("tab");
  const tab = TABS.find((item) => item.id === requested)?.id ?? "programs";
  const select = (id) => {
    setParams(id === "programs" ? {} : { tab: id });
    window.scrollTo(0, 0);
  };
  // Pfeiltasten wechseln den Fokus. Erst Enter oder Leertaste wechseln
  // die Seite, damit ein offener Entwurf beim Navigieren erhalten bleibt.
  function moveFocus(event, index) {
    const next = {
      ArrowLeft: (index + TABS.length - 1) % TABS.length,
      ArrowRight: (index + 1) % TABS.length,
      Home: 0,
      End: TABS.length - 1,
    }[event.key];
    if (!Number.isInteger(next)) return;
    event.preventDefault();
    event.currentTarget.parentElement.children[next].focus();
  }

  useEffect(() => {
    if (legacyAi) setParams({ tab: "ai" }, { replace: true });
  }, [legacyAi, setParams]);

  return (
    <>
      <div className="routine-section-tabs" role="tablist" aria-label="Programme, Übungen und externe Dienste">
        {TABS.map((item, index) => (
          <button
            key={item.id}
            id={"tab-" + item.id}
            role="tab"
            aria-selected={tab === item.id}
            aria-controls="routine-panel"
            tabIndex={tab === item.id ? 0 : -1}
            onKeyDown={(event) => moveFocus(event, index)}
            onClick={() => select(item.id)}
            className={item.external ? "is-external" : ""}
          >
            <item.icon size={17} />
            <span className="tab-label-long">{item.label}</span>
            <span className="tab-label-short">{item.short}</span>
            {item.external && <span className="tab-api-badge">API</span>}
          </button>
        ))}
      </div>
      <div id="routine-panel" role="tabpanel" aria-labelledby={"tab-" + tab}>
        {tab === "programs" && <Programs {...props} onOpenGenerator={() => select("ai")} />}
        {tab === "exercises" && <Exercises {...props} onOpenWger={() => select("wger")} />}
        {tab === "wger" && <WgerExplorer {...props} />}
        {tab === "ai" && <AiRoutineGenerator {...props} onSaved={() => select("programs")} />}
      </div>
    </>
  );
}
