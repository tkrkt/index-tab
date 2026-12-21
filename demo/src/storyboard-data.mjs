// @ts-check

/** @typedef {{id: string, kind: "tab", line: number} | {id: string, kind: "index", color: string, title: string}} BrowserTab */
/** @typedef {{id: string, file: string, tabs: BrowserTab[], activeTab: string, indexTab?: string, bracket?: boolean, zoom?: boolean, menu?: boolean, cursor?: "tab" | "menu" | "index", dragging?: boolean, sidePanel?: boolean, endCard?: boolean}} StoryScene */

/** @type {BrowserTab[]} */
const ordinaryTabs = Array.from({ length: 24 }, (_, i) => ({
  id: `tab-${i + 1}`,
  kind: "tab",
  line: [64, 46, 57, 40, 58, 49, 66, 42, 55, 62, 45, 54][i % 12],
}));

/** @type {BrowserTab[]} */
const indexes = [
  { id: "blue", kind: "index", color: "#4285f4", title: "Work" },
  { id: "red", kind: "index", color: "#ea4335", title: "Projects" },
  { id: "green", kind: "index", color: "#34a853", title: "Research" },
  { id: "yellow", kind: "index", color: "#fbbc04", title: "Reading" },
];

/** @param {BrowserTab[]} tabs @param {string} indexId */
export function getChildren(tabs, indexId) {
  const index = tabs.findIndex((tab) => tab.id === indexId && tab.kind === "index");
  if (index === -1) throw new Error(`Unknown Index Tab: ${indexId}`);
  const children = [];
  for (const tab of tabs.slice(index + 1)) {
    if (tab.kind === "index") break;
    children.push(tab);
  }
  return children;
}

/** @param {BrowserTab[]} tabs @param {string} tabId @param {string} beforeId */
export function moveTabBefore(tabs, tabId, beforeId) {
  const moving = tabs.find((tab) => tab.id === tabId);
  if (!moving || tabId === beforeId || !tabs.some((tab) => tab.id === beforeId)) {
    throw new Error("Invalid tab move");
  }
  const remaining = tabs.filter((tab) => tab.id !== tabId);
  const position = remaining.findIndex((tab) => tab.id === beforeId);
  return [...remaining.slice(0, position), moving, ...remaining.slice(position)];
}

/** @param {BrowserTab[]} tabs @param {string} indexId @param {string} beforeId */
export function moveGroupBefore(tabs, indexId, beforeId) {
  const index = tabs.find((tab) => tab.id === indexId && tab.kind === "index");
  if (!index || !tabs.some((tab) => tab.id === beforeId && tab.kind === "index") || indexId === beforeId) {
    throw new Error("Invalid group move");
  }
  const group = [index, ...getChildren(tabs, indexId)];
  const groupIds = new Set(group.map((tab) => tab.id));
  const remaining = tabs.filter((tab) => !groupIds.has(tab.id));
  const position = remaining.findIndex((tab) => tab.id === beforeId);
  return [...remaining.slice(0, position), ...group, ...remaining.slice(position)];
}

const withBlue = [indexes[0], ...ordinaryTabs];
const grouped = indexes.flatMap((index, i) => [index, ...ordinaryTabs.slice(i * 6, i * 6 + 6)]);
const resized = moveTabBefore(grouped, "green", "tab-12");
const reordered = moveGroupBefore(resized, "green", "red");

/** @type {StoryScene[]} */
export const scenes = [
  { id: "OpeningScene", file: "01-opening.png", tabs: ordinaryTabs.slice(0, 1), activeTab: "tab-1" },
  { id: "Scene02Crowded", file: "02-crowded.png", tabs: ordinaryTabs, activeTab: "tab-1" },
  { id: "Scene03Zoom", file: "03-zoom.png", tabs: ordinaryTabs, activeTab: "tab-1", zoom: true, cursor: "tab" },
  { id: "Scene04Menu", file: "04a-context-menu.png", tabs: ordinaryTabs, activeTab: "tab-1", zoom: true, menu: true, cursor: "menu" },
  { id: "Scene04Created", file: "04b-created.png", tabs: withBlue, activeTab: "blue", indexTab: "blue", zoom: true },
  { id: "Scene05Indexes", file: "05-indexes.png", tabs: grouped, activeTab: "yellow", indexTab: "yellow" },
  { id: "Scene06Blue", file: "06-blue-range.png", tabs: grouped, activeTab: "blue", indexTab: "blue", bracket: true },
  { id: "Scene07Red", file: "07a-red.png", tabs: grouped, activeTab: "red", indexTab: "red", bracket: true },
  { id: "Scene07Green", file: "07b-green.png", tabs: grouped, activeTab: "green", indexTab: "green", bracket: true },
  { id: "Scene08Boundary", file: "08-move-boundary.png", tabs: resized, activeTab: "green", indexTab: "green", bracket: true, cursor: "tab" },
  { id: "Scene09Group", file: "09-move-group.png", tabs: reordered, activeTab: "green", indexTab: "green", bracket: true, cursor: "index", dragging: true },
  { id: "Scene10SidePanel", file: "10-side-panel.png", tabs: reordered, activeTab: "tab-12", indexTab: "green", sidePanel: true },
  { id: "Scene11EndCard", file: "11-end-card.png", tabs: [], activeTab: "", endCard: true },
];
