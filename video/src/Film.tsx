import React from "react";
import { AbsoluteFill, Audio, Freeze, Sequence, interpolate, staticFile, useCurrentFrame } from "remotion";
import { T, scene, wordAt } from "./timing";
import { C } from "./theme";
import { Captions } from "./ui/Captions";
import { Grain } from "./ui/Grain";
import { clamp } from "./ui/motion";
import { Open, Problem, Pain, Turn } from "./scenes/Story";
import { Split, Worlds, Lift, Refund } from "./scenes/Mechanism";
import { Try, Trade, Proof, Rounds } from "./scenes/Demo";
import { Why, Close } from "./scenes/End";
import { Stack } from "./scenes/Stack";
import { Pmamm } from "./scenes/Pmamm";
import { Agents } from "./scenes/Agents";

const SCENES: Record<string, React.FC> = {
  open: Open, problem: Problem, pain: Pain, turn: Turn, stack: Stack, split: Split, worlds: Worlds, lift: Lift, pmamm: Pmamm, refund: Refund,
  try: Try, trade: Trade, proof: Proof, rounds: Rounds, agents: Agents, why: Why, close: Close,
};
const OVERLAP = 10;

const SceneIn: React.FC<{ S: React.FC; first: boolean }> = ({ S, first }) => {
  const f = useCurrentFrame();
  if (first) return <S />;
  const p = interpolate(f, [0, OVERLAP], [0, 1], { ...clamp, easing: (t) => 1 - Math.pow(1 - t, 3) });
  const body = f < OVERLAP ? <Freeze frame={0}><S /></Freeze> : <Sequence from={OVERLAP} layout="none"><S /></Sequence>;
  return <AbsoluteFill style={{ opacity: p, transform: `scale(${1.04 - 0.04 * p})`, filter: p < 1 ? `blur(${(1 - p) * 12}px)` : undefined }}>{body}</AbsoluteFill>;
};

const LINES = T.scenes.flatMap((s) => s.lines.map((l) => [l.startFrame, l.words[l.words.length - 1].end] as const));
const DUCK: number[] = (() => {
  const v = new Array<number>(T.totalFrames + 1).fill(0);
  for (let f = 0; f <= T.totalFrames; f++) {
    let d = 0;
    for (const [a, b] of LINES) d = Math.max(d, interpolate(f, [a - 10, a, b, b + 14], [0, 1, 1, 0], clamp));
    v[f] = d;
  }
  return v;
})();
const musicVolume = (f: number) => {
  const end = T.totalFrames;
  return (0.6 - 0.4 * DUCK[Math.min(end, Math.max(0, f))]) * interpolate(f, [0, 12], [0, 1], clamp) * interpolate(f, [end - 40, end], [1, 0], clamp);
};

