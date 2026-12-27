import "server-only";
import { neon } from "@neondatabase/serverless";
import { createSeedData } from "./seed";
import type { AppData } from "@/domain/types";

export async function readPostgresData(databaseUrl: string): Promise<AppData> {
  const sql = neon(databaseUrl);
  await sql`CREATE TABLE IF NOT EXISTS havelska_state (id INTEGER PRIMARY KEY, payload JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`;
  const rows = await sql`SELECT payload FROM havelska_state WHERE id = 1`;
  if (rows.length) return rows[0].payload as AppData;
  const seed = createSeedData();
  await sql`INSERT INTO havelska_state (id, payload) VALUES (1, ${JSON.stringify(seed)}::jsonb) ON CONFLICT (id) DO NOTHING`;
  const inserted = await sql`SELECT payload FROM havelska_state WHERE id = 1`;
  return inserted[0].payload as AppData;
}
export async function writePostgresData(databaseUrl: string, data: AppData) {
  const sql = neon(databaseUrl);
  // The app stores its state as one row. Compare versions atomically so concurrent
  // submissions and host corrections cannot silently overwrite one another.
  const previous = data.updatedAt ?? null;
  const updatedAt = new Date(Math.max(Date.now(), (Date.parse(previous ?? "") || 0) + 1)).toISOString();
  const payload = JSON.stringify({ ...data, updatedAt });
  const rows = await sql`UPDATE havelska_state SET payload = ${payload}::jsonb, updated_at = NOW()
    WHERE id = 1 AND (payload->>'updatedAt') IS NOT DISTINCT FROM ${previous}::text RETURNING id`;
  if (!rows.length) throw new Error("Data se mezitím změnila. Obnov stránku a zkus akci znovu.");
}
