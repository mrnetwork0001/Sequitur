"use client";

import Link from "next/link";
import { useState, type CSSProperties } from "react";
import { Kicker, Reveal, Words } from "../Reveal";
import { cx } from "../ui";
import { AGENT_PATHS } from "./agent-paths";

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || "https://onsequitur.vercel.app").replace(/\/$/, "");
export const MCP_URL = `${SITE}/api/mcp`;
const BOT = process.env.NEXT_PUBLIC_TG_BOT || "OnSequiturBot";

export function ClaudeMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path fill="#D97757" d={AGENT_PATHS.claude} />
    </svg>
  );
}
export function OpenAIMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path fill="currentColor" d={AGENT_PATHS.openai} />
    </svg>
  );
}
export function McpMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path fill="currentColor" d={AGENT_PATHS.mcp} />
    </svg>
  );
}
export function CursorMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path fill="currentColor" d={AGENT_PATHS.cursor} />
    </svg>
  );
}
export function GrokMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path fill="currentColor" fillRule="evenodd" d={AGENT_PATHS.grok} />
    </svg>
  );
}
export function AntigravityMark({ className }: { className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/logos/antigravity.svg" alt="" aria-hidden className={cx("object-contain", className)} />;
}

export const AGENTS = [
  { name: "Claude", by: "Anthropic", mark: ClaudeMark },
  { name: "Codex", by: "OpenAI", mark: OpenAIMark },
  { name: "Cursor", by: "Anysphere", mark: CursorMark },
  { name: "Grok", by: "xAI", mark: GrokMark },
  { name: "Antigravity", by: "Google", mark: AntigravityMark },
] as const;

const SETUP: { id: string; label: string; hint: string; code: string }[] = [
  { id: "claude", label: "Claude Code", hint: "Run in a terminal", code: `claude mcp add --transport http sequitur ${MCP_URL}` },
  { id: "codex", label: "Codex", hint: "Run in a terminal", code: `codex mcp add sequitur --url ${MCP_URL}` },
  {
    id: "antigravity",
    label: "Antigravity",
    hint: "Agent panel, MCP Servers, Manage, View raw config",
    code: `{\n  "mcpServers": {\n    "sequitur": { "serverUrl": "${MCP_URL}" }\n  }\n}`,
  },
  {
    id: "cursor",
    label: "Cursor",
    hint: "~/.cursor/mcp.json, or Settings, MCP, Add new server",
    code: `{\n  "mcpServers": {\n    "sequitur": { "url": "${MCP_URL}" }\n  }\n}`,
  },
  {
    id: "grok",
    label: "Grok",
    hint: "xAI API: add to the request's tools",
    code: `"tools": [{\n  "type": "mcp",\n  "server_label": "sequitur",\n  "server_url": "${MCP_URL}"\n}]`,
  },
  { id: "claude-app", label: "Claude app", hint: "Settings, Connectors, Add custom connector", code: MCP_URL },
];

const STEPS = [
  ["Your agent reads", "Live rounds, every pair’s prices in both worlds, quotes with price impact."],
  ["Your agent prepares", "A ticket link with world, side and stake filled in, simulated for your wallet."],
  ["You sign", "The trade only moves when you approve it in your own wallet. The agent never holds a key."],
] as const;

function SetupCard() {
  const [tab, setTab] = useState(SETUP[0].id);
  const [copied, setCopied] = useState(false);
  const cur = SETUP.find((s) => s.id === tab)!;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(cur.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard blocked: the text stays selectable */
    }
  };
  return (
    <div className="min-w-0 border border-line-strong bg-sheet shadow-[0_30px_80px_rgba(0,0,0,0.35)]">
      <div className="flex items-center gap-3 border-b border-line px-5 py-3.5">
        <McpMark className="h-[18px] w-[18px] text-fg" />
        <span className="font-mono text-[11px] tracking-[0.12em] text-muted">MCP SERVER · NO KEY · READ-ONLY TOOLS</span>
      </div>
      <div className="flex overflow-x-auto border-b border-line" role="tablist">
        {SETUP.map((s) => (
          <button
            key={s.id}
            role="tab"
            aria-selected={s.id === tab}
            onClick={() => { setTab(s.id); setCopied(false); }}
            className={cx(
              "shrink-0 px-4 py-3 text-[13px] transition-colors",
              s.id === tab ? "bg-bg text-fg shadow-[inset_0_-2px_0_var(--color-world-a)]" : "text-faint hover:text-muted"
            )}
          >
            {s.label}
          </button>
        ))}
      </div>
      <div className="p-5">
        <div className="mb-2.5 flex items-center justify-between gap-4">
          <span className="text-[12px] text-faint">{cur.hint}</span>
          <button onClick={copy} className="shrink-0 border border-line-strong px-3 py-1 font-mono text-[11px] tracking-[0.08em] text-muted transition-colors hover:border-muted hover:text-fg">
            {copied ? "COPIED" : "COPY"}
          </button>
        </div>
        <pre className="overflow-x-auto whitespace-pre-wrap break-all bg-bg px-4 py-3.5 font-mono text-[12.5px] leading-relaxed text-fg">{cur.code}</pre>
        <p className="mt-4 text-[13px] leading-relaxed text-muted">
          Then ask: <span className="text-fg">“What’s the live round on Sequitur? Prepare $5 on B YES if A happens.”</span>
        </p>
      </div>
    </div>
  );
}