interface Fx { file: string; at: number; vol: number; dur?: number }
function effects(): Fx[] {
  const sc = (id: string) => scene(id).from;
  const w = (id: string, word: string, n = 0) => wordAt(id, word, n);
  const fx: Fx[] = [
    { file: "tick", at: 4, vol: 0.28 }, { file: "tick", at: 22, vol: 0.22 },
    { file: "pop", at: w("open", "conditional.") - 2, vol: 0.35 },
    { file: "whoosh", at: sc("problem") - 8, vol: 0.3 },
    { file: "scan", at: w("problem", "A") - 4, vol: 0.22 },
    { file: "pop", at: w("problem", "market", 1) - 4, vol: 0.35 },
    { file: "whoosh", at: sc("pain") - 8, vol: 0.25 },
    { file: "glitch", at: w("pain", "don't") + 2, vol: 0.3 },
    { file: "stamp", at: w("pain", "line.") - 1, vol: 0.6 },
    { file: "denied", at: w("pain", "line."), vol: 0.25 },
    { file: "riser", at: sc("turn") - 80, vol: 0.38 },
    { file: "impact", at: w("turn", "Sequitur.") - 6, vol: 0.55 },
    { file: "whoosh", at: sc("stack") - 8, vol: 0.3 },
    ...["Solana,", "PREDICT", "Sequitur"].map((x) => ({ file: "pop", at: w("stack", x) - 4, vol: 0.32 })),
    { file: "chime", at: w("stack", "condition.") - 2, vol: 0.3 },
    { file: "whoosh", at: sc("split") - 8, vol: 0.3 },
    { file: "coin", at: sc("split") + 14, vol: 0.35 },
    { file: "swoosh_up", at: w("split", "splits") - 2, vol: 0.3 },
    ...[0, 6].map((d) => ({ file: "pop", at: w("split", "world") - 4 + d, vol: 0.3 })),
    { file: "whoosh", at: sc("worlds") - 8, vol: 0.28 },
    ...[0, 6].map((d) => ({ file: "pop", at: w("worlds", "token") - 2 + d, vol: 0.28 })),
    { file: "click", at: w("worlds", "market") - 2, vol: 0.4 },
    { file: "scan", at: w("worlds", "Two"), vol: 0.22 },
    { file: "whoosh", at: sc("lift") - 8, vol: 0.28 },
    { file: "chime", at: w("lift", "seventy") - 2, vol: 0.35 },
    { file: "whoosh", at: sc("pmamm") - 8, vol: 0.28 },
    ...["order", "parimutuel"].map((x) => ({ file: "pop", at: w("pmamm", x) - 4, vol: 0.28 })),
    { file: "chime", at: w("pmamm", "pm-AMM", 1) - 2, vol: 0.32 },
    { file: "scan", at: w("pmamm", "exactly") - 4, vol: 0.2 },
    { file: "whoosh", at: sc("refund") - 8, vol: 0.28 },
    { file: "click", at: w("refund", "doesn't") + 2, vol: 0.4 },
    { file: "stamp", at: w("refund", "one.") - 1, vol: 0.5 },
    { file: "chime", at: w("refund", "full.") - 2, vol: 0.3 },
    { file: "swoosh_up", at: sc("try") - 8, vol: 0.3 },
    { file: "click", at: sc("try") + 34, vol: 0.5 },
    { file: "coin", at: sc("try") + 146, vol: 0.3 },
    { file: "typing", at: sc("trade") + 120, vol: 0.18, dur: 40 },
    { file: "whoosh", at: sc("proof") - 8, vol: 0.28 },
    ...["created", "kept", "settled", "market", "evidence"].map((x) => ({ file: "pop", at: w("proof", x) - 4, vol: 0.28 })),
    { file: "whoosh", at: sc("rounds") - 8, vol: 0.28 },
    ...[0, 6].map((d) => ({ file: "pop", at: w("rounds", "markets") - 4 + d, vol: 0.26 })),
    ...[0, 4, 8, 12].map((d) => ({ file: "stamp", at: w("rounds", "settled") + d, vol: 0.16 })),
    { file: "whoosh", at: sc("agents") - 8, vol: 0.28 },
    ...["Claude,", "Codex", "Antigravity"].map((x) => ({ file: "pop", at: w("agents", x) - 4, vol: 0.3 })),
    { file: "scan", at: w("agents", "connect") - 2, vol: 0.2 },
    { file: "click", at: w("agents", "prepare") - 2, vol: 0.35 },
    { file: "pop", at: w("agents", "Telegram") - 4, vol: 0.3 },
    { file: "chime", at: w("agents", "sign") + 2, vol: 0.32 },
    { file: "whoosh", at: sc("why") - 8, vol: 0.28 },
    ...[["No", 0], ["No", 1], ["One", 0]].map(([x, n]) => ({ file: "pop", at: w("why", x as string, n as number) - 2, vol: 0.3 })),
    { file: "stamp", at: w("why", "burn.") - 2, vol: 0.4 },
    { file: "whoosh", at: sc("close") - 8, vol: 0.3 },
    { file: "chime", at: w("close", "Sequitur.") - 2, vol: 0.4 },
    { file: "pop", at: w("close", "Try") - 4, vol: 0.3 },
  ];
  return fx.filter((x) => x.at >= 0 && x.at < T.totalFrames);
}

export const Film: React.FC = () => {
  const hideCaptions = (f: number) => {
    const s = T.scenes.find((x) => f >= x.from && f < x.from + x.durationInFrames);
    return !s || ["open", "turn", "close"].includes(s.id);
  };
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      {T.scenes.map((s, i) => {
        const S = SCENES[s.id];
        const from = i === 0 ? s.from : s.from - OVERLAP;
        const dur = s.durationInFrames + (i === 0 ? 0 : OVERLAP);
        return S ? <Sequence key={s.id} from={from} durationInFrames={dur} name={s.id}><SceneIn S={S} first={i === 0} /></Sequence> : null;
      })}
      <Grain opacity={0.045} />
      <Captions hidden={hideCaptions} bottom={36} />
      <Audio src={staticFile("audio/music.mp3")} volume={musicVolume} />
      {T.scenes.flatMap((s) => s.lines).map((l, i) => (
        <Sequence key={`vo${i}`} from={l.startFrame} durationInFrames={l.durationFrames} name={`vo ${l.text.slice(0, 18)}`}>
          <Audio src={staticFile(l.file)} volume={1} />
        </Sequence>
      ))}
      {effects().map((x, i) => (
        <Sequence key={`fx${i}`} from={x.at} durationInFrames={x.dur ?? 120} name={`fx ${x.file}`}>
          <Audio src={staticFile(`audio/sfx/${x.file}.mp3`)} volume={x.vol} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};
