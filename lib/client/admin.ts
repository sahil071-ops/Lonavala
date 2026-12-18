"use client";
import { refresh } from "./store";

export type AdminResult<T> = { ok: true; data: T } | { ok: false; error: string };

/** Organiser changes go straight to the server: they need signal. Refreshes the event after. */
export async function admin<T = Record<string, unknown>>(url: string, method: "POST" | "PATCH" | "PUT" | "DELETE", body?: unknown): Promise<AdminResult<T>> {
  let res: Response;
  try {
    res = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    return { ok: false, error: "No signal. Nothing changed. Try again when you have some." };
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, error: data.error ?? `Couldn't save (${res.status})` };
  await refresh();
  return { ok: true, data: data as T };
}
