// The fifteen chapters. Every item starts on the word the narrator is saying (cue("word", n)),
// and every number on the board comes from the code: programs/sequitur, app/src/lib, app/scripts/bots.mts.
import React from "react";
import { interpolate } from "remotion";
import { scene, wordAt } from "./timing";
import { A, Board, GREY, INK, Item, N, NO, W, YES, arc, box, cloud, cross, line, phi, ring, sqrt, tick } from "./board";

const AMBER = "#cf8e0f";
const cues = (id: string) => {
  const s = scene(id);
  return { at: (w: string, n = 0, off = 0) => wordAt(id, w, n) - s.from + off, dur: s.durationInFrames };
};
type TextOpts = Partial<Extract<Item, { k: "text" }>>;
type PathOpts = Partial<Extract<Item, { k: "path" }>>;
const T = (x: number, y: number, t: string | [string, string][], at: number, o: TextOpts = {}): Item => ({ k: "text", x, y, t, at, ...o });
const P = (d: string, at: number, o: PathOpts = {}): Item => ({ k: "path", d, at, ...o });
const bell = (x: number, y: number, w = 70, h = 70) => `M${x - w} ${y} C${x - w * 0.45} ${y} ${x - w * 0.35} ${y - h} ${x} ${y - h} C${x + w * 0.35} ${y - h} ${x + w * 0.45} ${y} ${x + w} ${y}`;
const lock = (x: number, y: number, at: number): Item[] => [
  P(box(x - 90, y, 180, 140), at),
  P(`M${x - 60} ${y} C${x - 60} ${y - 95} ${x + 60} ${y - 95} ${x + 60} ${y}`, at + 10, { w: 7 }),
  P(ring(x, y + 60, 13), at + 18, { w: 5 }),
  P(line(x, y + 74, x, y + 100), at + 21, { w: 6 }),
];
const memo = (x: number, y: number, w: number, lines: string[], at: number): Item => ({ k: "sticky", x, y, w, h: 60 + lines.length * 46, lines, size: 36, tint: "#ffffff", rot: -1.5, at });

// ------------------------------------------------------------------ 0 hello

export const Hello: React.FC = () => {
  const { at } = cues("hello");
  const items: Item[] = [
    { k: "fx", at: 2, render: () => null, sfx: "cap" },
    T(960, 400, "Sequitur", at("sequitur", 0, -6), { size: 180, bold: true, mid: true, dur: 22 }),
    P(line(760, 500, 960, 500), at("works", 0, 2), { w: 7 }),
    P("M960 500 C1040 500 1070 452 1180 452", at("works", 0, 9), { w: 7, color: A }),
    P("M960 500 C1040 500 1070 548 1180 548", at("works", 0, 15), { w: 7, color: N, dash: true }),
    P(box(400, 700, 130, 85), at("accounts", 0, -4)),
    P(box(428, 726, 130, 85), at("accounts", 0, 4)),
    T(480, 880, "accounts", at("accounts", 0, 12), { mid: true, size: 52 }),
    P(line(850, 800, 1070, 800), at("maths", 0, -6), { color: GREY, w: 4 }),
    P(bell(960, 798, 95, 95), at("maths", 0, 0), { color: A }),
    T(960, 880, "maths", at("maths", 0, 9), { mid: true, size: 52 }),
    P(box(1385, 705, 120, 90), at("bots", 0, -6)),
    P(ring(1420, 745, 9), at("bots", 0, 4), { w: 5 }),
    P(ring(1470, 745, 9), at("bots", 0, 7), { w: 5 }),
    P(line(1445, 705, 1445, 675), at("bots", 0, 10), { w: 5 }),
    T(1445, 880, "bots", at("bots", 0, 14), { mid: true, size: 52 }),
    T(960, 990, "all from the code", at("code", 0, -10), { mid: true, size: 46, color: GREY }),
  ];
  return <Board items={items} />;
};

// ------------------------------------------------------------------ 1 the question

