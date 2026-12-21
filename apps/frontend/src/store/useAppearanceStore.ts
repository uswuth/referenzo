import { create } from "zustand";
import { persist } from "zustand/middleware";

export type ThemeMode = "dark" | "light";
export type DensityMode = "mira" | "lyra";

export interface AppearanceSettings {
  theme: ThemeMode;
  density: DensityMode;
  transparency: boolean;
  reducedMotion: boolean;
}

interface AppearanceStore extends AppearanceSettings {
  setTheme: (theme: ThemeMode) => void;
  setDensity: (density: DensityMode) => void;
  setTransparency: (transparency: boolean) => void;
  setReducedMotion: (reducedMotion: boolean) => void;
  resetDefaults: () => void;
}

function getSystemReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function applyAppearanceToDocument(settings: AppearanceSettings): void {
  if (typeof document === "undefined") {
    return;
  }
  const root = document.documentElement;
  root.setAttribute("data-theme", settings.theme);
  root.setAttribute("data-density", settings.density);
  root.setAttribute("data-shadcn-style", settings.density);
  root.setAttribute("data-transparency", String(settings.transparency));
  root.setAttribute("data-reduced-motion", String(settings.reducedMotion));
  root.style.colorScheme = settings.theme;
}

const DEFAULT_APPEARANCE: AppearanceSettings = {
  theme: "dark",
  density: "mira",
  transparency: true,
  reducedMotion: getSystemReducedMotion(),
};

function normalizeDensity(value: unknown): DensityMode {
  if (value === "mira" || value === "lyra") {
    return value;
  }
  // Migrate values persisted before density keys were aligned with the shadcn presets.
  if (value === "comfortable" || value === "luma") {
    return "mira";
  }
  if (value === "compact") {
    return "lyra";
  }
  return DEFAULT_APPEARANCE.density;
}

export const useAppearanceStore = create<AppearanceStore>()(
  persist(
    (set) => ({
      ...DEFAULT_APPEARANCE,
      setTheme: (theme) =>
        set((state) => {
          const next = { ...state, theme };
          applyAppearanceToDocument(next);
          return { theme };
        }),
      setDensity: (density) =>
        set((state) => {
          const next = { ...state, density };
          applyAppearanceToDocument(next);
          return { density };
        }),
      setTransparency: (transparency) =>
        set((state) => {
          const next = { ...state, transparency };
          applyAppearanceToDocument(next);
          return { transparency };
        }),
      setReducedMotion: (reducedMotion) =>
        set((state) => {
          const next = { ...state, reducedMotion };
          applyAppearanceToDocument(next);
          return { reducedMotion };
        }),
      resetDefaults: () =>
        set(() => {
          applyAppearanceToDocument(DEFAULT_APPEARANCE);
          return DEFAULT_APPEARANCE;
        }),
    }),
    {
      name: "referenzo-appearance",
      merge: (persistedState, currentState) => {
        const persisted = (persistedState ?? {}) as Omit<
          Partial<AppearanceStore>,
          "density"
        > & { density?: unknown };
        return {
          ...currentState,
          ...persisted,
          density: normalizeDensity(persisted.density),
        };
      },
      onRehydrateStorage: () => (state) => {
        if (state) {
          applyAppearanceToDocument(state);
        } else {
          applyAppearanceToDocument(DEFAULT_APPEARANCE);
        }
      },
    },
  ),
);
