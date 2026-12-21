import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { Input } from "./input";

const meta = {
  component: Input,
  tags: ["ai-generated"],
  args: {
    "aria-label": "Search references",
    placeholder: "Search references…",
  },
} satisfies Meta<typeof Input>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithValue: Story = {
  args: {
    defaultValue: "design systems",
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
    defaultValue: "Read only",
  },
};

export const Invalid: Story = {
  args: {
    "aria-invalid": true,
    defaultValue: "not-a-url",
  },
};

export const Typed: Story = {
  play: async ({ canvas, userEvent }) => {
    const input = canvas.getByRole("textbox", { name: "Search references" });
    await userEvent.type(input, "brutalist");
    await expect(input).toHaveValue("brutalist");
  },
};
