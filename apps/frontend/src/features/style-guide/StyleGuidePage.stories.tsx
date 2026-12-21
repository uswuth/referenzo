import type { Meta, StoryObj } from "@storybook/react-vite";
import { StyleGuidePage } from "./StyleGuidePage";

const meta: Meta<typeof StyleGuidePage> = {
  title: "Design System/Editorial Style Guide",
  component: StyleGuidePage,
  parameters: {
    layout: "fullscreen",
  },
};

export default meta;
type Story = StoryObj<typeof StyleGuidePage>;

export const FullPublication: Story = {};
