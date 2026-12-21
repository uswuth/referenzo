import type { Meta, StoryObj } from "@storybook/react-vite";
import heroImage from "@/assets/hero.png";
import { Avatar, AvatarFallback, AvatarImage } from "./avatar";

const meta = {
  component: Avatar,
  tags: ["ai-generated"],
} satisfies Meta<typeof Avatar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Fallback: Story = {
  args: {
    children: <AvatarFallback>AL</AvatarFallback>,
  },
};

export const WithImage: Story = {
  args: {
    children: (
      <>
        <AvatarImage src={heroImage} alt="Ada Lovelace" />
        <AvatarFallback>AL</AvatarFallback>
      </>
    ),
  },
};
