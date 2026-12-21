import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { RadioGroup, RadioGroupItem } from "./radio-group";

const meta = {
  component: RadioGroup,
  tags: ["ai-generated"],
  args: {
    "aria-label": "Density",
    defaultValue: "mira",
    children: [
      { value: "mira", label: "Comfortable" },
      { value: "lyra", label: "Compact" },
    ].map((option) => (
      <label key={option.value} className="flex items-center gap-2 text-xs">
        <RadioGroupItem value={option.value} />
        {option.label}
      </label>
    )),
  },
} satisfies Meta<typeof RadioGroup>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Disabled: Story = {
  args: {
    disabled: true,
  },
};

export const SelectsOption: Story = {
  play: async ({ canvas, userEvent }) => {
    const option = canvas.getByRole("radio", { name: "Compact" });
    await expect(option).not.toBeChecked();
    await userEvent.click(option);
    await expect(option).toBeChecked();
  },
};
