// Database access. Every call is a Postgres function in supabase/migrations,
// called with the secret key. Shared by the server and the command-line scripts.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

export function makeClient(url: string, secretKey: string): SupabaseClient {
  return createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
  });
}

export function setClient(c: SupabaseClient) {
  client = c;
}

function getClient(): SupabaseClient {
  if (!client) {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SECRET_KEY;
    if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SECRET_KEY must be set");
    client = makeClient(url, key);
  }
  return client;
}

export class DbError extends Error {
  constructor(message: string, readonly code?: string) {
    super(message);
  }
}

export async function rpc<T = unknown>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await getClient().rpc(fn, args);
  if (error) throw new DbError(`${fn}: ${error.message}`, error.code);
  return data as T;
}
