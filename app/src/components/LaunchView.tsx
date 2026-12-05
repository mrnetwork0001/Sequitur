"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { PublicKey } from "@solana/web3.js";
import { Check, Circle, Loader2 } from "lucide-react";
import { CLUSTER, DEMO_FEATURES, USDC_MINT } from "../lib/config";
import { launchSteps, newLaunchState, type LaunchParams, type LaunchState } from "../lib/flows";
import { pct, usd, parseUsdc } from "../lib/format";
import { fetchMarkets, nowTs, randomMarketId, yesPrice } from "../lib/predict";
import { ixInitializeRegistry } from "../lib/sequitur";
import { useWalletTx } from "../hooks/useWalletTx";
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
  aMode: "new" | "existing";
  existingA: string;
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
  const seedA = form.aMode === "new" ? parseUsdc(form.seedA) : 0;
  const seedBranch = parseUsdc(form.seedBranch);
  const seedB = form.withB ? parseUsdc(form.seedB) : 0;
  const totalUsdc = seedA + seedBranch + seedB;
  const prob = (s: string) => Math.round(Number(s) * 100);
  const errors: string[] = [];
  if (!form.titleA.trim() || byteLen(form.titleA) > 96) errors.push("Event A needs a title (max 96 bytes).");
  if (!form.titleB.trim() || byteLen(form.titleB) > 96) errors.push("Event B needs a title (max 96 bytes).");
  if (form.aMode === "new" && !(endA >= now + MIN_DURATION + 30)) errors.push("Market A must run at least 5 minutes.");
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
  if (usdc !== null && BigInt(totalUsdc) > usdc) errors.push(`You need ${usd(totalUsdc)} USDC; the wallet holds ${usd(usdc)}.`);

  const params = (): LaunchParams => ({
    eventATitle: form.titleA.trim(),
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

  const start = () => {
    if (!publicKey) return setVisible(true);
    let state: LaunchState;
    try {
      state = newLaunchState(params(), publicKey, USDC_MINT, randomMarketId);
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
      titleB: f.titleB || "Test: SOL outperforms ETH this week",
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
                    {done ? <Check className="h-4 w-4 text-yes" /> : active ? <Loader2 className="h-4 w-4 animate-spin text-accent" /> : <Circle className="h-3.5 w-3.5 text-faint" />}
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
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="kicker">Create</div>
            <h1 className="display mt-3 text-[40px]">
              Launch a <span className="serif-i text-world-a">conditional pair.</span>
            </h1>
            <p className="mt-3 max-w-2xl text-[14px] text-muted">Creates the PREDICT markets, registers the escrow and seeds liquidity from your wallet. You resolve the markets you create.</p>
          </div>
          {DEMO_FEATURES && (
            <Button size="sm" onClick={quickTest}>
              Fill quick test pair
            </Button>
          )}
        </div>

        <Panel title="Condition · A">
          <div className="space-y-3">
            <Segmented
              className="max-w-sm"
              value={form.aMode}
              onChange={(v) => set("aMode", v)}
              options={[
                { value: "new", label: "Create new market" },
                { value: "existing", label: "Use existing PREDICT market" },
              ]}
            />
            {form.aMode === "existing" && (
              <Field label="PREDICT market address" hint={existingInfo && existingInfo.key === form.existingA ? <span className={existingInfo.ok ? "text-yes" : "text-no"}>{existingInfo.text}</span> : "Refunds settle from this market’s result"}>
                <input className={cx(inputClass, "font-mono text-[12px]")} value={form.existingA} onChange={(e) => set("existingA", e.target.value)} placeholder="Market account" />
              </Field>
            )}
            <Field label="Event A" hint={`${byteLen(form.titleA)}/96`}>
              <input className={inputClass} value={form.titleA} onChange={(e) => set("titleA", e.target.value)} placeholder="The Fed cuts rates at the March meeting" />
            </Field>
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
          <Segmented className="max-w-2xl" value={form.category} onChange={(v) => set("category", v)} options={CATEGORIES.map((c) => ({ value: c, label: c }))} />
        </Panel>
      </div>

      <div className="space-y-4 lg:sticky lg:top-16 lg:self-start">
        <Panel title="Summary">
          <div className="text-[12.5px]">
            {form.aMode === "new" && <Row label="Market A liquidity" value={usd(seedA)} />}
            <Row label="Branch escrow" value={usd(seedBranch)} />
            {form.withB && <Row label="Market B liquidity" value={usd(seedB)} />}
            <div className="my-1.5 border-t border-line" />
            <Row label="Total USDC" value={usd(totalUsdc)} strong />
            <Row label="Account rent" value="≈ 0.12 SOL" tone="muted" />
            <Row label="Wallet approvals" value={launchStepsCount(form)} tone="muted" />
          </div>
          {errors.length > 0 && (
            <ul className="mt-3 space-y-1 border-t border-line pt-3 text-[12px] text-warn">
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
          <Button variant="primary" size="lg" className="mt-3 w-full" disabled={!!publicKey && (errors.length > 0 || running)} onClick={start}>
            {publicKey ? "Launch pair" : "Connect wallet"}
          </Button>
          <p className="mt-2 text-[11.5px] leading-relaxed text-faint">
            Liquidity you seed is market-making capital and can lose value as prices move. Withdraw it from the market page after resolution.
          </p>
        </Panel>
      </div>
    </div>
  );
}

function launchStepsCount(form: Form) {
  return 5 + (form.aMode === "new" ? 1 : 0) + (form.withB ? 1 : 0);
}
