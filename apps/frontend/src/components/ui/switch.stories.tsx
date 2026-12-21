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
    // The checked style sets `data-[state=checked]:bg-[var(--rfz-primary)]`,
    // and the default dark theme defines `--rfz-primary: #3b82f6`.
    const background = getComputedStyle(toggle).backgroundColor;
    expect(background).toBe("rgb(59, 130, 246)");
  },
};
