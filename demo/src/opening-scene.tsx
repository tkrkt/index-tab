import { AbsoluteFill } from "remotion";
import { BrowserWindow, IndexIcon } from "./browser-window";
import type { StoryScene } from "./storyboard-data.mjs";

export const StoryboardScene = ({ scene }: { scene: StoryScene }) => (
  <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", background: "#f7f7f5" }}>
    {scene.endCard ? (
      <div style={{ display: "flex", alignItems: "center", gap: 30, fontFamily: "Arial, sans-serif", fontSize: 100, fontWeight: 700, letterSpacing: -3, color: "#343a40" }}>
        <IndexIcon color="#4285f4" size={124} />
        <span>Index Tab</span>
      </div>
    ) : (
      <div style={scene.zoom ? { position: "absolute", left: 90, top: 235, transform: "scale(1.45)", transformOrigin: "top left" } : undefined}>
        <BrowserWindow scene={scene} />
      </div>
    )}
  </AbsoluteFill>
);
