import React from "react";
import { Composition } from "remotion";
import { Film } from "./Film";
import { Thumb } from "./Thumb";
import { T } from "./timing";

export const Root: React.FC = () => (
  <>
    <Composition id="Whiteboard" component={Film} durationInFrames={T.totalFrames} fps={T.fps} width={1920} height={1080} />
    <Composition id="Thumb" component={Thumb} durationInFrames={30} fps={T.fps} width={1920} height={1080} />
  </>
);
