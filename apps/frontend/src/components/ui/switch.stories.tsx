import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { Switch } from "./switch";

const meta = {
  component: Switch,
  tags: ["ai-generated"],
  args: {
    "aria-label": "Email notifications",
  },
} satisfies Meta<typeof Switch>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Off: Story = {};

export const On: Story = {
  args: {
    defaultChecked: true,
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
  },
};

export const TogglesOnClick: Story = {
  play: async ({ canvas, userEvent }) => {
    const toggle = canvas.getByRole("switch", { name: "Email notifications" });
    await expect(toggle).not.toBeChecked();
    await userEvent.click(toggle);
    await expect(toggle).toBeChecked();
  },
};

export const CssCheck: Story = {
  args: {
    defaultChecked: true,
  },
  play: async ({ canvas }) => {
    const toggle = canvas.getByRole("switch", { name: "Email notifications" });
    // The checked style uses canonical M3 token `--md-sys-color-primary`.
    const background = getComputedStyle(toggle).backgroundColor;
    await expect(background).not.toBe("rgba(0, 0, 0, 0)");
  },
};
