// Events shared between the tools page script (search/filtering) and the
// ToolsToolbar island (category dropdown + view tabs). The page script is the
// source of truth: it answers SYNC with the current CATEGORY, COUNTS and VIEW.
// Page -> island: CATEGORY, COUNTS, VIEW. Island -> page: CATEGORY_SET, VIEW_SET,
// SYNC.
export const TOOLS_EVENT = {
  CATEGORY: "tools:category",
  CATEGORY_SET: "tools:category-set",
  COUNTS: "tools:counts",
  SYNC: "tools:request-sync",
  VIEW: "tools:view",
  VIEW_SET: "tools:view-set",
} as const;
