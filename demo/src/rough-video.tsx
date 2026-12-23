import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from "remotion";
import { BrowserWindow, IndexIcon } from "./browser-window";
import { getChildren, moveTabBefore, scenes } from "./storyboard-data.mjs";
import { FPS, timeline } from "./timeline.mjs";
import { getBoundaryDrag, getCreationPreview, getSidePanelEnding, getSidePanelOpening, getSidePanelState, getWorkCamera, getWorkCut, getWorkFaceOpacity, workTabEnd } from "./animation-data.mjs";
import type { StoryScene } from "./storyboard-data.mjs";

const scene = (id: string): StoryScene => {
  const found = scenes.find((item) => item.id === id);
  if (!found) throw new Error(`Unknown scene: ${id}`);
  return found;
};

const ease = (time: number, start: number, end: number) =>
  interpolate(time, [start, end], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.cubic),
  });

const mix = (from: number, to: number, progress: number) => from + (to - from) * progress;

const EndLogo = ({ opacity = 1 }: { opacity?: number }) => (
  <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", opacity }}>
    <div style={{ display: "flex", alignItems: "center", gap: 30, fontFamily: "Arial, sans-serif", fontSize: 100, fontWeight: 700, letterSpacing: -3, color: "#343a40" }}>
      <IndexIcon color="#4285f4" size={124} />
      <span>Index Tab</span>
    </div>
  </AbsoluteFill>
);

const WorriedFace = ({ opacity }: { opacity: number }) => (
  <svg width="104" height="104" viewBox="0 0 100 100" style={{ position: "absolute", left: 1640, top: 180, opacity }}>
    <circle cx="50" cy="50" r="44" fill="#ffd978" stroke="#e8bd54" strokeWidth="2" />
    <path d="M25 40l12-5M63 35l12 5" fill="none" stroke="#795d36" strokeWidth="4" strokeLinecap="round" />
    <circle cx="34" cy="49" r="3" fill="#795d36" />
    <circle cx="66" cy="49" r="3" fill="#795d36" />
    <path d="M37 70 Q50 56 63 70" fill="none" stroke="#795d36" strokeWidth="4" strokeLinecap="round" />
  </svg>
);

