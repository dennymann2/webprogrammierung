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
import App from "./App.jsx";
import { ThemeProvider } from "./context/ThemeContext";
import { WorkoutProvider } from "./context/WorkoutContext";
import "./styles.css";
import "./shell.css";

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <WorkoutProvider>
          <App />
        </WorkoutProvider>
      </ThemeProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
