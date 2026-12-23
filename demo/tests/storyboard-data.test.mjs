import assert from "node:assert/strict";
import test from "node:test";
import { getChildren, moveGroupBefore, moveTabBefore, scenes } from "../src/storyboard-data.mjs";
import { durationInFrames, FPS, timeline } from "../src/timeline.mjs";
import { extensionIconPosition, getBoundaryDrag, getCreationPreview, getSidePanelEnding, getSidePanelOpening, getSidePanelState, getWorkCamera, getWorkCut, getWorkFaceOpacity, workCutStarts, workTabAreaWidth, workTabEnd } from "../src/animation-data.mjs";

const scene = (id) => {
  const result = scenes.find((item) => item.id === id);
  assert.ok(result, `Missing scene ${id}`);
  return result;
};
const ids = (tabs) => tabs.map((tab) => tab.id);

test("the rough video timeline covers 30 seconds with frame-aligned segments", () => {
  assert.equal(timeline[0].start, 0);
  for (let i = 0; i < timeline.length; i++) {
    assert.ok(timeline[i].end > timeline[i].start);
    assert.ok(Number.isInteger(timeline[i].start * FPS));
    assert.ok(Number.isInteger(timeline[i].end * FPS));
    if (i > 0) assert.equal(timeline[i].start, timeline[i - 1].end);
  }
  assert.equal(durationInFrames, 30 * FPS);
  const groupMove = timeline.find((item) => item.id === "MoveGroup");
  assert.ok(groupMove.end - groupMove.start <= 2);
});

test("the green boundary moves left, right, and left while updating its children", () => {
  const tabs = scene("Scene07Green").tabs;
  const start = getBoundaryDrag(0, tabs);
  const left = getBoundaryDrag(1.7, tabs);
  const right = getBoundaryDrag(3.1, tabs);
  const end = getBoundaryDrag(4.5, tabs);
  assert.ok(left.slot < start.slot && right.slot > start.slot && end.slot < right.slot);
  assert.equal(getChildren(left.tabs, "green").length, 9);
  assert.equal(getChildren(right.tabs, "green").length, 3);
  assert.deepEqual(ids(end.tabs), ids(scene("Scene08Boundary").tabs));
  assert.equal(getChildren(end.tabs, "green").length, 7);
  const segment = timeline.find((item) => item.id === "MoveBoundary");
  for (let frame = 0; frame < (segment.end - segment.start) * FPS; frame++) {
    const time = frame / FPS * segment.motionDuration / (segment.end - segment.start);
    assert.ok(getChildren(getBoundaryDrag(time, tabs).tabs, "green").length <= 9);
  }
});
test("moving an Index Tab changes its boundaries without moving its former children", () => {
  const before = scene("Scene07Green").tabs;
  const after = moveTabBefore(before, "green", "tab-12");
  assert.deepEqual(ids(after), ids(scene("Scene08Boundary").tabs));
  assert.deepEqual(ids(getChildren(after, "red")), ["tab-7", "tab-8", "tab-9", "tab-10", "tab-11"]);
  assert.deepEqual(ids(getChildren(after, "green")), ["tab-12", "tab-13", "tab-14", "tab-15", "tab-16", "tab-17", "tab-18"]);
});

