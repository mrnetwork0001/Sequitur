"use client";

// Share cards: a wallet's result on one pair as an image with its own link.
// The image and the numbers are built on the server from on-chain data only
// (see lib/card.ts), so what is shared is what happened.
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { cardImagePath, cardPath, cardText, isLive, KIND_COPY, signedMoney, type CardData } from "../lib/card-shared";
import { CloseButton, Overlay, useMounted } from "./WalletKit";
import { Button, cx } from "./ui";

// ---------------------------------------------------------------- open from anywhere

type Request = { pairId: number; version?: string } | null;
let request: Request = null;
const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => (listeners.add(cb), () => listeners.delete(cb));

export function openShareCard(pairId: number, version?: string) {
  request = { pairId, version };
  listeners.forEach((l) => l());
}

function closeShareCard() {
  request = null;
  listeners.forEach((l) => l());
}

function currentTheme(): "dark" | "light" {
  return typeof document !== "undefined" && document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

// ---------------------------------------------------------------- actions

export function ShareActions({ wallet, pairId, card, version, theme, className }: {
  wallet: string;
  pairId: number;
  card: CardData | null;
  version?: string;
  theme?: "dark" | "light";
  className?: string;
}) {
  const [note, setNote] = useState<string | null>(null);
  const flash = (s: string) => {
    setNote(s);
    setTimeout(() => setNote((n) => (n === s ? null : n)), 1800);
  };
  const pageUrl = () => `${window.location.origin}${cardPath(wallet, pairId)}`;
  const imageUrl = () => `${window.location.origin}${cardImagePath(wallet, pairId, { theme: theme ?? currentTheme(), version })}`;
  const mounted = useMounted();
  const canCopyImage = mounted && "ClipboardItem" in window && !!navigator.clipboard?.write;

  const download = async () => {
    try {
      const blob = await fetch(imageUrl()).then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))));
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `sequitur-pair-${pairId}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } catch {
      flash("Download failed");
    }
  };
  const copyImage = async () => {
    try {
      // Passing the promise keeps Safari's user-gesture requirement satisfied.
      const blob = fetch(imageUrl()).then((r) => r.blob());
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      flash("Image copied");
    } catch {
      flash("Copy not allowed here");
    }
  };
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(pageUrl());
      flash("Link copied");
    } catch {
      flash(pageUrl());
    }
  };
  const post = () => {
    const text = card ? cardText(card) : "My conditional trade on Sequitur.";
    const u = new URL("https://x.com/intent/post");
    u.searchParams.set("text", text);
    u.searchParams.set("url", pageUrl());
    window.open(u.toString(), "_blank", "noopener,noreferrer");
  };

  return (
    <div className={cx("flex flex-wrap items-center gap-2", className)}>
      <Button variant="primary" size="md" onClick={post} disabled={!card}>Post on X</Button>
      {canCopyImage && <Button size="md" onClick={copyImage} disabled={!card}>Copy image</Button>}
      <Button size="md" onClick={download} disabled={!card}>Download PNG</Button>
      <Button size="md" onClick={copyLink} disabled={!card}>Copy link</Button>
      <span aria-live="polite" className="ml-1 font-mono text-[10.5px] uppercase tracking-[0.14em] text-world-a">{note}</span>
    </div>
  );
}

// ---------------------------------------------------------------- modal

export function ShareCardHost() {
  const req = useSyncExternalStore(subscribe, () => request, () => null);
  const { publicKey } = useWallet();
  const mounted = useMounted();
  if (!mounted || !req || !publicKey) return null;
  return <ShareCardModal key={`${req.pairId}:${req.version ?? ""}`} wallet={publicKey.toBase58()} pairId={req.pairId} version={req.version} />;
}

function ShareCardModal({ wallet, pairId, version }: { wallet: string; pairId: number; version?: string }) {
  const [theme] = useState(currentTheme);
  const [card, setCard] = useState<CardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const close = useCallback(() => closeShareCard(), []);

  useEffect(() => {
    let cancelled = false;
    const q = new URLSearchParams({ format: "json" });
    if (version) q.set("v", version.slice(0, 16));
    fetch(`/api/card/${wallet}/${pairId}?${q}`)
      .then(async (r) => {
        if (cancelled) return;
        if (r.status === 404) return setError("This wallet has no trades on this pair yet.");
        if (!r.ok) return setError("Couldn’t build the card. Try again in a moment.");
        setCard(await r.json());
      })
      .catch(() => !cancelled && setError("Couldn’t reach the server."));
    return () => {
      cancelled = true;
    };
  }, [wallet, pairId, version]);

  return (
    <Overlay onClose={close} label="Share card" wide>
      <div className="flex items-center justify-between border-b border-line px-6 py-4">
        <span className="kicker">Trade card · pair #{pairId}</span>
        <CloseButton onClick={close} />
      </div>
      <div className="px-6 pt-5">
        <h2 className="display text-[28px] leading-none">
          {card ? (
            card.kind === "refunded" ? (
              <>Stake <span className="serif-i text-world-n">returned.</span></>
            ) : (
              <>
                <span className={card.pnl >= 0 ? "text-yes" : "text-no"}>{signedMoney(card.pnl)}</span>{" "}
                <span className="serif-i text-world-a">{KIND_COPY[card.kind].tail}</span>
              </>
            )
          ) : (
            <>Your <span className="serif-i text-world-a">card.</span></>
          )}
        </h2>
        <div className="relative mt-5 aspect-[1200/630] w-full overflow-hidden border border-line bg-raised">
          {error ? (
            <div className="flex h-full items-center justify-center px-6 text-center text-[13px] text-muted">{error}</div>
          ) : (
            card && (
              // eslint-disable-next-line @next/next/no-img-element -- generated PNG, not a static asset
              <img
                src={cardImagePath(wallet, pairId, { theme, version })}
                alt="Trade card"
                onLoad={() => setLoaded(true)}
                onError={() => setError("Couldn’t draw the card.")}
                className={cx("h-full w-full transition-opacity duration-300", loaded ? "opacity-100" : "opacity-0")}
              />
            )
          )}
          {!error && !loaded && <div className="status-pending absolute inset-0" />}
        </div>
        <p className="mt-3 text-[12px] leading-relaxed text-faint">
          Built on the server from your wallet’s own transactions and the pool prices. Anyone who opens the link sees the same card.
          {card && isLive(card.kind) && " Positions that haven’t settled are marked at the current pool price, which can differ from what a sale would fetch in a thin pool."}
        </p>
      </div>
      <ShareActions wallet={wallet} pairId={pairId} card={card} version={version} theme={theme} className="border-t border-line px-6 py-4 mt-5" />
    </Overlay>
  );
}
