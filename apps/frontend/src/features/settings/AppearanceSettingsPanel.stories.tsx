import type { Meta, StoryObj } from "@storybook/react-vite";
import { AppearanceSettingsPanel } from "./AppearanceSettingsPanel";

const meta: Meta<typeof AppearanceSettingsPanel> = {
  title: "Settings/AppearanceSettingsPanel",
  component: AppearanceSettingsPanel,
};

export default meta;
type Story = StoryObj<typeof AppearanceSettingsPanel>;

export const Default: Story = {};
