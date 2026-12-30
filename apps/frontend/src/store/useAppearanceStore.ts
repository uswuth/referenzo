import { create } from "zustand";
import { persist } from "zustand/middleware";

export type ThemeMode = "dark" | "light";
export type M3Seed =
  | "violet"
  | "terracotta"
  | "cobalt"
  | "emerald"
  | "white"
  | "grey"
  | "black";

export const M3_SEED_OPTIONS: ReadonlyArray<{
  id: M3Seed;
  label: string;
  swatchLight: string;
  swatchDark: string;
  group: "expressive" | "neutral";
  fixedTheme?: ThemeMode;
}> = [
  // Primary M3 Expressive Seed Tints
  { id: "violet", label: "Violet", swatchLight: "#6750a4", swatchDark: "#d0bcff", group: "expressive" },
  { id: "terracotta", label: "Terra", swatchLight: "#a63d28", swatchDark: "#ffb4a3", group: "expressive" },
  { id: "cobalt", label: "Cobalt", swatchLight: "#2756a8", swatchDark: "#aec6ff", group: "expressive" },
  { id: "emerald", label: "Emerald", swatchLight: "#146c43", swatchDark: "#86d8a7", group: "expressive" },

  // Separate Neutral Surface Themes
  { id: "white", label: "White", swatchLight: "#f5f5f7", swatchDark: "#f5f5f7", group: "neutral", fixedTheme: "light" },
  { id: "grey", label: "Grey", swatchLight: "#3a3a3c", swatchDark: "#3a3a3c", group: "neutral", fixedTheme: "dark" },
  { id: "black", label: "Black", swatchLight: "#0a0a0b", swatchDark: "#0a0a0b", group: "neutral", fixedTheme: "dark" },
];

export interface AppearanceSettings {
  theme: ThemeMode;
  m3Seed: M3Seed;
  transparency: boolean;
  reducedMotion: boolean;
}

interface AppearanceStore extends AppearanceSettings {
  setTheme: (theme: ThemeMode) => void;
  setM3Seed: (m3Seed: M3Seed) => void;
  setTransparency: (transparency: boolean) => void;
  setReducedMotion: (reducedMotion: boolean) => void;
  resetDefaults: () => void;
}

const VALID_SEEDS = new Set<M3Seed>(M3_SEED_OPTIONS.map((option) => option.id));

function normalizeSeed(value: unknown): M3Seed {
  if (typeof value === "string" && VALID_SEEDS.has(value as M3Seed)) {
    return value as M3Seed;
  }
  return "violet";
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
  root.setAttribute("data-m3-theme", settings.theme);
  root.setAttribute("data-m3-seed", settings.m3Seed);
  root.setAttribute("data-transparency", String(settings.transparency));
  root.setAttribute("data-reduced-motion", String(settings.reducedMotion));
  root.style.colorScheme = settings.theme;
}

export const DEFAULT_APPEARANCE: AppearanceSettings = {
  theme: "dark",
  m3Seed: "violet",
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
      setM3Seed: (m3Seed) =>
        set((state) => {
          const option = M3_SEED_OPTIONS.find((item) => item.id === m3Seed);
          const theme = option?.fixedTheme ?? state.theme;
          const next = { ...state, m3Seed, theme };
          applyAppearanceToDocument(next);
          return { m3Seed, theme };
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
          m3Seed: normalizeSeed(persisted.m3Seed),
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
