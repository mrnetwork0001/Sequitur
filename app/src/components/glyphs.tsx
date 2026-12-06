// Small marks drawn in the site's own language (hairlines, squares, the fork),
// used in place of a generic icon set.
import { cx } from "./ui";

export type MarkState = "idle" | "pending" | "done" | "error";

/** A 9px status square: outline when idle, ember sweep while pending, filled when done or failed. */
export function StatusMark({ state, className }: { state: MarkState; className?: string }) {
  return (
    <span
      aria-hidden
      className={cx(
        "relative inline-block h-[9px] w-[9px] shrink-0",
        state === "idle" && "border border-line-strong",
        state === "pending" && "status-pending border border-world-a",
        state === "done" && "bg-yes",
        state === "error" && "bg-no",
        className
      )}
    />
  );
}

/** Two half-discs: the filled half is the current theme. Rotates on switch. */
export function ThemeGlyph({ theme }: { theme: "dark" | "light" }) {
  return (
    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 transition-transform duration-500" style={{ transform: `rotate(${theme === "dark" ? 0 : 180}deg)` }} aria-hidden>
      <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.25" />
      <path d="M8 1.75a6.25 6.25 0 0 1 0 12.5z" fill="currentColor" />
    </svg>
  );
}

/** A hairline back mark for breadcrumbs. */
export function BackMark() {
  return (
    <svg viewBox="0 0 12 12" className="h-3 w-3" aria-hidden>
      <path d="M7.5 2.5 4 6l3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="square" />
    </svg>
  );
}

/** A hairline chevron for list rows that open something. */
export function ChevronMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 12 12" className={cx("h-3 w-3 shrink-0", className)} aria-hidden>
      <path d="M4.5 2.5 8 6l-3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="square" />
    </svg>
  );
}

export type NavMark = "today" | "markets" | "portfolio" | "launch" | "more";

/** Bottom-bar marks: the fork for Today, then plain hairline figures. Active state lights the ember stroke. */
export function NavGlyph({ name, active }: { name: NavMark; active?: boolean }) {
  const ink = active ? "var(--color-world-a)" : "currentColor";
  return (
    <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="none" strokeWidth="1.5" strokeLinecap="square" aria-hidden>
      {name === "today" && (
        <>
          <path d="M2.5 12h7" stroke="currentColor" />
          <path d="M9.5 12l5-5.5h7" stroke={ink} />
          <path d="M9.5 12l5 5.5h7" stroke={active ? "var(--color-world-n)" : "currentColor"} strokeDasharray="2.4 2" />
          <rect x="7.6" y="10.1" width="3.8" height="3.8" transform="rotate(45 9.5 12)" fill="currentColor" stroke="none" />
        </>
      )}
      {name === "markets" && (
        <>
          <path d="M3 20.5h18" stroke="currentColor" />
          <path d="M6.5 17V11M12 17V5.5M17.5 17v-8" stroke={ink} />
        </>
      )}
      {name === "portfolio" && (
        <>
          <rect x="3.5" y="4.5" width="17" height="15" stroke="currentColor" />
          <path d="M6.5 15.5l3.5-3.5 3 2.5 4.5-5" stroke={ink} />
        </>
      )}
      {name === "launch" && (
        <>
          <rect x="3.5" y="3.5" width="17" height="17" stroke="currentColor" />
          <path d="M12 8v8M8 12h8" stroke={ink} />
        </>
      )}
      {name === "more" && (
        <>
          <rect x="4" y="10.5" width="3" height="3" fill={ink} stroke="none" />
          <rect x="10.5" y="10.5" width="3" height="3" fill={ink} stroke="none" />
          <rect x="17" y="10.5" width="3" height="3" fill={ink} stroke="none" />
        </>
      )}
    </svg>
  );
}