export const Question: React.FC = () => {
  const { at } = cues("question");
  const fx = 160, fy = 880, fs = 66;
  const p1: [string, string][] = [["P(B) = P(A)·", INK], ["P(B|A)", A]];
  const p2: [string, string][] = [[" + (1 - P(A))·", INK], ["P(B|¬A)", N]];
  const w1 = W("P(B) = P(A)·P(B|A)", fs);
  const aX = fx + W("P(B) = P(A)·", fs), aW = W("P(B|A)", fs);
  const nX = fx + w1 + W(" + (1 - P(A))·", fs), nW = W("P(B|¬A)", fs);
  const items: Item[] = [
    T(160, 290, [["If ", INK], ["A", A], [" happens, does ", INK], ["B", INK], [" happen?", INK]], at("if"), { size: 80 }),
    P(box(820, 470, 440, 170), at("normal", 0, -2), { dur: 13 }),
    T(1040, 548, "market on B", at("market", 0, 4), { mid: true, size: 52, bold: true }),
    T(1040, 608, "= one number", at("one", 0, -2), { mid: true, size: 40, color: GREY }),
    P(cloud(330, 450, 175, 80), at("blend", 0, -4), { color: A }),
    T(330, 465, "A happens", at("two", 0, 4), { mid: true, size: 44, color: A }),
    P(cloud(330, 680, 175, 80), at("worlds", 0, 8), { color: N, dash: true }),
    T(330, 695, "A doesn't", at("worlds", 0, 34), { mid: true, size: 44, color: N }),
    P(arc([520, 470], [810, 530], -25), at("worlds", 0, 46), { head: true }),
    P(arc([520, 670], [810, 590], 25), at("worlds", 0, 56), { head: true }),
    T(fx, fy, p1, at("worlds", 0, 70), { size: fs, dur: 70 }),
    T(fx + w1, fy, p2, at("plus"), { size: fs, dur: 110 }),
    P(ring(aX + aW / 2, fy - 22, aW / 2 + 12, 48), at("sequitur", 0, 6), { color: A, w: 5 }),
    T(aX + aW / 2, fy + 100, "trade it", at("trades", 0, 0), { mid: true, size: 42, color: A }),
    P(ring(nX + nW / 2, fy - 22, nW / 2 + 12, 48), at("world", 0, 2), { color: N, w: 5 }),
    T(nX + nW / 2, fy + 100, "trade it", at("own", 0, -10), { mid: true, size: 42, color: N }),
  ];
  return <Board n={1} title="the question" items={items} />;
};

// ------------------------------------------------------------------ 2 the system

export const MapCh: React.FC = () => {
  const { at } = cues("map");
  const items: Item[] = [
    P(box(110, 200, 1130, 810), at("solana", 0, -4), { w: 5, color: GREY, dur: 20 }),
    T(150, 268, "Solana", at("solana", 0, 10), { size: 54, bold: true }),
    { k: "img", x: 330, y: 228, w: 56, h: 44, src: "logos/solana.svg", at: at("solana", 0, 22) },
    P(box(170, 720, 560, 220), at("predict", 0, -2), { dur: 13 }),
    T(450, 805, "PREDICT pm-AMM", at("pmamm", 0, 2), { mid: true, size: 50, bold: true }),
    T(450, 875, "runs every market", at("runs"), { mid: true, size: 40, color: GREY }),
    { k: "img", x: 640, y: 690, w: 64, h: 64, src: "logos/predict.png", at: at("market", 0, 10) },
    P(box(170, 330, 560, 220), at("sequitur", 0, -6), { dur: 13 }),
    T(450, 418, "Sequitur program", at("program", 0, 0), { mid: true, size: 50, bold: true, color: A }),
    P(arc([450, 560], [450, 710], 0), at("top", 0, 0), { head: true }),
    T(470, 650, "reads Market A", at("top", 0, 12), { size: 32, color: GREY }),
    T(450, 488, "escrow: split, merge, redeem", at("escrow", 0, -6), { mid: true, size: 36, color: GREY }),
    P(box(820, 330, 370, 220), at("pyth", 0, -6), { dur: 12 }),
    T(1005, 425, "Pyth", at("supplies"), { mid: true, size: 52, bold: true }),
    T(1005, 490, "price feeds", at("prices", 0, 2), { mid: true, size: 40, color: GREY }),
    { k: "img", x: 1130, y: 300, w: 56, h: 56, src: "logos/pyth.png", at: at("prices", 0, 14) },
    P(box(820, 720, 370, 220), at("memos", 0, -6), { dur: 12 }),
    T(1005, 810, "Memo", at("keep"), { mid: true, size: 52, bold: true }),
    T(1005, 878, "public log", at("public", 0, 2), { mid: true, size: 40, color: GREY }),
    P(box(1310, 200, 500, 810), at("off", 0, -4), { w: 5, color: GREY, dur: 18 }),
    T(1350, 268, "off chain", at("chain", 0, 6), { size: 54, bold: true }),
    P(box(1360, 310, 400, 150), at("next", 0, -2), { dur: 11 }),
    T(1560, 400, "Next.js app", at("app", 0, -6), { mid: true, size: 48, bold: true }),
    P(arc([1355, 385], [1250, 385], 0), at("reads"), { head: true, dur: 9 }),
    T(1560, 510, "reads it all from chain", at("all", 0, 2), { mid: true, size: 32, color: GREY }),
    P(box(1360, 570, 400, 400), at("three", 0, -2), { color: GREY, w: 4, dur: 14 }),
    T(1385, 625, "server", at("server", 0, -4), { size: 36, color: GREY }),
    T(1560, 720, "keeper", at("keeper", 0, -2), { mid: true, size: 50, bold: true }),
    T(1560, 815, "resolver", at("resolver", 0, -2), { mid: true, size: 50, bold: true }),
    T(1560, 910, "round maker", at("round", 0, -2), { mid: true, size: 50, bold: true }),
    P(arc([1355, 815], [1250, 815], 0), at("maker", 0, 10), { head: true, dur: 9 }),
  ];
  return <Board n={2} title="the system" items={items} />;
};

// ------------------------------------------------------------------ 3 split & merge

