import Parser from "rss-parser";
import { prisma } from "./prisma";

const FEEDS = [
  { source: "CoinDesk", url: "https://www.coindesk.com/arc/outboundfeeds/rss/" },
  { source: "Cointelegraph", url: "https://cointelegraph.com/rss" },
  { source: "Decrypt", url: "https://decrypt.co/feed" },
  { source: "MarketWatch", url: "https://feeds.content.dowjones.io/public/rss/mw_topstories" },
];
// asset tagging: keyword -> Wallex base asset
const TAGS: Record<string, string[]> = {
  BTC: ["bitcoin", "btc", "spot etf", "halving", "saylor", "microstrategy"],
  ETH: ["ethereum", "ether ", "eth ", "vitalik"],
  XAUT: ["gold", "bullion"], SLVON: ["silver"], USOON: ["oil", "crude", "opec", "brent", "wti"],
  COPXON: ["copper"], USDT: ["tether", "usdt", "stablecoin"], CNY: ["yuan", "china", "pboc"],
  MACRO: ["fed ", "federal reserve", "interest rate", "inflation", "cpi", "powell", "recession", "tariff", "war", "sanction", "iran"],
};
const POS = ["surge", "rally", "soar", "jump", "gain", "rise", "record high", "bull", "approve", "inflow", "adopt", "rebound", "breakout", "upgrade", "beat", "cut rates", "rate cut", "easing", "all-time high"];
const NEG = ["crash", "plunge", "drop", "fall", "slump", "bear", "hack", "exploit", "ban", "lawsuit", "sec sues", "outflow", "liquidat", "fear", "selloff", "sell-off", "reject", "fraud", "war", "sanction", "rate hike", "default", "bankrupt", "tumble", "slide"];
const HIGH = ["fed", "etf", "sec", "war", "sanction", "rate", "cpi", "opec", "hack", "ban"];

export function scoreText(t: string) {
  const s = " " + t.toLowerCase() + " ";
  let p = 0, n = 0; POS.forEach(w => s.includes(w) && p++); NEG.forEach(w => s.includes(w) && n++);
  const sentiment = p + n === 0 ? 0 : (p - n) / (p + n);
  const assets = Object.entries(TAGS).filter(([, ks]) => ks.some(k => s.includes(k))).map(([a]) => a);
  const impact = HIGH.some(w => s.includes(w)) ? "high" : assets.length ? "medium" : "low";
  return { sentiment, assets, impact };
}

const parser = new Parser({ timeout: 10000, headers: { "User-Agent": "Mozilla/5.0 wallex-assistant" } });
export async function fetchNews() {
  let added = 0;
  for (const f of FEEDS) {
    try {
      const feed = await parser.parseURL(f.url);
      for (const it of feed.items.slice(0, 30)) {
        if (!it.link || !it.title) continue;
        const summary = (it.contentSnippet ?? "").slice(0, 500);
        const sc = scoreText(it.title + " " + summary);
        const r = await prisma.news.upsert({
          where: { url: it.link }, update: {},
          create: { url: it.link, source: f.source, title: it.title, summary,
            published_at: it.isoDate ? new Date(it.isoDate) : new Date(), sentiment: sc.sentiment, impact: sc.impact, assets: sc.assets },
        });
        if (Date.now() - r.fetched_at.getTime() < 5000) added++;
      }
    } catch (e: any) { console.error("news", f.source, e.message); }
  }
  return added;
}

/** aggregated sentiment per asset in last N hours (weighted by impact & recency) */
export async function newsSentiment(hours = 48) {
  const since = new Date(Date.now() - hours * 3600_000);
  const items = await prisma.news.findMany({ where: { published_at: { gte: since } } });
  const agg: Record<string, { score: number; n: number; w: number }> = {};
  for (const it of items) {
    const w = (it.impact === "high" ? 2 : it.impact === "medium" ? 1 : 0.5) * Math.exp(-(Date.now() - it.published_at.getTime()) / (24 * 3600_000));
    for (const a of it.assets.length ? it.assets : ["MARKET"]) {
      agg[a] ??= { score: 0, n: 0, w: 0 };
      agg[a].score += Number(it.sentiment ?? 0) * w; agg[a].w += w; agg[a].n++;
    }
  }
  return Object.fromEntries(Object.entries(agg).map(([a, v]) => [a, { sentiment: v.w ? v.score / v.w : 0, count: v.n }]));
}
