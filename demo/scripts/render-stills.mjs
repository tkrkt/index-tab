import { mkdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { scenes } from "../src/storyboard-data.mjs";

mkdirSync("storyboard", { recursive: true });

for (const scene of scenes) {
  console.log(`Rendering ${scene.file}...`);
  const result = spawnSync(
    process.platform === "win32" ? "npm.cmd" : "npm",
    ["exec", "--", "remotion", "still", "src/index.ts", scene.id, `storyboard/${scene.file}`, "--frame=0", "--log=error"],
    { stdio: "inherit" },
  );
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
