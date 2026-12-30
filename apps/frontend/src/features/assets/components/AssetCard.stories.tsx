import type { Meta, StoryObj } from "@storybook/react-vite";
import type { AssetDTO } from "@/types/api/assets";
import { AssetCard } from "./AssetCard";

const sampleAsset: AssetDTO = {
  id: "11111111-1111-4111-8111-111111111111",
  context_space_id: "22222222-2222-4222-8222-222222222222",
  storage_key: "spaces/core/architecture-spec.pdf",
  file_name: "architecture-spec.pdf",
  mime_type: "application/pdf",
  byte_size: 245760,
  sha256_checksum:
    "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  asset_version: 2,
  status: "active",
  created_by: "33333333-3333-4333-8333-333333333333",
  created_by_type: "admin",
  created_at: "2026-12-30T10:00:00Z",
  updated_at: "2026-12-30T12:00:00Z",
};

const meta: Meta<typeof AssetCard> = {
  title: "Assets/AssetCard",
  component: AssetCard,
  args: {
    asset: sampleAsset,
    onArchive: () => {},
    onRestore: () => {},
  },
  decorators: [
    (Story) => (
      <div className="max-w-sm p-4">
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof AssetCard>;

export const Active: Story = {};

export const Archived: Story = {
  args: {
    asset: {
      ...sampleAsset,
      status: "archived",
      archived_at: "2026-12-30T13:00:00Z",
    },
  },
};
