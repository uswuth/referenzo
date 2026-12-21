import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "./command";

const meta = {
  component: Command,
  tags: ["ai-generated"],
  args: {
    children: (
      <>
        <CommandInput placeholder="Search references…" />
        <CommandList>
          <CommandEmpty>No references found.</CommandEmpty>
          <CommandItem value="references">References</CommandItem>
          <CommandItem value="collections">Collections</CommandItem>
          <CommandItem value="teams">Teams</CommandItem>
        </CommandList>
      </>
    ),
  },
} satisfies Meta<typeof Command>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const FiltersItems: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByRole("combobox"), "coll");
    await expect(canvas.getByText("Collections")).toBeVisible();
    await expect(canvas.queryByText("Teams")).not.toBeInTheDocument();
  },
};
