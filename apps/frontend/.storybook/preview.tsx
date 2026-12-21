import { withThemeByDataAttribute } from "@storybook/addon-themes";
import type { Preview } from "@storybook/react-vite";
import { useEffect } from "react";
import {
  applyAppearanceToDocument,
  type DensityMode,
  useAppearanceStore,
} from "../src/store/useAppearanceStore";
import "../src/index.css";

const preview: Preview = {
  globalTypes: {
    density: {
      name: "Density",
      description: "Switch between Mira (Comfortable) and Lyra (Compact) density",
      toolbar: {
        title: "Density",
        icon: "component",
        items: [
          { value: "mira", title: "Mira (Comfortable)", right: "Default" },
          { value: "lyra", title: "Lyra (Compact)", right: "0px" },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: {
    density: "mira",
  },
  decorators: [
    withThemeByDataAttribute({
      themes: {
        dark: "dark",
        light: "light",
      },
      defaultTheme: "dark",
      attributeName: "data-theme",
    }),
    (Story, context) => {
      const store = useAppearanceStore();
      const selectedTheme =
        context.globals.theme === "light" || context.globals.theme === "dark"
          ? context.globals.theme
          : store.theme;
      const selectedDensity: DensityMode =
        context.globals.density === "mira" || context.globals.density === "lyra"
          ? context.globals.density
          : store.density;

      useEffect(() => {
        if (store.density !== selectedDensity) {
          store.setDensity(selectedDensity);
        }
        applyAppearanceToDocument({
          theme: selectedTheme,
          density: selectedDensity,
          transparency: store.transparency,
          reducedMotion: store.reducedMotion,
        });
      }, [selectedTheme, selectedDensity, store]);

      return <Story />;
    },
  ],
  parameters: {
    a11y: {
      test: "todo",
    },
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },
  },
};

export default preview;
