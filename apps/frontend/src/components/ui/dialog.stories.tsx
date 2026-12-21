import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import { Button } from "./button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./dialog";

const meta = {
  component: Dialog,
  tags: ["ai-generated"],
  args: {
    children: (
      <>
        <DialogTrigger asChild>
          <Button variant="secondary">Edit profile</Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit profile</DialogTitle>
            <DialogDescription>Update how your name appears to teammates.</DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <DialogClose asChild>
              <Button variant="secondary">Cancel</Button>
            </DialogClose>
            <Button>Save changes</Button>
          </div>
        </DialogContent>
      </>
    ),
  },
} satisfies Meta<typeof Dialog>;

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
    await userEvent.click(canvas.getByRole("button", { name: "Edit profile" }));
    await expect(await body.findByRole("dialog")).toBeVisible();
    await userEvent.click(body.getByRole("button", { name: "Close dialog" }));
    await expect(body.queryByRole("dialog")).not.toBeInTheDocument();
  },
};
