// Illustrations in public/art. Only files listed here are rendered, so a slot
// stays empty (no broken image, no 404) until its file is added.
// Updated by `npm run art:import` (scripts/import-art.mjs), which copies them from ~/Downloads.
export const ART_FILES: readonly string[] = [
  "autopilot-keeper.jpg",
  "autopilot-oracle.jpg",
  "closing-horizon.jpg",
  "empty-markets.jpg",
  "empty-portfolio.jpg",
  "launch-plate.jpg",
  "sequitur-og.jpg",
  "use-analysts.jpg",
  "use-creators.jpg",
  "use-hedgers.jpg",
  "use-traders.jpg",
];

export type ArtName =
  | "sequitur-og"
  | "use-traders"
  | "use-hedgers"
  | "use-analysts"
  | "use-creators"
  | "autopilot-keeper"
  | "autopilot-oracle"
  | "closing-horizon"
  | "empty-portfolio"
  | "empty-markets"
  | "launch-plate";

export function artSrc(name: ArtName): string | null {
  const file = ART_FILES.find((f) => f.replace(/\.(png|jpe?g|webp)$/i, "") === name);
  return file ? `/art/${file}` : null;
}
