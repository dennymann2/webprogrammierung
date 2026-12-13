/**
 * @fileoverview Startet die React-Anwendung. Der Trainingszustand liegt
 * oberhalb der einzelnen Seiten, damit die Sitzung beim Navigieren erhalten
 * bleibt.
 */

import React from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "@fontsource/dm-sans/latin-400.css";
import "@fontsource/dm-sans/latin-500.css";
import "@fontsource/dm-sans/latin-600.css";
import "@fontsource/dm-sans/latin-700.css";
import "@fontsource/manrope/latin-600.css";
import "@fontsource/manrope/latin-700.css";
import "@fontsource/manrope/latin-800.css";
import "@fontsource-variable/saira/wdth.css";
import "./design/tokens.css";
import App from "./App.jsx";
import { WorkoutProvider } from "./context/WorkoutContext";
import "./styles.css";
import "./shell.css";
import "@fontsource/barlow-condensed/latin-800.css";
import "./forge.css";

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <WorkoutProvider>
        <App />
      </WorkoutProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
