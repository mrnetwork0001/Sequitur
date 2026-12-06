"use client";

// Network switch and the mainnet warning.
//
// The cluster is fixed per deployment (NEXT_PUBLIC_CLUSTER), so "switching" moves between two
// deployments of the same code: NEXT_PUBLIC_DEVNET_URL and NEXT_PUBLIC_MAINNET_URL. A devnet
// action can therefore never reach mainnet by mistake. The mainnet deployment opens with a
// warning that has to be closed once per browser session.

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { CLUSTER, NETWORK_URLS, type ClusterName } from "../lib/config";
import { Overlay, useMounted } from "./WalletKit";
import { cx } from "./ui";

const LABEL: Record<ClusterName, string> = { localnet: "Localnet", devnet: "Devnet", mainnet: "Mainnet" };
const NOTE: Record<ClusterName, string> = {
  localnet: "Local validator, test funds",
  devnet: "Test funds, no value",
  mainnet: "Real funds",
};
const SEEN = "sequitur:mainnet-warning";
/** Added to the address by the switch once its warning was accepted, so mainnet does not ask twice in a row. */
const ACK = "net=ack";

/** Pair and card numbers differ per network, so those pages fall back to the list. */
function peerHref(base: string, pathname: string) {
  const path = /^\/(markets|card)\//.test(pathname) ? "/markets" : pathname;
  return base.replace(/\/+$/, "") + path;
}

