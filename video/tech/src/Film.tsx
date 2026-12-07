import React from "react";
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile } from "remotion";
import { T } from "./timing";
import { BoardBg, Eraser, FontGate, PenOff } from "./board";
import { CHAPTERS } from "./chapters";

/** Frames the eraser takes to wipe a chapter, overlapping the start of the next. */
export const ERASE = 18;

export const Film: React.FC = () => {
  const last = T.scenes.length - 1;
  return (
    <AbsoluteFill>
      <BoardBg />
      <FontGate>
        {/* later chapters first, so each chapter sits above the next while it is wiped */}
        {[...T.scenes].reverse().map((s) => {
          const Ch = CHAPTERS[s.id];
          const i = T.scenes.indexOf(s);
          const len = s.durationInFrames + (i < last ? ERASE : 0);
          return (
            <Sequence key={s.id} from={s.from} durationInFrames={len} name={s.id}>
              {i < last ? (
                <PenOff.Provider value={s.durationInFrames}><Eraser from={s.durationInFrames} len={ERASE}><Ch /></Eraser></PenOff.Provider>
              ) : <Ch />}
              {i < last ? (
                <Sequence from={s.durationInFrames - 2} durationInFrames={40} layout="none">
                  <Audio src={staticFile("audio/sfx/erase.mp3")} volume={0.45} />
                </Sequence>
              ) : null}
            </Sequence>
          );
        })}
      </FontGate>
      {T.scenes.flatMap((s) => s.lines.map((l, i) => (
        <Sequence key={`${s.id}${i}`} from={l.startFrame} durationInFrames={l.durationFrames} layout="none">
          <Audio src={staticFile(l.file)} />
        </Sequence>
      )))}
      <Audio
        src={staticFile("audio/music.mp3")}
        volume={(f) => interpolate(f, [0, 20, T.totalFrames - 60, T.totalFrames], [0, 0.085, 0.085, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}
      />
    </AbsoluteFill>
  );
};
