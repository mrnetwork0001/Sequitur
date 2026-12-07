// One source for the docs navigation: the sidebar, the mobile drawer, the pager
// and the reading order all derive from DOC_GROUPS.

export interface DocLink {
  href: string;
  title: string;
  blurb: string;
}

export interface DocGroup {
  label: string;
  items: DocLink[];
}

export const DOC_GROUPS: DocGroup[] = [
  {
    label: "Getting started",
    items: [
      { href: "/docs", title: "Welcome to Sequitur", blurb: "what it is and where everything lives" },
      { href: "/docs/how-it-works", title: "How it works", blurb: "the loop, and one real trade from split to settlement" },
    ],
  },
  {
    label: "The product",
    items: [
      { href: "/docs/trading", title: "Trading and the refund", blurb: "what you sign, what pays, and why the refund is exact" },
      { href: "/docs/price-impact", title: "Price-impact guard", blurb: "how the ticket stops an order from eating a thin pool" },
      { href: "/docs/portfolio", title: "Portfolio and P&L", blurb: "positions and P&L rebuilt from your own transactions" },
      { href: "/docs/share-cards", title: "Share cards", blurb: "a result as an image and a link, built from chain data" },
      { href: "/docs/launch", title: "Launching a pair", blurb: "creating the markets, including Pyth price conditions" },
      { href: "/docs/autopilot", title: "Autopilot", blurb: "the keeper, the resolver and their on-chain memo log" },
    ],
  },
  {
    label: "Build",
    items: [
      { href: "/docs/api", title: "HTTP API", blurb: "every server route, with requests and responses" },
      { href: "/docs/agents", title: "AI agents (MCP)", blurb: "an MCP server agents use to find and prepare trades you sign" },
      { href: "/docs/telegram", title: "Telegram bot and Mini App", blurb: "the bot, the Mini App, and signing through the Solflare app" },
      { href: "/docs/self-hosting", title: "Self-hosting and deployment", blurb: "env vars, the devnet build, bots and what bites" },
    ],
  },
  {
    label: "Trust",
    items: [{ href: "/docs/limits", title: "Limits and FAQ", blurb: "what is real, what is test, and what is not done" }],
  },
];

export const DOC_ORDER: DocLink[] = DOC_GROUPS.flatMap((g) => g.items);

export function docByHref(href: string): DocLink {
  const d = DOC_ORDER.find((x) => x.href === href);
  if (!d) throw new Error(`No docs page for ${href}`);
  return d;
}

export function docGroupOf(href: string): string {
  return DOC_GROUPS.find((g) => g.items.some((i) => i.href === href))?.label ?? "";
}

export function docNeighbours(href: string): { prev: DocLink | null; next: DocLink | null } {
  const i = DOC_ORDER.findIndex((d) => d.href === href);
  return { prev: i > 0 ? DOC_ORDER[i - 1] : null, next: i >= 0 && i < DOC_ORDER.length - 1 ? DOC_ORDER[i + 1] : null };
}
