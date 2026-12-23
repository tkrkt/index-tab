import type { CSSProperties, ReactNode } from "react";
import { getChildren } from "./storyboard-data.mjs";
import type { BrowserTab, StoryScene } from "./storyboard-data.mjs";

const WIDTH = 1480;
const HEIGHT = 810;
const TAB_LEFT = 96;
const INDEX_PAGE_WIDTH = 1020;
const INDEX_TAB_WIDTH = 190;

const iconStyle: CSSProperties = {
  display: "block",
  fill: "none",
  stroke: "#888e96",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
};

const Icon = ({ children }: { children: ReactNode }) => (
  <svg width="26" height="26" viewBox="0 0 24 24" style={iconStyle}>{children}</svg>
);

const Bar = ({ width, height = 12 }: { width: number | string; height?: number }) => (
  <div style={{ width, height, borderRadius: height / 2, background: "#e5e8eb", flexShrink: 0 }} />
);

export const IndexIcon = ({ color, size = 22 }: { color: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 100 100" style={{ display: "block", flexShrink: 0 }}>
    <rect x="2" y="2" width="96" height="96" rx="18" fill={color} />
    <line x1="23" y1="15" x2="23" y2="85" stroke="white" strokeWidth="11" strokeLinecap="round" />
    <path d="M 38 50 L 75 50 M 75 50 L 63 36 M 75 50 L 63 64" stroke="white" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" fill="none" />
  </svg>
);

const PageContent = ({ compact = false, variant = 0 }: { compact?: boolean; variant?: number }) => (
  <div style={{ padding: compact ? "66px 64px" : "84px 118px", background: "#fff", flex: 1, overflow: "hidden" }}>
    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
      <div style={{ width: 30, height: 30, borderRadius: 9, background: "#d4d9dd" }} />
      <Bar width={112} height={13} />
      <div style={{ flex: 1 }} />
      <Bar width={50} height={10} />
      <Bar width={50} height={10} />
      <div style={{ width: 34, height: 34, borderRadius: "50%", background: "#eef0f2" }} />
    </div>
    <div style={{ marginTop: 88, display: "flex", gap: 60 }}>
      <div style={{ flex: 1, paddingTop: 10 }}>
        <Bar width={variant === 1 ? "54%" : "74%"} height={26} />
        <div style={{ height: 18 }} />
        <Bar width={variant === 1 ? "68%" : "52%"} height={26} />
        <div style={{ height: 35 }} />
        <Bar width="85%" />
        <div style={{ height: 14 }} />
        <Bar width="72%" />
        <div style={{ height: 14 }} />
        <Bar width="61%" />
        <div style={{ width: 150, height: 42, marginTop: 38, borderRadius: 9, background: "#e7eaed" }} />
      </div>
      <div style={{ width: compact ? 240 : 440, height: 255, borderRadius: 18, background: "#f4f5f6", border: "1px solid #eceef0", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ width: variant === 1 ? 155 : 130, height: variant === 1 ? 95 : 130, borderRadius: variant === 1 ? 18 : "50%", background: "#eaedef" }} />
      </div>
    </div>
    <div style={{ display: "flex", gap: 24, marginTop: 72 }}>
      {[0, 1, 2].map((item) => (
        <div key={item} style={{ flex: 1, height: 96, border: "1px solid #eef0f2", borderRadius: 12, padding: 22, boxSizing: "border-box" }}>
          <Bar width="48%" height={11} />
          <div style={{ height: 14 }} />
          <Bar width="76%" height={9} />
        </div>
      ))}
    </div>
  </div>
);

type WorkPageState = { variant: number; action: "search" | "link" | "scroll" | "menu"; progress: number; highlighted: boolean; click: number; rapid?: boolean };

const WorkPage = ({ variant, action, progress, highlighted, rapid = false }: WorkPageState) => (
  <div style={{ padding: rapid ? "38px 105px" : "60px 105px", flex: 1, position: "relative", background: "#fff", fontFamily: "Arial, sans-serif", overflow: "hidden" }}>
    <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: rapid ? 24 : 52 }}>
      <div style={{ width: 30, height: 30, borderRadius: rapid && variant === 2 ? 15 : 9, background: rapid ? ["#cddce9", "#d9d4e4", "#d1dfd7"][variant - 1] : "#cfd6dd" }} />
      <Bar width={rapid ? [150, 90, 195][variant - 1] : 112} height={13} />
      <div style={{ flex: 1 }} />
      <Bar width={65} height={10} />
      <Bar width={65} height={10} />
    </div>
    {action === "menu" && highlighted && (
      <div style={{ position: "absolute", right: 100, top: 96, width: 170, padding: 18, background: "#fff", border: "1px solid #e3e7ea", borderRadius: 9, boxShadow: "0 6px 20px #0002", zIndex: 1 }}>
        <Bar width="70%" height={9} /><div style={{ height: 14 }} /><Bar width="85%" height={9} /><div style={{ height: 14 }} /><Bar width="60%" height={9} />
      </div>
    )}
    <div style={{ display: "flex", gap: 46 }}>
      {variant === 2 && <div style={{ width: 160, height: 370, borderRadius: 12, background: "#f4f6f7" }} />}
      <div style={{ flex: 1 }}>
        <Bar width={variant === 1 ? "43%" : "60%"} height={25} />
        <div style={{ height: 25 }} />
        {variant === 1 && <div style={{ height: 48, borderRadius: 12, border: `2px solid ${action === "search" && highlighted ? "#9dbef6" : "#dfe5eb"}`, marginBottom: 24, background: "#fafbfc", display: "flex", alignItems: "center", paddingLeft: 18 }}>
          {action === "search" && <Bar width={180 * progress} height={10} />}
        </div>}
        <div style={{ transform: action === "scroll" ? `translateY(${-45 * progress}px)` : undefined }}>
        {[0, 1, 2, 3].map((item) => (
          <div key={item} style={{ marginBottom: 14, padding: "18px 22px", height: variant === 3 ? 90 : 78, boxSizing: "border-box", border: "1px solid #e8ebee", borderRadius: 10, background: action === "link" && highlighted && item === 1 ? "#edf4ff" : "#fff" }}>
            <div style={{ width: item === 1 ? "45%" : "35%", height: 11, borderRadius: 6, background: action === "link" && highlighted && item === 1 ? "#9dbef6" : "#d6dfe8" }} />
            <div style={{ height: 12 }} />
            <Bar width={item === 1 ? "70%" : "55%"} height={9} />
          </div>
        ))}
        </div>
      </div>
      {action === "scroll" && <div style={{ position: "absolute", right: 26, top: 175 + progress * 70, width: 5, height: 100, borderRadius: 3, background: "#c5cbd0" }} />}
      {variant === 3 && <div style={{ width: 270, height: 250, borderRadius: 14, background: "#f2f4f6" }} />}
    </div>
  </div>
);

