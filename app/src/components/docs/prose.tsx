// Server-side prose primitives for the docs, so each page is plain JSX with no client JS.
import Link from "next/link";
import type { ReactNode } from "react";
import { cx } from "../ui";
import { docByHref, docGroupOf, docNeighbours } from "./nav";
import { explorer } from "./facts";

export function DocArticle({
  href,
  title,
  accent,
  lead,
  children,
}: {
  href: string;
  title: ReactNode;
  /** Optional Newsreader italic tail on the title. */
  accent?: ReactNode;
  lead: ReactNode;
  children: ReactNode;
}) {
  const { prev, next } = docNeighbours(href);
  docByHref(href); // throws at build time if the page is missing from the nav
  return (
    <article className="max-w-[760px] text-[15px] leading-[1.75] text-muted">
      <div className="kicker">{docGroupOf(href)}</div>
      <h1 className="display mt-4 text-[clamp(2.2rem,5vw,3.25rem)] text-fg">
        {title}
        {accent && (
          <>
            {" "}
            <span className="serif-i text-world-a">{accent}</span>
          </>
        )}
      </h1>
      <div className="mt-7 text-[17px] leading-[1.7] text-muted [&_strong]:font-medium [&_strong]:text-fg">{lead}</div>
      {children}
      <nav aria-label="Pager" className="mt-20 grid gap-px border border-line bg-line sm:grid-cols-2">
        {prev ? (
          <Link href={prev.href} className="group bg-bg px-5 py-4 transition-colors hover:bg-panel">
            <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-faint">Previous</div>
            <div className="mt-1.5 text-[15px] text-fg group-hover:text-world-a">{prev.title}</div>
          </Link>
        ) : (
          <div className="hidden bg-bg sm:block" />
        )}
        {next ? (
          <Link href={next.href} className="group bg-bg px-5 py-4 text-right transition-colors hover:bg-panel">
            <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-faint">Next</div>
            <div className="mt-1.5 text-[15px] text-fg group-hover:text-world-a">{next.title}</div>
          </Link>
        ) : (
          <div className="hidden bg-bg sm:block" />
        )}
      </nav>
    </article>
  );
}

export function H2({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2 id={id} className="mt-14 scroll-mt-24 border-t border-line pt-10 text-[24px] font-normal leading-tight tracking-[-0.02em] text-fg">
      {children}
    </h2>
  );
}

export function H3({ children }: { children: ReactNode }) {
  return <h3 className="mt-8 text-[16.5px] font-medium tracking-[-0.01em] text-fg">{children}</h3>;
}

export function P({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx("mt-4", className)}>{children}</p>;
}

/** Strong text in the primary ink. */
export function B({ children }: { children: ReactNode }) {
  return <strong className="font-medium text-fg">{children}</strong>;
}

export function A({ href, children }: { href: string; children: ReactNode }) {
  const external = /^https?:\/\//.test(href);
  const cls = "text-world-a underline decoration-world-a/35 underline-offset-[3px] transition-colors hover:decoration-world-a [overflow-wrap:anywhere]";
  return external ? (
    <a href={href} target="_blank" rel="noreferrer" className={cls}>
      {children}
    </a>
  ) : (
    <Link href={href} className={cls}>
      {children}
    </Link>
  );
}

/** Inline code. */
export function C({ children }: { children: ReactNode }) {
  return (
    <code className="border border-line bg-raised/70 px-[5px] py-px font-mono text-[0.86em] text-fg [overflow-wrap:anywhere]">{children}</code>
  );
}

export function UL({ children }: { children: ReactNode }) {
  return <ul className="mt-4 space-y-2 [&>li]:relative [&>li]:pl-5 [&>li]:before:absolute [&>li]:before:left-0 [&>li]:before:top-[0.8em] [&>li]:before:h-px [&>li]:before:w-2.5 [&>li]:before:bg-line-strong">{children}</ul>;
}

export function OL({ children }: { children: ReactNode }) {
  return (
    <ol className="mt-4 space-y-2.5 [counter-reset:doc] [&>li]:relative [&>li]:pl-9 [&>li]:[counter-increment:doc] [&>li]:before:absolute [&>li]:before:left-0 [&>li]:before:top-[0.3em] [&>li]:before:font-mono [&>li]:before:text-[11px] [&>li]:before:tracking-[0.1em] [&>li]:before:text-world-a [&>li]:before:content-[counter(doc,decimal-leading-zero)]">
      {children}
    </ol>
  );
}

