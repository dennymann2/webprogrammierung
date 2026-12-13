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
  const tab = legacyAi ? "ai" : TABS.some((item) => item.id === params.get("tab")) ? params.get("tab") : "programs";
  const select = (id) => {
    setParams(id === "programs" ? {} : { tab: id });
    window.scrollTo(0, 0);
  };
  useEffect(() => {
    if (legacyAi) setParams({ tab: "ai" }, { replace: true });
  }, [legacyAi, setParams]);

  return (
    <>
      <nav className="routine-section-tabs" role="tablist" aria-label="Programme, Übungen und externe Dienste">
        {TABS.map((item) => (
          <button key={item.id} role="tab" aria-selected={tab === item.id} onClick={() => select(item.id)} className={item.external ? "is-external" : ""}>
            <item.icon size={17} />
            <span className="tab-label-long">{item.label}</span>
            <span className="tab-label-short">{item.short}</span>
            {item.external && <span className="tab-api-badge">API</span>}
          </button>
        ))}
      </nav>
      {tab === "programs" && <Programs {...props} onOpenGenerator={() => select("ai")} />}
      {tab === "exercises" && <Exercises {...props} onOpenWger={() => select("wger")} />}
      {tab === "wger" && <WgerExplorer {...props} />}
      {tab === "ai" && <AiRoutineGenerator {...props} onSaved={() => select("programs")} />}
    </>
  );
}
