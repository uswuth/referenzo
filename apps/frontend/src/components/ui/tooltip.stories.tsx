import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor, within } from "storybook/test";
import { Button } from "./button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./tooltip";

const meta = {
  component: Tooltip,
  tags: ["ai-generated"],
  decorators: [
    (Story) => (
      <TooltipProvider delayDuration={0}>
        <Story />
      </TooltipProvider>
    ),
  ],
  args: {
    children: (
      <>
        <TooltipTrigger asChild>
          <Button variant="ghost">Copy link</Button>
        </TooltipTrigger>
        <TooltipContent>Copy a shareable link to this reference</TooltipContent>
      </>
    ),
  },
} satisfies Meta<typeof Tooltip>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Closed: Story = {};

export const ShowsOnHover: Story = {
  play: async ({ canvas, userEvent, canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const trigger = canvas.getByRole("button", { name: "Copy link" });
    await userEvent.hover(trigger);
    await expect(await body.findByRole("tooltip")).toHaveTextContent(
      "Copy a shareable link to this reference",
    );
    await userEvent.unhover(trigger);
    await waitFor(() => expect(body.queryByRole("tooltip")).not.toBeInTheDocument());
  },
};
