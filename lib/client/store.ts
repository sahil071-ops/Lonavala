"use client";
// The phone's copy of the event, and the outbox.
//
// - The last event we fetched is kept in IndexedDB, so every screen opens with no signal.
// - Climbs, edits, removals and check-ins go into the outbox first, then get sent in order.
//   Each carries a client-made UUID, so a retry never saves twice.
// - Something waiting in the outbox is never shown as saved on the server.
import { useEffect, useSyncExternalStore } from "react";
import type { EventState, Viewer } from "../standings";
import { kvDel, kvGet, kvSet, outboxAll, outboxDel, outboxPut } from "./idb";

export type Snapshot = { viewer: Viewer; state: EventState; fetchedAt: number };

export type OutboxKind = "log" | "edit" | "remove" | "restore" | "checkin";

export type OutboxItem = {
  client_id: string;
  kind: OutboxKind;
  url: string;
  method: "POST" | "PUT";
  body: Record<string, unknown>;
  /** Short words for the person: "Godfather", "Check-in at Waghdhundi". */
  label: string;
  /** The climb an edit, removal or put-back is for. */
  climb_id?: string;
  /** Who queued it. Only sent while that person is signed in. */
  owner: string;
  created_at: string;
  status: "waiting" | "sending" | "refused";
  error?: string;
};

type Store = {
  loaded: boolean;
  snap: Snapshot | null;
  outbox: OutboxItem[];
  online: boolean;
  /** Fetching the event failed with no signal. */
  stale: boolean;
  /** The server no longer knows this session. */
  signedOut: boolean;
  /** client_id -> server id, for things sent since this page opened. */
  sent: Record<string, string>;
  /** When the next automatic retry happens, if one is planned. */
  retryAt: number | null;
};

const SNAP_KEY = "snapshot";
const RETRY_DELAYS = [5, 10, 20, 40, 60];

let store: Store = { loaded: false, snap: null, outbox: [], online: true, stale: false, signedOut: false, sent: {}, retryAt: null };
const listeners = new Set<() => void>();
let started = false;
let flushing = false;
let retryIndex = 0;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let refreshing: Promise<void> | null = null;

function set(patch: Partial<Store>) {
  store = { ...store, ...patch };
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

const byTime = (a: OutboxItem, b: OutboxItem) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0);

async function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  set({ online: navigator.onLine });
  const [snap, outbox] = await Promise.all([kvGet<Snapshot>(SNAP_KEY).catch(() => undefined), outboxAll<OutboxItem>().catch(() => [])]);
  set({
    loaded: !!snap,
    snap: snap ?? null,
    // Anything that was mid-send when the page closed is just waiting again.
    outbox: (outbox ?? []).map((i) => (i.status === "sending" ? { ...i, status: "waiting" as const } : i)).sort(byTime),
  });
  window.addEventListener("online", () => {
    set({ online: true });
    retryIndex = 0;
    void flush();
  });
  window.addEventListener("offline", () => set({ online: false }));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      void refresh();
      void flush();
    }
  });
  await refresh();
  void flush();
}

