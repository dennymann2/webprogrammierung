import React from "react";
import { useSearchParams } from "react-router-dom";
import { Library, ListChecks } from "lucide-react";
import Programs from "./Programs";
import Exercises from "./Exercises";

export default function RoutinesPage(props) {
  const [params, setParams] = useSearchParams();
  const catalog = params.get("tab") === "exercises";
  return <>
    <nav className="routine-section-tabs" aria-label="Routinen und Übungen">
      <button aria-pressed={!catalog} onClick={() => setParams({})}><ListChecks size={17} />Programme & Routinen</button>
      <button aria-pressed={catalog} onClick={() => setParams({ tab: "exercises" })}><Library size={17} />Übungsbibliothek</button>
    </nav>
    {catalog ? <Exercises {...props} /> : <Programs {...props} />}
  </>;
}
