"use client";

// Docs chrome: top bar, grouped sidebar and the mobile drawer. Active state comes
// from the pathname; every link list derives from DOC_GROUPS in ./nav.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { ForkGlyph, Logo } from "../Logo";
import { HEADER_SECTIONS } from "../site-nav";
import { SiteBackdrop } from "../SiteBackdrop";
import { ThemeToggle } from "../ThemeToggle";
import { ButtonLink, cx } from "../ui";
import { DOC_GROUPS } from "./nav";

/** The landing page's header links, reached from the docs. */
const TOP_LINKS = [
  ...HEADER_SECTIONS.map(([hash, label]) => ({ href: `/${hash}`, label })),
  { href: "/docs", label: "Docs" },
  { href: "/markets", label: "Markets" },
];

function DocsNav({ pathname, className }: { pathname: string; className?: string }) {
  return (
    <nav aria-label="Documentation" className={cx("space-y-7", className)}>
      {DOC_GROUPS.map((g) => (
        <div key={g.label}>
          <div className="mb-2.5 font-mono text-[10.5px] uppercase tracking-[0.2em] text-world-a/80">{g.label}</div>
          <ul className="border-l border-line">
            {g.items.map((d) => {
              const active = pathname === d.href;
              return (
                <li key={d.href}>
                  <Link
                    href={d.href}
                    aria-current={active ? "page" : undefined}
                    className={cx(
                      "-ml-px block border-l px-4 py-[7px] text-[13.5px] leading-snug transition-colors",
                      active
                        ? "border-world-a bg-world-a/[0.07] text-world-a"
                        : "border-transparent text-muted hover:border-line-strong hover:text-fg"
                    )}
                  >
                    {d.title}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function Burger({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Open menu"
      className="inline-flex h-9 w-9 flex-col items-center justify-center gap-[4.5px] border border-line-strong text-fg"
    >
      {[0, 1, 2].map((i) => (
        <span key={i} className="h-px w-4 bg-current" />
      ))}
    </button>
  );
}

function Drawer({ pathname, onClose }: { pathname: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[60] min-[901px]:hidden" role="dialog" aria-modal="true" aria-label="Documentation menu">
      <button type="button" aria-label="Close menu" onClick={onClose} className="modal-in absolute inset-0 bg-black/55" />
      <div className="modal-panel absolute inset-y-0 left-0 flex w-[min(320px,86vw)] flex-col border-r border-line-strong bg-panel">
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-line px-5">
          <span className="flex items-center gap-2.5">
            <ForkGlyph />
            <span className="font-mono text-[10.5px] uppercase tracking-[0.2em] text-muted">Docs</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="font-mono text-[10px] uppercase tracking-[0.14em] text-faint transition-colors hover:text-fg"
          >
            Esc · Close
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-6">
          <DocsNav pathname={pathname} />
          <div className="mt-8 border-t border-line pt-5">
            <div className="mb-2.5 font-mono text-[10.5px] uppercase tracking-[0.2em] text-faint">Sequitur</div>
            <ul className="space-y-1">
              {TOP_LINKS.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="block py-1 text-[13.5px] text-muted hover:text-fg">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="shrink-0 border-t border-line p-4">
          <ButtonLink href="/markets" variant="primary" className="h-10 w-full text-[13.5px]">
            Open the markets
          </ButtonLink>
        </div>
      </div>
    </div>
  );
}

export function DocsShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [openFor, setOpenFor] = useState<string | null>(null);
  // The drawer belongs to the page it was opened on: navigating closes it.
  const open = openFor === pathname;
  const close = useCallback(() => setOpenFor(null), []);

  return (
    <div className="app-sheet relative min-h-screen bg-bg text-fg">
      {/* Reading pages: threads stay in the empty right column on wide screens, none on phones. */}
      <SiteBackdrop quiet minX={0.78} narrowThreads={0} />
      <header className="sticky top-[var(--net-bar,0px)] z-40 border-b border-line bg-bg/85 backdrop-blur-md">
        <div className="wrap-head flex h-16 items-center gap-7">
          <Logo />
          <nav aria-label="Site" className="ml-auto hidden items-center gap-8 text-[13px] text-muted min-[901px]:flex">
            {TOP_LINKS.map((l) => {
              const active = l.href === "/docs";
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  aria-current={active ? "page" : undefined}
                  className={cx("u-link transition-colors hover:text-fg", (active || l.href === "/markets") && "text-fg")}
                >
                  {l.label}
                </Link>
              );
            })}
          </nav>
          <ThemeToggle className="max-[900px]:ml-auto" />
          <div className="min-[901px]:hidden">
            <Burger onClick={() => setOpenFor(pathname)} />
          </div>
        </div>
      </header>

      <div className="wrap relative z-[1] grid gap-12 min-[901px]:grid-cols-[230px_minmax(0,1fr)] lg:gap-16">
        <aside className="hidden min-[901px]:block">
          <div className="sticky top-[calc(4rem+var(--net-bar,0px))] max-h-[calc(100vh-4rem)] overflow-y-auto py-10 pr-2">
            <DocsNav pathname={pathname} />
          </div>
        </aside>
        <div className="min-w-0 py-10 md:py-14">{children}</div>
      </div>

      {open && <Drawer pathname={pathname} onClose={close} />}
    </div>
  );
}
