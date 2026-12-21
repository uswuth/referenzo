import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import { Button } from "./button";
import { Input } from "./input";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

const meta = {
  component: Popover,
  tags: ["ai-generated"],
  args: {
    children: (
      <>
        <PopoverTrigger asChild>
          <Button variant="secondary">New collection</Button>
        </PopoverTrigger>
        <PopoverContent align="start">
          <div className="space-y-3">
            <Input aria-label="Collection name" placeholder="Collection name" />
            <Button size="sm">Create</Button>
          </div>
        </PopoverContent>
      </>
    ),
  },
} satisfies Meta<typeof Popover>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Closed: Story = {};

export const Open: Story = {
  args: {
    defaultOpen: true,
  },
};

export const OpensOnClick: Story = {
  play: async ({ canvas, userEvent, canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole("button", { name: "New collection" }));
    await expect(await body.findByRole("dialog")).toBeVisible();
  },
};
