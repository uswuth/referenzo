import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { Slider } from "./slider";

const meta = {
  component: Slider,
  tags: ["ai-generated"],
  args: {
    "aria-label": "Grid density",
    defaultValue: [40],
    max: 100,
    step: 1,
  },
} satisfies Meta<typeof Slider>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Stepped: Story = {
  args: {
    defaultValue: [50],
    step: 25,
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
  },
};

export const AdjustsWithKeyboard: Story = {
  play: async ({ canvas, userEvent }) => {
    const thumb = canvas.getByRole("slider");
    expect(thumb).toHaveAttribute("aria-valuenow", "40");
    thumb.focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(thumb).toHaveAttribute("aria-valuenow", "41");
    await userEvent.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(thumb).toHaveAttribute("aria-valuenow", "39");
  },
};
