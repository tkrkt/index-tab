import { Composition } from "remotion";
import { StoryboardScene } from "./opening-scene";
import { scenes } from "./storyboard-data.mjs";
import { RoughVideo } from "./rough-video";
import { durationInFrames, FPS, timeline } from "./timeline.mjs";

export const Root = () => (
  <>
    <Composition
      id="RoughVideo"
      component={RoughVideo}
      defaultProps={{ startFrame: 0 }}
      durationInFrames={durationInFrames}
      fps={FPS}
      width={1920}
      height={1080}
    />
    {timeline.map((segment) => (
      <Composition
        key={segment.id}
        id={`Rough-${segment.id}`}
        component={RoughVideo}
        defaultProps={{ startFrame: segment.start * FPS }}
        durationInFrames={(segment.end - segment.start) * FPS}
        fps={FPS}
        width={1920}
        height={1080}
      />
    ))}
    {scenes.map((scene) => (
      <Composition
        key={scene.id}
        id={scene.id}
        component={StoryboardScene}
        defaultProps={{ scene }}
        durationInFrames={30}
        fps={30}
        width={1920}
        height={1080}
      />
    ))}
  </>
);