/** Fetch the event from the server. With no signal, keep what we have. */
export function refresh(): Promise<void> {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    try {
      const res = await fetch("/api/state", { cache: "no-store", headers: { accept: "application/json" } });
      if (res.status === 401) {
        await kvDel(SNAP_KEY).catch(() => {});
        set({ signedOut: true, loaded: true, snap: null });
        return;
      }
      if (!res.ok) throw new Error(String(res.status));
      const body = (await res.json()) as { viewer: Viewer; state: EventState };
      const snap: Snapshot = { ...body, fetchedAt: Date.now() };
      for (const c of snap.state.crags) c.multiplier = Number(c.multiplier);
      set({ snap, loaded: true, stale: false, signedOut: false, online: true });
      await kvSet(SNAP_KEY, snap).catch(() => {});
    } catch {
      set({ stale: true, loaded: true });
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

function scheduleRetry() {
  if (retryTimer) clearTimeout(retryTimer);
  if (retryIndex >= RETRY_DELAYS.length) {
    // Out of automatic tries. Reconnecting, coming back to the tab or Try again starts over.
    set({ retryAt: null });
    return;
  }
  const ms = RETRY_DELAYS[retryIndex++] * 1000;
  set({ retryAt: Date.now() + ms });
  retryTimer = setTimeout(() => {
    retryTimer = null;
    void flush();
  }, ms);
}

async function save(item: OutboxItem) {
  set({ outbox: [...store.outbox.filter((i) => i.client_id !== item.client_id), item].sort(byTime) });
  await outboxPut(item).catch(() => {});
}

async function drop(clientId: string) {
  set({ outbox: store.outbox.filter((i) => i.client_id !== clientId) });
  await outboxDel(clientId).catch(() => {});
}

/** Send what's waiting, oldest first. Stops at the first sign of no signal. */
export async function flush(): Promise<void> {
  if (flushing) return;
  const me = store.snap?.viewer.id;
  if (!me) return;
  flushing = true;
  let sentAny = false;
  try {
    for (const item of [...store.outbox]) {
      if (item.status !== "waiting" || item.owner !== me) continue;
      if (!store.outbox.some((i) => i.client_id === item.client_id)) continue; // discarded meanwhile
      await save({ ...item, status: "sending" });
      let res: Response;
      try {
        res = await fetch(item.url, { method: item.method, headers: { "content-type": "application/json" }, body: JSON.stringify(item.body) });
      } catch {
        await save({ ...item, status: "waiting", error: undefined });
        set({ online: navigator.onLine });
        scheduleRetry();
        return;
      }
      const body = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
      if (res.ok) {
        await drop(item.client_id);
        set({ sent: { ...store.sent, [item.client_id]: body.id ?? "" } });
        sentAny = true;
        retryIndex = 0;
      } else if (res.status === 401) {
        await save({ ...item, status: "waiting", error: "Sign in again to send this." });
        set({ signedOut: true });
        return;
      } else if (res.status >= 500 || res.status === 408 || res.status === 429) {
        await save({ ...item, status: "waiting", error: undefined });
        scheduleRetry();
        return;
      } else {
        // The server refused it. Keep it, with the reason, until the person discards it.
        await save({ ...item, status: "refused", error: body.error ?? `Refused (${res.status})` });
      }
    }
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = null;
    set({ retryAt: null });
  } finally {
    flushing = false;
    if (sentAny) void refresh();
  }
}

export async function enqueue(item: Omit<OutboxItem, "owner" | "created_at" | "status">): Promise<void> {
  const owner = store.snap?.viewer.id;
  if (!owner) throw new Error("Not signed in");
  await save({ ...item, owner, created_at: new Date().toISOString(), status: "waiting" });
  retryIndex = 0;
  void flush();
}

/** Drop something from the outbox. Undo on a waiting climb does this. */
export async function discard(clientId: string) {
  await drop(clientId);
}

/** Change a climb that hasn't been sent yet, in place. */
export async function replacePending(clientId: string, body: Record<string, unknown>, label?: string) {
  const item = store.outbox.find((i) => i.client_id === clientId);
  if (!item) return false;
  await save({ ...item, body: { ...item.body, ...body }, label: label ?? item.label, status: "waiting", error: undefined });
  void flush();
  return true;
}

export function tryAgain() {
  retryIndex = 0;
  for (const i of store.outbox) if (i.status === "refused") void save({ ...i, status: "waiting", error: undefined });
  void flush();
  void refresh();
}

export async function signOut() {
  await fetch("/api/auth/sign-out", { method: "POST" }).catch(() => null);
  await kvDel(SNAP_KEY).catch(() => {});
  window.location.replace("/signin");
}

/** The phone's copy of the event and the outbox, for a screen. */
export function useApp(): Store {
  useEffect(() => {
    void start();
  }, []);
  return useSyncExternalStore(subscribe, () => store, () => store);
}

/** Refetch every `ms` while the page is visible (the board uses 20 seconds). */
export function usePolling(ms: number) {
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, ms);
    return () => clearInterval(id);
  }, [ms]);
}

/** Refetch when a screen opens. */
export function useFreshOnOpen() {
  useEffect(() => {
    if (started) void refresh();
  }, []);
}
