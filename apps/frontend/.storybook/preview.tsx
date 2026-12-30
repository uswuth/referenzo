/// <reference types="vite/client" />
import type { Decorator, Preview } from "@storybook/react-vite";
import { useEffect, type ReactNode } from "react";
import "../src/index.css";

interface M3AppearanceWrapperProps {
  theme: "light" | "dark";
  m3Seed: "violet" | "terracotta" | "cobalt" | "emerald";
  transparency: string;
  reducedMotion: string;
  children: ReactNode;
}

function M3AppearanceWrapper({
  theme,
  m3Seed,
  transparency,
  reducedMotion,
  children,
}: M3AppearanceWrapperProps) {
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-theme", theme);
    root.setAttribute("data-m3-theme", theme);
    root.setAttribute("data-m3-seed", m3Seed);
    root.setAttribute("data-transparency", transparency);
    root.setAttribute("data-reduced-motion", reducedMotion);
    root.style.colorScheme = theme;
  }, [theme, m3Seed, transparency, reducedMotion]);

  return (
    <div
      data-theme={theme}
      data-m3-theme={theme}
      data-m3-seed={m3Seed}
      data-transparency={transparency}
      data-reduced-motion={reducedMotion}
      className="m3-root bg-[var(--md-sys-color-surface)] p-6 text-[var(--md-sys-color-on-surface)]"
      style={{ minHeight: "auto" }}
    >
      {children}
    </div>
  );
}

const withM3Appearance: Decorator = (Story, context) => {
  const theme = (context.globals.theme as "light" | "dark") ?? "dark";
  const m3Seed =
    (context.globals.m3Seed as "violet" | "terracotta" | "cobalt" | "emerald") ?? "violet";
  const transparency = String(context.globals.transparency ?? "true");
  const reducedMotion = String(context.globals.reducedMotion ?? "false");

  return (
    <M3AppearanceWrapper
      theme={theme}
      m3Seed={m3Seed}
      transparency={transparency}
      reducedMotion={reducedMotion}
    >
      <Story />
    </M3AppearanceWrapper>
  );
};

const preview: Preview = {
  decorators: [withM3Appearance],
  globalTypes: {
    theme: {
      description: "M3 color scheme",
      toolbar: {
        title: "Theme",
        icon: "circlehollow",
        items: [
          { value: "dark", title: "Dark" },
          { value: "light", title: "Light" },
        ],
        dynamicTitle: true,
      },
    },
    m3Seed: {
      description: "M3 Expressive seed palette",
      toolbar: {
        title: "Seed",
        icon: "paintbrush",
        items: [
          { value: "violet", title: "Violet" },
          { value: "terracotta", title: "Terra" },
          { value: "cobalt", title: "Cobalt" },
          { value: "emerald", title: "Emerald" },
        ],
        dynamicTitle: true,
      },
    },
    transparency: {
      description: "Translucent / glass surfaces",
      toolbar: {
        title: "Glass",
        icon: "mirror",
        items: [
          { value: "true", title: "Translucent" },
          { value: "false", title: "Solid" },
        ],
        dynamicTitle: true,
      },
    },
    reducedMotion: {
      description: "Reduced motion mode",
      toolbar: {
        title: "Motion",
        icon: "lightningoff",
        items: [
          { value: "false", title: "Normal" },
          { value: "true", title: "Reduced" },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: {
    theme: "dark",
    m3Seed: "violet",
    transparency: "true",
    reducedMotion: "false",
  },
  parameters: {
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },
  },
};

export default preview;
