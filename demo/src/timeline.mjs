// @ts-check

export const FPS = 30;

export const timeline = [
  { id: "Opening", start: 0, end: 1, motionDuration: 1.5 },
  { id: "CrowdedTabs", start: 1, end: 7.5, motionDuration: 7 },
  { id: "Zoom", start: 7.5, end: 8.5, motionDuration: 1.5 },
  { id: "CreateIndex", start: 8.5, end: 10.5, motionDuration: 2.5 },
  { id: "CreateMore", start: 10.5, end: 13, motionDuration: 3 },
  { id: "ShowRange", start: 13, end: 15, motionDuration: 2.5 },
  { id: "SwitchIndex", start: 15, end: 17.5, motionDuration: 3 },
  { id: "MoveBoundary", start: 17.5, end: 22, motionDuration: 5 },
  { id: "MoveGroup", start: 22, end: 24, motionDuration: 3.5 },
  { id: "SidePanel", start: 24, end: 29, motionDuration: 5.5 },
  { id: "EndCard", start: 29, end: 30, motionDuration: 1.5 },
];

export const durationInFrames = timeline[timeline.length - 1].end * FPS;
