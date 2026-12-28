import { create } from "zustand";
import { persist } from "zustand/middleware";

export type ThemeMode = "dark" | "light";

export interface AppearanceSettings {
  theme: ThemeMode;
  transparency: boolean;
  reducedMotion: boolean;
}

interface AppearanceStore extends AppearanceSettings {
  setTheme: (theme: ThemeMode) => void;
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
  root.setAttribute("data-transparency", String(settings.transparency));
  root.setAttribute("data-reduced-motion", String(settings.reducedMotion));
  root.style.colorScheme = settings.theme;
}

const DEFAULT_APPEARANCE: AppearanceSettings = {
  theme: "dark",
  transparency: true,
  reducedMotion: getSystemReducedMotion(),
};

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
        const persisted = (persistedState ?? {}) as Partial<AppearanceSettings>;
        return {
          ...currentState,
          theme:
            persisted.theme === "light" || persisted.theme === "dark"
              ? persisted.theme
              : DEFAULT_APPEARANCE.theme,
          transparency:
            typeof persisted.transparency === "boolean"
              ? persisted.transparency
              : DEFAULT_APPEARANCE.transparency,
          reducedMotion:
            typeof persisted.reducedMotion === "boolean"
              ? persisted.reducedMotion
              : DEFAULT_APPEARANCE.reducedMotion,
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