type BrowserAnimation = {
  cursor?: { x: number; y: number; opacity?: number };
  tabMove?: { from: BrowserTab[]; progress: number; movingIds: string[] };
  bracketOpacity?: number;
  listProgress?: number;
  panelWidth?: number;
  connectionProgress?: number;
  bracketProgress?: number;
  boundarySlot?: number;
  indexDrag?: { from: BrowserTab[]; progress: number };
  workPage?: WorkPageState;
  contentVariant?: number;
  cursorClick?: number;
  tabWidth?: number;
  lastTabWidth?: number;
  listDrag?: { tabId: string; x: number; y: number; targetIndexId?: string };
};

const IndexPage = ({ scene, compact = false, animation }: { scene: StoryScene; compact?: boolean; animation?: BrowserAnimation }) => {
  const indexes = scene.tabs.filter((tab) => tab.kind === "index");
  const selected = indexes.find((tab) => tab.id === scene.indexTab);
  if (!selected || selected.kind !== "index") throw new Error("Selected Index Tab is missing");
  const children = getChildren(scene.tabs, selected.id);
  return (
    <div style={{ flex: 1, minWidth: 0, padding: compact ? "8px 8px 0" : 24, background: `linear-gradient(${selected.color}33, ${selected.color}33), #fff`, overflow: "hidden", boxSizing: "border-box", fontFamily: "Arial, sans-serif" }}>
      <div style={{ maxWidth: INDEX_PAGE_WIDTH, maxHeight: "100%", height: compact ? "100%" : undefined, margin: "0 auto", background: "#fff", borderRadius: "10px", overflow: "hidden", boxShadow: "0 3px 12px rgba(0, 0, 0, 0.1)" }}>
      <div style={{ display: "flex", alignItems: "flex-end", height: compact ? 54 : 62, background: "#f1f3f4", boxShadow: "inset 0 -1px #e3e6e9", paddingLeft: compact ? 4 : 20 }}>
        {indexes.map((tab) => {
          if (tab.kind !== "index") return null;
          const active = tab.id === selected.id;
          const dropTarget = compact && animation?.listDrag?.targetIndexId === tab.id;
          const drag = animation?.indexDrag;
          const previousIndexes = drag?.from.filter((item) => item.kind === "index");
          const oldIndex = previousIndexes?.findIndex((item) => item.id === tab.id) ?? -1;
          const newIndex = indexes.findIndex((item) => item.id === tab.id);
          const dragX = !compact && drag && oldIndex >= 0 ? (oldIndex - newIndex) * INDEX_TAB_WIDTH * (1 - drag.progress) : 0;
          const dragY = !compact && drag && active ? -12 * Math.sin(Math.PI * drag.progress) : 0;
          return (
            <div key={tab.id} style={{
              display: "flex", alignItems: "center", gap: compact ? 6 : 12,
              minWidth: 0, padding: compact ? "0 9px" : "0 16px",
              width: !compact && animation ? INDEX_TAB_WIDTH : undefined, boxSizing: "border-box", flexShrink: 0,
              height: compact ? 48 : 54, borderRadius: "12px 12px 0 0",
              background: dropTarget ? `${tab.color}55` : active ? "#fff" : "transparent",
              borderTop: active ? "1px solid #e0e3e6" : "1px solid transparent",
              borderLeft: active ? "1px solid #e0e3e6" : "1px solid transparent",
              borderRight: active ? "1px solid #e0e3e6" : "1px solid transparent", marginBottom: active ? -1 : 0,
              transform: drag ? `translate(${dragX}px, ${dragY}px)` : scene.dragging && active ? "translateY(-9px)" : undefined,
              boxShadow: (scene.dragging || drag) && active ? "0 5px 16px #00000018" : undefined,
              position: "relative", zIndex: active ? 2 : undefined,
            }}>
              <IndexIcon color={tab.color} size={compact ? 17 : 22} />
              {!compact && <span style={{ fontSize: 18, color: "#555e66", whiteSpace: "nowrap", flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>{tab.title}</span>}
              <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0, boxSizing: "content-box", background: tab.color, color: "#fff", borderRadius: 12, fontSize: compact ? 13 : 15, padding: "2px 6px", minWidth: 20 }}>{getChildren(scene.tabs, tab.id).length}</span>
            </div>
          );
        })}
        <span style={{ alignSelf: "center", paddingLeft: 16, color: "#9ba1a7", fontSize: 23 }}>+</span>
      </div>
      <div style={{ padding: compact ? "22px 18px" : "26px 30px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, paddingBottom: 16, borderBottom: "1px solid #eceef0" }}>
          <span style={{ fontSize: compact ? 23 : 30, fontWeight: 600, color: "#343a40", flex: 1 }}>{selected.title}</span>
          {!compact && <div style={{ width: 235, height: 38, border: "1px solid #e4e6e8", borderRadius: 20, background: "#f3f3f3", display: "flex", alignItems: "center", gap: 10, padding: "0 14px", boxSizing: "border-box", color: "#757575", fontSize: 15 }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#777" strokeWidth="2"><circle cx="10" cy="10" r="6" /><path d="m15 15 5 5" /></svg>
            <span>Search tabs</span>
          </div>}
          <div style={{ width: 34, height: 34, border: "2px solid #e0e0e0", borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <div style={{ width: 21, height: 21, borderRadius: 4, background: selected.color }} />
          </div>
          <span style={{ width: 34, height: 34, border: "1px solid #e0e0e0", borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", color: "#899198", fontSize: 22, flexShrink: 0 }}>⌄</span>
        </div>
        <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: 8, paddingTop: 18, paddingLeft: animation && scene.bracket && !compact ? 24 : 0, maxHeight: compact ? 402 : 444, overflow: "hidden", boxSizing: "border-box" }}>
          {animation && scene.bracket && !compact && children.length > 0 && (() => {
            const nextIndex = scene.tabs.findIndex((tab, index) => index > scene.tabs.findIndex((item) => item.id === selected.id) && tab.kind === "index");
            const selectedPosition = animation.boundarySlot ?? scene.tabs.findIndex((item) => item.id === selected.id);
            const rangeSize = animation.boundarySlot === undefined ? children.length : (nextIndex < 0 ? scene.tabs.length : nextIndex) - selectedPosition - 1;
            const height = Math.max(12, Math.min(7, rangeSize) * 62 - 8);
            const progress = animation.bracketProgress ?? 1;
            return (
              <svg width="20" height={height} style={{ position: "absolute", top: 18, left: 0, overflow: "visible", opacity: animation.bracketOpacity ?? 1 }}>
                <path d={`M 17 2 H 5 V ${height - 2} H 17`} pathLength={1} strokeDasharray="1" strokeDashoffset={1 - progress} fill="none" stroke={selected.color} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            );
          })()}
          {children.map((tab) => {
            const dragging = compact && animation?.listDrag?.tabId === tab.id;
            return (
              <div key={tab.id} style={{ height: compact ? 48 : 54, flexShrink: 0, display: "flex", alignItems: "center", gap: 18, padding: "0 20px", border: `1px solid ${compact && animation && tab.id === scene.activeTab ? selected.color : "#e6e9eb"}`, background: compact && animation && tab.id === scene.activeTab ? `linear-gradient(${selected.color}18, ${selected.color}18), #fff` : undefined, borderRadius: 9, boxSizing: "border-box", opacity: dragging ? 0.4 : animation?.listProgress ?? 1, transform: `translateY(${(1 - (animation?.listProgress ?? 1)) * 12}px)` }}>
                <div style={{ width: 18, height: 18, borderRadius: 5, background: "#c9ced3", flexShrink: 0 }} />
                <Bar width={tab.kind === "tab" ? `${tab.line}%` : 0} height={10} />
              </div>
            );
          })}
          {children.length > 7 && <div style={{ position: "absolute", right: 3, top: 24, width: 4, height: 75, borderRadius: 2, background: "#c5cbd0" }} />}
        </div>
      </div>
      </div>
    </div>
  );
};

const Cursor = ({ x, y }: { x: number; y: number }) => (
  <svg width="34" height="43" viewBox="0 0 34 43" style={{ position: "absolute", left: x, top: y, filter: "drop-shadow(0 2px 2px #0004)", zIndex: 5 }}>
    <path d="M3 2 L3 31 L10 24 L16 39 L21 37 L15 22 L25 22 Z" fill="#343a40" stroke="white" strokeWidth="2" strokeLinejoin="round" />
  </svg>
);

const BrowserTabItem = ({ tab, active, width, lifted = false }: { tab: BrowserTab; active: boolean; width: number; lifted?: boolean }) => (
  <div style={{ width, height: 46, boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: width < 65 ? "center" : undefined, gap: 8, padding: `0 ${Math.min(6, width / 2)}px`, borderRadius: "12px 12px 0 0", background: active || lifted ? "#fff" : "transparent", borderRight: active ? undefined : "1px solid #dfe3e6", overflow: "hidden", flexShrink: 0 }}>
    {tab.kind === "index"
      ? <IndexIcon color={tab.color} size={17} />
      : <div style={{ width: 16, height: 16, borderRadius: 5, background: "#c4cbd0", flexShrink: 0 }} />}
    {width >= 65 && <Bar width={`${tab.kind === "tab" ? tab.line : 48}%`} height={9} />}
  </div>
);

export const BrowserWindow = ({ scene, animation }: { scene: StoryScene; animation?: BrowserAnimation }) => {
  const tabWidth = animation?.tabWidth ?? Math.min(245, Math.floor((WIDTH - TAB_LEFT - 50) / scene.tabs.length));
  const indexPosition = scene.tabs.findIndex((tab) => tab.id === scene.indexTab);
  const selected = scene.tabs[indexPosition];
  const childCount = scene.indexTab ? getChildren(scene.tabs, scene.indexTab).length : 0;
  const selectedIndexPosition = scene.tabs.filter((tab) => tab.kind === "index").findIndex((tab) => tab.id === scene.indexTab);
  const previousPosition = animation?.tabMove?.from.findIndex((tab) => tab.id === scene.indexTab) ?? -1;
  const groupOffset = previousPosition >= 0 && animation?.tabMove
    ? (previousPosition - indexPosition) * (1 - animation.tabMove.progress) : 0;
  const bracketPosition = animation?.boundarySlot ?? (indexPosition + groupOffset);
  const nextIndex = scene.tabs.findIndex((tab, index) => index > indexPosition && tab.kind === "index");
  const bracketCount = animation?.boundarySlot === undefined ? childCount :
    (nextIndex < 0 ? scene.tabs.length : nextIndex) - bracketPosition - 1;
  const bracketWidth = Math.max(4, bracketCount * tabWidth);
  return (
    <div style={{ width: WIDTH, height: HEIGHT, position: "relative" }}>
      {scene.bracket && selected?.kind === "index" && childCount > 0 && (
        <svg width={bracketWidth} height="34" style={{ position: "absolute", left: TAB_LEFT + (bracketPosition + 1) * tabWidth, top: -30, overflow: "visible", opacity: animation?.bracketOpacity ?? 1 }}>
          <path d={`M 2 28 V 12 Q 2 5 9 5 H ${bracketWidth - 9} Q ${bracketWidth - 2} 5 ${bracketWidth - 2} 12 V 28`} pathLength={1} strokeDasharray="1" strokeDashoffset={1 - (animation?.bracketProgress ?? 1)} fill="none" stroke={selected.color} strokeWidth="4" strokeLinecap="round" />
        </svg>
      )}
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", border: "1px solid #dfe2e5", borderRadius: 20, overflow: animation?.tabMove ? "visible" : "hidden", background: "#fff", boxShadow: "0 30px 80px rgba(43, 52, 62, 0.12), 0 4px 16px rgba(43, 52, 62, 0.06)" }}>
        <div style={{ height: 62, flexShrink: 0, display: "flex", alignItems: "end", padding: "0 20px", borderRadius: animation?.tabMove ? "20px 20px 0 0" : undefined, background: "#eceef0" }}>
          <div style={{ display: "flex", gap: 8, alignSelf: "center", width: 76, flexShrink: 0 }}>
            {[0, 1, 2].map((item) => <div key={item} style={{ width: 10, height: 10, borderRadius: "50%", background: "#c5cacf" }} />)}
          </div>
          {scene.tabs.map((tab, index) => {
            const move = animation?.tabMove;
            const oldIndex = move?.from.findIndex((previous) => previous.id === tab.id) ?? -1;
            const offset = tab.id === "green" && animation?.boundarySlot !== undefined
              ? (animation.boundarySlot - index) * tabWidth
              : move && oldIndex >= 0 ? (oldIndex - index) * tabWidth * (1 - move.progress) : 0;
            const lift = move && move.movingIds.includes(tab.id) ? Math.sin(Math.PI * move.progress) * -35 : 0;
            const isLast = index === scene.tabs.length - 1;
            const width = isLast ? animation?.lastTabWidth ?? tabWidth : tabWidth;
            return (
              <div key={tab.id} style={{ width, flexShrink: 0, overflow: isLast && animation?.lastTabWidth !== undefined ? "hidden" : undefined, transform: `translate(${offset}px, ${lift}px)`, zIndex: lift ? 2 : undefined }}>
                <BrowserTabItem tab={tab} active={tab.id === scene.activeTab} width={width} lifted={lift < -1} />
              </div>
            );
          })}
          <div style={{ alignSelf: "center", marginLeft: 13, color: "#9299a0", fontSize: 26 }}>+</div>
        </div>
        <div style={{ height: 74, flexShrink: 0, display: "flex", alignItems: "center", gap: 25, padding: "0 26px", borderBottom: "1px solid #edf0f2", background: "#fff" }}>
          <Icon><path d="M15 5l-7 7 7 7" /></Icon>
          <Icon><path d="M9 5l7 7-7 7" /></Icon>
          <Icon><path d="M20 12a8 8 0 1 1-2.34-5.66L20 8M20 4v4h-4" /></Icon>
          <div style={{ height: 42, flex: 1, display: "flex", alignItems: "center", gap: 14, padding: "0 18px", borderRadius: 12, background: "#f3f5f6" }}>
            <div style={{ width: 13, height: 13, borderRadius: "50%", border: "2px solid #aeb5ba" }} />
            <Bar width={200} height={9} />
          </div>
          <IndexIcon color="#4285f4" size={28} />
          <Icon><circle cx="12" cy="5" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="12" cy="19" r="1" /></Icon>
        </div>
        <div style={{ display: "flex", flex: 1, minHeight: 0, borderRadius: animation?.tabMove ? "0 0 20px 20px" : undefined, overflow: animation?.tabMove ? "hidden" : undefined }}>
          {scene.sidePanel && <div style={{ width: animation?.panelWidth ?? 440, flexShrink: 0, display: "flex", overflow: "hidden", borderRight: "1px solid #dfe3e6" }}><div style={{ width: 440, flexShrink: 0, display: "flex" }}><IndexPage scene={scene} compact animation={animation} /></div></div>}
          {scene.indexTab && (!scene.sidePanel || scene.activeTab === scene.indexTab) ? <IndexPage scene={scene} animation={animation} /> :
            animation?.workPage ? <WorkPage {...animation.workPage} /> :
              <PageContent compact={scene.sidePanel} variant={animation?.contentVariant} />}
        </div>
      </div>
      {scene.menu && (
        <div style={{ position: "absolute", top: 53, left: TAB_LEFT + 25, width: 270, padding: 8, borderRadius: 10, background: "#fff", boxShadow: "0 8px 26px #0002", fontFamily: "Arial, sans-serif", fontSize: 16, color: "#525a62" }}>
          <div style={{ padding: "10px 12px" }}>New tab</div>
          <div style={{ padding: "10px 12px", background: "#eef3fc", borderRadius: 6, color: "#2b5dad", fontWeight: 600 }}>Add Index Tab</div>
          <div style={{ padding: "10px 12px" }}>Close tab</div>
        </div>
      )}
      {animation?.connectionProgress !== undefined && selected?.kind === "index" && (
        getChildren(scene.tabs, selected.id).slice(0, 6).map((tab, index) => {
          const progress = animation.connectionProgress ?? 0;
          const startX = TAB_LEFT + (indexPosition + index + 1.5) * tabWidth;
          const endX = (WIDTH - INDEX_PAGE_WIDTH) / 2 + 105;
          return (
            <div key={tab.id} style={{ position: "absolute", left: startX + (endX - startX) * progress, top: 26 + (350 + index * 62 - 26) * progress, width: 10, height: 10, borderRadius: "50%", background: selected.color, opacity: Math.sin(Math.PI * progress), zIndex: 4 }} />
          );
        })
      )}
      {animation?.listDrag && (
        <div style={{ position: "absolute", left: animation.listDrag.x + 14, top: animation.listDrag.y + 14, width: 200, height: 48, display: "flex", alignItems: "center", gap: 14, padding: "0 16px", boxSizing: "border-box", border: "1px solid #9dbef6", borderRadius: 9, background: "#f4f8ff", boxShadow: "0 5px 16px #0003", zIndex: 4 }}>
          <div style={{ width: 18, height: 18, borderRadius: 5, background: "#c9ced3", flexShrink: 0 }} />
          <Bar width={112} height={10} />
        </div>
      )}
      {animation?.cursor ? (
        <div style={{ opacity: animation.cursor.opacity ?? 1 }}>
          {(animation.cursorClick ?? animation.workPage?.click ?? 0) > 0 && (
            <div style={{ position: "absolute", left: animation.cursor.x - 12, top: animation.cursor.y - 12, width: 28, height: 28, borderRadius: "50%", border: "3px solid #4285f4", opacity: animation.cursorClick ?? animation.workPage?.click, zIndex: 4 }} />
          )}
          <Cursor x={animation.cursor.x} y={animation.cursor.y} />
        </div>
      ) : !animation && (
        <>
          {scene.cursor === "menu" && <Cursor x={TAB_LEFT + 155} y={115} />}
          {scene.cursor === "tab" && <Cursor x={TAB_LEFT + (scene.indexTab ? indexPosition : 0) * tabWidth + 26} y={35} />}
          {scene.cursor === "index" && <Cursor x={(WIDTH - INDEX_PAGE_WIDTH) / 2 + 20 + selectedIndexPosition * 190 + 95} y={192} />}
        </>
      )}
    </div>
  );
};
