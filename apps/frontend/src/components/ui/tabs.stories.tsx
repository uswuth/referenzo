import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs";

const meta = {
  component: Tabs,
  tags: ["ai-generated"],
  args: {
    defaultValue: "references",
    children: (
      <>
        <TabsList>
          <TabsTrigger value="references">References</TabsTrigger>
          <TabsTrigger value="collections">Collections</TabsTrigger>
        </TabsList>
        <TabsContent value="references">
          <p className="text-xs">12 references saved this week.</p>
        </TabsContent>
        <TabsContent value="collections">
          <p className="text-xs">3 collections shared with your team.</p>
        </TabsContent>
      </>
    ),
  },
} satisfies Meta<typeof Tabs>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const SwitchesTab: Story = {
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByRole("tabpanel")).toHaveTextContent(
      "12 references saved this week.",
    );
    await userEvent.click(canvas.getByRole("tab", { name: "Collections" }));
    await expect(canvas.getByRole("tabpanel")).toHaveTextContent(
      "3 collections shared with your team.",
    );
  },
};
