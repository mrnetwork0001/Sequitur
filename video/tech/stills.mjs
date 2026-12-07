// Renders one still per chapter (its finished board) to tech/out/stills/, or the frames given.
//   node tech/stills.mjs            node tech/stills.mjs 1200 1300
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";
import { readFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
const DIR = new URL(".", import.meta.url).pathname;
const T = JSON.parse(readFileSync(join(DIR, "src/timing.json"), "utf8"));
const frames = process.argv.slice(2).map(Number);
const list = frames.length ? frames.map((f) => [String(f), f]) : T.scenes.map((s) => [s.id, s.from + s.durationInFrames - 3]);
const serveUrl = await bundle({ entryPoint: join(DIR, "src/index.ts"), publicDir: join(DIR, "public") });
const composition = await selectComposition({ serveUrl, id: "Whiteboard" });
mkdirSync(join(DIR, "out/stills"), { recursive: true });
for (const [name, frame] of list) {
  await renderStill({ serveUrl, composition, frame, output: join(DIR, `out/stills/${name}.png`), scale: 0.5 });
  console.log(name, frame);
}