export const Split: React.FC = () => {
  const { at } = cues("split");
  const items: Item[] = [
    T(810, 330, "split(1)", at("split", 0, -2), { mid: true, size: 64, bold: true }),
    P(ring(320, 540, 95), at("deposit", 0, 0), { color: YES }),
    T(320, 558, "1 USDC", at("usdc", 0, -4), { mid: true, size: 44, bold: true }),
    P(arc([430, 540], [640, 540], -14), at("into"), { head: true }),
    P(box(660, 420, 300, 240), at("vault", 0, -2), { dur: 12 }),
    P(ring(810, 515, 40), at("owned", 0, 0), { w: 5 }),
    T(810, 625, "vault", at("owned", 0, 9), { mid: true, size: 44 }),
    T(810, 720, "owner: pair PDA", at("program", 0, -2), { mid: true, size: 36, color: GREY }),
    P(arc([975, 490], [1150, 390], -16), at("mints", 0, -6), { head: true, color: A }),
    P(ring(1260, 380, 95), at("ca", 0, -4), { color: A }),
    T(1260, 398, "cA_YES", at("yes", 0, -2), { mid: true, size: 44, bold: true, color: A }),
    P(arc([975, 590], [1150, 680], 16), at("and", 1, -4), { head: true, color: N, dash: true }),
    P(ring(1260, 690, 95), at("ca", 1, -4), { color: N, dash: true }),
    T(1260, 708, "cA_NO", at("no", 0, -4), { mid: true, size: 44, bold: true, color: N }),
    T(1395, 395, "if A: $1", at("resolves", 0, 0), { size: 46, color: A }),
    T(1395, 450, "else $0", at("worth", 0, 2), { size: 36, color: GREY }),
    T(1395, 705, "if not A: $1", at("other", 0, -4), { size: 46, color: N }),
    T(1395, 760, "else $0", at("nothing", 0, 6), { size: 36, color: GREY }),
    P("M1260 800 C1200 975 500 990 330 650", at("merge", 0, -4), { head: true, dur: 24 }),
    T(820, 1005, "merge: burn 1 + 1, get 1 USDC back", at("burn", 0, -4), { mid: true, size: 42 }),
  ];
  return <Board n={3} title="split & merge" items={items} />;
};

// ------------------------------------------------------------------ 4 two worlds

export const Worlds: React.FC = () => {
  const { at } = cues("worlds");
  const items: Item[] = [
    P(box(170, 465, 420, 170), at("one", 0, -4), { dur: 12 }),
    T(380, 545, "pm-AMM: B | A", at("pmamm", 0, 4), { mid: true, size: 42, bold: true }),
    P(ring(380, 300, 78), at("uses", 0, 0), { color: A }),
    T(380, 316, "cA_YES", at("ca", 0, 2), { mid: true, size: 38, bold: true, color: A }),
    P(arc([380, 385], [380, 455], 0), at("its", 0, -2), { head: true, color: A }),
    T(380, 605, "collateral = cA_YES", at("money", 0, 0), { mid: true, size: 34, color: A }),
    P(box(1330, 465, 420, 170), at("another", 0, -2), { color: N, dash: true, dur: 12 }),
    T(1540, 545, "pm-AMM: B | not A", at("uses", 1, -2), { mid: true, size: 42, bold: true }),
    P(ring(1540, 300, 78), at("ca", 1, 0), { color: N, dash: true }),
    T(1540, 316, "cA_NO", at("no", 0, 0), { mid: true, size: 38, bold: true, color: N }),
    P(arc([1540, 385], [1540, 455], 0), at("no", 0, 10), { head: true, color: N }),
    T(1540, 605, "collateral = cA_NO", at("link", 0, -14), { mid: true, size: 34, color: N }),
    T(960, 300, "link_markets()", at("link", 0, 2), { mid: true, size: 50, bold: true }),
    P(tick(680, 440), at("checks"), { color: YES }),
    T(740, 455, "B|A pays in cA_YES", at("mints", 0, -6), { size: 36 }),
    P(tick(680, 520), at("chain", 0, 0), { color: YES }),
    T(740, 535, "B|¬A pays in cA_NO", at("chain", 0, 6), { size: 36 }),
    P(tick(680, 600), at("authority", 0, -4), { color: YES }),
    T(740, 615, "one authority for both", at("authority", 0, 4), { size: 36 }),
    T(680, 690, "else BranchAuthorityMismatch", at("both", 1, 0), { size: 30, color: NO }),
    P(cloud(380, 870, 260, 105), at("lives", 0, -10), { color: A }),
    T(380, 885, "only if A happens", at("world", 0, 0), { mid: true, size: 42, color: A }),
    P(cloud(1540, 870, 260, 105), at("other", 0, -4), { color: N, dash: true }),
    T(1540, 885, "only if A doesn't", at("where", 1, 0), { mid: true, size: 42, color: N }),
  ];
  return <Board n={4} title="two worlds" items={items} />;
};

// ------------------------------------------------------------------ 5 one transaction

