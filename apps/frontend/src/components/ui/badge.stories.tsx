import type { Meta, StoryObj } from "@storybook/react-vite";
import { Badge } from "./badge";

const meta: Meta<typeof Badge> = {
  title: "UI/Badge",
  component: Badge,
  args: {
    children: "Connected",
    variant: "success",
  },
};

export default meta;
type Story = StoryObj<typeof Badge>;

export const Success: Story = {};

export const Info: Story = {
  args: {
    variant: "info",
    children: "web",
  },
};

export const Warning: Story = {
  args: {
    variant: "warning",
    children: "cancelled",
  },
};

export const Destructive: Story = {
  args: {
    variant: "destructive",
    children: "Offline",
  },
};
