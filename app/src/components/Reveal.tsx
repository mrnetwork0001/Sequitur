"use client";

import { Fragment, useEffect, useRef, type CSSProperties, type ElementType, type ReactNode } from "react";

/** Adds `.in` once the element scrolls into view; CSS in globals.css does the rest. */
export function Reveal({
  as: Tag = "div",
  children,
  className,
  style,
  id,
  threshold = 0.18,
}: {
  as?: ElementType;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  id?: string;
  threshold?: number;
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      el.classList.add("in");
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add("in");
            io.unobserve(e.target);
          }
        }
      },
      { threshold, rootMargin: "0px 0px -6% 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [threshold]);
  return (
    <Tag ref={ref} className={className} style={style} id={id}>
      {children}
    </Tag>
  );
}

/** "02 · The mechanism" that types in, then draws a hairline. */
export function Kicker({ no, children, className }: { no?: string; children: ReactNode; className?: string }) {
  return (
    <div className={`rv-kicker kicker ${className ?? ""}`}>
      <span>
        {no && <span className="text-world-a">{no}</span>}
        {no && <span className="mx-2 text-faint">·</span>}
        {children}
      </span>
      <i aria-hidden />
    </div>
  );
}

/** Splits a line into words that rise from masks. `start` offsets the stagger. */
export function Words({ text, start = 0, className }: { text: string; start?: number; className?: string }) {
  return (
    <>
      {text.split(" ").map((w, i, all) => (
        <Fragment key={`${w}-${i}`}>
          <span className="rw">
            <span className={className} style={{ "--w": start + i } as CSSProperties}>
              {w}
            </span>
          </span>
          {i < all.length - 1 ? " " : null}
        </Fragment>
      ))}
    </>
  );
}
