"use client";

// The Telegram Mini App's entry (/tg). Telegram opens it with initData in the
// URL hash and, for t.me/<bot>?startapp=<token> links, a start parameter.
// It marks the tab as a Mini App, applies Solflare's answer or the bot's
// deep link (lib/tg/client decodeStart), then hands over to the regular app.
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  SOLFLARE_APP,
  clearPending,
  decodeStart,
  loadPending,
  loadTelegramSdk,
  markTelegram,
  rememberedBot,
  saveConnection,
  setResult,
} from "../../lib/tg/client";

const BOT_RE = /^[A-Za-z0-9_]{5,32}$/;

export function TgEntry() {
  const router = useRouter();
  const [outside, setOutside] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const q = new URLSearchParams(window.location.search);
      const w = await loadTelegramSdk();
      if (cancelled) return;
      const bot = [q.get("bot"), rememberedBot(), process.env.NEXT_PUBLIC_TG_BOT].find((b) => b && BOT_RE.test(b)) ?? null;
      if (!w?.initData || !bot) {
        setOutside(true);
        return;
      }
      markTelegram(bot);
      w.ready();
      w.expand();

      const token = w.initDataUnsafe.start_param || q.get("tgWebAppStartParam") || q.get("go") || "";
      const action = decodeStart(token);
      const pending = loadPending();
      let target = "/today";
      if (action?.kind === "connected") {
        saveConnection(action.connection);
        // Select the Solflare app adapter so the wallet provider reconnects it.
        localStorage.setItem("walletName", JSON.stringify(SOLFLARE_APP));
        target = pending?.path ?? target;
        clearPending();
      } else if (action?.kind === "sent" || action?.kind === "error") {
        setResult(action.kind === "sent" ? { kind: "sent", signature: action.signature } : { kind: "error", code: action.code });
        target = pending?.path ?? target;
        clearPending();
      } else if (action?.kind === "open") {
        target = action.path;
      }
      router.replace(target);
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  return (
    <main className="flex min-h-dvh items-center justify-center px-6 text-center">
      {outside ? (
        <div className="max-w-sm">
          <h1 className="display text-[28px] leading-tight">
            This page opens <span className="serif-i text-world-a">inside Telegram.</span>
          </h1>
          <p className="mt-3 text-[13.5px] leading-relaxed text-muted">
            It is the entry point of the Sequitur Mini App. In a browser, use the app directly.
          </p>
          <Link href="/markets" className="mt-6 inline-flex h-10 items-center border border-line-strong px-4 text-[13.5px] text-fg hover:bg-raised">
            Open Sequitur
          </Link>
        </div>
      ) : (
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-faint">Opening Sequitur</p>
      )}
    </main>
  );
}