test("work cuts accelerate, then tabs push existing tabs aside under a fixed camera", () => {
  const intervals = workCutStarts.slice(1).map((start, i) => start - workCutStarts[i]);
  assert.ok(intervals.every((interval, i) => i === 0 || interval < intervals[i - 1]));
  const cuts = workCutStarts.slice(0, -1).map(getWorkCut);
  assert.deepEqual(cuts.map((cut) => cut.count), [1, 5, 10, 14]);
  assert.deepEqual(cuts.map((cut) => cut.action), ["search", "link", "scroll", "menu"]);
  const before = getWorkCut(4.3);
  const during = getWorkCut(5.2);
  const after = getWorkCut(5.85);
  assert.equal(before.step, after.step);
  assert.equal(before.activeTab, "tab-14");
  assert.equal(after.activeTab, "tab-24");
  assert.ok(during.count > before.count && during.count < after.count);
  assert.equal(after.count, 24);
  assert.equal(after.count - before.count, 10);
  assert.ok(after.tabWidth < before.tabWidth);
  assert.deepEqual(getWorkCamera(4.55), getWorkCamera(6.5));
  assert.equal(getWorkCamera(5.5).zoom, 1);
  assert.equal(getWorkCamera(7).zoom, 0);
  for (let frame = 137; frame <= 175; frame++) {
    const time = frame / FPS;
    const { zoom } = getWorkCamera(time);
    const { count, tabWidth, lastTabWidth } = getWorkCut(time);
    const tabEnd = 96 + (count - 1) * tabWidth + lastTabWidth;
    assert.equal(zoom, 1);
    assert.ok(lastTabWidth > 0 && lastTabWidth <= tabWidth);
    assert.ok(Math.abs(tabEnd - workTabEnd) < 0.000001);
    assert.ok(Math.abs((count - 1) * tabWidth + lastTabWidth - workTabAreaWidth) < 0.000001);
  }
  const crowded = timeline.find((item) => item.id === "CrowdedTabs");
  assert.ok((6.5 - 5.85) * (crowded.end - crowded.start) / crowded.motionDuration >= 0.5);
  assert.equal(getWorkCut(6.5).count, 24);
  assert.equal(getWorkFaceOpacity(5.85), 1);
  assert.equal(getWorkFaceOpacity(6.5), 1);
});

test("each newly opened tab becomes active and displays different content", () => {
  const crowded = timeline.find((item) => item.id === "CrowdedTabs");
  const cuts = [];
  for (let frame = 0; frame < (crowded.end - crowded.start) * FPS; frame++) {
    const time = frame / FPS * crowded.motionDuration / (crowded.end - crowded.start);
    const cut = getWorkCut(time);
    if (time >= 4.3 && (!cuts.length || cut.count !== cuts.at(-1).count)) cuts.push(cut);
  }
  assert.deepEqual(cuts.map((cut) => cut.count), Array.from({ length: 11 }, (_, i) => i + 14));
  for (let i = 0; i < cuts.length; i++) {
    assert.equal(cuts[i].activeTab, `tab-${cuts[i].count}`);
    if (i > 0) assert.notEqual(cuts[i].variant, cuts[i - 1].variant);
  }
});

test("Index Tabs display category titles as soon as they appear", () => {
  const created = scene("Scene04Created").tabs.find((tab) => tab.id === "blue");
  assert.equal(created.title, "Work");
  const indexes = scene("Scene05Indexes").tabs.filter((tab) => tab.kind === "index");
  assert.deepEqual(indexes.map((tab) => tab.title), ["Work", "Projects", "Research", "Reading"]);
  for (const id of ["Scene06Blue", "Scene07Green", "Scene09Group", "Scene10SidePanel"]) {
    assert.deepEqual(scene(id).tabs.filter((tab) => tab.kind === "index").map((tab) => tab.title).sort(), indexes.map((tab) => tab.title).sort());
  }
});

test("the selected tab changes only when the creation menu opens", () => {
  const targetTab = scene("Scene02Crowded").activeTab;
  const previousTab = getWorkCut(7).activeTab;
  assert.notEqual(previousTab, targetTab);
  assert.deepEqual(getCreationPreview(0, targetTab), { activeTab: previousTab, menu: false });
  assert.deepEqual(getCreationPreview(0.19, targetTab), { activeTab: previousTab, menu: false });
  assert.deepEqual(getCreationPreview(0.2, targetTab), { activeTab: targetTab, menu: true });
});

