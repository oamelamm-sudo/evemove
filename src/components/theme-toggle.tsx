import { useEffect, useState } from "react";

export const THEME_STORAGE_KEY = "e3raf-deen-theme";
type Theme = "light" | "dark";

/** Runs in <head> before paint so the saved theme never flashes. */
export const themeBootScript = `(function(){try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t==="dark"||t==="light"){document.documentElement.dataset.theme=t;}}catch(e){}})();`;

function currentTheme(): Theme {
  if (typeof document === "undefined") return "light";
  return document.documentElement.dataset["theme"] === "dark" ? "dark" : "light";
}

/** ☀️ / 🌙 switch; the choice is saved per browser and applies to every page and the admin panel. */
export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>("light");
  useEffect(() => setTheme(currentTheme()), []);
  const next: Theme = theme === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      className="theme-toggle"
      role="switch"
      aria-checked={theme === "dark"}
      aria-label={theme === "dark" ? "التبديل إلى الوضع الفاتح" : "التبديل إلى الوضع الداكن"}
      title={theme === "dark" ? "☀️ الوضع الفاتح" : "🌙 الوضع الداكن"}
      onClick={() => {
        document.documentElement.dataset["theme"] = next;
        try {
          localStorage.setItem(THEME_STORAGE_KEY, next);
        } catch {
          // Storage may be blocked; the theme still applies for this visit.
        }
        setTheme(next);
      }}
    >
      <span aria-hidden="true">{theme === "dark" ? "☀️" : "🌙"}</span>
    </button>
  );
}
