export interface AppClonePreset {
  id: string;
  name: string;
  category: string;
  summary: string;
  prompt: string;
}

export const APP_CLONE_PRESETS: readonly AppClonePreset[] = [
  {
    id: "spotify",
    name: "Spotify Music Player",
    category: "Media",
    summary: "Sidebar playlists, track search, queue, play/pause controls & volume bar.",
    prompt:
      "Clone Spotify Web Player: sleek dark sidebar with library & playlists, top search bar filtering tracks/artists live, album grid, interactive track list where clicking any song plays it in the bottom sticky player bar with real play/pause toggle, next/previous track, simulated progress scrubber, liked tracks toggle, and queue view.",
  },
  {
    id: "notion",
    name: "Notion Docs Workspace",
    category: "Productivity",
    summary: "Collapsible page tree, rich live markdown/block editor, tags & local save.",
    prompt:
      "Clone Notion workspace app: left sidebar listing workspace pages with + New Page button and search filter, clean page header with editable title and icon picker, block-style editor with quick slash templates (Heading, Todo list, Callout, Code block), instant live word count, dark/light theme switch, and persistent state.",
  },
  {
    id: "trello",
    name: "Trello Kanban Board",
    category: "Project Management",
    summary: "Interactive columns (Backlog, Doing, Done), card creation, labels & move controls.",
    prompt:
      "Clone Trello Kanban board app: board header with filter by priority/search, horizontal scrollable columns (To Do, In Progress, Review, Done), add-card form per column, card detail modal to edit title/description/priority/checklist, and one-click move-left/move-right/drag buttons between columns with live column counts.",
  },
  {
    id: "slack",
    name: "Slack Team Chat",
    category: "Messaging",
    summary: "Channels & DMs sidebar, live message feed, thread replies & emoji reactions.",
    prompt:
      "Clone Slack team messaging app: left channel & DM switcher (#general, #engineering, #design, plus DMs with unread counts), search messages bar, live message timeline with avatars and timestamps, working message composer, quick emoji reaction counters, and interactive right-side thread panel.",
  },
  {
    id: "instagram",
    name: "Instagram Feed",
    category: "Social",
    summary: "Stories tray, photo cards, double-tap/heart likes, live comments & bookmarks.",
    prompt:
      "Clone Instagram web app: clean left nav (Home, Explore, Saved, Create Post), top interactive stories ring modal viewer, rich social post feed with clean solid artwork cards, interactive heart like counters, live comment box per post, bookmark saving tab, and create-post modal that adds new posts to the feed.",
  },
  {
    id: "tracker",
    name: "Stripe Billing & CRM",
    category: "Business",
    summary: "Revenue KPIs, searchable customer table, invoice generator & status filters.",
    prompt:
      "Clone Stripe & SaaS billing dashboard app: clean top nav & sidebar, MRR/Active Customers/Churn KPI cards, interactive bar chart built with pure CSS/SVG, searchable and status-filterable customer & invoice table (Paid, Pending, Overdue), slide-over customer detail drawer, and Create Invoice modal.",
  },
];

const PRESET_KEYWORDS: readonly { presetId: string; keywords: readonly string[] }[] = [
  { presetId: "spotify", keywords: ["spotify", "music player"] },
  { presetId: "notion", keywords: ["notion", "workspace docs"] },
  { presetId: "trello", keywords: ["trello", "kanban"] },
  { presetId: "slack", keywords: ["slack", "team chat"] },
  { presetId: "instagram", keywords: ["instagram", "insta"] },
  { presetId: "tracker", keywords: ["stripe", "billing", "crm"] },
];

export function findAppPreset(idOrName: string): AppClonePreset | undefined {
  const normalized = idOrName.trim().toLowerCase();
  if (!normalized) return undefined;

  const exact = APP_CLONE_PRESETS.find(
    (preset) =>
      preset.id === normalized || preset.name.toLowerCase() === normalized,
  );
  if (exact) return exact;

  const matchedKeyword = PRESET_KEYWORDS.find((entry) =>
    entry.keywords.some((kw) => normalized.includes(kw)),
  );
  if (matchedKeyword) {
    return APP_CLONE_PRESETS.find((preset) => preset.id === matchedKeyword.presetId);
  }
  return undefined;
}
