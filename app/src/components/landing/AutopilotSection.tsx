"use client";

// Landing section 06: the two bots that keep pairs honest without a human in
// the loop. Everything shown is read back from their on-chain memo records.
import type { CSSProperties } from "react";
import { CLUSTER, explorerAddress } from "../../lib/config";
import { PYTH_FEEDS, type FeedSymbol } from "../../lib/bots";
import { pp } from "../../lib/format";
import { fixesOf, resolutionsOf, useBotLog } from "../../hooks/useBotLog";
import { AutopilotFeed, usePythPrices } from "../Autopilot";
import { Kicker, Reveal, Words } from "../Reveal";
import { Art } from "../Art";
import type { ArtName } from "../../lib/art";

const FEEDS = Object.keys(PYTH_FEEDS) as FeedSymbol[];

function Stat({ label, value, tone }: { label: string; value: string; tone?: "a" | "n" }) {
  return (
    <div className="bg-bg px-5 py-4">
      <div className="kicker">{label}</div>
      <div className={`mt-2 text-[26px] font-light tabular-nums tracking-[-0.02em] ${tone === "a" ? "text-world-a" : tone === "n" ? "text-world-n" : "text-fg"}`}>{value}</div>
    </div>
  );
}

function BotCard({ no, who, tone, title, body, address, art, children }: {
  art: ArtName;
  no: string;
  who: string;
  tone: "a" | "n";
  title: string;
  body: string;
  address: string | null;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col border border-line bg-bg">
      <div className="border-b border-line p-7">
        <div className="flex items-baseline justify-between">
          <span className={`kicker ${tone === "a" ? "text-world-a" : "text-world-n"}`}>{who}</span>
          <span className="font-mono text-[10.5px] text-faint">{no}</span>
        </div>
        <Art name={art} className="seq-art-soft mx-auto mt-5 aspect-[3/2] w-full max-w-[420px] object-contain" />
        <h3 className="mt-5 text-[22px] font-light leading-snug tracking-[-0.02em]">{title}</h3>
        <p className="mt-3 text-[14px] leading-relaxed text-muted">{body}</p>
        {address && (
          <a href={explorerAddress(address)} target="_blank" rel="noreferrer" className="u-link mt-4 inline-block font-mono text-[11px] text-faint hover:text-fg">
            {address.slice(0, 4)}…{address.slice(-4)} · all records on-chain
          </a>
        )}
      </div>
      <div className="flex-1">{children}</div>
    </div>
  );
}

export function AutopilotSection() {
  const log = useBotLog();
  const prices = usePythPrices(FEEDS);
  const fixes = fixesOf(log);
  const resolutions = resolutionsOf(log);
  const avgBefore = fixes.length ? fixes.reduce((s, e) => s + Math.abs(e.record.g0), 0) / fixes.length / 10_000 : null;
  const avgAfter = fixes.length ? fixes.reduce((s, e) => s + Math.abs(e.record.g1), 0) / fixes.length / 10_000 : null;

  return (
    <section id="autopilot" className="scroll-mt-20 border-t border-line py-28">
      <div className="wrap">
        <Reveal className="grid gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-end">
          <div>
            <Kicker no="06">Autopilot</Kicker>
            <h2 className="display mt-6 text-[clamp(2.2rem,4.6vw,4rem)]">
              <Words text="Two bots keep pairs priced and" />{" "}
              <span className="rw">
                <span className="serif-i text-world-a" style={{ "--w": 5 } as CSSProperties}>
                  settled.
                </span>
              </span>
            </h2>
          </div>
          <p className="rv text-[15px] leading-relaxed text-muted" style={{ "--d": 3 } as CSSProperties}>
            A keeper trades the direct B market back to the blend the branch markets imply. A resolver settles price conditions from Pyth at expiry. On test clusters the resolver also keeps a short live round open, so there is always a pair that settles within minutes. Neither bot holds
            user funds, and each one writes what it did, and why, into an on-chain memo you can check.
          </p>
        </Reveal>

        <Reveal className="mt-14 grid grid-cols-2 gap-px border border-line bg-line md:grid-cols-4">
          <Stat label="Keeper fixes" value={log.ready ? String(fixes.length) : "—"} tone="a" />
          <Stat label="Avg gap found" value={avgBefore === null ? "—" : pp(avgBefore, 1)} />
          <Stat label="Avg gap after" value={avgAfter === null ? "—" : pp(avgAfter, 1)} />
          <Stat label="Pyth settlements" value={log.ready ? String(resolutions.length) : "—"} tone="n" />
        </Reveal>

        <Reveal className="mt-6 grid gap-6 lg:grid-cols-2">
          <div className="rv" style={{ "--d": 0 } as CSSProperties}>
            <BotCard
              no="A"
              who="Coherence keeper"
              art="autopilot-keeper"
              tone="a"
              title="Closes the gap between B and its implied price."
              body="P(B) should equal P(A)·P(B|A) + P(¬A)·P(B|¬A). When the direct market drifts more than 1.5 pp from that blend, the keeper sizes a trade that lands it back on the line, and logs the gap before and after."
              address={log.addresses.keeper?.toBase58() ?? null}
            >
              <div className="border-b border-line px-4 py-2 font-mono text-[10.5px] tracking-[0.12em] text-faint">LATEST FIXES</div>
              <AutopilotFeed only="fix" limit={5} emptyText="No fixes yet: every direct market is inside the band." />
            </BotCard>
          </div>
          <div className="rv" style={{ "--d": 1 } as CSSProperties}>
            <BotCard
              no="B"
              who="Pyth resolver"
              art="autopilot-oracle"
              tone="n"
              title="Settles “if SOL closes above $X” from Pyth."
              body="Conditions written as a price threshold are created by the resolver and settled from a Pyth price published after expiry, read as soon as one lands. If none arrives within 20 minutes it uses the latest price and flags the result as stale. The price account, publish time and transaction are posted with the result."
              address={log.addresses.resolver?.toBase58() ?? null}
            >
              <div className="grid grid-cols-3 gap-px border-b border-line bg-line">
                {FEEDS.map((f) => (
                  <div key={f} className="bg-bg px-4 py-3">
                    <div className="font-mono text-[10px] tracking-[0.12em] text-faint">{f} · PYTH</div>
                    <div className="mt-1 text-[16px] font-light tabular-nums">
                      {prices[f] ? `$${prices[f].price.toLocaleString("en-US", { maximumFractionDigits: prices[f].price >= 1000 ? 0 : 2 })}` : "…"}
                    </div>
                  </div>
                ))}
              </div>
              <AutopilotFeed only="res" limit={4} emptyText="No conditions have expired yet. The next settlement appears here with its Pyth evidence." />
            </BotCard>
          </div>
        </Reveal>
        {CLUSTER === "localnet" && <p className="mt-4 font-mono text-[10.5px] text-faint">Prices read from Pyth&apos;s mainnet accounts; markets run on localnet.</p>}
      </div>
    </section>
  );
}