export const RoughVideo = ({ startFrame = 0 }: { startFrame?: number }) => {
  const clock = (useCurrentFrame() + startFrame) / FPS;
  const segment = timeline.find((item) => clock >= item.start && clock < item.end);
  if (!segment) throw new Error(`Frame is outside the timeline: ${clock}`);
  const time = (clock - segment.start) * segment.motionDuration / (segment.end - segment.start);
  const crowded = scene("Scene02Crowded");
  const grouped = scene("Scene07Green");
  const boundary = scene("Scene08Boundary");
  const moved = scene("Scene09Group");
  const openingProgress = segment.id === "Opening" ? ease(time, 0.1, 0.8) : 1;
  const zoom = segment.id === "Zoom" ? ease(time, 0.1, 1.2) :
    segment.id === "CreateIndex" ? 1 :
    segment.id === "CreateMore" ? 1 - ease(time, 0, 0.6) : 0;
  const workCamera = getWorkCamera(time);
  const camera = segment.id === "CrowdedTabs" ? {
    left: mix(220, 1500 - workTabEnd * 2.1, workCamera.zoom),
    top: mix(135, 300, workCamera.zoom),
    scale: mix(1, 2.1, workCamera.zoom),
  } : {
    left: mix(220, 90, zoom),
    top: mix(135, 235, zoom),
    scale: mix(1, 1.45, zoom),
  };

  let current: StoryScene = scene("OpeningScene");
  let cursor: { x: number; y: number; opacity?: number } | undefined;
  let tabMove: { from: StoryScene["tabs"]; progress: number; movingIds: string[] } | undefined;
  let listProgress = 1;
  let bracketProgress = 1;
  let bracketOpacity = 1;
  let panelWidth: number | undefined;
  let boundarySlot: number | undefined;
  let indexDrag: { from: StoryScene["tabs"]; progress: number } | undefined;
  let workPage: { variant: number; action: "search" | "link" | "scroll" | "menu"; progress: number; highlighted: boolean; click: number; rapid?: boolean } | undefined;
  let contentVariant = 0;
  let cursorClick: number | undefined;
  let tabWidth: number | undefined;
  let lastTabWidth: number | undefined;
  let listDrag: { tabId: string; x: number; y: number; targetIndexId?: string } | undefined;

  if (segment.id === "CrowdedTabs") {
    const cut = getWorkCut(time);
    current = { ...crowded, tabs: crowded.tabs.slice(0, cut.count), activeTab: cut.activeTab };
    tabWidth = cut.step === 3 ? cut.tabWidth : undefined;
    lastTabWidth = cut.step === 3 ? cut.lastTabWidth : undefined;
    workPage = { variant: cut.variant, action: cut.action, progress: ease(cut.local, 0.55, 0.95), highlighted: cut.local >= 0.62, click: cut.action !== "scroll" && cut.local >= 0.65 ? 1 - ease(cut.local, 0.65, 0.95) : 0, rapid: cut.step === 3 && cut.count > 14 };
    const progress = ease(cut.local, 0.1, 0.62);
    const target = cut.action === "search" ? { x: 600, y: 352 } :
      cut.action === "menu" ? { x: 1280, y: 210 } :
      cut.action === "scroll" ? { x: 1150, y: 470 + 50 * workPage.progress } :
      { x: 685, y: 450 };
    cursor = { x: mix(960, target.x, progress), y: mix(190, target.y, progress), opacity: 1 - ease(time, 4.1, 4.5) };
  } else if (segment.id === "Zoom") {
    current = { ...crowded, ...getCreationPreview(0, crowded.activeTab) };
    const progress = ease(time, 0, 0.9);
    cursor = { x: mix(600, 122, progress), y: mix(400, 35, progress) };
  } else if (segment.id === "CreateIndex") {
    if (time < 1.3) {
      current = { ...crowded, ...getCreationPreview(time, crowded.activeTab) };
      const progress = ease(time, 0.2, 0.9);
      cursor = { x: mix(122, 251, progress), y: mix(35, 115, progress) };
    } else {
      current = scene("Scene04Created");
      listProgress = ease(time, 1.3, 1.7);
      cursor = { x: 251, y: 115, opacity: 1 - ease(time, 1.3, 1.7) };
    }
  } else if (segment.id === "CreateMore") {
    const visibleIndexes = time < 0.7 ? ["blue"] : time < 1.35 ? ["blue", "red"] :
      time < 2 ? ["blue", "red", "green"] : ["blue", "red", "green", "yellow"];
    const active = visibleIndexes[visibleIndexes.length - 1];
    current = {
      ...grouped,
      tabs: grouped.tabs.filter((tab) => tab.kind !== "index" || visibleIndexes.includes(tab.id)),
      activeTab: active,
      indexTab: active,
      bracket: false,
    };
  } else if (segment.id === "ShowRange") {
    current = time < 0.45 ? scene("Scene05Indexes") : scene("Scene06Blue");
    const progress = ease(time, 0, 0.45);
    cursor = { x: mix(915, 355, progress), y: 192, opacity: 1 - ease(time, 0.9, 1.3) };
    bracketProgress = ease(time, 0.55, 1.4);
    listProgress = time < 0.45 ? 1 : ease(time, 0.45, 0.85);
  } else if (segment.id === "SwitchIndex") {
    current = time < 0.55 ? scene("Scene06Blue") : time < 1.8 ? scene("Scene07Red") : scene("Scene07Green");
    const red = ease(time, 0, 0.55);
    const green = ease(time, 1.25, 1.8);
    cursor = { x: mix(mix(355, 545, red), 735, green), y: 192, opacity: 1 - ease(time, 2.3, 2.7) };
    listProgress = time < 0.55 ? 1 : time < 1.8 ? ease(time, 0.55, 0.85) : ease(time, 1.8, 2.1);
    bracketProgress = time < 0.55 ? 1 : time < 1.8 ? ease(time, 0.55, 1.05) : ease(time, 1.8, 2.3);
  } else if (segment.id === "MoveBoundary") {
    const drag = getBoundaryDrag(time, grouped.tabs);
    current = { ...grouped, tabs: drag.tabs };
    boundarySlot = drag.slot;
    const tabWidth = Math.min(245, Math.floor((1480 - 96 - 50) / drag.tabs.length));
    const toTab = ease(time, 0, 0.6);
    cursor = { x: mix(735, 96 + (drag.slot + 0.5) * tabWidth, toTab), y: mix(192, 35, toTab), opacity: 1 - ease(time, 5.1, 5.5) };
  } else if (segment.id === "MoveGroup") {
    const progress = ease(time, 0.8, 2.4);
    current = time < 0.8 ? boundary : { ...moved, dragging: time < 2.4 };
    if (time >= 0.8 && time < 2.4) {
      tabMove = { from: boundary.tabs, progress, movingIds: ["green", ...getChildren(boundary.tabs, "green").map((tab) => tab.id)] };
      indexDrag = { from: boundary.tabs, progress };
    }
    const toBar = ease(time, 0, 0.7);
    cursor = { x: mix(mix(731, 725, toBar), 535, progress), y: mix(35, 190, toBar) - 12 * Math.sin(Math.PI * progress), opacity: 1 - ease(time, 2.8, 3.2) };
  } else if (segment.id === "SidePanel") {
    const opening = getSidePanelOpening(time);
    const panelTime = opening.sceneTime;
    const ending = getSidePanelEnding(panelTime);
    const tabs = ending.dropped ? moveTabBefore(moved.tabs, "tab-3", "yellow") : moved.tabs;
    const state = getSidePanelState(panelTime, tabs);
    current = { ...moved, tabs, ...state, sidePanel: true, bracket: opening.bracketOpacity > 0, dragging: false };
    if (ending.dropped && ending.tabMoveProgress < 1) {
      tabMove = { from: moved.tabs, progress: ending.tabMoveProgress, movingIds: ["tab-3"] };
    }
    bracketOpacity = opening.bracketOpacity;
    panelWidth = 440 * opening.panelProgress;
    contentVariant = state.activeTab === "tab-3" ? 1 : 0;
    const toBrowserTab = ease(panelTime, 0.8, 1.7);
    const toSideRow = ease(panelTime, 2, 3.1);
    const dragX = mix(190, 155, ending.dragProgress);
    const dragY = mix(420, 170, ending.dragProgress);
    if (ending.dragProgress > 0 && !ending.dropped) {
      listDrag = { tabId: "tab-3", x: dragX, y: dragY, targetIndexId: ending.dragProgress > 0.75 ? "red" : undefined };
    }
    cursor = {
      x: panelTime >= 3.55 ? dragX : mix(mix(opening.x, 166, toBrowserTab), 190, toSideRow),
      y: panelTime >= 3.55 ? dragY : mix(mix(opening.y, 35, toBrowserTab), 420, toSideRow),
      opacity: opening.opacity * (1 - ease(panelTime, 4.5, 5)),
    };
    cursorClick = opening.click || (panelTime >= 1.7 && panelTime < 2 ? 1 - ease(panelTime, 1.7, 2) :
      panelTime >= 3.1 && panelTime < 3.4 ? 1 - ease(panelTime, 3.1, 3.4) : 0);
  }

  if (segment.id === "EndCard") {
    return (
      <AbsoluteFill style={{ background: "#f7f7f5" }}>
        <EndLogo />
      </AbsoluteFill>
    );
  }

  const logoOpacity = segment.id === "SidePanel" ? getSidePanelEnding(getSidePanelOpening(time).sceneTime).logoOpacity : 0;
  return (
    <AbsoluteFill style={{ background: "#f7f7f5" }}>
      <div style={{
        position: "absolute",
        left: camera.left,
        top: camera.top,
        opacity: openingProgress * (1 - logoOpacity),
        transform: `translateY(${(1 - openingProgress) * 35}px) scale(${camera.scale})`,
        transformOrigin: "top left",
      }}>
        <BrowserWindow scene={current} animation={{ cursor, tabMove, bracketProgress, bracketOpacity, listProgress, panelWidth, boundarySlot, indexDrag, workPage, contentVariant, cursorClick, tabWidth, lastTabWidth, listDrag }} />
      </div>
      {segment.id === "CrowdedTabs" && <WorriedFace opacity={getWorkFaceOpacity(time)} />}
      {segment.id === "SidePanel" && <EndLogo opacity={logoOpacity} />}
    </AbsoluteFill>
  );
};