/** Two-column label / value list ("Where everything lives"). */
export function KV({ rows }: { rows: [ReactNode, ReactNode][] }) {
  return (
    <div className="mt-6 border-t border-line">
      {rows.map(([k, v], i) => (
        <div key={i} className="grid gap-1 border-b border-line py-3 text-[14px] sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] sm:gap-6 sm:px-3">
          <div className="text-muted">{k}</div>
          <div className="min-w-0 text-fg [overflow-wrap:anywhere]">{v}</div>
        </div>
      ))}
    </div>
  );
}

/** A table that scrolls inside itself on narrow screens. */
export function Table({ head, rows, min = 560, className }: { head: ReactNode[]; rows: ReactNode[][]; min?: number; className?: string }) {
  return (
    <div className={cx("mt-6 overflow-x-auto border border-line bg-panel/60", className)}>
      <table className="w-full border-collapse text-left text-[13.5px] leading-relaxed" style={{ minWidth: min }}>
        <thead>
          <tr className="border-b border-line">
            {head.map((h, i) => (
              <th key={i} className="px-3.5 py-2.5 align-bottom font-mono text-[10px] font-normal uppercase tracking-[0.14em] text-faint">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-line align-top last:border-0">
              {r.map((c, j) => (
                <td key={j} className={cx("px-3.5 py-2.5", j === 0 ? "text-fg" : "text-muted")}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Callout({ label = "Note", tone = "a", children }: { label?: string; tone?: "a" | "n" | "warn"; children: ReactNode }) {
  return (
    <aside
      className={cx(
        "mt-8 border-l-2 px-5 py-4 text-[14.5px] leading-relaxed",
        tone === "a" && "border-world-a bg-world-a/[0.05]",
        tone === "n" && "border-world-n bg-world-n/[0.05]",
        tone === "warn" && "border-warn bg-warn/[0.06]"
      )}
    >
      <div
        className={cx(
          "font-mono text-[10px] uppercase tracking-[0.18em]",
          tone === "a" && "text-world-a",
          tone === "n" && "text-world-n",
          tone === "warn" && "text-warn"
        )}
      >
        {label}
      </div>
      <div className="mt-1.5 text-muted [&_p]:mt-2 [&_p:first-child]:mt-0">{children}</div>
    </aside>
  );
}

export function Pre({ children, label }: { children: string; label?: string }) {
  return (
    <div className="mt-5 border border-line bg-panel">
      {label && <div className="border-b border-line px-4 py-2 font-mono text-[10px] uppercase tracking-[0.16em] text-faint">{label}</div>}
      <pre className="overflow-x-auto px-4 py-3.5 font-mono text-[12.5px] leading-[1.7] text-fg">{children}</pre>
    </div>
  );
}

/** Numbered stage cards for a loop. */
export function Stages({ items }: { items: { title: ReactNode; body: ReactNode }[] }) {
  return (
    <div className="mt-6 grid gap-px border border-line bg-line sm:grid-cols-2">
      {items.map((s, i) => (
        <div key={i} className="bg-bg p-5">
          <div className="font-mono text-[11px] tracking-[0.12em] text-world-a">{String(i + 1).padStart(2, "0")}</div>
          <div className="mt-3 text-[16px] tracking-[-0.01em] text-fg">{s.title}</div>
          <div className="mt-1.5 text-[14px] leading-relaxed text-muted">{s.body}</div>
        </div>
      ))}
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="border border-line-strong bg-raised px-1.5 py-px font-mono text-[11px] text-fg">{children}</kbd>;
}

/** A devnet account or transaction, linked to Solana Explorer. */
export function Addr({ value, kind = "address", short = false }: { value: string; kind?: "address" | "tx"; short?: boolean }) {
  return (
    <a
      href={explorer(value, kind)}
      target="_blank"
      rel="noreferrer"
      title={value}
      className="font-mono text-[0.88em] text-world-a underline decoration-world-a/30 underline-offset-[3px] hover:decoration-world-a [overflow-wrap:anywhere]"
    >
      {short ? `${value.slice(0, 4)}…${value.slice(-4)}` : value}
    </a>
  );
}

/** HTTP method tag. */
export function Method({ children }: { children: "GET" | "POST" }) {
  return (
    <span className={cx("inline-flex h-[18px] items-center px-1.5 font-mono text-[9.5px] tracking-[0.12em] ring-1 ring-inset", children === "GET" ? "text-world-n ring-world-n/50" : "text-world-a ring-world-a/50")}>
      {children}
    </span>
  );
}
