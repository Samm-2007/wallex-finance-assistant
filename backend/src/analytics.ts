import { sql } from "./db";

const BASE = process.env.WALLEX_BASE_URL ?? "https://api.wallex.ir";
const cache = new Map<string, { t: number; v: any }>();
async function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const c = cache.get(key);
  if (c && Date.now() - c.t < ttlMs) return c.v;
  const v = await fn(); cache.set(key, { t: Date.now(), v }); return v;
}
const getJson = async (p: string) => {
  const r = await fetch(BASE + p, { signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error(`Wallex ${r.status}`);
  return r.json();
};

// ---------- markets ----------
export const allMarkets = () => cached("markets", 30_000, async () => {
  const d: any = await getJson("/v1/markets");
  return Object.values<any>(d.result.symbols).map(m => ({
    symbol: m.symbol, base: m.baseAsset, quote: m.quoteAsset, faName: m.faBaseAsset,
    price: Number(m.stats.lastPrice), bid: Number(m.stats.bidPrice), ask: Number(m.stats.askPrice),
    ch24: Number(m.stats["24h_ch"]), ch7d: Number(m.stats["7d_ch"]),
    high: Number(m.stats["24h_highPrice"]), low: Number(m.stats["24h_lowPrice"]),
    volQuote: Number(m.stats["24h_quoteVolume"]), buyPct: m.stats.direction?.BUY ?? null,
    minNotional: m.minNotional, minQty: m.minQty,
  })).filter(m => m.price > 0);
});

// ---------- indicators ----------
export const sma = (a: number[], n: number) => a.map((_, i) => i < n - 1 ? null : a.slice(i - n + 1, i + 1).reduce((s, x) => s + x, 0) / n);
export function ema(a: number[], n: number) {
  const k = 2 / (n + 1); const out: (number | null)[] = []; let prev: number | null = null;
  a.forEach((x, i) => { if (i < n - 1) return out.push(null);
    prev = prev == null ? a.slice(0, n).reduce((s, y) => s + y, 0) / n : x * k + prev * (1 - k); out.push(prev); });
  return out;
}
export function rsi(a: number[], n = 14) {
  const out: (number | null)[] = [null]; let g = 0, l = 0;
  for (let i = 1; i < a.length; i++) {
    const d = a[i] - a[i - 1], up = Math.max(d, 0), dn = Math.max(-d, 0);
    if (i <= n) { g += up / n; l += dn / n; out.push(i === n ? 100 - 100 / (1 + g / (l || 1e-9)) : null); }
    else { g = (g * (n - 1) + up) / n; l = (l * (n - 1) + dn) / n; out.push(100 - 100 / (1 + g / (l || 1e-9))); }
  }
  return out;
}
function bollinger(a: number[], n = 20) {
  const m = sma(a, n);
  return m.map((mid, i) => { if (mid == null) return null;
    const sd = Math.sqrt(a.slice(i - n + 1, i + 1).reduce((s, x) => s + (x - mid) ** 2, 0) / n);
    return { upper: mid + 2 * sd, lower: mid - 2 * sd }; });
}

const RES: Record<string, { res: string; sec: number; count: number }> = {
  "1h": { res: "1", sec: 60, count: 60 }, "1d": { res: "15", sec: 900, count: 96 },
  "1w": { res: "60", sec: 3600, count: 168 }, "1m": { res: "240", sec: 14400, count: 180 },
  "3m": { res: "1D", sec: 86400, count: 90 }, "1y": { res: "1D", sec: 86400, count: 365 },
};
export const candles = (symbol: string, range = "1w") => cached(`c:${symbol}:${range}`, 60_000, async () => {
  const r = RES[range] ?? RES["1w"]; const to = Math.floor(Date.now() / 1000), from = to - r.sec * r.count;
  const d: any = await getJson(`/v1/udf/history?symbol=${symbol}&resolution=${r.res}&from=${from}&to=${to}`);
  if (d.s !== "ok") return { symbol, range, candles: [], indicators: null, signal: null };
  const c = d.c.map(Number);
  const list = d.t.map((t: number, i: number) => ({ t: t * 1000, o: +d.o[i], h: +d.h[i], l: +d.l[i], c: c[i], v: +d.v[i] }));
  const ind = { sma20: sma(c, 20), ema50: ema(c, 50), rsi14: rsi(c), bb: bollinger(c) };
  return { symbol, range, candles: list, indicators: ind, signal: signalFrom(c, ind) };
});

function signalFrom(c: number[], ind: any) {
  const n = c.length - 1; if (n < 20) return null;
  const price = c[n], r = ind.rsi14[n], s20 = ind.sma20[n], e50 = ind.ema50[n], bb = ind.bb[n];
  const reasons: string[] = []; let score = 0;
  if (r != null) { if (r < 30) { score += 2; reasons.push(`RSI=${r.toFixed(0)} اشباع فروش`); }
    else if (r > 70) { score -= 2; reasons.push(`RSI=${r.toFixed(0)} اشباع خرید`); }
    else reasons.push(`RSI=${r.toFixed(0)} خنثی`); }
  if (s20 != null) { price > s20 ? (score++, reasons.push("قیمت بالای SMA20")) : (score--, reasons.push("قیمت زیر SMA20")); }
  if (e50 != null && s20 != null) { s20 > e50 ? (score++, reasons.push("روند کوتاه‌مدت صعودی (SMA20>EMA50)")) : (score--, reasons.push("روند کوتاه‌مدت نزولی")); }
  if (bb) { if (price < bb.lower) { score++; reasons.push("زیر باند پایین بولینگر"); } if (price > bb.upper) { score--; reasons.push("بالای باند بالای بولینگر"); } }
  const change = (price / c[0] - 1) * 100;
  const label = score >= 2 ? "خرید" : score <= -2 ? "فروش" : "نگهداری";
  return { score, label, reasons, rsi: r, change, volatility: stdPct(c) };
}
const stdPct = (c: number[]) => { const r = c.slice(1).map((x, i) => x / c[i] - 1); const m = r.reduce((s, x) => s + x, 0) / r.length;
  return Math.sqrt(r.reduce((s, x) => s + (x - m) ** 2, 0) / r.length) * 100; };

export const depth = (symbol: string) => cached(`d:${symbol}`, 5_000, async () => {
  const d: any = await getJson(`/v1/depth?symbol=${symbol}`);
  const map = (x: any) => ({ price: Number(x.price), qty: Number(x.quantity), sum: Number(x.sum) });
  return { ask: (d.result.ask ?? []).slice(0, 15).map(map), bid: (d.result.bid ?? []).slice(0, 15).map(map) };
});

// ---------- portfolio ----------
export async function portfolio() {
  const bals = await sql`SELECT DISTINCT ON (asset) asset, free, locked, captured_at FROM balances ORDER BY asset, captured_at DESC`;
  const mk = await allMarkets(); const px = new Map(mk.map(m => [m.symbol, m]));
  const items = bals.map((b: any) => {
    const qty = Number(b.free) + Number(b.locked);
    const m = b.asset === "TMN" ? null : px.get(b.asset + "TMN");
    const price = b.asset === "TMN" ? 1 : m?.price ?? 0;
    return { asset: b.asset, qty, free: Number(b.free), locked: Number(b.locked), price, ch24: m?.ch24 ?? 0, value: qty * price };
  }).sort((a, b) => b.value - a.value);
  const total = items.reduce((s, x) => s + x.value, 0);
  const pnl24 = items.reduce((s, x) => s + (x.asset === "TMN" ? 0 : x.value - x.value / (1 + x.ch24 / 100)), 0);
  const cash = items.find(x => x.asset === "TMN")?.value ?? 0;
  return { total, pnl24, cashPct: total ? cash / total * 100 : 0,
    items: items.map(x => ({ ...x, pct: total ? x.value / total * 100 : 0 })),
    usdt: px.get("USDTTMN")?.price ?? null };
}
export async function snapshotPortfolio() {
  const p = await portfolio(); if (!p.total) return;
  await sql`INSERT INTO portfolio_history (total_tmn, breakdown) VALUES (${p.total}, ${sql.json(p.items.map(i => ({ a: i.asset, v: i.value })))})`;
}
export const portfolioHistory = () => sql`SELECT total_tmn, captured_at FROM portfolio_history ORDER BY captured_at DESC LIMIT 500`;

// insights: rule-based alerts for the overview
export async function insights() {
  const p = await portfolio(); const out: { level: string; text: string }[] = [];
  if (p.cashPct > 80) out.push({ level: "info", text: `${p.cashPct.toFixed(0)}٪ پرتفو نقد تومانی است؛ در تورم ارزش واقعی کاهش می‌یابد — استراتژی DCA یا تخصیص به دارایی‌های حفظ ارزش (BTC/طلا/USDT) را بررسی کنید.` });
  for (const i of p.items) if (i.asset !== "TMN" && i.value > 0 && i.value < 50_000) out.push({ level: "low", text: `${i.asset} مقدار خرد (${Math.round(i.value).toLocaleString()} تومان) — کمتر از حداقل سفارش؛ قابل معامله نیست.` });
  for (const s of ["BTCTMN", "ETHTMN", "XAUTTMN", "USDTTMN"]) {
    try { const c: any = await candles(s, "1m"); const sg = c.signal; if (!sg) continue;
      if (sg.rsi != null && (sg.rsi < 30 || sg.rsi > 70)) out.push({ level: "warn", text: `${s}: ${sg.reasons[0]} (روزانه ۴ساعته)` });
    } catch {}
  }
  return out;
}
