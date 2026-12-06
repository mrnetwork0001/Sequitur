"use client";

import { useEffect, useRef, useState } from "react";
import type { RoundsPayload } from "../lib/rounds";

/**
 * Live rounds from /api/rounds, polled, with a once-a-second clock in chain
 * time (server `now` plus elapsed local time) for countdowns. Works without
 * the wallet providers, so the landing page can use it.
 */
export function useRounds(pollMs = 5_000) {
  const [data, setData] = useState<RoundsPayload | null>(null);
  const [now, setNow] = useState<number | null>(null);
  const offset = useRef(0);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      try {
        const res = await fetch("/api/rounds", { cache: "no-store" });
        if (res.ok) {
          const body = (await res.json()) as RoundsPayload;
          if (cancelled) return;
          offset.current = body.now - Date.now() / 1000;
          setData(body);
        }
      } catch {
        /* keep the last good payload */
      }
      if (!cancelled) timer = setTimeout(load, pollMs);
    };
    load();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [pollMs]);

  useEffect(() => {
    const tick = () => setNow(Math.floor(Date.now() / 1000 + offset.current));
    tick();
    const t = setInterval(tick, 1_000);
    return () => clearInterval(t);
  }, []);

  return { data, now };
}
