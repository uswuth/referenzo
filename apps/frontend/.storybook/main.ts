import type { StorybookConfig } from "@storybook/react-vite";

const config: StorybookConfig = {
  stories: ["../src/**/*.stories.@(ts|tsx)"],
  addons: [
    "@storybook/addon-mcp",
    "@storybook/addon-a11y",
    "@storybook/addon-themes",
    "@storybook/addon-vitest",
    "./local-styleguide-addon/preset.mjs",
  ],
  framework: {
    name: "@storybook/react-vite",
    options: {},
  },
};

export default config;
