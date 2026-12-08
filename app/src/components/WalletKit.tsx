"use client";

// The wallet UI in the site's own design: a connect modal that replaces the
// wallet-adapter default (it still drives `useWalletModal()`), the header
// wallet button, and the transaction modal shown while a wallet is signing.
// Wallet extension popups (Phantom, Solflare) are drawn by the extensions and
// can't be styled by any site.
import { useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useWallet } from "@solana/wallet-adapter-react";
import { WalletModalContext } from "@solana/wallet-adapter-react-ui";
import { WalletReadyState, type WalletName } from "@solana/wallet-adapter-base";
import { CLUSTER, explorerTx } from "../lib/config";
import { SOLFLARE_APP, inTelegram, openExternal, solflareBrowseLink } from "../lib/tg/client";
import { useActivity, type Activity } from "./Providers";
import { openShareCard } from "./ShareCard";
import { ForkGlyph } from "./Logo";
import { StatusMark } from "./glyphs";
import { Button, cx } from "./ui";

// ---------------------------------------------------------------- shell

const noop = () => () => {};
/** False during SSR and hydration, true in the browser (portals need document.body). */
export function useMounted() {
  return useSyncExternalStore(noop, () => true, () => false);
}

export function Overlay({ onClose, children, label, wide }: { onClose?: () => void; children: ReactNode; label: string; wide?: boolean }) {
  useEffect(() => {
    if (!onClose) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={label} className="modal-in fixed inset-0 z-[100] flex items-center justify-center p-4 phone:items-end phone:p-0">
      <div className="absolute inset-0 bg-bg/75 backdrop-blur-[6px]" onClick={onClose} />
      <div className={cx("modal-panel relative w-full border border-line-strong bg-panel shadow-[0_30px_80px_-20px_rgb(0_0_0/0.55)]", wide ? "max-w-[860px]" : "max-w-[440px]", "phone:max-h-[94dvh] phone:max-w-none phone:overflow-y-auto phone:overscroll-contain phone:border-x-0 phone:border-b-0 phone:pb-[env(safe-area-inset-bottom)]")}>
        <span className="pointer-events-none absolute -left-px -top-px h-3 w-3 border-l border-t border-world-a" />
        <span className="pointer-events-none absolute -bottom-px -right-px h-3 w-3 border-b border-r border-world-n" />
        {children}
      </div>
    </div>,
    document.body
  );
}

export function CloseButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="font-mono text-[10px] uppercase tracking-[0.14em] text-faint transition-colors hover:text-fg">
      Esc · Close
    </button>
  );
}

// ---------------------------------------------------------------- connect modal

const isTestWallet = (name: string) => /burner|test wallet/i.test(name);

