import React from "react";
import { Check } from "lucide-react";
import { useTheme } from "../context/ThemeContext";

export default function ThemePicker({ compact = false }) {
  const { theme, setTheme, themes, storageError } = useTheme();
  return (
    <div className={`theme-picker ${compact ? "compact" : ""}`}>
      {!compact && <span className="theme-label">Deine Akzentfarbe</span>}
      <div className="theme-swatches" role="group" aria-label="Akzentfarbe wählen">
        {Object.entries(themes).map(([key, option]) => (
          <button key={key} className={`theme-swatch ${theme === key ? "selected" : ""}`} style={{ "--swatch": option.color }} onClick={() => setTheme(key)} aria-label={`${option.label} als Akzentfarbe`} aria-pressed={theme === key} title={option.label}>
            <span>{theme === key && <Check size={13} strokeWidth={3} />}</span>
          </button>
        ))}
      </div>
      {storageError && <span className="small muted" role="status">Farbe gilt für diesen Tab; Browserspeicher nicht verfügbar.</span>}
    </div>
  );
}
