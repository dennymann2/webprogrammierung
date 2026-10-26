import React, { createContext, useContext, useEffect, useLayoutEffect, useState } from "react";

export const LIFTIN_THEMES = Object.freeze({
  blue: { label: "Blau", color: "#3B82F6" },
  purple: { label: "Lila", color: "#A855F7" },
  red: { label: "Rot", color: "#EF4444" },
  orange: { label: "Orange", color: "#F97316" },
  green: { label: "Grün", color: "#10B981" },
});
export const THEME_STORAGE_KEY = "liftin.theme";
const ThemeContext = createContext(null);
const isTheme = (value) => Object.hasOwn(LIFTIN_THEMES, value);

function readTheme() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return isTheme(saved) ? saved : "blue";
  } catch {
    return "blue";
  }
}

export function ThemeProvider({ children }) {
  const [theme, updateTheme] = useState(readTheme);
  const [storageError, setStorageError] = useState(false);
  useLayoutEffect(() => {
    document.documentElement.style.setProperty("--accent", LIFTIN_THEMES[theme].color);
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }, [theme]);
  useEffect(() => {
    const sync = (event) => {
      if (event.key === THEME_STORAGE_KEY) updateTheme(isTheme(event.newValue) ? event.newValue : "blue");
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  const setTheme = (next) => {
    if (isTheme(next)) updateTheme(next);
  };
  return <ThemeContext.Provider value={{ theme, setTheme, themes: LIFTIN_THEMES, accent: LIFTIN_THEMES[theme].color, storageError }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const value = useContext(ThemeContext);
  if (!value) throw new Error("useTheme muss innerhalb des ThemeProvider verwendet werden.");
  return value;
}
