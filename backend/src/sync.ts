import { sql } from "./db";
import { wallex } from "./wallex";

const WATCH = (process.env.WATCH_SYMBOLS ?? "BTCUSDT,ETHUSDT,USDTTMN,BTCTMN").split(",").map(s => s.trim());

export async function syncMarkets() {
  const data: any = await wallex.markets();
  const symbols = data?.result?.symbols ?? {};
  let n = 0;
  for (const sym of WATCH) {
    const m = symbols[sym];
    if (!m) continue;
    const s = m.stats ?? {};
    await sql`INSERT INTO market_snapshots (symbol,last_price,bid,ask,change_24h,volume_24h,raw)
      VALUES (${sym}, ${s.lastPrice ?? null}, ${s.bidPrice ?? null}, ${s.askPrice ?? null},
              ${s["24h_ch"] ?? null}, ${s["24h_volume"] ?? null}, ${sql.json(s)})`;
    n++;
  }
  return n;
}

export async function syncBalances() {
  if (!wallex.hasKey()) return 0;
  const data: any = await wallex.balances();
  const bals = data?.result?.balances ?? {};
  let n = 0;
  for (const [asset, b] of Object.entries<any>(bals)) {
    const free = Number(b.value ?? 0), locked = Number(b.locked ?? 0);
    if (free + locked <= 0) continue;
    await sql`INSERT INTO balances (asset,free,locked) VALUES (${asset}, ${free}, ${locked})`;
    n++;
  }
  return n;
}

export async function syncTrades() {
  if (!wallex.hasKey()) return 0;
  const data: any = await wallex.trades();
  const list = data?.result?.AccountLatestTrades ?? [];
  let n = 0;
  for (const t of list) {
    const r = await sql`INSERT INTO transactions (external_id,type,symbol,price,quantity,total,fee,raw,executed_at)
      VALUES (${String(t.clientOrderID ?? t.clientOrderId ?? t.id ?? crypto.randomUUID())}, ${t.isBuyer ? "buy" : "sell"}, ${t.symbol},
        ${t.price ?? null}, ${t.quantity ?? null}, ${t.sum ?? null}, ${t.fee ?? null}, ${sql.json(t)},
        ${t.timestamp ?? new Date().toISOString()})
      ON CONFLICT (external_id) DO NOTHING`;
    n += r.count;
  }
  return n;
}

export async function syncAll() {
  const out: Record<string, number | string> = {};
  for (const [k, fn] of Object.entries({ markets: syncMarkets, balances: syncBalances, trades: syncTrades })) {
    try { out[k] = await fn(); } catch (e: any) { out[k] = "error: " + e.message; }
  }
  await sql`INSERT INTO agent_log (agent,message) VALUES ('sync', ${JSON.stringify(out)})`;
  return out;
}
