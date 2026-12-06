"use client";

// One shared poller for the keeper and resolver logs, read from their on-chain
// memos. Every component that needs the log subscribes to the same store.
import { useSyncExternalStore } from "react";
import { Connection, PublicKey } from "@solana/web3.js";
import { RPC_URL } from "../lib/config";
import { BOT_ENV, fetchBotEvents, liftSeriesFrom, type BotAddresses, type BotEvent, type FixRecord, type LiftPoint, type ResRecord } from "../lib/bots";

export interface BotLog {
  ready: boolean;
  addresses: BotAddresses;
  /** newest first */
  events: BotEvent[];
  error: string | null;
  updatedAt: number;
}

const POLL_MS = 20_000;
let state: BotLog = { ready: false, addresses: BOT_ENV, events: [], error: null, updatedAt: 0 };
const listeners = new Set<() => void>();
let started = false;
let timer: ReturnType<typeof setTimeout> | null = null;

function set(next: Partial<BotLog>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

async function resolveAddresses(): Promise<BotAddresses> {
  if (BOT_ENV.keeper && BOT_ENV.resolver) return BOT_ENV;
  try {
    const r = await fetch("/api/bots").then((x) => x.json());
    return {
      keeper: BOT_ENV.keeper ?? (r.keeper ? new PublicKey(r.keeper) : null),
      resolver: BOT_ENV.resolver ?? (r.resolver ? new PublicKey(r.resolver) : null),
    };
  } catch {
    return BOT_ENV;
  }
}

async function poll() {
  const connection = new Connection(RPC_URL, "confirmed");
  try {
    const addresses = state.ready ? state.addresses : await resolveAddresses();
    const [k, r] = await Promise.all([
      addresses.keeper ? fetchBotEvents(connection, addresses.keeper, 300) : Promise.resolve([]),
      addresses.resolver ? fetchBotEvents(connection, addresses.resolver, 100) : Promise.resolve([]),
    ]);
    set({ ready: true, addresses, events: [...k, ...r].sort((a, b) => b.time - a.time), error: null, updatedAt: Date.now() });
  } catch (e) {
    set({ ready: true, error: e instanceof Error ? e.message : String(e) });
  }
  timer = setTimeout(tick, POLL_MS);
}

function tick() {
  if (typeof document !== "undefined" && document.visibilityState === "hidden") {
    timer = setTimeout(tick, POLL_MS);
    return;
  }
  void poll();
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  if (!started) {
    started = true;
    void poll();
  }
  return () => {
    listeners.delete(cb);
    if (listeners.size === 0 && timer) {
      clearTimeout(timer);
      timer = null;
      started = false;
    }
  };
}

const SERVER: BotLog = { ready: false, addresses: BOT_ENV, events: [], error: null, updatedAt: 0 };

export function useBotLog(): BotLog {
  return useSyncExternalStore(subscribe, () => state, () => SERVER);
}

// ---------------------------------------------------------------- selectors

export type FixEvent = BotEvent & { record: FixRecord };
export type ResEvent = BotEvent & { record: ResRecord };

export function fixesOf(log: BotLog, pairId?: number): FixEvent[] {
  return log.events.filter((e): e is FixEvent => e.record.k === "fix" && (pairId === undefined || e.record.p === pairId));
}

export function resolutionsOf(log: BotLog): ResEvent[] {
  return log.events.filter((e): e is ResEvent => e.record.k === "res");
}

export function resolutionFor(log: BotLog, market: string): ResEvent | null {
  return resolutionsOf(log).find((e) => e.record.m === market) ?? null;
}

export type { LiftPoint };

/** Oldest first. */
export function liftSeries(log: BotLog, pairId: number): LiftPoint[] {
  return liftSeriesFrom(log.events, pairId);
}
