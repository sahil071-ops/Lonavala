// Sign-in codes: 8 characters shown as K7MQ-4XPT, from an alphabet with no 0, O, 1, I or L.
import { createHmac, randomInt } from "node:crypto";

export const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const CODE_LENGTH = 8;

export function generateCode(): string {
  let s = "";
  for (let i = 0; i < CODE_LENGTH; i++) s += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return s;
}

/** Ignore case, spaces and dashes. Returns null if it can't be a code. */
export function normaliseCode(input: string): string | null {
  const s = input.toUpperCase().replace(/[\s-]/g, "");
  if (s.length !== CODE_LENGTH) return null;
  for (const ch of s) if (!CODE_ALPHABET.includes(ch)) return null;
  return s;
}

export function formatCode(code: string): string {
  return code.slice(0, 4) + "-" + code.slice(4);
}

export function hashCode(code: string, pepper: string): string {
  return createHmac("sha256", pepper).update("code:" + code).digest("hex");
}

export function joinLink(appUrl: string, code: string): string {
  return `${appUrl.replace(/\/$/, "")}/join#${formatCode(code)}`;
}

export function whatsappLink(name: string, appUrl: string, code: string): string {
  const text = `Hi ${name}, here's your link for the climbing weekend. Tap it to sign in: ${joinLink(appUrl, code)}\nYour code is ${formatCode(code)}. Keep it to yourself.`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