export const Trade: React.FC = () => {
  const { at, dur } = cues("trade");
  const items: Item[] = [
    T(1120, 128, [["B yes, if ", INK], ["A", A]], at("trade", 0, 0), { size: 52, color: INK }),
    P(box(140, 195, 1640, 470), at("transaction", 0, -6), { color: GREY, w: 5, dur: 20 }),
    T(175, 252, "one transaction", at("transaction", 0, 14), { size: 38, color: GREY }),
    P(box(200, 285, 660, 335), at("two", 0, 0), { dur: 12 }),
    P(box(1000, 285, 720, 335), at("instructions", 0, 6), { dur: 12 }),
    T(230, 350, "1  split(10)", at("split", 0, -2), { size: 50, bold: true }),
    T(230, 430, "10 USDC", at("usdc", 0, -4), { size: 44 }),
    T(230, 500, [["= 10 ", INK], ["cA_YES", A]], at("ten", 1, 0), { size: 44 }),
    T(230, 570, [["+ 10 ", INK], ["cA_NO", N]], at("ten", 2, 0), { size: 44 }),
    T(1030, 350, "2  swap", at("swap", 0, -2), { size: 50, bold: true }),
    P(arc([868, 480], [992, 480], -14), at("the", 0, -2), { head: true, color: A }),
    T(1030, 430, [["cA_YES", A], [" in, B yes out", INK]], at("for", 0, -4), { size: 44 }),
    T(1030, 500, "pool: B | A", at("given", 0, -6), { size: 40, color: GREY }),
    T(1030, 570, "min_output", at("minimum", 0, -2), { size: 44 }),
    P(tick(1265, 555), at("output", 0, 6), { color: YES }),
    T(1030, 648, "or the whole tx reverts", at("reverts", 0, -12), { size: 34, color: NO }),
    P(box(700, 735, 520, 255), at("stay", 0, -42), { dur: 12 }),
    T(730, 790, "your wallet", at("stay", 0, -28), { size: 38, color: GREY }),
    P(ring(960, 880, 92, 70), at("stay", 0, -14), { color: N, dash: true }),
    T(960, 893, "10 cA_NO", at("stay", 0, -4), { mid: true, size: 32, bold: true, color: N }),
    P(arc([520, 625], [690, 830], 30), at("your", 0, -6), { head: true, color: N, dash: true }),
    { k: "sticky", x: 1270, y: 760, w: 380, h: 200, lines: ["refund", "ticket"], size: 60, rot: -5, at: Math.min(at("refund", 0, -2), dur - 30) },
  ];
  return <Board n={5} title="trade" items={items} />;
};

// ------------------------------------------------------------------ 6 settle

export const Settle: React.FC = () => {
  const { at } = cues("settle");
  const items: Item[] = [
    { k: "sticky", x: 160, y: 200, w: 580, h: 300, lines: ["POP QUIZ", "A resolves NO.", "You get back...?"], size: 52, rot: -3, at: at("pop", 0, 4) },
    T(1180, 375, "all $10", at("all", 0, -2), { mid: true, size: 124, bold: true, color: YES, dur: 15 }),
    P(ring(1180, 335, 240, 100), at("dollars", 0, 0), { color: YES, sfx: "ding" }),
    P(ring(300, 640, 100, 82), at("ca", 0, -4), { color: N, dash: true }),
    T(300, 652, "10 cA_NO", at("no", 0, -6), { mid: true, size: 32, bold: true, color: N }),
    T(300, 765, "the winner", at("winning", 0, -2), { mid: true, size: 36, color: GREY }),
    P(arc([410, 640], [755, 640], -24), at("redeem", 0, -4), { head: true }),
    T(575, 590, "redeem: burn", at("burns", 0, -6), { mid: true, size: 38 }),
    P(ring(855, 640, 100, 82), at("one", 0, -4), { color: YES }),
    T(855, 656, "10 USDC", at("usdc", 0, -6), { mid: true, size: 34, bold: true, color: YES }),
    T(160, 892, "A and B:", at("if", 0, 0), { size: 46, bold: true }),
    P(box(390, 820, 290, 120), at("both", 0, -6), { dur: 10 }),
    T(535, 895, "B yes shares", at("happen", 0, -6), { mid: true, size: 40 }),
    P(arc([690, 880], [810, 880], -10), at("predict", 0, 0), { head: true }),
    T(750, 830, "claim", at("pays", 0, -4), { mid: true, size: 32, color: GREY }),
    P(ring(905, 880, 76), at("ca", 1, -6), { color: A }),
    T(905, 896, "cA_YES", at("yes", 0, -2), { mid: true, size: 34, bold: true, color: A }),
    P(arc([990, 880], [1150, 880], -10), at("redeem", 1, -4), { head: true }),
    T(1070, 830, "redeem", at("turns", 0, -4), { mid: true, size: 32, color: GREY }),
    P(ring(1245, 880, 76), at("into", 0, -6), { color: YES }),
    T(1245, 896, "USDC", at("into", 0, 4), { mid: true, size: 34, bold: true, color: YES }),
    T(1440, 660, "payout = burn", at("payout", 0, -4), { size: 50, bold: true }),
    P(line(1440, 685, 1440 + W("payout = burn", 50, true), 682), at("burn", 1, -14), { color: A, w: 7 }),
  ];
  return <Board n={6} title="settle" items={items} />;
};

