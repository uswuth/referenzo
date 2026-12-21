import React from "react";
import { addons, types, useStorybookApi } from "storybook/manager-api";

const ADDON_ID = "referenzo/local-styleguide";
const TOOL_ID = `${ADDON_ID}/tool`;
const STYLE_GUIDE_STORY_ID = "design-system-editorial-style-guide--full-publication";

export function StyleGuideToolbarButton() {
  const api = useStorybookApi();

  return (
    <button
      type="button"
      title="Open Referenzo Editorial Style Guide"
      onClick={() => api.selectStory(STYLE_GUIDE_STORY_ID)}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "6px",
        padding: "4px 10px",
        borderRadius: "6px",
        border: "1px solid rgba(59, 130, 246, 0.35)",
        background: "rgba(59, 130, 246, 0.12)",
        color: "inherit",
        fontSize: "12px",
        fontWeight: 500,
        cursor: "pointer",
      }}
    >
      Style Guide
    </button>
  );
}

addons.register(ADDON_ID, () => {
  addons.add(TOOL_ID, {
    type: types.TOOL,
    title: "Referenzo Style Guide",
    match: ({ viewMode }) => Boolean(viewMode),
    render: () => <StyleGuideToolbarButton />,
  });
});
