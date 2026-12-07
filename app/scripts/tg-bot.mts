// Sequitur Telegram bot: the live round, open markets, alerts, wallet watch,
// and buttons that open the Sequitur Mini App (/tg).
//
// It holds no Solana key and reads no RPC: market data comes from the app's own
// MCP server (/api/mcp) and /api/rounds, the same endpoints any agent uses.
// Trades happen in the Mini App and are signed in the person's own wallet.
//
//   TELEGRAM_BOT_TOKEN=<from @BotFather> npx tsx scripts/tg-bot.mts
// Optional: SEQUITUR_APP_URL (default https://onsequitur.vercel.app),
//           TG_STATE_FILE (default ./.tg-bot-state.json),
//           TG_DEMO_VIDEO (an mp4 under 50 MB: the demo film, sent on /start and /demo).
import { existsSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const TOKEN = process.env.TELEGRAM_BOT_TOKEN ?? "";
/** --preview: print what the bot would send for /round, /markets and /positions, without Telegram. */
const PREVIEW = process.argv.includes("--preview");
if (!PREVIEW && !/^\d+:[A-Za-z0-9_-]{30,}$/.test(TOKEN)) {
  console.error("Set TELEGRAM_BOT_TOKEN to the token from @BotFather");
  process.exit(1);
}
const APP = (process.env.SEQUITUR_APP_URL || "https://onsequitur.vercel.app").replace(/\/$/, "");
const STATE_FILE = resolve(process.env.TG_STATE_FILE || ".tg-bot-state.json");
const DEMO_VIDEO = process.env.TG_DEMO_VIDEO ? resolve(process.env.TG_DEMO_VIDEO) : "";
const ROUND_EVERY_MS = 20_000;
const WATCH_EVERY_MS = 60_000;
const MAX_WALLETS = 3;
const ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const log = (...a: unknown[]) => console.log(new Date().toISOString(), ...a);

// ---------------------------------------------------------------- state

interface WalletMark {
  status: string;
  claimable: number;
}
interface ChatState {
  alerts: boolean;
  wallets: string[];
}
interface State {
  offset: number;
  chats: Record<string, ChatState>;
  /** pair ids already announced as opened / settled */
  opened: number[];
  settled: number[];
  /** wallet -> pair id -> last seen */
  marks: Record<string, Record<string, WalletMark>>;
  seeded: boolean;
  /** Telegram's file id for the uploaded demo film, and which file it was (size:mtime). */
  demo?: { fileId: string; key: string };
}

function loadState(): State {
  try {
    return JSON.parse(readFileSync(STATE_FILE, "utf8"));
  } catch {
    return { offset: 0, chats: {}, opened: [], settled: [], marks: {}, seeded: false };
  }
}
const state = loadState();
function save() {
  writeFileSync(`${STATE_FILE}.tmp`, JSON.stringify(state));
  renameSync(`${STATE_FILE}.tmp`, STATE_FILE);
}
const chat = (id: number | string) => (state.chats[String(id)] ??= { alerts: false, wallets: [] });

// ---------------------------------------------------------------- Telegram

interface Update {
  update_id: number;
  message?: { text?: string; chat: { id: number; type: string } };
  callback_query?: { id: string; data?: string; message?: { chat: { id: number; type: string } } };
}

type Button = { text: string; url?: string; web_app?: { url: string }; callback_data?: string };

async function tg<T = unknown>(method: string, body: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as { ok: boolean; result: T; description?: string; error_code?: number };
  if (!json.ok) throw Object.assign(new Error(`${method}: ${json.description}`), { code: json.error_code });
  return json.result;
}

let BOT = "";
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Opens the Mini App: a web_app button in private chats, a t.me link elsewhere (Telegram's rule). */
function open(text: string, go: string | null, chatType: string): Button {
  if (chatType === "private") return { text, web_app: { url: `${APP}/tg?bot=${BOT}${go ? `&go=${go}` : ""}` } };
  return { text, url: `https://t.me/${BOT}?startapp=${go ?? "r"}` };
}

async function send(chatId: number | string, text: string, buttons: Button[][] = []) {
  if (PREVIEW) {
    const labels = buttons.map((row) => row.map((b) => `[${b.text}${b.web_app ? ` -> ${b.web_app.url}` : b.url ? ` -> ${b.url}` : ""}]`).join(" "));
    return console.log(`${text}\n${labels.join("\n")}\n${"-".repeat(40)}`);
  }
  return tg("sendMessage", {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    link_preview_options: { is_disabled: true },
    ...(buttons.length ? { reply_markup: { inline_keyboard: buttons } } : {}),
  });
}

const DEMO_CAPTION =
  "<b>Sequitur in under three minutes.</b> Conditional markets on Solana: trade B only in the world where A happens, " +
  "and get your stake back if it doesn't. Live rounds every 30 minutes, and AI agents (Claude, Codex, Antigravity) can prepare trades over MCP for you to sign.";

/** Sends the demo film. The first send uploads it; later sends reuse Telegram's file id. */
async function sendDemo(chatId: number | string, chatType: string) {
  const buttons = { inline_keyboard: [[open("Try a live round", "r", chatType)]] };
  if (PREVIEW) return console.log(`[video ${DEMO_VIDEO || "(TG_DEMO_VIDEO not set)"}]\n${DEMO_CAPTION}\n${"-".repeat(40)}`);
  if (!DEMO_VIDEO || !existsSync(DEMO_VIDEO)) return send(chatId, `The demo film is on the site: ${APP}`);
  const st = statSync(DEMO_VIDEO);
  const key = `${st.size}:${Math.round(st.mtimeMs)}`;
  const common = { chat_id: String(chatId), caption: DEMO_CAPTION, parse_mode: "HTML", supports_streaming: "true" };
  if (state.demo?.key === key) {
    return tg("sendVideo", { ...common, video: state.demo.fileId, reply_markup: buttons });
  }
  await tg("sendChatAction", { chat_id: chatId, action: "upload_video" }).catch(() => {});
  const form = new FormData();
  for (const [k, v] of Object.entries(common)) form.append(k, v);
  form.append("width", "1280");
  form.append("height", "720");
  form.append("reply_markup", JSON.stringify(buttons));
  form.append("video", new Blob([readFileSync(DEMO_VIDEO)], { type: "video/mp4" }), "sequitur-demo.mp4");
  const res = await fetch(`https://api.telegram.org/bot${TOKEN}/sendVideo`, { method: "POST", body: form });
  const json = (await res.json()) as { ok: boolean; description?: string; result?: { video?: { file_id: string } } };
  if (!json.ok) throw new Error(`sendVideo: ${json.description}`);
  if (json.result?.video?.file_id) {
    state.demo = { fileId: json.result.video.file_id, key };
    save();
  }
}

// ---------------------------------------------------------------- Sequitur data

async function mcp<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${APP}/api/mcp`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
  });
  const json = (await res.json()) as { result?: { content: { text: string }[]; isError?: boolean }; error?: { message: string } };
  if (!json.result) throw new Error(json.error?.message ?? "MCP error");
  const text = json.result.content[0]?.text ?? "";
  if (json.result.isError) throw new Error(text);
  return JSON.parse(text) as T;
}

interface Round {
  pairId: number;
  a: { title: string };
  b: { title: string };
  endA: number;
  pA: number;
  pBA: number;
  pBNA: number;
  phase: string;
  aWon: number;
  bWon: number;
}
interface Rounds {
  now: number;
  live: Round | null;
  upcoming: Round[];
  recent: Round[];
  prices: Record<string, { price: number }>;
  enabled: boolean;
}
async function rounds(): Promise<Rounds> {
  const res = await fetch(`${APP}/api/rounds`);
  if (!res.ok) throw new Error(`rounds ${res.status}`);
  return (await res.json()) as Rounds;
}

interface MarketSummary {
  pair_id: number;
  event_a: string;
  event_b: string;
  category: string;
  trading_closes_in_seconds: number;
  prices_pct: { a: number; b_if_a: number | null; b_if_not_a: number | null };
  lift_pp: number | null;
}
interface Positions {
  usdc_balance: number;
  positions: { pair_id: number; event_a: string; event_b: string; status: string; value_now_usdc: number; claimable_now_usdc: number }[];
  settled_positions_with_nothing_left: number;
}

const pct = (p: number | null | undefined) => (p == null ? "?" : `${Math.round(p)}%`);
/** "SOL/USD above $61 at expiry" -> "SOL above $61"; "The Fed cuts" -> "the Fed cuts" (mid-sentence). */
function short(title: string) {
  const t = title.replace(/\/USD/g, "").replace(/\s+at expiry$/, "");
  return (/^[A-Z][a-z]+\b/.test(t) && !/^[A-Z][a-z]+[A-Z]/.test(t)) || /^A [A-Z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t;
}
const usd = (v: number) => `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
function inTime(seconds: number) {
  const s = Math.max(0, Math.round(seconds));
  if (s < 3600) return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  if (s < 86_400) return `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`;
  return `${Math.floor(s / 86_400)} d ${Math.floor((s % 86_400) / 3600)} h`;
}
const utc = (ts: number) => new Date(ts * 1000).toISOString().slice(11, 16) + " UTC";
const side = (w: number) => (w === 1 ? "YES" : w === 2 ? "NO" : "pending");

function roundText(r: Round, rs: Rounds, heading: string) {
  const px = Object.entries(rs.prices)
    .map(([k, v]) => `${k.replace("/USD", "")} $${v.price.toLocaleString("en-US", { maximumFractionDigits: 2 })}`)
    .join(" · ");
  return [
    `<b>${heading} #${r.pairId}</b>`,
    `If <b>${esc(short(r.a.title))}</b> at ${utc(r.endA)},`,
    `will <b>${esc(short(r.b.title))}</b>?`,
    "",
    `Odds now: A ${pct(r.pA * 100)} · B if A ${pct(r.pBA * 100)} · B if not A ${pct(r.pBNA * 100)}`,
    px ? `Pyth: ${px}` : "",
    `Closes in ${inTime(r.endA - rs.now)}. Settles from Pyth, no one decides it.`,
  ]
    .filter((l) => l !== "")
    .join("\n");
}

function roundButtons(r: Round, chatType: string): Button[][] {
  return [
    [open(`B YES if A · $5`, `m${r.pairId}-y-y-500`, chatType), open(`B NO if A · $5`, `m${r.pairId}-y-n-500`, chatType)],
    [open("Open the round", `m${r.pairId}`, chatType), { text: "Refresh", callback_data: "round" }],
  ];
}

// ---------------------------------------------------------------- commands

const HELP = [
  "<b>Sequitur</b> lists conditional markets on Solana: bet on B only in the world where A happens. If A goes the other way, your stake comes back in full.",
  "",
  "/round  the live round, settled by Pyth in minutes",
  "/markets  open markets and their odds",
  "/alerts  new rounds and results in this chat (on or off)",
  "/watch &lt;wallet&gt;  tell me when a position settles or can be collected",
  "/unwatch  stop watching",
  "/positions  your watched wallets' positions",
  "/demo  the three-minute demo film",
  "",
  `AI agents: Claude, Codex or Antigravity can read markets and prepare trades over MCP at ${APP}/api/mcp. You still sign.`,
  "",
  "Trades open in the Sequitur app inside Telegram and are signed in your own wallet (Solflare, or a free test wallet). This runs on Solana devnet with test USDC.",
].join("\n");

async function cmdStart(chatId: number, chatType: string, withDemo = false) {
  if (withDemo) await sendDemo(chatId, chatType).catch((e) => log("demo", (e as Error).message));
  await send(chatId, HELP, [
    [open("Open Sequitur", null, chatType)],
    [{ text: "Live round", callback_data: "round" }, { text: "Markets", callback_data: "markets" }],
    [{ text: "Watch the demo", callback_data: "demo" }],
  ]);
}

async function cmdRound(chatId: number, chatType: string) {
  const rs = await rounds();
  const r = rs.live ?? rs.upcoming[0];
  if (!rs.enabled || !r) {
    return send(chatId, "No round is open right now. A new one opens every 30 minutes; /alerts tells you when.", [
      [open("Open Sequitur", null, chatType)],
    ]);
  }
  await send(chatId, roundText(r, rs, "Live round"), roundButtons(r, chatType));
}

async function cmdMarkets(chatId: number, chatType: string) {
  const { markets } = await mcp<{ markets: MarketSummary[] }>("list_markets", { status: "open", limit: 6 });
  if (!markets.length) return send(chatId, "No open markets right now.");
  const lines = markets.map(
    (m) =>
      `<b>#${m.pair_id}</b> If ${esc(short(m.event_a))}, then ${esc(short(m.event_b))}\n` +
      `A ${pct(m.prices_pct.a)} · B if A ${pct(m.prices_pct.b_if_a)} · B if not A ${pct(m.prices_pct.b_if_not_a)}` +
      (m.lift_pp != null ? ` · lift ${m.lift_pp > 0 ? "+" : ""}${m.lift_pp} pp` : "") +
      ` · closes in ${inTime(m.trading_closes_in_seconds)}`
  );
  const buttons: Button[][] = [];
  for (let i = 0; i < markets.length; i += 3) {
    buttons.push(markets.slice(i, i + 3).map((m) => open(`#${m.pair_id}`, `m${m.pair_id}`, chatType)));
  }
  await send(chatId, `<b>Open markets</b>\n\n${lines.join("\n\n")}`, buttons);
}

async function cmdAlerts(chatId: number) {
  const c = chat(chatId);
  c.alerts = !c.alerts;
  save();
  await send(
    chatId,
    c.alerts
      ? "Alerts on. I will post each new live round and its result here. Send /alerts again to stop."
      : "Alerts off."
  );
}

function positionsText(address: string, p: Positions) {
  const head = `<b>${address.slice(0, 4)}…${address.slice(-4)}</b> · ${usd(p.usdc_balance)} USDC`;
  if (!p.positions.length) return `${head}\nNo open positions.`;
  const rows = p.positions.map(
    (x) =>
      `#${x.pair_id} ${esc(short(x.event_b))} if ${esc(short(x.event_a))}: worth ${usd(x.value_now_usdc)}` +
      (x.claimable_now_usdc > 0 ? `, <b>${usd(x.claimable_now_usdc)} to collect</b>` : "")
  );
  return `${head}\n${rows.join("\n")}`;
}

async function cmdWatch(chatId: number, arg: string) {
  if (!ADDRESS.test(arg)) return send(chatId, "Send it as /watch &lt;your Solana address&gt;. Only the public address: I never need a key.");
  const c = chat(chatId);
  if (!c.wallets.includes(arg)) {
    if (c.wallets.length >= MAX_WALLETS) return send(chatId, `I watch up to ${MAX_WALLETS} wallets per chat. /unwatch one first.`);
    c.wallets.push(arg);
  }
  const p = await mcp<Positions>("get_positions", { wallet: arg });
  state.marks[arg] = Object.fromEntries(p.positions.map((x) => [String(x.pair_id), { status: x.status, claimable: x.claimable_now_usdc }]));
  save();
  await send(chatId, `Watching. I will tell you when a position settles or has something to collect.\n\n${positionsText(arg, p)}`);
}

async function cmdUnwatch(chatId: number, arg: string) {
  const c = chat(chatId);
  c.wallets = arg ? c.wallets.filter((w) => w !== arg) : [];
  save();
  await send(chatId, arg ? "Stopped watching that wallet." : "Stopped watching all wallets in this chat.");
}

async function cmdPositions(chatId: number, chatType: string) {
  const c = chat(chatId);
  if (!c.wallets.length) return send(chatId, "No wallet watched here yet. Send /watch &lt;address&gt;.");
  const parts = [];
  for (const w of c.wallets) parts.push(positionsText(w, await mcp<Positions>("get_positions", { wallet: w })));
  await send(chatId, parts.join("\n\n"), [[open("Open portfolio", "p", chatType)]]);
}

async function handle(update: Update) {
  if (update.callback_query) {
    const q = update.callback_query;
    await tg("answerCallbackQuery", { callback_query_id: q.id }).catch(() => {});
    const chatId = q.message?.chat?.id;
    const chatType = q.message?.chat?.type ?? "private";
    if (!chatId) return;
    if (q.data === "round") return cmdRound(chatId, chatType);
    if (q.data === "markets") return cmdMarkets(chatId, chatType);
    if (q.data === "demo") return sendDemo(chatId, chatType);
    return;
  }
  const m = update.message;
  if (!m?.text || !m.chat) return;
  const [rawCmd, ...rest] = m.text.trim().split(/\s+/);
  const cmd = rawCmd.toLowerCase().replace(new RegExp(`@${BOT.toLowerCase()}$`), "");
  const arg = rest.join(" ").trim();
  const chatId = m.chat.id;
  const chatType = m.chat.type;
  switch (cmd) {
    case "/start":
      if (/^m\d+$/.test(arg)) return send(chatId, "Open it here:", [[open(`Pair #${arg.slice(1)}`, arg, chatType)]]);
      return cmdStart(chatId, chatType, true);
    case "/demo":
      return sendDemo(chatId, chatType);
    case "/help":
      return cmdStart(chatId, chatType);
    case "/round":
      return cmdRound(chatId, chatType);
    case "/markets":
      return cmdMarkets(chatId, chatType);
    case "/alerts":
      return cmdAlerts(chatId);
    case "/watch":
      return cmdWatch(chatId, arg);
    case "/unwatch":
      return cmdUnwatch(chatId, arg);
    case "/positions":
      return cmdPositions(chatId, chatType);
    default:
      if (chatType === "private") return send(chatId, "I did not catch that. /help lists what I can do.");
  }
}

// ---------------------------------------------------------------- loops

async function broadcastRounds() {
  const rs = await rounds();
  if (!rs.enabled) return;
  const openRounds = [rs.live, ...rs.upcoming].filter((r): r is Round => !!r);
  const settled = rs.recent.filter((r) => r.phase === "settled");
  if (!state.seeded) {
    // First run: remember what exists without announcing it.
    state.opened = openRounds.map((r) => r.pairId);
    state.settled = settled.map((r) => r.pairId);
    state.seeded = true;
    return save();
  }
  const subscribers = Object.entries(state.chats).filter(([, c]) => c.alerts);
  for (const r of openRounds) {
    if (state.opened.includes(r.pairId)) continue;
    state.opened = [...state.opened, r.pairId].slice(-200);
    save();
    for (const [id] of subscribers) {
      await send(id, roundText(r, rs, "New round"), roundButtons(r, Number(id) > 0 ? "private" : "group")).catch((e) => log("alert", id, e.message));
    }
  }
  for (const r of settled) {
    if (state.settled.includes(r.pairId)) continue;
    state.settled = [...state.settled, r.pairId].slice(-200);
    save();
    const text = [
      `<b>Round #${r.pairId} settled</b>`,
      `A (${esc(short(r.a.title))}): <b>${side(r.aWon)}</b>`,
      `B (${esc(short(r.b.title))}): <b>${side(r.bWon)}</b>`,
      r.aWon === 1
        ? `Trades on "if A" paid on B ${side(r.bWon)}; trades on "if not A" were refunded in full.`
        : `Trades on "if not A" paid on B ${side(r.bWon)}; trades on "if A" were refunded in full.`,
    ].join("\n");
    for (const [id] of subscribers) await send(id, text).catch((e) => log("result", id, e.message));
  }
}

async function watchWallets() {
  const watchers = new Map<string, string[]>();
  for (const [id, c] of Object.entries(state.chats)) for (const w of c.wallets) watchers.set(w, [...(watchers.get(w) ?? []), id]);
  for (const [wallet, chats] of watchers) {
    let p: Positions;
    try {
      p = await mcp<Positions>("get_positions", { wallet });
    } catch (e) {
      log("watch", wallet.slice(0, 6), (e as Error).message);
      continue;
    }
    const before = state.marks[wallet] ?? {};
    const after: Record<string, WalletMark> = {};
    const notes: { text: string; pair: number }[] = [];
    for (const x of p.positions) {
      const prev = before[String(x.pair_id)];
      after[String(x.pair_id)] = { status: x.status, claimable: x.claimable_now_usdc };
      if (prev && prev.status !== x.status && (x.status === "a_yes" || x.status === "a_no")) {
        notes.push({ pair: x.pair_id, text: `Pair #${x.pair_id}: A resolved ${x.status === "a_yes" ? "YES" : "NO"}. Your position is worth ${usd(x.value_now_usdc)}.` });
      }
      if (x.claimable_now_usdc > 0 && x.claimable_now_usdc > (prev?.claimable ?? 0) + 0.004) {
        notes.push({ pair: x.pair_id, text: `Pair #${x.pair_id}: <b>${usd(x.claimable_now_usdc)}</b> is ready to collect.` });
      }
    }
    state.marks[wallet] = after;
    save();
    for (const n of notes) {
      for (const id of chats) {
        const type = Number(id) > 0 ? "private" : "group";
        await send(id, `${n.text}\n<i>${wallet.slice(0, 4)}…${wallet.slice(-4)}</i>`, [[open("Open it", `m${n.pair}`, type)]]).catch((e) =>
          log("notify", id, e.message)
        );
      }
    }
  }
}

function every(ms: number, name: string, fn: () => Promise<unknown>) {
  (async () => {
    for (;;) {
      try {
        await fn();
      } catch (e) {
        log(name, (e as Error).message);
      }
      await sleep(ms);
    }
  })();
}

// ---------------------------------------------------------------- main

async function main() {
  const me = await tg<{ username: string }>("getMe");
  BOT = me.username;
  log(`@${BOT} up, app ${APP}`);
  await tg("setMyCommands", {
    commands: [
      { command: "round", description: "The live round" },
      { command: "markets", description: "Open markets and their odds" },
      { command: "alerts", description: "New rounds and results here (on or off)" },
      { command: "watch", description: "Watch a wallet's positions" },
      { command: "positions", description: "Watched wallets' positions" },
      { command: "unwatch", description: "Stop watching" },
      { command: "demo", description: "The three-minute demo film" },
      { command: "help", description: "What this bot does" },
    ],
  });
  await tg("setChatMenuButton", { menu_button: { type: "web_app", text: "Sequitur", web_app: { url: `${APP}/tg?bot=${BOT}` } } });
  await tg("setMyShortDescription", { short_description: "Conditional markets on Solana: bet on B only if A happens, refund if it doesn't." }).catch(() => {});

  every(ROUND_EVERY_MS, "rounds", broadcastRounds);
  every(WATCH_EVERY_MS, "watch", watchWallets);

  for (;;) {
    try {
      const updates = await tg<Update[]>("getUpdates", {
        offset: state.offset,
        timeout: 30,
        allowed_updates: ["message", "callback_query"],
      });
      for (const u of updates) {
        state.offset = u.update_id + 1;
        save();
        await handle(u).catch((e) => log("handle", (e as Error).message));
      }
    } catch (e) {
      const code = (e as { code?: number }).code;
      log("poll", (e as Error).message);
      await sleep(code === 409 ? 15_000 : 3_000);
    }
  }
}

async function preview() {
  BOT = "SequiturPreviewBot";
  await cmdRound(1, "private");
  await cmdMarkets(1, "private");
  const wallet = process.argv[process.argv.indexOf("--preview") + 1];
  if (wallet && ADDRESS.test(wallet)) console.log(positionsText(wallet, await mcp<Positions>("get_positions", { wallet })));
}

(PREVIEW ? preview() : main()).catch((e) => {
  log("fatal", (e as Error).message);
  process.exit(1);
});