function WalletIcon({ name, icon }: { name: string; icon: string }) {
  if (isTestWallet(name)) {
    return (
      <span className="flex h-8 w-8 items-center justify-center border border-line-strong text-world-a">
        <ForkGlyph className="h-4 w-4" />
      </span>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={icon} alt="" className="h-8 w-8" />;
}

function ConnectModal({ onClose }: { onClose: () => void }) {
  const { wallets, select } = useWallet();
  const telegram = inTelegram();
  const list = useMemo(() => {
    const rank = (s: WalletReadyState) => (s === WalletReadyState.Installed ? 0 : s === WalletReadyState.Loadable ? 1 : 2);
    return [...wallets].sort((a, b) => rank(a.readyState) - rank(b.readyState));
  }, [wallets]);

  const choose = (name: WalletName, ready: WalletReadyState, url: string) => {
    if (ready === WalletReadyState.NotDetected || ready === WalletReadyState.Unsupported) {
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    }
    select(name);
    onClose();
  };

  return (
    <Overlay onClose={onClose} label="Connect a wallet">
      <div className="flex items-center justify-between border-b border-line px-6 py-4">
        <span className="kicker">Connect</span>
        <CloseButton onClick={onClose} />
      </div>
      <div className="px-6 pb-2 pt-6">
        <h2 className="display text-[30px] leading-none">
          Choose a <span className="serif-i text-world-a">wallet.</span>
        </h2>
        <p className="mt-3 text-[13px] leading-relaxed text-muted">Every transaction is built in this page and signed in your wallet. Sequitur never sees an extension wallet’s keys; the test wallet’s key is created and kept in this browser.</p>
      </div>
      <ul className="mt-4 border-t border-line">
        {list.map((w, i) => {
          const name = w.adapter.name;
          const burner = isTestWallet(name);
          const mobileApp = name === SOLFLARE_APP;
          const status = mobileApp ? "Mobile app" :
            w.readyState === WalletReadyState.Installed
              ? "Detected"
              : w.readyState === WalletReadyState.Loadable
                ? burner
                  ? "Test only"
                  : "Available"
                : "Install";
          return (
            <li key={name} className="border-b border-line last:border-0">
              <button
                type="button"
                onClick={() => choose(name, w.readyState, w.adapter.url)}
                className="group grid w-full grid-cols-[32px_minmax(0,1fr)_auto] items-center gap-4 px-6 py-3.5 text-left transition-colors hover:bg-raised"
              >
                <WalletIcon name={name} icon={w.adapter.icon} />
                <span className="min-w-0">
                  <span className="block text-[14.5px] text-fg">{burner ? "Test wallet" : name}</span>
                  <span className="block text-[11.5px] text-faint">
                    {burner ? `Free, no install · key saved in this browser · ${CLUSTER} only` : mobileApp ? "Approve each step in the Solflare app" : w.readyState === WalletReadyState.Installed ? "Browser extension" : w.readyState === WalletReadyState.Loadable ? "Web wallet or extension" : "Not installed · opens the wallet’s site"}
                  </span>
                </span>
                <span
                  className={cx(
                    "font-mono text-[10px] uppercase tracking-[0.14em]",
                    w.readyState === WalletReadyState.Installed ? "text-yes" : burner ? "text-warn" : "text-faint group-hover:text-muted"
                  )}
                >
                  <span className="mr-2 text-faint">0{i + 1}</span>
                  {status}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {telegram && (
        <button
          type="button"
          onClick={() => openExternal(solflareBrowseLink(window.location.origin + window.location.pathname))}
          className="w-full border-t border-line px-6 py-3.5 text-left transition-colors hover:bg-raised"
        >
          <span className="block text-[14px] text-fg">Or open Sequitur inside Solflare</span>
          <span className="block text-[11.5px] text-faint">Leaves Telegram for the Solflare app&apos;s own browser, where it connects as usual</span>
        </button>
      )}
      <div className="border-t border-line px-6 py-3 font-mono text-[10px] uppercase tracking-[0.12em] text-faint">
        Solana · {CLUSTER}
      </div>
    </Overlay>
  );
}

/** Drop-in replacement for WalletModalProvider: same context, Sequitur's modal. */
export function SequiturWalletModalProvider({ children }: { children: ReactNode }) {
  const [visible, setVisible] = useState(false);
  const mounted = useMounted();
  const value = useMemo(() => ({ visible, setVisible }), [visible]);
  return (
    <WalletModalContext.Provider value={value}>
      {children}
      {mounted && visible && <ConnectModal onClose={() => setVisible(false)} />}
    </WalletModalContext.Provider>
  );
}

// ---------------------------------------------------------------- header button

export function WalletButton() {
  const { publicKey, wallet, disconnect, connecting } = useWallet();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const modal = useContext(WalletModalContext);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [open]);

  if (!publicKey) {
    return (
      <button
        type="button"
        onClick={() => modal.setVisible(true)}
        disabled={connecting}
        className="inline-flex h-8 shrink-0 whitespace-nowrap items-center bg-paper px-3.5 text-[12.5px] font-medium text-ink transition-opacity hover:opacity-90 disabled:opacity-60"
      >
        {connecting ? "Connecting…" : "Connect wallet"}
      </button>
    );
  }

  const addr = publicKey.toBase58();
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="inline-flex h-8 shrink-0 whitespace-nowrap items-center gap-2 border border-line-strong px-3 font-mono text-[11.5px] text-fg transition-colors hover:border-muted"
      >
        <span className="h-1.5 w-1.5 shrink-0 bg-yes" />
        {addr.slice(0, 4)}…{addr.slice(-4)}
      </button>
      {open && (
        <div className="modal-in absolute right-0 top-[calc(100%+6px)] z-50 w-[240px] border border-line-strong bg-panel shadow-[0_20px_50px_-15px_rgb(0_0_0/0.5)]">
          <div className="border-b border-line px-4 py-3">
            <div className="kicker">{wallet?.adapter.name}</div>
            <div className="mt-1.5 break-all font-mono text-[11px] leading-relaxed text-muted">{addr}</div>
          </div>
          {[
            {
              label: copied ? "Copied" : "Copy address",
              run: () => {
                void navigator.clipboard.writeText(addr);
                setCopied(true);
                setTimeout(() => setCopied(false), 1200);
              },
            },
            { label: "Change wallet", run: () => (setOpen(false), modal.setVisible(true)) },
            { label: "Disconnect", run: () => (setOpen(false), void disconnect()) },
          ].map((a) => (
            <button key={a.label} type="button" onClick={a.run} className="block w-full border-b border-line px-4 py-2.5 text-left text-[13px] text-muted transition-colors last:border-0 hover:bg-raised hover:text-fg">
              {a.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- transaction modal

/** Shown while a wallet transaction is in flight: steps, what to do now, and the result. */
export function TxModal() {
  const { items, dismiss } = useActivity();
  const mounted = useMounted();
  const [closed, setClosed] = useState<number | null>(null);
  const active = useMemo(() => [...items].reverse().find((a) => a.steps && a.steps.length > 0 && a.id !== closed) ?? null, [items, closed]);

  // Close a moment after success; keep errors until dismissed.
  const id = active?.id;
  const state = active?.state;
  const offersCard = active?.card !== undefined;
  useEffect(() => {
    if (id === undefined || state !== "success" || offersCard) return;
    const t = setTimeout(() => setClosed(id), 1600);
    return () => clearTimeout(t);
  }, [id, state, offersCard]);

  const close = useCallback(() => {
    if (!active) return;
    setClosed(active.id);
    if (active.state !== "pending") dismiss(active.id);
  }, [active, dismiss]);

  const share = useCallback(() => {
    if (!active || active.card === undefined) return;
    const { card, signature } = active;
    close();
    openShareCard(card, signature);
  }, [active, close]);

  if (!mounted || !active) return null;
  return <TxPanel a={active} onClose={active.state === "pending" ? undefined : close} onShare={active.state === "success" && active.card !== undefined ? share : undefined} />;
}

function TxPanel({ a, onClose, onShare }: { a: Activity; onClose?: () => void; onShare?: () => void }) {
  const { wallet } = useWallet();
  // The test wallet signs in the page: there is no wallet window to approve in.
  const silent = !!wallet && isTestWallet(wallet.adapter.name);
  const steps = a.steps ?? [];
  const cur = a.step ?? 0;
  const phase = a.state === "pending" ? a.phase ?? "prepare" : a.state;
  const headline =
    phase === "prepare" ? "Preparing" : phase === "approve" ? (silent ? "Signing with the test" : "Approve in your") : phase === "confirm" ? "Confirming on" : phase === "success" ? "Confirmed" : "Didn’t go";
  const accent = phase === "approve" ? "wallet." : phase === "confirm" ? "Solana." : phase === "success" ? "on-chain." : phase === "error" ? "through." : "transaction.";

  return (
    <Overlay onClose={onClose} label={a.title}>
      <div className="flex items-center justify-between border-b border-line px-6 py-4">
        <span className="kicker">{a.title}</span>
        {onClose ? <CloseButton onClick={onClose} /> : <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-faint">{steps.length > 1 ? `Step ${Math.min(cur + 1, steps.length)} of ${steps.length}` : "1 transaction"}</span>}
      </div>
      <div className="px-6 pt-6">
        <h2 className="display text-[30px] leading-none">
          {headline} <span className={cx("serif-i", phase === "error" ? "text-no" : "text-world-a")}>{accent}</span>
        </h2>
        <p className={cx("mt-3 text-[13px] leading-relaxed", phase === "error" ? "text-no" : "text-muted")}>
          {phase === "approve"
            ? silent
              ? "The test wallet signs in this page, so there is nothing to approve. Each step is simulated first, so a failing transaction is never sent."
              : "Check the details in the wallet window and approve. Each step is simulated first, so a failing transaction never reaches your wallet."
            : phase === "confirm"
              ? "Sent. Waiting for the cluster to confirm the transaction."
              : phase === "prepare"
                ? "Building and simulating the transaction in your browser."
                : phase === "success"
                  ? steps.length > 1
                    ? `All ${steps.length} transactions are confirmed on Solana.`
                    : "The transaction is confirmed on Solana."
                  : a.detail}
        </p>
      </div>
      <ol className="mt-6 border-t border-line">
        {steps.map((s, i) => {
          const st = a.state === "error" && i === cur ? "error" : i < cur || a.state === "success" ? "done" : i === cur && a.state === "pending" ? "pending" : "idle";
          return (
            <li key={`${s}-${i}`} className="grid grid-cols-[16px_28px_minmax(0,1fr)_auto] items-center gap-2 border-b border-line px-6 py-3 last:border-0">
              <StatusMark state={st} />
              <span className="font-mono text-[10.5px] text-faint">0{i + 1}</span>
              <span className={cx("truncate text-[13.5px]", st === "idle" ? "text-faint" : "text-fg")}>{s}</span>
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-faint">
                {st === "done" ? "Done" : st === "error" ? "Failed" : st === "pending" ? (phase === "approve" ? "Sign" : phase === "confirm" ? "Confirming" : "Building") : ""}
              </span>
            </li>
          );
        })}
      </ol>
      {(a.signature || phase === "approve") && (
        <div className="flex items-center justify-between border-t border-line px-6 py-3">
          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-faint">{phase === "approve" ? (silent ? "Signed by the test wallet" : "The popup is drawn by your wallet") : "Latest transaction"}</span>
          {a.signature && (
            <a href={explorerTx(a.signature)} target="_blank" rel="noreferrer" className="u-link font-mono text-[11px] text-world-a">
              {a.signature.slice(0, 8)}…
            </a>
          )}
        </div>
      )}
      {onShare && onClose && (
        <div className="flex items-center justify-between gap-3 border-t border-line px-6 py-4">
          <span className="text-[12.5px] text-muted">Your card is ready to share.</span>
          <div className="flex gap-2">
            <Button size="md" variant="ghost" onClick={onClose}>Done</Button>
            <Button size="md" variant="primary" onClick={onShare}>View card</Button>
          </div>
        </div>
      )}
    </Overlay>
  );
}
