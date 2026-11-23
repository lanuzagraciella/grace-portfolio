import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";

/** Development fallback: append submissions to .data/<name>.jsonl. */
export async function appendLocal(name: string, record: unknown) {
  const preview = process.env.VERCEL_ENV === "preview";
  if (process.env.NODE_ENV === "production" && !preview) throw new Error("local_inbox_disabled_in_production");
  // Preview links: write to the function's temp folder (test submissions only, not kept).
  const dir = preview ? "/tmp/.data" : path.join(process.cwd(), ".data");
  await fs.mkdir(dir, { recursive: true });
  await fs.appendFile(path.join(dir, `${name}.jsonl`), JSON.stringify(record) + "\n");
}

/** Small in-memory limiter — good enough to slow bots on a single instance. */
const hits = new Map<string, number[]>();
export function rateLimited(key: string, max = 5, windowMs = 10 * 60 * 1000) {
  const now = Date.now();
  const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  list.push(now);
  hits.set(key, list);
  return list.length > max;
}
export const clientIp = (req: Request) =>
  req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
