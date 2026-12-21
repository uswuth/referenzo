import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./select";

const meta = {
  component: Select,
  tags: ["ai-generated"],
  args: {
    children: (
      <>
        <SelectTrigger aria-label="Visibility" className="w-56">
          <SelectValue placeholder="Choose visibility" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="private">Private</SelectItem>
          <SelectItem value="team">Team</SelectItem>
          <SelectItem value="public">Public</SelectItem>
        </SelectContent>
      </>
    ),
  },
} satisfies Meta<typeof Select>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Placeholder: Story = {};

export const Selected: Story = {
  args: {
    defaultValue: "team",
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
  },
};

export const SelectsOption: Story = {
  args: {
    defaultValue: "team",
  },
  play: async ({ canvas, userEvent, canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const trigger = canvas.getByRole("combobox", { name: "Visibility" });
    await expect(trigger).toHaveTextContent("Team");
    await userEvent.click(trigger);
    await userEvent.click(await body.findByRole("option", { name: "Public" }));
    await expect(trigger).toHaveTextContent("Public");
  },
};
