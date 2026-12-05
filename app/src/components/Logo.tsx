import Link from "next/link";

/** The fork: one stake splits into two worlds. Solid ember = A happens, dashed tide = it doesn't. */
export function ForkGlyph({ size = 18, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden className={className}>
      <path d="M1.5 10H7.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" />
      <path d="M7.5 10L12 5.5H18.5" stroke="var(--color-world-a)" strokeWidth="1.5" fill="none" strokeLinecap="square" />
      <path d="M7.5 10L12 14.5H18.5" stroke="var(--color-world-n)" strokeWidth="1.5" fill="none" strokeDasharray="2 1.6" />
      <rect x="5.9" y="8.4" width="3.2" height="3.2" transform="rotate(45 7.5 10)" fill="currentColor" />
    </svg>
  );
}

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2 text-[15px] font-medium tracking-[-0.02em] text-fg">
      <ForkGlyph />
      <span>
        Sequitur
      </span>
    </Link>
  );
}
