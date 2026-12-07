// Re-renders VO lines from their raw takes at a tempo (word timings follow).
//   FILM=tech node scripts/tempo.mjs 1.05 question_0 trade_0
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./root.mjs";
import { renderVo } from "./vofx.mjs";

const [tempo, ...ids] = process.argv.slice(2);
for (const id of ids) {
  const p = join(ROOT, ".cache/words", `${id}.json`);
  const w = JSON.parse(readFileSync(p, "utf8"));
  renderVo(id, Number(tempo));
  writeFileSync(p, JSON.stringify({ ...w, tempo: Number(tempo) }, null, 1));
  console.log(`${id}: x${tempo}`);
}
