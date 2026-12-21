import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { Textarea } from "./textarea";

const meta = {
  component: Textarea,
  tags: ["ai-generated"],
  args: {
    "aria-label": "Notes",
    placeholder: "Why is this reference worth keeping?",
  },
} satisfies Meta<typeof Textarea>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithValue: Story = {
  args: {
    defaultValue: "Strong grid and restrained typography.",
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
    defaultValue: "Read only note",
  },
};

export const Typed: Story = {
  play: async ({ canvas, userEvent }) => {
    const textarea = canvas.getByRole("textbox", { name: "Notes" });
    await userEvent.type(textarea, "Strong grid.");
    await expect(textarea).toHaveValue("Strong grid.");
  },
};