// ------------------------------------------------------------------ 7 the rule

export const Invariant: React.FC = () => {
  const { at } = cues("invariant");
  const code = "#[account(address = pair.vault)]";
  const strike = 160 + W("admin withdraw()", 52);
  const items: Item[] = [
    T(160, 300, "before A resolves:", at("before", 0, -4), { size: 46, color: GREY }),
    T(160, 400, [["vault = supply(", INK], ["cA_YES", A], [") = supply(", INK], ["cA_NO", N], [")", INK]], at("vault", 0, -4), { size: 62, dur: 120 }),
    T(160, 540, "after A resolves:", at("after", 0, -4), { size: 46, color: GREY }),
    T(160, 640, [["vault = supply(", INK], ["winner", YES], [")", INK]], at("equals", 1, -4), { size: 62, dur: 50 }),
    T(160, 800, code, at("every", 0, -2), { size: 44, dur: 40 }),
    ...lock(1520, 560, at("pinned", 0, 2)),
    T(1300, 790, "fake mint or vault?", at("fake", 0, -6), { size: 38, color: GREY }),
    P(cross(1660, 812), at("gets", 0, -4), { color: NO, w: 6 }),
    T(160, 940, "admin withdraw()", at("there's", 0, -10), { size: 52 }),
    P(line(150, 922, strike + 12, 918), at("withdraw", 0, -10), { color: NO, w: 8 }),
    T(strike + 40, 940, "does not exist", at("withdraw", 0, 0), { size: 44, color: NO, dur: 14 }),
  ];
  return <Board n={7} title="the escrow's rule" items={items} />;
};

// ------------------------------------------------------------------ 8 the pm-AMM

export const Pmamm: React.FC = () => {
  const { at } = cues("pmamm");
  const fs = 84, fy = 380;
  const w1 = W("P(yes) =", fs);
  const phiX = 160 + w1 + 64;
  const x2 = phiX + 50;
  const resX = x2 + W("( (", fs) + W("y - x", fs) / 2;
  const lX = x2 + W("( (y - x) / ", fs) + W("L", fs) / 2;
  const s2 = 72, y2 = 690;
  const r0 = 160 + W("L = L0 · ", s2);
  const argW = W("(T - t)", s2);
  const items: Item[] = [
    T(160, 250, "a curve built for prediction markets", at("curve", 0, -2), { size: 40, color: GREY }),
    T(160, fy, "P(yes) =", at("yes", 0, -6), { size: fs }),
    P(phi(phiX, fy - 30, fs), at("phi", 0, -2), { w: 6, dur: 12 }),
    T(x2, fy, [["( (", INK], ["y - x", INK], [") / ", INK], ["L", A], [" )", INK]], at("of", 0, 0), { size: fs, dur: 60 }),
    P(bell(phiX, 485, 60, 50), at("normal", 0, -10), { color: GREY, w: 4 }),
    T(phiX, 535, "normal curve", at("curve", 1, -4), { mid: true, size: 34, color: GREY }),
    P(arc([resX, 470], [resX, 410], 0), at("x", 1, -4), { head: true, color: GREY, w: 4 }),
    T(resX, 510, "reserves", at("reserves", 0, -8), { mid: true, size: 34, color: GREY }),
    T(160, y2, "L = L0 ·", at("l", 1, -2), { size: s2 }),
    P(sqrt(r0, y2, argW, s2), at("square", 0, -4), { w: 5 }),
    T(r0 + s2 * 0.62, y2, "(T - t)", at("root", 0, 0), { size: s2 }),
    T(r0 + s2 * 0.62 + argW / 2, y2 + 62, "time left", at("left", 0, -4), { mid: true, size: 34, color: GREY }),
    P("M1120 560 L1120 960 L1790 960", at("liquidity", 0, -4), { w: 5, dur: 12 }),
    T(1135, 550, "LP loss rate", at("providers", 0, -2), { size: 34, color: GREY }),
    T(1450, 1010, "time to expiry", at("lose", 0, 0), { mid: true, size: 32, color: GREY }),
    P(line(1130, 820, 1760, 820, 0.3), at("steady", 0, -4), { color: A, w: 7 }),
    T(1150, 800, "pm-AMM: steady", at("rate", 0, 0), { size: 38, color: A }),
    P("M1130 935 C1420 935 1610 905 1745 590", at("bleeding", 0, -6), { color: GREY, w: 6 }),
    T(1400, 620, "constant product", at("expiry", 0, -6), { size: 34, color: GREY }),
    P(box(150, 790, 820, 215), at("app", 0, -6), { dur: 11 }),
    T(180, 852, "app: quoteBuy()", at("runs", 0, -6), { size: 44, bold: true }),
    T(180, 912, "2% fee off the input", at("maths", 0, -6), { size: 38 }),
    T(180, 968, "solve shares on the curve", at("trade", 0, -10), { size: 38 }),
  ];
  return <Board n={8} title="the pm-AMM" items={items} />;
};

