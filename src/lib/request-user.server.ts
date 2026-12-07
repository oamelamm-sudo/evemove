import { getRequest } from "@tanstack/react-start/server";
import { createClient } from "@supabase/supabase-js";

/** The signed-in user's id when the request carries a valid session token, otherwise null. */
export async function verifiedUserId(): Promise<string | null> {
  const header = getRequest()?.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (token.split(".").length !== 3) return null;
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) return null;
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.auth.getClaims(token);
  return !error && data?.claims?.sub ? String(data.claims.sub) : null;
}
