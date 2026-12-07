"use client";

// Runs on every app page when the tab is the Telegram Mini App:
//   - Telegram chrome: ready, full height, header colour, the Back button;
//   - the "Open Solflare" sheet the Solflare-app adapter asks for (Telegram only
//     opens outside links from a tap);
//   - Solflare's answer when Telegram reopened the Mini App with it (/tg left
//     it in sessionStorage): a sent transaction is confirmed here.
import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useConnection } from "@solana/wallet-adapter-react";
import { inTelegram, loadTelegramSdk, openExternal, takeResult } from "../../lib/tg/client";
import { SOLFLARE_CANCEL, SOLFLARE_DONE, SOLFLARE_OPEN, type SolflareOpenDetail } from "../../lib/tg/solflare-adapter";
import { useActivity, useMarketData } from "../Providers";
import { CloseButton, Overlay, useMounted } from "../WalletKit";
import { Button } from "../ui";

const TOP_LEVEL = new Set(["/today", "/markets", "/portfolio", "/launch", "/more"]);

function hex(rgb: string) {
  const m = rgb.match(/\d+/g);
  return m && m.length >= 3 ? `#${m.slice(0, 3).map((v) => Number(v).toString(16).padStart(2, "0")).join("")}` : null;
}

export function TelegramBridge() {
  const mounted = useMounted();
  return mounted && inTelegram() ? <Bridge /> : null;
}

function Bridge() {
  const router = useRouter();
  const pathname = usePathname();
  const { connection } = useConnection();
  const activity = useActivity();
  const { bump } = useMarketData();
  const [sheet, setSheet] = useState<(SolflareOpenDetail & { opened: boolean }) | null>(null);

  // Telegram chrome.
  useEffect(() => {
    loadTelegramSdk().then((w) => {
      if (!w) return;
      w.ready();
      w.expand();
      const bg = hex(getComputedStyle(document.body).backgroundColor);
      if (bg) {
        try {
          w.setHeaderColor?.(bg);
          w.setBackgroundColor?.(bg);
        } catch {
          // older Telegram clients
        }
      }
    });
  }, []);

  useEffect(() => {
    let back: (() => void) | null = null;
    loadTelegramSdk().then((w) => {
      const b = w?.BackButton;
      if (!b) return;
      if (TOP_LEVEL.has(pathname)) return b.hide();
      back = () => router.back();
      b.onClick(back);
      b.show();
    });
    return () => {
      if (back) window.Telegram?.WebApp?.BackButton?.offClick(back);
    };
  }, [pathname, router]);

  // Solflare's answer, when Telegram reopened the Mini App with it. Read once per
  // page load (takeResult removes it), and confirmed in the background.
  useEffect(() => {
    const r = takeResult();
    if (!r) return;
    if (r.kind === "error") {
      activity.push({
        state: "error",
        title: "Not approved in Solflare",
        detail: r.code === "4001" ? "You rejected the request in Solflare. Nothing was sent." : `Solflare could not complete the request (code ${r.code}). Nothing was sent.`,
      });
      return;
    }
    const id = activity.push({ state: "pending", title: "Signed in Solflare", detail: "Confirming on chain", signature: r.signature, phase: "confirm" });
    (async () => {
      for (let i = 0; i < 45; i++) {
        const { value } = await connection.getSignatureStatuses([r.signature], { searchTransactionHistory: true }).catch(() => ({ value: [null] }));
        const s = value[0];
        if (s?.err) return activity.update(id, { state: "error", detail: "The transaction failed on chain" });
        if (s && (s.confirmationStatus === "confirmed" || s.confirmationStatus === "finalized")) {
          bump();
          return activity.update(id, { state: "success", detail: "Confirmed" });
        }
        await new Promise((res) => setTimeout(res, 2000));
      }
      activity.update(id, { state: "error", detail: "Not confirmed yet. Check your portfolio in a minute." });
    })();
    // Runs once per Mini App open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The "Open Solflare" sheet.
  useEffect(() => {
    const onOpen = (e: Event) => setSheet({ ...(e as CustomEvent<SolflareOpenDetail>).detail, opened: false });
    const onDone = () => setSheet(null);
    window.addEventListener(SOLFLARE_OPEN, onOpen);
    window.addEventListener(SOLFLARE_DONE, onDone);
    return () => {
      window.removeEventListener(SOLFLARE_OPEN, onOpen);
      window.removeEventListener(SOLFLARE_DONE, onDone);
    };
  }, []);

  const cancel = useCallback(() => {
    window.dispatchEvent(new Event(SOLFLARE_CANCEL));
    setSheet(null);
  }, []);

  if (!sheet) return null;
  const connect = sheet.kind === "connect";
  return (
    <Overlay onClose={cancel} label={connect ? "Connect Solflare" : "Approve in Solflare"}>
      <div className="flex items-center justify-between border-b border-line px-6 py-4">
        <span className="kicker">Solflare</span>
        <CloseButton onClick={cancel} />
      </div>
      <div className="px-6 pb-6 pt-6">
        <h2 className="display text-[28px] leading-none">
          {connect ? "Connect " : "Approve in "}
          <span className="serif-i text-world-a">Solflare.</span>
        </h2>
        <p className="mt-3 text-[13px] leading-relaxed text-muted">
          {connect
            ? "Solflare opens outside Telegram. Approve the connection there and it brings you back here."
            : "Solflare opens outside Telegram. Check the transaction and approve it; it lands on chain and Sequitur picks it up here."}
        </p>
        {sheet.opened && (
          <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.14em] text-warn">Waiting for Solflare</p>
        )}
        <div className="mt-5 grid gap-2">
          <Button
            variant="primary"
            size="lg"
            onClick={() => {
              openExternal(sheet.url);
              setSheet({ ...sheet, opened: true });
            }}
          >
            {sheet.opened ? "Open Solflare again" : "Open Solflare"}
          </Button>
          <Button variant="ghost" size="lg" onClick={cancel}>
            Cancel
          </Button>
        </div>
      </div>
    </Overlay>
  );
}
