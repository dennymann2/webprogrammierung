import React, { useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { Bot, Globe2, Library, ListChecks } from "lucide-react";
import Programs from "./Programs";
import Exercises from "./Exercises";
import WgerExplorer from "../components/routines/WgerExplorer";
import AiRoutineGenerator from "../components/routines/AiRoutineGenerator";
import "../routines.css";

const TABS = [
  { id: "programs", label: "Programme & Routinen", short: "Programme", icon: ListChecks },
  { id: "exercises", label: "Übungsbibliothek", short: "Bibliothek", icon: Library },
  { id: "wger", label: "Wger Explorer", short: "Wger", icon: Globe2, external: true },
  { id: "ai", label: "AI Generator", short: "AI", icon: Bot, external: true },
];

export default function RoutinesPage(props) {
  const [params, setParams] = useSearchParams();
  // Older links used ?tool=ai for the generator modal.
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
      <nav className="routine-section-tabs" role="tablist" aria-label="Routinen, Übungen und externe Dienste">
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
