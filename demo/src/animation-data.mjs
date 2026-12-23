// @ts-check

import { moveTabBefore } from "./storyboard-data.mjs";

/** @typedef {import("./storyboard-data.mjs").BrowserTab} BrowserTab */

/** @param {number} time @param {number} start @param {number} end */
const ease = (time, start, end) => {
  const p = Math.max(0, Math.min(1, (time - start) / (end - start)));
  return p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2;
};

export const workCutStarts = [0, 1.5, 2.7, 3.6, 4.3];
export const workTabAreaWidth = 1334;
export const workTabEnd = 96 + workTabAreaWidth;
export const extensionIconPosition = { x: 1388, y: 99 };

/** @param {number} time */
export function getWorkCut(time) {
  let step = 0;
  for (let i = 1; i < 4; i++) {
    if (time >= workCutStarts[i]) step = i;
  }
  /** @type {("search" | "link" | "scroll" | "menu")[]} */
  const actions = ["search", "link", "scroll", "menu"];
  const local = Math.max(0, Math.min(1, (time - workCutStarts[step]) / (workCutStarts[step + 1] - workCutStarts[step])));
  const effectiveCount = step === 3 ? 14 + 10 * ease(time, 4.55, 5.85) : [1, 5, 10][step];
  const count = Math.ceil(effectiveCount);
  const tabWidth = workTabAreaWidth / effectiveCount;
  return {
    step,
    local,
    count,
    tabWidth,
    lastTabWidth: tabWidth * (effectiveCount - count + 1),
    activeTab: `tab-${count}`,
    variant: step === 3 && count > 14 ? [2, 3, 1][(count - 15) % 3] : [1, 2, 3, 1][step],
    action: step === 3 && count > 14 ? actions[(count - 14) % 3] : actions[step],
  };
}

/** @param {number} time */
export function getWorkCamera(time) {
  const zoom = ease(time, 4.1, 4.55) * (1 - ease(time, 6.5, 7));
  return { zoom };
}

/** @param {number} time */
export function getWorkFaceOpacity(time) {
  return ease(time, 5.5, 5.85) * (1 - ease(time, 6.5, 7));
}

/** @param {number} time @param {string} targetTab */
export function getCreationPreview(time, targetTab) {
  const menu = time >= 0.2;
  return { menu, activeTab: menu ? targetTab : getWorkCut(7).activeTab };
}

/** @param {number} time */
export function getSidePanelEnding(time) {
  return {
    dragProgress: ease(time, 3.55, 4.35),
    dropped: time >= 4.35,
    tabMoveProgress: ease(time, 4.35, 5),
    logoOpacity: ease(time, 5.05, 5.48),
  };
}

/** @param {number} time */
export function getSidePanelOpening(time) {
  const toIcon = ease(time, 0.1, 0.75);
  return {
    x: 535 + (extensionIconPosition.x - 535) * toIcon,
    y: 190 + (extensionIconPosition.y - 190) * toIcon,
    opacity: ease(time, 0, 0.2),
    click: time >= 0.8 ? 1 - ease(time, 0.8, 1.1) : 0,
    panelProgress: ease(time, 0.8, 1.55),
    bracketOpacity: 1 - ease(time, 0.1, 0.75),
    sceneTime: Math.max(0, (time - 1) * 5.5 / 4.5),
  };
}

/** @param {number} time @param {BrowserTab[]} tabs */
export function getSidePanelState(time, tabs) {
  const activeTab = time < 1.7 ? "green" : time < 3.1 ? "tab-1" : "tab-3";
  const activeIndex = tabs.findIndex((tab) => tab.id === activeTab);
  if (activeIndex < 0) throw new Error(`Unknown active tab: ${activeTab}`);
  const indexTab = tabs.slice(0, activeIndex + 1).reverse().find((tab) => tab.kind === "index");
  if (!indexTab) throw new Error(`No Index Tab for: ${activeTab}`);
  return { activeTab, indexTab: indexTab.id };
}

/** @param {BrowserTab[]} tabs @param {string} id @param {number} index */
export function moveTabToIndex(tabs, id, index) {
  const moving = tabs.find((tab) => tab.id === id);
  if (!moving || !Number.isInteger(index) || index < 0 || index >= tabs.length) {
    throw new Error("Invalid tab position");
  }
  const remaining = tabs.filter((tab) => tab.id !== id);
  remaining.splice(index, 0, moving);
  return remaining;
}

/** @param {number} time @param {BrowserTab[]} tabs */
export function getBoundaryDrag(time, tabs) {
  const start = tabs.findIndex((tab) => tab.id === "green");
  if (start < 0) throw new Error("Missing green Index Tab");
  const left = moveTabBefore(tabs, "green", "tab-10").findIndex((tab) => tab.id === "green");
  const right = moveTabBefore(tabs, "green", "tab-16").findIndex((tab) => tab.id === "green");
  const end = moveTabBefore(tabs, "green", "tab-12").findIndex((tab) => tab.id === "green");
  let slot;
  if (time < 1.7) {
    slot = start + (left - start) * ease(time, 0.6, 1.7);
  } else if (time < 3.1) {
    slot = left + (right - left) * ease(time, 2, 3.1);
  } else {
    slot = right + (end - right) * ease(time, 3.4, 4.5);
  }
  return { slot, tabs: moveTabToIndex(tabs, "green", Math.round(slot)) };
}