// ------------------------------------------------------------------ 9 price-impact guard

export const Guard: React.FC = () => {
  const { at } = cues("guard");
  const x = (pp: number) => 200 + (pp / 25) * 1520;
  const items: Item[] = [
    T(200, 270, "how far your order moves the price", at("impact", 0, -10), { size: 40, color: GREY }),
    T(x(0), 530, "0", at("under", 0, -4), { mid: true, size: 34, color: GREY }),
    P(line(x(0), 470, x(5), 470, 0.4), at("under", 0, 2), { color: YES, w: 14 }),
    T((x(0) + x(5)) / 2, 428, "ok", at("fine"), { mid: true, size: 46, bold: true, color: YES }),
    P(line(x(5), 445, x(5), 495), at("five", 1, -6), { w: 5 }),
    T(x(5), 530, "5 pts", at("five", 1, 0), { mid: true, size: 34 }),
    P(line(x(5), 470, x(15), 470, 0.4), at("points", 1, 0), { color: AMBER, w: 14 }),
    T((x(5) + x(15)) / 2, 428, "caution", at("or"), { mid: true, size: 46, bold: true, color: AMBER }),
    P(line(200, 760, 1020, 760), at("fifth", 0, -4), { color: GREY, w: 4 }),
    P(line(200, 760, 690, 760), at("room", 0, -6), { color: INK, w: 12 }),
    T(445, 728, "price now", at("room", 0, 2), { mid: true, size: 32 }),
    P("M700 790 Q700 822 860 822 Q1020 822 1020 790", at("hundred", 0, -6), { color: A }),
    T(860, 870, "room to 100%", at("percent", 0, -4), { mid: true, size: 36, color: A }),
    T((x(5) + x(15)) / 2, 590, "warn, offer the largest calm stake", at("warning", 0, -4), { mid: true, size: 34 }),
    T((x(5) + x(15)) / 2, 635, "(binary search over the quote)", at("calm", 0, 0), { mid: true, size: 28, color: GREY }),
    P(line(x(15), 445, x(15), 495), at("fifteen", 0, -6), { w: 5 }),
    T(x(15), 530, "15 pts", at("fifteen", 0, 2), { mid: true, size: 34 }),
    P(line(x(15), 470, x(25), 470, 0.4), at("points", 2, 0), { color: NO, w: 14 }),
    T((x(15) + x(25)) / 2, 428, "confirm", at("half", 0, -4), { mid: true, size: 46, bold: true, color: NO }),
    T(1100, 760, "room used 20%: caution", at("room", 1, -8), { size: 34, color: AMBER }),
    T(1100, 810, "room used 50%: confirm", at("must", 0, -4), { size: 34, color: NO }),
    T(1460, 960, "can't cover stake: blocked", at("shares", 0, -4), { mid: true, size: 42, bold: true, color: NO }),
    P(box(1150, 905, 620, 85), at("blocked", 0, -12), { color: NO, w: 6, dur: 12 }),
  ];
  return <Board n={9} title="price-impact guard" items={items} />;
};

// ------------------------------------------------------------------ 10 the keeper

export const Keeper: React.FC = () => {
  const { at } = cues("keeper");
  const x = (p: number) => 200 + ((p - 30) / 50) * 1520;
  const fix = at("closes", 0, -4);
  const items: Item[] = [
    T(1450, 140, "every 20 s", at("every", 0, 0), { size: 40 }),
    P(ring(1720, 125, 42), at("seconds", 0, -2), { w: 5 }),
    P("M1720 125 L1720 97 M1720 125 L1742 136", at("seconds", 0, 8), { w: 5 }),
    T(160, 300, [["implied P(B) = P(A)·", INK], ["P(B|A)", A], [" + (1-P(A))·", INK], ["P(B|¬A)", N]], at("computes", 0, -2), { size: 50, dur: 64 }),
    P(line(200, 560, 1720, 560), at("compares", 0, -6), { w: 5, dur: 10 }),
    T(200, 610, "30%", at("compares", 0, 4), { mid: true, size: 30, color: GREY }),
    T(1720, 610, "80%", at("compares", 0, 8), { mid: true, size: 30, color: GREY }),
    P(line(x(50), 515, x(50), 605), at("it", 0, 4), { w: 7 }),
    T(x(50), 495, "implied 50%", at("with", 0, 0), { mid: true, size: 38 }),
    P(line(x(56), 515, x(56), 605), at("direct", 0, -2), { w: 7, color: GREY, until: fix }),
    T(x(56) + 10, 495, "direct B 56%", at("market", 0, -2), { size: 38, color: GREY, until: fix }),
    {
      k: "fx", at: fix, render: (t) => {
        const xx = interpolate(t, [0, 28], [x(56), x(50.2)], { extrapolateRight: "clamp" });
        return <path d={`M${xx} 515 L${xx} 605`} stroke={GREY} strokeWidth={7} strokeLinecap="round" />;
      },
    },
    P(`M${x(50)} 640 Q${x(50)} 672 ${(x(50) + x(56)) / 2} 672 Q${x(56)} 672 ${x(56)} 640`, at("half", 0, 0), { color: NO, until: fix }),
    T((x(50) + x(56)) / 2, 722, "gap 6 pts > 1.5", at("apart", 0, -2), { mid: true, size: 38, color: NO, until: fix }),
    T(x(50), 722, "gap closed", fix + 30, { mid: true, size: 38, color: YES }),
    T(200, 820, "bisect the quote", at("bisects", 0, -6), { size: 40 }),
    P(line(200, 865, 560, 865), at("quote", 0, -4), { w: 5 }),
    P(line(200, 905, 380, 905), at("quote", 0, 6), { w: 5 }),
    P(line(290, 945, 380, 945), at("for", 0, 2), { w: 5 }),
    memo(1000, 790, 760, ["fix memo", 'sequitur:{"k":"fix","p":6,', '"g0":600,"g1":20,"act":"buy_no"}'], at("writes", 0, 0)),
    P("M620 960 L680 915 L740 935 L800 880 L860 895 L930 860", at("charts", 0, -4), { color: A, w: 5 }),
    T(775, 1015, "app charts", at("come", 0, 0), { mid: true, size: 34, color: GREY }),
  ];
  return <Board n={10} title="the keeper" items={items} />;
};