test("side panel follows the active browser tab and the selected list item", () => {
  const tabs = scene("Scene09Group").tabs;
  assert.deepEqual(getSidePanelState(0, tabs), { activeTab: "green", indexTab: "green" });
  assert.deepEqual(getSidePanelState(1.7, tabs), { activeTab: "tab-1", indexTab: "blue" });
  assert.deepEqual(getSidePanelState(3.1, tabs), { activeTab: "tab-3", indexTab: "blue" });
  assert.ok(getChildren(tabs, "blue").some((tab) => tab.id === getSidePanelState(3.1, tabs).activeTab));
  assert.deepEqual(getSidePanelEnding(3.55), { dragProgress: 0, dropped: false, tabMoveProgress: 0, logoOpacity: 0 });
  assert.ok(getSidePanelEnding(4.05).dragProgress > 0);
  assert.equal(getSidePanelEnding(4.05).dropped, false);
  assert.equal(getSidePanelEnding(4.35).dropped, true);
  assert.equal(getSidePanelEnding(4.35).tabMoveProgress, 0);
  assert.ok(getSidePanelEnding(4.675).tabMoveProgress > 0 && getSidePanelEnding(4.675).tabMoveProgress < 1);
  assert.equal(getSidePanelEnding(5).tabMoveProgress, 1);
  assert.equal(getSidePanelEnding(5).logoOpacity, 0);
  assert.equal(getSidePanelEnding(5.48).logoOpacity, 1);
  const after = moveTabBefore(tabs, "tab-3", "yellow");
  assert.deepEqual(getSidePanelState(4.35, after), { activeTab: "tab-3", indexTab: "red" });
  assert.equal(getChildren(after, "red").at(-1).id, "tab-3");
  assert.ok(!getChildren(after, "blue").some((tab) => tab.id === "tab-3"));
});

test("the side panel opens only after the extension icon is clicked", () => {
  const before = getSidePanelOpening(0.75);
  assert.deepEqual({ x: before.x, y: before.y }, extensionIconPosition);
  assert.equal(before.panelProgress, 0);
  assert.equal(before.click, 0);
  assert.equal(getSidePanelOpening(0).bracketOpacity, 1);
  assert.ok(getSidePanelOpening(0.4).bracketOpacity > 0 && getSidePanelOpening(0.4).bracketOpacity < 1);
  assert.equal(before.bracketOpacity, 0);
  const clicked = getSidePanelOpening(0.8);
  assert.equal(clicked.click, 1);
  assert.equal(clicked.panelProgress, 0);
  assert.ok(getSidePanelOpening(1).panelProgress > 0);
  assert.equal(getSidePanelOpening(1.55).panelProgress, 1);
  assert.equal(getSidePanelOpening(5.5).sceneTime, 5.5);
});

test("moving an Index Tab group preserves its children and their order", () => {
  const before = scene("Scene08Boundary").tabs;
  const after = moveGroupBefore(before, "green", "red");
  assert.deepEqual(ids(after), ids(scene("Scene09Group").tabs));
  assert.deepEqual(ids(getChildren(after, "green")), ids(getChildren(before, "green")));
  assert.deepEqual(ids(getChildren(after, "red")), ["tab-7", "tab-8", "tab-9", "tab-10", "tab-11"]);
  assert.deepEqual(ids(scene("Scene10SidePanel").tabs), ids(after));
});

test("range calculation stops at the next Index Tab and validates the index", () => {
  const tabs = scene("Scene06Blue").tabs;
  assert.deepEqual(ids(getChildren(tabs, "blue")), ["tab-1", "tab-2", "tab-3", "tab-4", "tab-5", "tab-6"]);
  assert.deepEqual(ids(getChildren(tabs, "yellow")), ["tab-19", "tab-20", "tab-21", "tab-22", "tab-23", "tab-24"]);
  assert.throws(() => getChildren(tabs, "tab-1"), /Unknown Index Tab/);
});

test("crowded scenes retain all 24 ordinary tabs through Index Tab creation", () => {
  for (const id of ["Scene02Crowded", "Scene04Created", "Scene05Indexes", "Scene08Boundary", "Scene09Group"]) {
    assert.equal(scene(id).tabs.filter((tab) => tab.kind === "tab").length, 24, id);
  }
});

test("each scene uses unique tabs and the side panel matches the active tab's group", () => {
  for (const item of scenes.filter((item) => !item.endCard)) {
    assert.equal(new Set(ids(item.tabs)).size, item.tabs.length, item.id);
    assert.ok(item.tabs.some((tab) => tab.id === item.activeTab), item.id);
    if (item.indexTab) assert.doesNotThrow(() => getChildren(item.tabs, item.indexTab));
  }
  const sidePanel = scene("Scene10SidePanel");
  assert.ok(getChildren(sidePanel.tabs, sidePanel.indexTab).some((tab) => tab.id === sidePanel.activeTab));
});
