// Thumbnail for the whiteboard film: the same board, marker and handwriting, drawn complete.
// Rendered as the last frame of a short composition so every stroke has finished.
import React from "react";
import { AbsoluteFill } from "remotion";
import { A, Board, BoardBg, FontGate, GREY, INK, Item, N, YES, arc, box, line, phi, ring } from "./board";

const T = (x: number, y: number, t: string | [string, string][], o: Partial<Extract<Item, { k: "text" }>> = {}): Item => ({ k: "text", x, y, t, at: 0, dur: 4, ...o });
const P = (d: string, o: Partial<Extract<Item, { k: "path" }>> = {}): Item => ({ k: "path", d, at: 0, dur: 4, ...o });

const items: Item[] = [
  // title, underlined in ember
  T(130, 205, "How Sequitur works", { size: 112, bold: true }),
  P("M140 240 C420 226 760 236 1020 228", { color: A, w: 9 }),
  T(140, 318, "accounts · maths · bots, straight from the code", { size: 46, color: GREY }),

  // split: 1 USDC into the two world tokens
  P(ring(300, 590, 108), { color: YES, w: 7 }),
  T(300, 610, "1 USDC", { mid: true, size: 52, bold: true }),
  P(arc([420, 590], [600, 590], -12), { head: true, w: 6 }),
  T(510, 540, "split", { mid: true, size: 44, bold: true }),
  P(arc([640, 550], [800, 440], -14), { head: true, color: A, w: 6 }),
  P(ring(920, 430, 105), { color: A, w: 7 }),
  T(920, 448, "cA_YES", { mid: true, size: 46, bold: true, color: A }),
  P(arc([640, 630], [800, 740], 14), { head: true, color: N, w: 6, dash: true }),
  P(ring(920, 750, 105), { color: N, w: 7, dash: true }),
  T(920, 768, "cA_NO", { mid: true, size: 46, bold: true, color: N }),
  T(1045, 438, "trade B here", { size: 36, color: A }),
  T(1045, 776, "your refund", { size: 36, color: N }),

  // the pricing curve, on the board's right
  P(box(1268, 390, 588, 190), { w: 6 }),
  T(1562, 445, "pm-AMM price", { mid: true, size: 38, color: GREY }),
  T(1294, 535, "P =", { size: 52, bold: true }),
  P(phi(1420, 517, 60), { w: 6 }),
  T(1462, 535, "((y - x) / L)", { size: 52, bold: true }),
  P(line(1262, 800, 1830, 800), { color: GREY, w: 4 }),
  P(line(1270, 808, 1270, 630), { color: GREY, w: 4 }),
  P("M1280 790 C1440 788 1500 760 1550 715 C1600 670 1660 645 1820 642", { color: A, w: 7 }),
  T(1550, 860, "priced on chain, settled by Pyth", { mid: true, size: 38, color: GREY }),

  // what it is built on, taped to the board
  T(140, 1000, "built on", { size: 42, color: GREY }),
  { k: "img", x: 320, y: 950, w: 70, h: 62, src: "logos/solana.svg", at: 0, dur: 4 },
  T(405, 1000, "Solana", { size: 42 }),
  { k: "img", x: 580, y: 945, w: 70, h: 70, src: "logos/predict.png", at: 0, dur: 4 },
  T(665, 1000, "PREDICT pm-AMM", { size: 42 }),
  { k: "img", x: 1070, y: 945, w: 70, h: 70, src: "logos/pyth.png", at: 0, dur: 4 },
  T(1155, 1000, "Pyth", { size: 42 }),
];

/** The tag in the corner, as a sticky note. */
const tag: Item = { k: "sticky", x: 1350, y: 92, w: 460, h: 150, lines: ["technical", "walkthrough · 5 min"], size: 44, rot: 3, at: 0, dur: 4 };

export const Thumb: React.FC = () => (
  <AbsoluteFill style={{ color: INK }}>
    <BoardBg />
    <FontGate>
      <Board items={[...items, tag]} penOff={0} />
    </FontGate>
  </AbsoluteFill>
);
