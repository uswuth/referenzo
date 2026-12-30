import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./card";

const meta = {
  component: Card,
  tags: ["ai-generated"],
  args: {
    className: "max-w-sm",
    children: (
      <>
        <CardHeader>
          <CardTitle>Saved references</CardTitle>
          <CardDescription>Everything you collected this week.</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            12 references across 3 collections.
          </p>
        </CardContent>
      </>
    ),
  },
} satisfies Meta<typeof Card>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithActions: Story = {
  args: {
    children: (
      <>
        <CardHeader>
          <CardTitle>Brutalist portfolios</CardTitle>
          <CardDescription>Shared with the design team.</CardDescription>
        </CardHeader>
        <CardContent className="flex gap-2">
          <Button size="sm">Open collection</Button>
          <Button size="sm" variant="secondary">
            Share
          </Button>
        </CardContent>
      </>
    ),
  },
};
