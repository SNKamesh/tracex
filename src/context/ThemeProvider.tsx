import {
  createContext,
  useContext,
  useEffect,
  useState,
  ReactNode,
} from "react";

export type Theme = "light" | "dark" | "amoled";

type ThemeContextType = {
  theme: Theme;
  setTheme: (theme: Theme) => void;
};

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const THEME_STORAGE_KEY = "tracex:theme";
const themes: Theme[] = ["light", "dark", "amoled"];

export function applyThemeToDocument(theme: Theme): void {
  const safeTheme: Theme = themes.includes(theme) ? theme : "amoled";
  const root = document.documentElement;
  root.dataset.theme = safeTheme;
  root.style.colorScheme = safeTheme === "light" ? "light" : "dark";
  document.body?.classList.remove(
    "tracex-theme-amoled",
    "tracex-theme-dark",
    "tracex-theme-light"
  );
  document.body?.classList.add(`tracex-theme-${safeTheme}`);
  window.dispatchEvent(new CustomEvent("tracex-theme-change", { detail: safeTheme }));
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>("amoled");

  useEffect(() => {
    const saved = localStorage.getItem(THEME_STORAGE_KEY) as Theme | null;
    const activeTheme: Theme =
      saved && themes.includes(saved) ? saved : "amoled";
    setThemeState(activeTheme);
    applyThemeToDocument(activeTheme);

    const handleExternalChange = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      if (detail && themes.includes(detail as Theme)) {
        setThemeState(detail as Theme);
      }
    };
    window.addEventListener("tracex-theme-change", handleExternalChange);
    return () => window.removeEventListener("tracex-theme-change", handleExternalChange);
  }, []);

  const setTheme = (value: Theme) => {
    const safe: Theme = themes.includes(value) ? value : "amoled";
    setThemeState(safe);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, safe);
    } catch {
      // Ignore storage quota errors.
    }
    applyThemeToDocument(safe);
  };

  return (
    <ThemeContext.Provider value={{ theme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used inside ThemeProvider");
  }
  return context;
}