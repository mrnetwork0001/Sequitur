// App primitives: drafting-sheet surfaces, hairline rules, mono labels, square corners.
import Link from "next/link";
import { clsx } from "clsx";
import type { ButtonHTMLAttributes, ReactNode } from "react";

export function cx(...args: Parameters<typeof clsx>) {
  return clsx(...args);
}

export function Panel({
  title,
  actions,
  children,
  className,
  bodyClassName,
  tour,
}: {
  title?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  /** Marks the panel as a stop on the guided tour. */
  tour?: string;
}) {
  return (
    <section data-tour={tour} className={cx("border border-line bg-panel", className)}>
      {(title || actions) && (
        <header className="flex h-10 items-center justify-between border-b border-line px-4">
          <h2 className="font-mono text-[10.5px] font-normal uppercase tracking-[0.14em] text-muted">{title}</h2>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={cx(bodyClassName ?? "p-4")}>{children}</div>
    </section>
  );
}

type ButtonVariant = "primary" | "secondary" | "ghost" | "yes" | "no";

export function Button({
  variant = "secondary",
  size = "md",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: "sm" | "md" | "lg" }) {
  return (
    <button
      {...props}
      className={cx(
        "inline-flex items-center justify-center gap-1.5 rounded-[2px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40",
        size === "sm" && "h-7 px-2.5 text-[12px]",
        size === "md" && "h-8 px-3 text-[12.5px]",
        size === "lg" && "h-10 px-4 text-[13.5px]",
        variant === "primary" && "bg-paper text-ink hover:opacity-90",
        variant === "secondary" && "border border-line-strong bg-transparent text-fg hover:border-muted hover:bg-raised",
        variant === "ghost" && "text-muted hover:bg-raised hover:text-fg",
        variant === "yes" && "border border-yes/50 bg-yes/10 text-yes hover:bg-yes/20",
        variant === "no" && "border border-no/50 bg-no/10 text-no hover:bg-no/20",
        className
      )}
    />
  );
}

export function ButtonLink({ href, children, variant = "secondary", className }: {
  href: string;
  children: ReactNode;
  variant?: "primary" | "secondary" | "ghost";
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cx(
        "inline-flex h-8 items-center justify-center gap-1.5 rounded-[2px] px-3 text-[12.5px] font-medium transition-colors",
        variant === "primary" && "bg-paper text-ink hover:opacity-90",
        variant === "secondary" && "border border-line-strong text-fg hover:border-muted hover:bg-raised",
        variant === "ghost" && "text-muted hover:text-fg",
        className
      )}
    >
      {children}
    </Link>
  );
}

/** Two- or three-way toggle. */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode; tone?: "yes" | "no" }[];
  className?: string;
}) {
  return (
    <div className={cx("grid gap-px border border-line-strong bg-line-strong", className)} style={{ gridTemplateColumns: `repeat(${options.length}, minmax(max-content, 1fr))` }}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            aria-pressed={active}
            className={cx(
              "h-8 whitespace-nowrap px-3 text-[12.5px] font-medium transition-colors",
              !active && "bg-panel text-muted hover:text-fg",
              active && !o.tone && "bg-paper text-ink",
              active && o.tone === "yes" && "bg-panel text-yes shadow-[inset_0_-2px_0_var(--color-yes)]",
              active && o.tone === "no" && "bg-panel text-no shadow-[inset_0_-2px_0_var(--color-no)]"
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Stat({ label, value, sub, tone }: {
  label: ReactNode;
  value: ReactNode;
  sub?: ReactNode;
  tone?: "yes" | "no" | "muted";
}) {
  return (
    <div className="min-w-0">
      <div className="truncate font-mono text-[10px] uppercase tracking-[0.14em] text-faint">{label}</div>
      <div
        className={cx(
          "mt-1 truncate text-[18px] font-light tracking-[-0.01em] tabular-nums",
          tone === "yes" && "text-yes",
          tone === "no" && "text-no",
          tone === "muted" && "text-muted"
        )}
      >
        {value}
      </div>
      {sub && <div className="truncate text-[11.5px] text-muted tabular-nums">{sub}</div>}
    </div>
  );
}

/** Label / value row for quotes and details. */
export function Row({ label, value, strong, tone }: {
  label: ReactNode;
  value: ReactNode;
  strong?: boolean;
  tone?: "yes" | "no" | "muted";
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-[3px]">
      <span className="text-muted">{label}</span>
      <span
        className={cx(
          "text-right tabular-nums",
          strong && "font-medium text-fg",
          tone === "yes" && "text-yes",
          tone === "no" && "text-no",
          tone === "muted" && "text-muted"
        )}
      >
        {value}
      </span>
    </div>
  );
}

export function Tag({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "yes" | "no" | "warn" | "accent" }) {
  return (
    <span
      className={cx(
        "inline-flex h-[18px] items-center px-1.5 font-mono text-[9.5px] uppercase tracking-[0.12em]",
        tone === "neutral" && "text-muted ring-1 ring-inset ring-line-strong",
        tone === "yes" && "text-yes ring-1 ring-inset ring-yes/45",
        tone === "no" && "text-no ring-1 ring-inset ring-no/45",
        tone === "warn" && "text-warn ring-1 ring-inset ring-warn/45",
        tone === "accent" && "text-world-a ring-1 ring-inset ring-world-a/50"
      )}
    >
      {children}
    </span>
  );
}

export function Field({ label, hint, children }: { label: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <span className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted">{label}</span>
        {hint && <span className="text-[11.5px] text-faint">{hint}</span>}
      </div>
      {children}
    </label>
  );
}

export const inputClass =
  "h-8 w-full rounded-[2px] border border-line-strong bg-bg px-2.5 text-[13px] text-fg tabular-nums placeholder:text-faint focus:border-accent focus:outline-none";

export function Empty({ title, children, art }: { title: ReactNode; children?: ReactNode; art?: ReactNode }) {
  return (
    <div className="px-4 py-10 text-center">
      {art}
      <div className="text-[16px] font-light text-fg">{title}</div>
      {children && <div className="mx-auto mt-1.5 max-w-md text-muted">{children}</div>}
    </div>
  );
}

/** Thin horizontal probability bar. */
export function Bar({ value, tone = "accent" }: { value: number; tone?: "accent" | "yes" | "no" | "muted" | "a" | "n" }) {
  return (
    <div className="h-[3px] w-full overflow-hidden bg-line">
      <div
        className={cx(
          "h-full",
          tone === "accent" && "bg-accent",
          tone === "yes" && "bg-yes",
          tone === "no" && "bg-no",
          tone === "muted" && "bg-faint",
          tone === "a" && "bg-world-a",
          tone === "n" && "bg-world-n"
        )}
        style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }}
      />
    </div>
  );
}

export function ExternalLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={cx("text-muted underline decoration-line-strong underline-offset-2 hover:text-fg", className)}>
      {children}
    </a>
  );
}