/** Near the top of the landing page: AI agents over MCP (person signs) and the Telegram bot. */
export function AgentsSection() {
  return (
    <section id="agents" className="relative scroll-mt-20 border-t border-line bg-sheet/50 py-24">
      <div className="wrap">
        <Reveal className="grid grid-cols-[minmax(0,1fr)] gap-12 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-start">
          <div className="min-w-0">
            <Kicker no="New">AI agents · Telegram</Kicker>
            <h2 className="display mt-6 text-[clamp(2.2rem,4.6vw,4rem)]">
              <Words text="Your AI agent trades it." />{" "}
              <span className="rw">
                <span className="serif-i text-world-a" style={{ "--w": 4 } as CSSProperties}>You sign.</span>
              </span>
            </h2>
            <p className="rv mt-6 max-w-[36rem] text-[16px] leading-relaxed text-muted" style={{ "--d": 3 } as CSSProperties}>
              Sequitur runs a Model Context Protocol server. Claude, Codex, Cursor, Grok, Antigravity or any MCP client can read the
              markets, quote a trade and prepare it for your wallet. Nothing moves until you approve it.
            </p>

            <div className="rv mt-9 grid grid-cols-3 gap-px border border-line bg-line sm:grid-cols-5" style={{ "--d": 4 } as CSSProperties}>
              {AGENTS.map(({ name, by, mark: Mark }) => (
                <div key={name} className="flex flex-col items-start gap-3.5 bg-bg p-4">
                  <Mark className="h-9 w-9 shrink-0 text-fg" />
                  <div className="min-w-0 max-w-full">
                    <div className="truncate text-[16px] tracking-[-0.02em]">{name}</div>
                    <div className="font-mono text-[10.5px] tracking-[0.12em] text-faint">{by.toUpperCase()}</div>
                  </div>
                </div>
              ))}
              <div className="flex flex-col items-start gap-3.5 bg-bg p-4 sm:hidden">
                <McpMark className="h-9 w-9 shrink-0 text-faint" />
                <div className="text-[13px] leading-tight text-muted">Any MCP client</div>
              </div>
            </div>
            <div className="rv mt-2 font-mono text-[11px] tracking-[0.08em] text-faint" style={{ "--d": 5 } as CSSProperties}>
              AND ANY OTHER MCP CLIENT: WINDSURF, VS CODE, YOUR OWN
            </div>

            <ol className="rv mt-9 grid gap-5 sm:grid-cols-3" style={{ "--d": 6 } as CSSProperties}>
              {STEPS.map(([t, b], i) => (
                <li key={t} className="border-t border-line pt-4">
                  <div className="font-mono text-[11px] text-world-a">0{i + 1}</div>
                  <div className="mt-2 text-[15px] text-fg">{t}</div>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{b}</p>
                </li>
              ))}
            </ol>
          </div>

          <div className="rv flex min-w-0 flex-col gap-4" style={{ "--d": 4 } as CSSProperties}>
            <SetupCard />
            <div className="flex flex-wrap gap-3">
              <Link href="/docs/agents" className="inline-flex h-11 items-center gap-2 bg-paper px-5 text-[14px] font-medium text-ink transition-colors hover:opacity-90">
                Agent docs and tools
              </Link>
              <a
                href={`https://t.me/${BOT}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-11 items-center gap-2 border border-line-strong px-5 text-[14px] text-fg transition-colors hover:border-muted"
              >
                Open @{BOT} in Telegram
              </a>
            </div>
            <p className="text-[13px] leading-relaxed text-muted">
              The Telegram bot posts every new live round, opens Sequitur inside Telegram and signs with the Solflare app on
              your phone. <Link href="/docs/telegram" className="u-link text-fg">How it works</Link>
            </p>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/** A one-line pointer for the hero: the three agent marks and a link down to #agents. */
export function AgentsPill() {
  return (
    <a
      href="#agents"
      className="group inline-flex max-w-full items-center gap-3 border border-line-strong bg-sheet/80 py-2 pl-3 pr-4 text-[13px] text-muted backdrop-blur transition-colors hover:border-muted hover:text-fg"
    >
      <span className="flex shrink-0 items-center gap-1.5">
        {AGENTS.map(({ name, mark: Mark }) => (
          <Mark key={name} className="h-[18px] w-[18px] text-fg" />
        ))}
      </span>
      <span className="truncate">
        <span className="text-fg">New:</span> trade from Claude, Codex, Cursor, Grok or Antigravity over MCP
      </span>
      <span aria-hidden className="text-faint transition-transform group-hover:translate-x-0.5">→</span>
    </a>
  );
}
