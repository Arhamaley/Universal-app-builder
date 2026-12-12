"use client";

import { useEffect, useSyncExternalStore } from "react";

export type AppTheme = "light" | "dark";

const THEME_STORAGE_KEY = "uab_theme";
const THEME_EVENT = "uab-theme-change";

function readStoredTheme(): AppTheme {
  if (typeof window === "undefined") return "light";
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

function subscribeTheme(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => callback();
  window.addEventListener(THEME_EVENT, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(THEME_EVENT, handler);
    window.removeEventListener("storage", handler);
  };
}

function getServerTheme(): AppTheme {
  return "light";
}

export function applyAppTheme(nextTheme: AppTheme) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
  } catch {
    // Ignore storage quota / privacy mode failures
  }
  document.documentElement.classList.toggle("dark", nextTheme === "dark");
  window.dispatchEvent(new Event(THEME_EVENT));
}

export function useAppTheme(): {
  theme: AppTheme;
  setTheme: (next: AppTheme) => void;
  toggleTheme: () => void;
} {
  const theme = useSyncExternalStore(subscribeTheme, readStoredTheme, getServerTheme);

  return {
    theme,
    setTheme: applyAppTheme,
    toggleTheme: () => applyAppTheme(theme === "dark" ? "light" : "dark"),
  };
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const { theme } = useAppTheme();

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  return <>{children}</>;
}
