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
    size: "default",
    variant: "default",
    className: "max-w-sm",
  },
  argTypes: {
    size: {
      control: "inline-radio",
      options: ["sm", "default", "lg"],
    },
    variant: {
      control: "inline-radio",
      options: ["default", "accent"],
    },
    className: {
      control: "text",
      description: "Tailwind width/layout classes (e.g. w-full, max-w-md, w-64)",
    },
  },
} satisfies Meta<typeof Slider>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Accent: Story = {
  args: {
    defaultValue: [62],
    variant: "accent",
  },
};

export const Sizes: Story = {
  render: (args) => (
    <div className="flex flex-col gap-1">
      <div className="space-y-1.5">
        <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--rfz-fg-muted)]">
          Small
        </span>
        <Slider {...args} size="sm" defaultValue={[32]} aria-label="Small slider" />
      </div>
      <div className="space-y-1.5">
        <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--rfz-fg-muted)]">
          Default
        </span>
        <Slider {...args} size="default" defaultValue={[56]} aria-label="Default slider" />
      </div>
      <div className="space-y-1.5">
        <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--rfz-fg-muted)]">
          Large
        </span>
        <Slider {...args} size="lg" defaultValue={[74]} aria-label="Large slider" />
      </div>
    </div>
  ),
};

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
    await expect(thumb).toHaveAttribute("aria-valuenow", "40");
    thumb.focus();
    await userEvent.keyboard("{ArrowRight}");
    await expect(thumb).toHaveAttribute("aria-valuenow", "41");
    await userEvent.keyboard("{ArrowLeft}{ArrowLeft}");
    await expect(thumb).toHaveAttribute("aria-valuenow", "39");
  },
};
