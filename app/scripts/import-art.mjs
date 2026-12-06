#!/usr/bin/env node
// Copies the generated illustrations from ~/Downloads (or a folder given as the
// first argument) into public/art and lists them in src/lib/art.ts.
//   npm run art:import            # from ~/Downloads
//   npm run art:import -- ~/Pictures/sequitur
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const NAMES = [
  "sequitur-og",
  "use-traders",
  "use-hedgers",
  "use-analysts",
  "use-creators",
  "autopilot-keeper",
  "autopilot-oracle",
  "closing-horizon",
  "empty-portfolio",
  "empty-markets",
  "launch-plate",
];
const EXT = [".png", ".jpg", ".jpeg", ".webp"];

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const from = path.resolve((process.argv[2] ?? "~/Downloads").replace(/^~/, os.homedir()));
const to = path.join(app, "public", "art");
fs.mkdirSync(to, { recursive: true });

for (const name of NAMES) {
  for (const ext of EXT) {
    const src = path.join(from, name + ext);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(to, name + ext));
      console.log(`copied ${name}${ext}`);
      break;
    }
  }
}

const present = fs
  .readdirSync(to)
  .filter((f) => NAMES.includes(f.replace(/\.(png|jpe?g|webp)$/i, "")))
  .sort();
const missing = NAMES.filter((n) => !present.some((f) => f.startsWith(n + ".")));

const lib = path.join(app, "src", "lib", "art.ts");
const src = fs.readFileSync(lib, "utf8");
const list = present.length ? `[\n${present.map((f) => `  "${f}",`).join("\n")}\n]` : "[]";
fs.writeFileSync(lib, src.replace(/export const ART_FILES: readonly string\[\] = \[[\s\S]*?\];/, `export const ART_FILES: readonly string[] = ${list};`));

console.log(`\n${present.length}/${NAMES.length} illustrations in public/art.`);
if (missing.length) console.log(`Missing: ${missing.join(", ")}`);