export function NetworkSwitch({ align = "right" }: { align?: "left" | "right" | "center" }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const real = CLUSTER === "mainnet";
  const rows: ClusterName[] = CLUSTER === "localnet" ? ["localnet", "devnet", "mainnet"] : ["devnet", "mainnet"];

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Network: ${LABEL[CLUSTER]}. Change network`}
        title={real ? "Solana mainnet: real funds" : "Test cluster: tokens have no value"}
        className={cx(
          "flex h-8 items-center gap-1.5 border px-2.5 font-mono text-[10.5px] uppercase tracking-[0.12em] transition-colors",
          real ? "border-no/50 text-no hover:border-no" : "border-line text-warn hover:border-line-strong"
        )}
      >
        <span className={cx("h-1.5 w-1.5", real ? "bg-no" : "bg-warn")} />
        {LABEL[CLUSTER]}
        <svg viewBox="0 0 8 5" className={cx("ml-0.5 h-[5px] w-2 transition-transform", open && "rotate-180")} aria-hidden>
          <path d="M0.5 0.5 4 4l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1" />
        </svg>
      </button>
      {open && (
        <div
          role="menu"
          className={cx(
            "modal-in absolute top-[calc(100%+6px)] z-50 w-[250px] border border-line-strong bg-panel shadow-[0_20px_50px_-15px_rgb(0_0_0/0.5)]",
            align === "right" ? "right-0" : align === "left" ? "left-0" : "left-1/2 -translate-x-1/2"
          )}
        >
          <div className="kicker border-b border-line px-4 py-2.5">Network</div>
          {rows.map((c) => {
            const current = c === CLUSTER;
            const base = c === "localnet" ? undefined : NETWORK_URLS[c];
            const body = (
              <>
                <span className={cx("mt-[5px] h-1.5 w-1.5 shrink-0", c === "mainnet" ? "bg-no" : "bg-warn")} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] text-fg">{LABEL[c]}</span>
                  <span className="block text-[11.5px] text-muted">{current || base ? NOTE[c] : "Not live yet"}</span>
                </span>
                {current && <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-faint">Current</span>}
              </>
            );
            const row = "flex w-full items-start gap-2.5 border-b border-line px-4 py-3 text-left last:border-0";
            if (current || !base) {
              return (
                <div key={c} role="menuitem" aria-disabled="true" aria-current={current || undefined} className={cx(row, !current && "opacity-50")}>
                  {body}
                </div>
              );
            }
            if (c === "mainnet") {
              // Real funds: show the warning before leaving the test network.
              return (
                <button key={c} type="button" role="menuitem" onClick={() => (setOpen(false), setConfirm(peerHref(base, pathname)))} className={cx(row, "transition-colors hover:bg-raised")}>
                  {body}
                </button>
              );
            }
            return (
              <a key={c} role="menuitem" href={peerHref(base, pathname)} className={cx(row, "transition-colors hover:bg-raised")}>
                {body}
              </a>
            );
          })}
          <p className="border-t border-line px-4 py-2.5 text-[11.5px] leading-relaxed text-faint">
            Each network has its own pairs, balances and positions. Nothing carries over.
          </p>
        </div>
      )}
      {confirm && (
        <WarningDialog
          title="You are switching to Solana mainnet."
          onClose={() => setConfirm(null)}
          primary={{ label: "I understand, switch to mainnet", href: confirm + (confirm.includes("?") ? "&" : "?") + ACK }}
          secondary={{ label: "Stay on " + LABEL[CLUSTER].toLowerCase(), onClick: () => setConfirm(null) }}
        />
      )}
    </div>
  );
}

const RISKS = [
  ["Real money.", "Every trade here spends real USDC and SOL from your wallet. Transactions on Solana cannot be reversed by anyone."],
  ["Not audited.", "The Sequitur program has had no external security audit. A bug could lose everything you put in."],
  ["Resolvers decide outcomes.", "Each market settles on its resolver’s answer. A wrong resolution cannot be undone."],
  ["Thin pools.", "Large orders move the price against you, and you may not be able to exit at the price you see."],
] as const;

type Action = { label: string; href?: string; onClick?: () => void };

function WarningDialog({ title, onClose, primary, secondary }: { title: string; onClose: () => void; primary: Action; secondary?: Action }) {
  const primaryClass = "inline-flex h-9 items-center bg-no px-4 text-[13px] font-medium text-white transition-opacity hover:opacity-90";
  const secondaryClass = "inline-flex h-9 items-center border border-line-strong px-4 text-[13px] text-fg transition-colors hover:border-muted";
  const action = (a: Action, className: string) =>
    a.href ? (
      <a href={a.href} className={className}>{a.label}</a>
    ) : (
      <button type="button" onClick={a.onClick} className={className}>{a.label}</button>
    );
  return (
    <Overlay onClose={onClose} label="Mainnet warning">
      <div className="border-t-2 border-no">
        <div className="flex items-start justify-between gap-4 px-6 pt-5">
          <div className="flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.14em] text-no">
            <span className="h-1.5 w-1.5 bg-no" />
            Mainnet · real funds
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close warning"
            className="-mr-2 -mt-1.5 flex h-8 w-8 items-center justify-center text-muted transition-colors hover:text-fg"
          >
            <svg viewBox="0 0 12 12" className="h-3 w-3" aria-hidden>
              <path d="M1 1l10 10M11 1 1 11" fill="none" stroke="currentColor" strokeWidth="1.25" />
            </svg>
          </button>
        </div>
        <div className="px-6 pb-6 pt-3">
          <h2 className="text-[22px] font-light leading-tight tracking-[-0.01em]">
            {title} <span className="serif-i text-no">You can lose money here.</span>
          </h2>
          <ul className="mt-5 border border-no/30 bg-no/5">
            {RISKS.map(([head, text]) => (
              <li key={head} className="border-b border-no/20 px-4 py-3 text-[13px] leading-relaxed text-muted last:border-0">
                <span className="text-fg">{head}</span> {text}
              </li>
            ))}
          </ul>
          <p className="mt-4 text-[13px] leading-relaxed text-muted">
            Only use money you can afford to lose. To try Sequitur with free test funds, use devnet.
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            {action(primary, primaryClass)}
            {secondary && action(secondary, secondaryClass)}
          </div>
        </div>
      </div>
    </Overlay>
  );
}

/**
 * On the mainnet deployment: opens on every page load until closed, then stays closed for the
 * browser session. A visitor who just accepted the switch's warning is not asked again.
 * Mount once, in the root layout.
 */
export function MainnetWarning() {
  const mounted = useMounted();
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    if (CLUSTER !== "mainnet") return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("net") !== "ack") return;
    sessionStorage.setItem(SEEN, "1");
    url.searchParams.delete("net");
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  }, []);

  if (CLUSTER !== "mainnet" || !mounted || closed) return null;
  if (sessionStorage.getItem(SEEN) === "1" || new URLSearchParams(window.location.search).get("net") === "ack") return null;

  const close = () => {
    sessionStorage.setItem(SEEN, "1");
    setClosed(true);
  };
  const devnet = NETWORK_URLS.devnet;
  return (
    <WarningDialog
      title="You are on Solana mainnet."
      onClose={close}
      primary={{ label: "I understand the risk", onClick: close }}
      secondary={devnet ? { label: "Go to devnet", href: devnet.replace(/\/+$/, "") + "/markets" } : undefined}
    />
  );
}

/**
 * Always-visible strip at the top of every page on the mainnet deployment. Cannot be dismissed.
 * Its height is the --net-bar variable set on <html> in the root layout; sticky headers sit below it.
 */
export function MainnetBar() {
  if (CLUSTER !== "mainnet") return null;
  const devnet = NETWORK_URLS.devnet;
  return (
    <div role="note" className="fixed inset-x-0 top-0 z-[60] flex h-[var(--net-bar)] items-center justify-center gap-1.5 whitespace-nowrap bg-no px-3 text-[12px] text-white">
      <span className="font-mono text-[10.5px] uppercase tracking-[0.14em]">Mainnet · real funds.</span>
      <span className="phone:hidden">Unaudited program. Trades cannot be reversed and you can lose money.</span>
      <span className="desk:hidden">You can lose money.</span>
      {devnet && (
        <a href={devnet.replace(/\/+$/, "") + "/markets"} className="underline underline-offset-2">
          <span className="phone:hidden">Use devnet for free test funds</span>
          <span className="desk:hidden">Use devnet</span>
        </a>
      )}
    </div>
  );
}
