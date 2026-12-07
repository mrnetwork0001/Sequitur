// Where a film's files live. The demo film is the video/ folder itself; FILM=tech points every
// script at video/tech/ (its own script.json, .cache, public and src) while sharing node_modules.
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const BASE = join(dirname(fileURLToPath(import.meta.url)), "..");
export const ROOT = process.env.FILM ? join(BASE, process.env.FILM) : BASE;