// ------------------------------------------------------------------ 11 the resolver

export const Resolver: React.FC = () => {
  const { at } = cues("resolver");
  const items: Item[] = [
    { k: "img", x: 170, y: 230, w: 80, h: 80, src: "logos/pyth.png", at: at("pyth", 0, -4) },
    T(300, 292, "Pyth PriceUpdateV2 account", at("price", 0, -2), { size: 48 }),
    P(line(200, 600, 1740, 600), at("only", 0, -10), { head: true, w: 5, dur: 14 }),
    P(ring(380, 600, 13), at("accepts", 0, -6), { color: GREY, w: 5, dur: 5 }),
    P(ring(500, 600, 13), at("accepts", 0, -1), { color: GREY, w: 5, dur: 5 }),
    P(ring(620, 600, 13), at("accepts", 0, 4), { color: GREY, w: 5, dur: 5 }),
    P("M370 650 Q370 675 500 675 Q630 675 630 650", at("price", 1, -4), { color: NO }),
    T(500, 725, "too early", at("published", 0, -4), { mid: true, size: 38, color: NO }),
    P(ring(900, 600, 17), at("after", 0, -10), { color: YES, w: 6 }),
    T(820, 440, "publish_time >= end_ts", at("after", 0, 0), { size: 40, color: YES }),
    P(tick(836 + W("publish_time >= end_ts", 40), 425), at("deadline", 0, -14), { color: YES }),
    P(line(760, 540, 760, 660), at("deadline", 0, 0), { w: 7 }),
    T(745, 520, "deadline", at("deadline", 0, 6), { mid: true, size: 38, bold: true }),
    P("M770 690 Q770 735 1160 735 Q1550 735 1550 690", at("waits", 0, -4), { color: A }),
    T(1160, 790, "wait up to 20 min", at("twenty", 0, -6), { mid: true, size: 40, color: A }),
    memo(200, 830, 880, ["res memo", 'sequitur:{"k":"res","f":"SOL","px":142.31,', '"t":<publish time>,"side":"yes",...}'], at("writes", 0, 0)),
    P(ring(1330, 905, 55), at("anyone", 0, -6), { w: 7 }),
    P(line(1370, 945, 1430, 1005), at("anyone", 0, 4), { w: 11 }),
    T(1460, 925, "anyone can check", at("check", 0, -8), { size: 42 }),
  ];
  return <Board n={11} title="the resolver" items={items} />;
};

// ------------------------------------------------------------------ 12 live rounds

export const Rounds: React.FC = () => {
  const { at } = cues("rounds");
  const cx = 640, cy = 600;
  const items: Item[] = [
    P(ring(cx, cy - 20, 52), at("about", 0, -4), { w: 5 }),
    P(`M${cx} ${cy - 20} L${cx} ${cy - 50} M${cx} ${cy - 20} L${cx + 24} ${cy - 8}`, at("every", 0, 0), { w: 5 }),
    T(cx, cy + 75, "~ every 30 min", at("thirty", 0, -2), { mid: true, size: 36 }),
    T(cx, 330, "open a pair", at("opens", 0, -4), { mid: true, size: 46, bold: true }),
    T(cx, 380, "from live Pyth prices", at("live", 0, -6), { mid: true, size: 32, color: GREY }),
    P(arc([cx + 200, 350], [cx + 300, 540], -50), at("prices", 0, 2), { head: true }),
    T(cx + 300, 610, "trade", at("prices", 0, 18), { mid: true, size: 46, bold: true }),
    T(1180, 300, "seeds", at("seeded", 0, -8), { size: 46, bold: true }),
    T(1180, 375, "A: 300 USDC", at("three", 0, -4), { size: 44 }),
    T(1180, 445, [["B|A: ", A], ["250", INK]], at("each", 0, -2), { size: 44 }),
    T(1180, 515, [["B|¬A: ", N], ["250", INK]], at("two", 0, -2), { size: 44 }),
    T(1180, 600, "opens at 50% / 60% / 40%", at("starting", 0, -2), { size: 38, dur: 60 }),
    P(line(1180, 810, 1760, 810), at("closes", 0, -12), { head: true, w: 4, dur: 10 }),
    P(line(1300, 785, 1300, 835), at("closes", 0, -2), { w: 5 }),
    T(1300, 770, "A ends", at("closes", 0, 4), { mid: true, size: 34 }),
    P(line(1560, 785, 1560, 835), at("after", 0, -6), { w: 5 }),
    T(1560, 770, "B ends", at("after", 0, 0), { mid: true, size: 34 }),
    T(1430, 885, "+60 s", at("a", 2, 4), { mid: true, size: 38, color: A }),
    P(arc([cx + 300, 650], [cx + 190, 850], -50), at("settled", 0, -10), { head: true }),
    T(cx, 910, "settle", at("settled", 0, 0), { mid: true, size: 46, bold: true }),
    P(arc([cx - 190, 860], [cx - 300, 660], -50), at("recycled", 0, -10), { head: true }),
    T(cx - 300, 610, "recycle", at("recycled", 0, 2), { mid: true, size: 46, bold: true }),
    P(arc([cx - 300, 540], [cx - 200, 350], -50), at("next", 0, -2), { head: true }),
  ];
  return <Board n={12} title="live rounds" items={items} />;
};

