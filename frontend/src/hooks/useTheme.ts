import { useState, useEffect, useCallback } from "react";

type Theme = "light" | "dark" | "system";

function applyThemeToDocument(newTheme: Theme) {
  if (typeof window === "undefined") return;
  const root = window.document.documentElement;
  root.classList.remove("light", "dark");

  if (newTheme === "system") {
    const systemTheme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    root.classList.add(systemTheme);
  } else {
    root.classList.add(newTheme);
  }
}

export const useTheme = () => {
  const [theme, setTheme] = useState<Theme>(() => {
    if (typeof window === "undefined") return "system";
    return (localStorage.getItem("theme") as Theme | null) || "system";
  });

  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  const changeTheme = useCallback((newTheme: Theme) => {
    setTheme(newTheme);
    localStorage.setItem("theme", newTheme);
    applyThemeToDocument(newTheme);
  }, []);

  return { theme, changeTheme };
};
