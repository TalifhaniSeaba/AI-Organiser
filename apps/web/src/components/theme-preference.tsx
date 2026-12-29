"use client";

import { useEffect } from "react";

export type ThemeChoice = "light" | "dark" | "system";
const preferenceKey = "focus-flow-theme";

export function getThemeChoice(): ThemeChoice {
  const value = window.localStorage.getItem(preferenceKey);
  return value === "dark" || value === "system" ? value : "light";
}

export function subscribeToThemeChoice(callback: () => void) {
  window.addEventListener("focus-flow-theme-change", callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener("focus-flow-theme-change", callback);
    window.removeEventListener("storage", callback);
  };
}

export function applyThemeChoice(choice: ThemeChoice) {
  window.localStorage.setItem(preferenceKey, choice);
  const useDark = choice === "dark" || (choice === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = useDark ? "dark" : "light";
  window.dispatchEvent(new Event("focus-flow-theme-change"));
}

export function ThemePreferenceSync() {
  useEffect(() => {
    const updateTheme = () => applyThemeChoice(getThemeChoice());
    updateTheme();
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    media.addEventListener("change", updateTheme);
    return () => media.removeEventListener("change", updateTheme);
  }, []);

  return null;
}
