"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { PublicKey } from "@solana/web3.js";
import { StatusMark } from "./glyphs";
import { Art } from "./Art";
import { CLUSTER, DEMO_FEATURES, USDC_MINT } from "../lib/config";
import { launchSteps, newLaunchState, type LaunchParams, type LaunchState } from "../lib/flows";
import { pct, usd, parseUsdc } from "../lib/format";
import { fetchMarkets, nowTs, randomMarketId, yesPrice } from "../lib/predict";
import { ixInitializeRegistry } from "../lib/sequitur";
import { useWalletTx } from "../hooks/useWalletTx";
import { PYTH_FEEDS, conditionTitle, formatStrike, type FeedSymbol } from "../lib/bots";
import { usePythPrices } from "./Autopilot";
import { useActivity, useMarketData } from "./Providers";
import { Button, Field, Panel, Row, Segmented, cx, inputClass } from "./ui";

const CATEGORIES = ["Macro", "Crypto", "Politics", "Tech", "Sports", "Culture", "Other"];
const MIN_DURATION = 300;

const toLocalInput = (ts: number) => {
  const d = new Date(ts * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const fromLocalInput = (s: string) => Math.floor(new Date(s).getTime() / 1000);
const byteLen = (s: string) => new TextEncoder().encode(s).length;

interface Form {
  category: string;
  aMode: "new" | "existing" | "pyth";
  existingA: string;
  feed: FeedSymbol;
  op: ">" | "<";
  strike: string;
  titleA: string;
  endA: string;
  pA: string;
  seedA: string;
  titleB: string;
  endB: string;
  pBA: string;
  pBNA: string;
  seedBranch: string;
  withB: boolean;
  pB: string;
  seedB: string;
}

function defaultForm(): Form {
  const now = nowTs();
  return {
    category: "Macro",
    aMode: "new",
    existingA: "",
    feed: "SOL/USD",
    op: ">",
    strike: "",
    titleA: "",
    endA: toLocalInput(now + 14 * 86_400),
    pA: "50",
    seedA: "500",
    titleB: "",
    endB: toLocalInput(now + 21 * 86_400),
    pBA: "60",
    pBNA: "40",
    seedBranch: "500",
    withB: true,
    pB: "50",
    seedB: "250",
  };
}

function storageKey(wallet: string) {
  return `sequitur:launch:${CLUSTER}:${wallet}`;
}

export function LaunchView() {
  const router = useRouter();
  const { publicKey } = useWallet();
  const { setVisible } = useWalletModal();
  const { connection } = useConnection();
  const { registry, usdc, refresh } = useMarketData();
  const { run, busy } = useWalletTx();
  const activity = useActivity();
  const [form, setForm] = useState<Form>(defaultForm);
  const [launch, setLaunch] = useState<LaunchState | null>(null);
  const [running, setRunning] = useState(false);
  const [existingInfo, setExistingInfo] = useState<{ key: string; text: string; ok: boolean } | null>(null);

  const wallet = publicKey?.toBase58() ?? null;
  const [restoredFor, setRestoredFor] = useState<string | null>(null);
  if (wallet !== restoredFor) {
    setRestoredFor(wallet);
    let saved: LaunchState | null = null;
    if (wallet && typeof window !== "undefined") {
      try {
        saved = JSON.parse(localStorage.getItem(storageKey(wallet)) ?? "null");
      } catch {
        saved = null;
      }
    }
    setLaunch(saved);
  }

  const [pythOk, setPythOk] = useState<boolean | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/oracle/condition")
      .then((r) => r.json())
      .then((j) => !cancelled && setPythOk(Boolean(j.available && j.resolver)))
      .catch(() => !cancelled && setPythOk(false));
    return () => {
      cancelled = true;
    };
  }, []);
  const prices = usePythPrices(form.aMode === "pyth" ? [form.feed] : []);
  const livePrice = prices[form.feed]?.price ?? null;
  const strike = Number(form.strike.replace(/,/g, ""));
  const pythTitle = form.aMode === "pyth" && strike > 0 ? conditionTitle({ feed: form.feed, op: form.op, strike }) : "";

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  // Look up an existing PREDICT market to use as A.
  useEffect(() => {
    if (form.aMode !== "existing" || !form.existingA) return;
    let key: PublicKey;
    try {
      key = new PublicKey(form.existingA.trim());
    } catch {
      return;
    }
    let cancelled = false;
    fetchMarkets(connection, [key]).then(([m]) => {
      if (cancelled) return;
      if (!m) return setExistingInfo({ key: form.existingA, ok: false, text: "No PREDICT market at this address" });
      if (!m.collateralMint.equals(USDC_MINT)) return setExistingInfo({ key: form.existingA, ok: false, text: "Market A must be USDC-collateralized" });
      if (m.resolved) return setExistingInfo({ key: form.existingA, ok: false, text: "That market has already resolved" });
      setExistingInfo({ key: form.existingA, ok: true, text: `${m.name} · ${pct(yesPrice(m))} yes · ends ${new Date(m.endTs * 1000).toLocaleString()}` });
      setForm((f) => ({ ...f, titleA: f.titleA || m.name, endA: toLocalInput(m.endTs) }));
    });
    return () => {
      cancelled = true;
    };
  }, [connection, form.aMode, form.existingA]);

  const persist = (s: LaunchState | null) => {
    setLaunch(s ? { ...s, done: [...s.done] } : null);
    if (!wallet) return;
    if (s) localStorage.setItem(storageKey(wallet), JSON.stringify(s));
    else localStorage.removeItem(storageKey(wallet));
  };

  // ------------------------------------------------------------ validation
  const now = nowTs();
  const endA = fromLocalInput(form.endA);
  const endB = fromLocalInput(form.endB);
  const titleA = form.aMode === "pyth" ? pythTitle : form.titleA;
  const seedA = form.aMode === "new" ? parseUsdc(form.seedA) : 0;
  const seedBranch = parseUsdc(form.seedBranch);
  const seedB = form.withB ? parseUsdc(form.seedB) : 0;
  const totalUsdc = seedA + seedBranch + seedB;
  const prob = (s: string) => Math.round(Number(s) * 100);
  const errors: string[] = [];
  if (form.aMode === "pyth") {
    if (!(strike > 0)) errors.push("Set a strike price for the Pyth condition.");
  } else if (!titleA.trim() || byteLen(titleA) > 96) errors.push("Event A needs a title (max 96 bytes).");
  if (!form.titleB.trim() || byteLen(form.titleB) > 96) errors.push("Event B needs a title (max 96 bytes).");
  if (form.aMode !== "existing" && !(endA >= now + MIN_DURATION + 30)) errors.push("Market A must run at least 5 minutes.");
  if (form.aMode === "existing" && !existingInfo?.ok) errors.push("Choose a live, USDC-collateralized PREDICT market for A.");
  if (!(endB >= now + MIN_DURATION + 30)) errors.push("The B markets must run at least 5 minutes.");
  if (endB < endA) errors.push("B should resolve no earlier than A.");
  for (const [label, v] of [["P(A)", form.pA], ["P(B if A)", form.pBA], ["P(B if not A)", form.pBNA], ...(form.withB ? [["P(B)", form.pB]] : [])]) {
    const bps = prob(v);
    if (!(bps >= 100 && bps <= 9900)) errors.push(`${label} must be between 1% and 99%.`);
  }
  if (form.aMode === "new" && seedA < 10_000_000) errors.push("Seed Market A with at least 10 USDC.");
  if (seedBranch < 10_000_000) errors.push("Seed the branch markets with at least 10 USDC.");
  if (form.withB && seedB < 10_000_000) errors.push("Seed Market B with at least 10 USDC.");
  if (usdc !== null && BigInt(totalUsdc) > usdc) errors.push(`You need ${usd(totalUsdc)}; the wallet holds ${usd(usdc)}.`);

  const params = (): LaunchParams => ({
    eventATitle: titleA.trim(),
    eventBTitle: form.titleB.trim(),
    category: form.category,
    existingMarketA: form.aMode === "existing" ? form.existingA.trim() : undefined,
    endA,
    endB,
    priceABps: prob(form.pA),
    priceBGivenABps: prob(form.pBA),
    priceBGivenNotABps: prob(form.pBNA),
    seedA,
    seedBranch,
    seedB,
    priceBBps: prob(form.pB),
  });

  // ------------------------------------------------------------ runner
  const execute = async (state: LaunchState) => {
    setRunning(true);
    try {
      for (const def of launchSteps(state)) {
        if (state.done.includes(def.key)) continue;
        const sigs = await run(async () => [await def.build(connection, state)], { title: def.label });
        if (!sigs) return;
        state.done.push(def.key);
        persist(state);
      }
      await refresh();
      const id = state.pairId;
      persist(null);
      if (id) router.push(`/markets/${id}`);
    } finally {
      setRunning(false);
    }
  };

  const [creatingA, setCreatingA] = useState(false);
  const start = async () => {
    if (!publicKey) return setVisible(true);
    let p = params();
    if (form.aMode === "pyth") {
      // The resolver bot creates and seeds Market A, then settles it from Pyth at expiry.
      setCreatingA(true);
      try {
        const res = await fetch("/api/oracle/condition", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ feed: form.feed, op: form.op, strike, endTs: endA, priceBps: prob(form.pA) }),
        });
        const j = await res.json();
        if (!res.ok) throw new Error(j.error || `HTTP ${res.status}`);
        activity.push({ state: "success", title: "Pyth condition created", detail: j.name, signature: j.signature });
        p = { ...p, existingMarketA: j.market, eventATitle: j.name, endA: j.endTs };
        setForm((f) => ({ ...f, aMode: "existing", existingA: j.market, titleA: j.name }));
      } catch (e) {
        activity.push({ state: "error", title: "Pyth condition", detail: e instanceof Error ? e.message : String(e) });
        return;
      } finally {
        setCreatingA(false);
      }
    }
    let state: LaunchState;
    try {
      state = newLaunchState(p, publicKey, USDC_MINT, randomMarketId);
    } catch (e) {
      activity.push({ state: "error", title: "Launch", detail: e instanceof Error ? e.message : String(e) });
      return;
    }
    persist(state);
    void execute(state);
  };

  const quickTest = () => {
    const t = nowTs();
    setForm((f) => ({
      ...f,
      aMode: "new",
      titleA: f.titleA || "Test: BTC trades above $100k at expiry",
      titleB: f.titleB || "Test: SOL outperforms ETH by expiry",
      endA: toLocalInput(t + 8 * 60),
      endB: toLocalInput(t + 9 * 60),
      seedA: "100",
      seedBranch: "100",
      seedB: "100",
    }));
  };

  if (registry === null) {
    return (
      <Panel title="Sequitur registry">
        <p className="text-muted">The Sequitur registry is not initialized on {CLUSTER}. The wallet that initializes it becomes the admin that can feature pairs.</p>
        <Button
          variant="primary"
          className="mt-3"
          disabled={busy}
          onClick={() =>
            publicKey
              ? run(async () => [{ label: "Initialize registry", instructions: [await ixInitializeRegistry(connection, publicKey)] }], { title: "Initialize registry" }).then(() => refresh())
              : setVisible(true)
          }
        >
          {publicKey ? "Initialize registry" : "Connect wallet"}
        </Button>
      </Panel>
    );
  }

  if (launch) {
    const steps = launchSteps(launch);
    const next = steps.find((s) => !launch.done.includes(s.key));
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <h1 className="display text-[34px]">Launching <span className="serif-i text-world-a">pair.</span></h1>
        <Panel title={`${launch.params.eventATitle} → ${launch.params.eventBTitle}`}>
          <ol className="space-y-2.5">
            {steps.map((s, i) => {
              const done = launch.done.includes(s.key);
              const active = running && next?.key === s.key;
              return (
                <li key={s.key} className="flex items-center gap-3">
                  <span className="w-4">
                    <StatusMark state={done ? "done" : active ? "pending" : "idle"} />
                  </span>
                  <span className="w-5 text-faint tabular-nums">{i + 1}</span>
                  <span className={cx(done ? "text-muted" : "text-fg")}>{s.label}</span>
                </li>
              );
            })}
          </ol>
          <div className="mt-4 flex items-center gap-2 border-t border-line pt-3">
            <Button variant="primary" disabled={running} onClick={() => execute(launch)}>
              {running ? "Working…" : launch.done.length ? "Resume" : "Start"}
            </Button>
            {!running && (
              <Button variant="ghost" onClick={() => persist(null)}>
                Discard
              </Button>
            )}
            <span className="ml-auto text-[12px] text-faint">Each step is one wallet approval. Progress is saved if you stop.</span>
          </div>
        </Panel>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="kicker">Create</div>
            <h1 className="display mt-3 text-[40px]">
              Launch a <span className="serif-i text-world-a">conditional pair.</span>
            </h1>
            <p className="mt-3 max-w-2xl text-[14px] text-muted">Creates the PREDICT markets, registers the escrow and seeds liquidity from your wallet. You resolve the markets you create, or make A a Pyth price condition that the resolver bot settles at expiry.</p>
          </div>
          {DEMO_FEATURES && (
            <Button size="sm" onClick={quickTest}>
              Fill quick test pair
            </Button>
          )}
        </div>

        <Panel title="Condition · A" tour="launch-a">
          <div className="space-y-3">
            <Segmented
              className="w-fit max-w-full phone:w-full phone:!grid-cols-1"
              value={form.aMode}
              onChange={(v) => set("aMode", v)}
              options={[
                { value: "new", label: "Create new market" },
                { value: "existing", label: "Use existing PREDICT market" },
                ...(pythOk ? [{ value: "pyth" as const, label: "Pyth price condition" }] : []),
              ]}
            />
            {form.aMode === "pyth" && (
              <>
                <p className="text-[12.5px] leading-relaxed text-muted">
                  The resolver bot creates Market A, seeds its liquidity and settles it automatically from Pyth&apos;s on-chain price at expiry. No human resolver for A; you still resolve B.
                </p>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field label="Price feed">
                    <Segmented value={form.feed} onChange={(v) => set("feed", v)} options={(Object.keys(PYTH_FEEDS) as FeedSymbol[]).map((f) => ({ value: f, label: f.replace("/USD", "") }))} />
                  </Field>
                  <Field label="Condition">
                    <Segmented value={form.op} onChange={(v) => set("op", v)} options={[{ value: ">", label: "Above" }, { value: "<", label: "Below" }]} />
                  </Field>
                  <Field label="Strike (USD)" hint={livePrice ? <button type="button" className="u-link" onClick={() => set("strike", formatStrike(livePrice).replace(/,/g, ""))}>Pyth now ${formatStrike(livePrice)}</button> : "Reading Pyth…"}>
                    <input className={inputClass} inputMode="decimal" value={form.strike} onChange={(e) => set("strike", e.target.value)} placeholder={livePrice ? formatStrike(livePrice).replace(/,/g, "") : ""} />
                  </Field>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field label="Expiry">
                    <input type="datetime-local" className={inputClass} value={form.endA} onChange={(e) => set("endA", e.target.value)} />
                  </Field>
                  <Field label="Opening P(A) %">
                    <input className={inputClass} inputMode="decimal" value={form.pA} onChange={(e) => set("pA", e.target.value)} />
                  </Field>
                  <Field label="Event A">
                    <div className="flex h-9 items-center truncate text-[12.5px] text-fg">{pythTitle || <span className="text-faint">Set a strike</span>}</div>
                  </Field>
                </div>
              </>
            )}
            {form.aMode === "existing" && (
              <Field label="PREDICT market address" hint={existingInfo && existingInfo.key === form.existingA ? <span className={existingInfo.ok ? "text-yes" : "text-no"}>{existingInfo.text}</span> : "Refunds settle from this market’s result"}>
                <input className={cx(inputClass, "font-mono text-[12px]")} value={form.existingA} onChange={(e) => set("existingA", e.target.value)} placeholder="Market account" />
              </Field>
            )}
            {form.aMode !== "pyth" && (
              <Field label="Event A" hint={`${byteLen(form.titleA)}/96`}>
                <input className={inputClass} value={form.titleA} onChange={(e) => set("titleA", e.target.value)} placeholder="The Fed cuts rates at the March meeting" />
              </Field>
            )}
            {form.aMode === "new" && (
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Trading ends">
                  <input type="datetime-local" className={inputClass} value={form.endA} onChange={(e) => set("endA", e.target.value)} />
                </Field>
                <Field label="Opening P(A) %">
                  <input className={inputClass} inputMode="decimal" value={form.pA} onChange={(e) => set("pA", e.target.value)} />
                </Field>
                <Field label="Liquidity (USDC)">
                  <input className={inputClass} inputMode="decimal" value={form.seedA} onChange={(e) => set("seedA", e.target.value)} />
                </Field>
              </div>
            )}
          </div>
        </Panel>

        <Panel title="Outcome · B">
          <div className="space-y-3">
            <Field label="Event B" hint={`${byteLen(form.titleB)}/96`}>
              <input className={inputClass} value={form.titleB} onChange={(e) => set("titleB", e.target.value)} placeholder="The S&P 500 closes the quarter higher" />
            </Field>
            <div className="grid gap-3 sm:grid-cols-4">
              <Field label="Trading ends">
                <input type="datetime-local" className={inputClass} value={form.endB} onChange={(e) => set("endB", e.target.value)} />
              </Field>
              <Field label="P(B if A) %">
                <input className={inputClass} inputMode="decimal" value={form.pBA} onChange={(e) => set("pBA", e.target.value)} />
              </Field>
              <Field label="P(B if not A) %">
                <input className={inputClass} inputMode="decimal" value={form.pBNA} onChange={(e) => set("pBNA", e.target.value)} />
              </Field>
              <Field label="Branch liquidity" hint="USDC">
                <input className={inputClass} inputMode="decimal" value={form.seedBranch} onChange={(e) => set("seedBranch", e.target.value)} />
              </Field>
            </div>
            <p className="text-[12px] text-faint">
              Branch liquidity is escrowed once and seeds both branch markets: B if A in cA_YES and B if not A in cA_NO.
            </p>
            <label className="flex items-center gap-2 pt-1">
              <input type="checkbox" checked={form.withB} onChange={(e) => set("withB", e.target.checked)} className="accent-[var(--color-accent)]" />
              <span>Also list B on its own (USDC), so traders can compare it with the implied blend</span>
            </label>
            {form.withB && (
              <div className="grid gap-3 sm:grid-cols-4">
                <Field label="Opening P(B) %">
                  <input className={inputClass} inputMode="decimal" value={form.pB} onChange={(e) => set("pB", e.target.value)} />
                </Field>
                <Field label="Liquidity (USDC)">
                  <input className={inputClass} inputMode="decimal" value={form.seedB} onChange={(e) => set("seedB", e.target.value)} />
                </Field>
              </div>
            )}
          </div>
        </Panel>

        <Panel title="Category">
          <Segmented className="max-w-2xl phone:!grid-cols-3" value={form.category} onChange={(v) => set("category", v)} options={CATEGORIES.map((c) => ({ value: c, label: c }))} />
        </Panel>
      </div>

      <div className="space-y-4 lg:sticky lg:top-[calc(4rem+var(--net-bar,0px))] lg:self-start">
        <Panel title="Summary" tour="launch-summary">
          <div className="text-[12.5px]">
            {form.aMode === "new" && <Row label="Market A liquidity" value={usd(seedA)} />}
            {form.aMode === "pyth" && <Row label="Market A liquidity" value="Seeded by the resolver" tone="muted" />}
            <Row label="Branch escrow" value={usd(seedBranch)} />
            {form.withB && <Row label="Market B liquidity" value={usd(seedB)} />}
            <div className="my-1.5 border-t border-line" />
            <Row label="Total USDC" value={usd(totalUsdc)} strong />
            <Row label="Account rent" value="≈ 0.1 SOL, not returned" tone="muted" />
            <Row label="Wallet approvals" value={launchStepsCount(form)} tone="muted" />
          </div>
          {errors.length > 0 && (
            <ul className="mt-3 space-y-1 border-t border-line pt-3 text-[12px] text-warn">
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
          <Button variant="primary" size="lg" className="mt-3 w-full" disabled={!!publicKey && (errors.length > 0 || running || creatingA)} onClick={() => void start()}>
            {!publicKey ? "Connect wallet" : creatingA ? "Creating Pyth condition…" : "Launch pair"}
          </Button>
          <p className="mt-2 text-[11.5px] leading-relaxed text-faint">
            Liquidity you seed is market-making capital and can lose value as prices move. Withdraw it from the market page after resolution.
          </p>
        </Panel>
        <Art name="launch-plate" className="seq-art-soft mx-auto hidden w-full max-w-[300px] object-contain lg:block" />
      </div>
    </div>
  );
}

function launchStepsCount(form: Form) {
  return 5 + (form.aMode === "new" ? 1 : 0) + (form.withB ? 1 : 0);
}