// ------------------------------------------------------------------ 13 what you trust

export const Limits: React.FC = () => {
  const { at } = cues("limits");
  const items: Item[] = [
    P(line(960, 230, 960, 990, 0.5), at("trust", 0, 6), { color: GREY, w: 4, dur: 12 }),
    T(200, 300, "you trust", at("predict", 0, -8), { size: 58, bold: true }),
    T(200, 420, "PREDICT: its authority", at("settled", 0, -4), { size: 44 }),
    T(200, 475, "resolves each market", at("authority", 0, 0), { size: 44 }),
    P(ring(185, 560, 10), at("trust", 1, -6), { color: AMBER, w: 6, dur: 5 }),
    T(215, 575, "the resolver bot", at("resolver", 0, -4), { size: 44, color: AMBER }),
    P(ring(185, 660, 10), at("program", 0, -4), { color: AMBER, w: 6, dur: 5 }),
    T(215, 675, "unaudited code, for now", at("audited", 0, -8), { size: 44, color: AMBER }),
    T(1060, 300, "you don't", at("don't", 0, -6), { size: 58, bold: true }),
    T(1060, 420, "the escrow", at("escrow", 0, -6), { size: 56, bold: true, color: A }),
    ...lock(1610, 420, at("escrow", 0, 10)),
    P(tick(1060, 560), at("only", 0, -6), { color: YES }),
    T(1120, 575, "only a burn moves", at("burn", 0, -6), { size: 44 }),
    T(1120, 635, "money out of the vault", at("money", 0, -2), { size: 44 }),
  ];
  return <Board n={13} title="what you trust" items={items} />;
};

// ------------------------------------------------------------------ 14 recap

export const Recap: React.FC = () => {
  const { at } = cues("recap");
  const items: Item[] = [
    T(290, 330, "one split", at("one", 0, -6), { mid: true, size: 54, bold: true }),
    P(arc([440, 315], [560, 315], -10), at("two", 0, -10), { head: true, dur: 8 }),
    T(745, 330, "two worlds", at("two", 0, -2), { mid: true, size: 54, bold: true }),
    P(arc([920, 315], [1040, 315], -10), at("one", 1, -8), { head: true, dur: 8 }),
    T(1195, 330, "one tx", at("one", 1, 0), { mid: true, size: 54, bold: true }),
    P(arc([1320, 315], [1440, 315], -10), at("and", 0, -6), { head: true, dur: 8 }),
    T(1650, 330, "refund in code", at("refund", 0, -4), { mid: true, size: 54, bold: true, color: YES }),
    T(960, 640, "Sequitur", at("sequitur", 0, -6), { mid: true, size: 150, bold: true, dur: 20 }),
    P(line(760, 720, 960, 720), at("try", 0, -14), { w: 7, dur: 5 }),
    P("M960 720 C1030 720 1060 690 1160 690", at("try", 0, -9), { w: 7, color: A, dur: 6 }),
    P("M960 720 C1030 720 1060 750 1160 750", at("try", 0, -3), { w: 7, color: N, dash: true, dur: 6 }),
    T(960, 880, "onsequitur.vercel.app", at("at", 0, 0), { mid: true, size: 66, bold: true, color: A, dur: 40 }),
    P(line(620, 905, 1300, 902), at("app", 0, 4), { color: A, w: 6 }),
  ];
  return <Board items={items} />;
};

export const CHAPTERS: Record<string, React.FC> = {
  hello: Hello, question: Question, map: MapCh, split: Split, worlds: Worlds, trade: Trade, settle: Settle,
  invariant: Invariant, pmamm: Pmamm, guard: Guard, keeper: Keeper, resolver: Resolver, rounds: Rounds, limits: Limits, recap: Recap,
};
