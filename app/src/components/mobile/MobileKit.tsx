"use client";

// Phone-only pieces of the app shell (≤ 900px): the bottom bar, list rows and the
// one action card. Desktop never renders them (`desk:hidden`).
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { ChevronMark, NavGlyph, type NavMark } from "../glyphs";
import { cx } from "../ui";

export const PHONE_QUERY = "(max-width: 900px)";

const TABS: { href: string; label: string; mark: NavMark }[] = [
  { href: "/today", label: "Today", mark: "today" },
  { href: "/markets", label: "Markets", mark: "markets" },
  { href: "/portfolio", label: "Portfolio", mark: "portfolio" },
  { href: "/launch", label: "Launch", mark: "launch" },
  { href: "/more", label: "More", mark: "more" },
];

export function BottomNav() {
  const pathname = usePathname();
  // Changing tab starts at the top of the new screen.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [pathname]);
  return (
    <nav aria-label="App" className="safe-bottom fixed inset-x-0 bottom-0 z-[45] grid grid-cols-5 border-t border-line bg-bg/92 backdrop-blur-md desk:hidden">
      {TABS.map((t) => {
        const active = pathname === t.href || pathname.startsWith(`${t.href}/`);
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={cx(
              "press relative flex flex-col items-center gap-1 pb-2 pt-2.5 font-mono text-[9.5px] uppercase tracking-[0.12em]",
              active ? "text-fg" : "text-faint"
            )}
          >
            <span className={cx("absolute inset-x-[24%] -top-px h-[2px] origin-center bg-world-a transition-transform duration-200", active ? "scale-x-100" : "scale-x-0")} />
            <NavGlyph name={t.mark} active={active} />
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Today and More exist only on phones: a wide window goes to Markets instead of a blank page. */
export function usePhoneOnly() {
  const router = useRouter();
  useEffect(() => {
    const mq = window.matchMedia(PHONE_QUERY);
    const check = () => !mq.matches && router.replace("/markets");
    check();
    mq.addEventListener("change", check);
    return () => mq.removeEventListener("change", check);
  }, [router]);
}

// ---------------------------------------------------------------- rows

export function RowGroup({ title, action, children }: { title?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-2">
      {(title || action) && (
        <div className="flex items-baseline justify-between px-0.5">
          {title && <h2 className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-faint">{title}</h2>}
          {action}
        </div>
      )}
      <div className="divide-y divide-line border border-line bg-panel">{children}</div>
    </section>
  );
}

type RowProps = {
  icon: ReactNode;
  title: ReactNode;
  line?: ReactNode;
  aside?: ReactNode;
  href?: string;
  external?: boolean;
  onClick?: () => void;
  disabled?: boolean;
};

/** One tappable row: icon square, title, one plain line, chevron. The whole row is the target. */
export function ListRow({ icon, title, line, aside, href, external, onClick, disabled }: RowProps) {
  const body = (
    <>
      <span className="grid h-10 w-10 shrink-0 place-items-center border border-line-strong text-muted">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14.5px] text-fg">{title}</span>
        {line && <span className="mt-0.5 line-clamp-2 block text-[12.5px] leading-snug text-muted">{line}</span>}
      </span>
      {aside && <span className="shrink-0 text-right text-[13px] tabular-nums">{aside}</span>}
      <ChevronMark className="text-faint" />
    </>
  );
  const cls = "press flex min-h-[68px] w-full items-center gap-3.5 px-3.5 py-3 text-left disabled:opacity-50";
  if (href && external) return <a href={href} target="_blank" rel="noreferrer" className={cls}>{body}</a>;
  if (href) return <Link href={href} className={cls}>{body}</Link>;
  return <button type="button" onClick={onClick} disabled={disabled} className={cls}>{body}</button>;
}

// ---------------------------------------------------------------- the one action card

export function ActionCard({ kicker, title, children, primary, secondary, tone }: {
  kicker: string;
  title: ReactNode;
  children?: ReactNode;
  primary?: { label: string; onClick?: () => void; href?: string; disabled?: boolean };
  secondary?: { label: string; onClick?: () => void; href?: string };
  tone?: "done";
}) {
  const btn = (b: { label: string; onClick?: () => void; href?: string; disabled?: boolean }, main: boolean) => {
    const cls = cx(
      "press inline-flex min-h-[46px] items-center justify-center px-5 text-[14px] font-medium",
      main ? "flex-1 bg-paper text-ink" : "border border-line-strong text-fg"
    );
    return b.href ? (
      <Link href={b.href} className={cls}>{b.label}</Link>
    ) : (
      <button type="button" onClick={b.onClick} disabled={b.disabled} className={cx(cls, "disabled:opacity-50")}>{b.label}</button>
    );
  };
  return (
    <section className={cx("relative border bg-panel px-4 pb-4 pt-4", tone === "done" ? "border-yes/40" : "border-line-strong")}>
      <span className="pointer-events-none absolute -left-px -top-px h-3 w-3 border-l border-t border-world-a" />
      <span className="pointer-events-none absolute -bottom-px -right-px h-3 w-3 border-b border-r border-world-n" />
      <div className={cx("font-mono text-[10.5px] uppercase tracking-[0.14em]", tone === "done" ? "text-yes" : "text-world-a")}>{kicker}</div>
      <h2 className="display mt-2.5 text-[25px] leading-[1.1]">{title}</h2>
      {children && <div className="mt-2 text-[13.5px] leading-relaxed text-muted">{children}</div>}
      {(primary || secondary) && (
        <div className="mt-4 flex gap-2">
          {primary && btn(primary, true)}
          {secondary && btn(secondary, !primary)}
        </div>
      )}
    </section>
  );
}
