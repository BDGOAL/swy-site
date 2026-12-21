import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type SwyDirection = "obsidian" | "paper";

interface DirectionContextValue {
  direction: SwyDirection;
  setDirection: (dir: SwyDirection) => void;
}

const DirectionContext = createContext<DirectionContextValue>({
  direction: "obsidian",
  setDirection: () => {},
});

const STORAGE_KEY = "swy-atmosphere";

function readInitialDirection(): SwyDirection {
  if (typeof window === "undefined") return "obsidian";
  const params = new URLSearchParams(window.location.search);
  const q = (params.get("theme") || params.get("direction") || "").toLowerCase();
  if (q === "b" || q === "paper") return "paper";
  if (q === "a" || q === "obsidian" || q === "noir") return "obsidian";
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "paper" || saved === "obsidian") return saved;
  } catch {
    // ignore storage errors
  }
  return "obsidian";
}

export function DirectionProvider({ children }: { children: ReactNode }) {
  const [direction, setDirectionState] = useState<SwyDirection>(readInitialDirection);

  useEffect(() => {
    document.documentElement.dataset.swyDirection = direction;
    try {
      window.localStorage.setItem(STORAGE_KEY, direction);
    } catch {
      // ignore storage errors
    }
  }, [direction]);

  const setDirection = (dir: SwyDirection) => {
    if (dir === direction) return;
    if (typeof document !== "undefined") {
      // Suppress simultaneous color transitions for 1 frame so theme switches crisply without smearing
      document.documentElement.classList.add("swy-theme-switching");
      document.documentElement.dataset.swyDirection = dir;
      void document.documentElement.offsetHeight;
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          document.documentElement.classList.remove("swy-theme-switching");
        });
      });
    }
    setDirectionState(dir);
  };

  return (
    <DirectionContext.Provider value={{ direction, setDirection }}>
      {children}
    </DirectionContext.Provider>
  );
}

export function useSwyDirection() {
  return useContext(DirectionContext);
}
