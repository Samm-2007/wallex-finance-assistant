/**
 * Logical decision engine: chart signals (multi-timeframe) + news sentiment + portfolio + plan constraints
 * => scored options. Deterministic & explainable. AI agents (Codex/Claude) read these and write their own analyses.
 */
import { prisma, ser } from "./prisma";
import { candles, portfolio, allMarkets } from "./analytics";
import { newsSentiment } from "./news";
import { UNIVERSE, NEWS_KEY } from "./universe";

export async function scoreSymbol(symbol: string, news?: Record<string, any>) {
  const base = UNIVERSE.find(u => u.symbol === symbol)?.base ?? symbol.replace(/TMN$|USDT$/, "");
  news ??= await newsSentiment();
  const [d, w, m]: any[] = await Promise.all([candles(symbol, "1d"), candles(symbol, "1w"), candles(symbol, "3m")]);
  const sigs = { "1d": d.signal, "1w": w.signal, "3m": m.signal };
  // weights: long-term trend matters more
  const tech = ((d.signal?.score ?? 0) * 0.2 + (w.signal?.score ?? 0) * 0.35 + (m.signal?.score ?? 0) * 0.45) / 4 * 100; // ~-100..100
  const ns = news[NEWS_KEY[base] ?? base]?.sentiment ?? 0, nm = news.MACRO?.sentiment ?? 0;
  const newsScore = (ns * 0.7 + nm * 0.3) * 100;
  const momentum = Math.max(-100, Math.min(100, (m.signal?.change ?? 0)));
  const score = Math.round(tech * 0.55 + newsScore * 0.25 + momentum * 0.2);
  const last = m.candles.at(-1)?.c ?? null;
  const vol = m.signal?.volatility ?? 2;
  // support/resistance from 3m candles for buy/sell zones
  const lows = m.candles.slice(-30).map((c: any) => c.l), highs = m.candles.slice(-30).map((c: any) => c.h);
  const zone = last ? {
    buy: [Math.min(...lows), last * (1 - vol * 1.5 / 100)].sort((a, b) => a - b),
    sell: [last * (1 + vol * 2 / 100), Math.max(...highs)].sort((a, b) => a - b),
    stop: last * (1 - vol * 4 / 100),
  } : null;
  return { symbol, base, score, tech: Math.round(tech), news: Math.round(newsScore), momentum: Math.round(momentum),
    newsCount: news[NEWS_KEY[base] ?? base]?.count ?? 0, signals: sigs, price: last, volatility: vol, zone };
}

export async function marketScan() {
  const news = await newsSentiment();
  const out = [];
  for (const u of UNIVERSE) { try { out.push({ ...(await scoreSymbol(u.symbol, news)), category: u.category, fa: u.fa, risk: u.risk }); } catch {} }
  return out.sort((a, b) => b.score - a.score);
}

/** Build an optimized basket: score-weighted, risk-adjusted, max per category, liquidity reserve */
export async function buildBasket(opts: { riskCoefficient?: number; liquidPct?: number; symbols?: string[] } = {}) {
  const rc = opts.riskCoefficient ?? 1, liquid = opts.liquidPct ?? 20;
  let scan = await marketScan();
  if (opts.symbols?.length) scan = scan.filter(s => opts.symbols!.includes(s.symbol));
  // keep one instrument per category (best score) to diversify
  const best = new Map<string, any>(); for (const s of scan) if (!best.has(s.category)) best.set(s.category, s);
  const picks = [...best.values()];
  // raw weight = exp(score/40) / risk^(1/rc) ; aggressive (rc>1) tolerates risk more
  const raw = picks.map(p => ({ p, w: Math.exp(p.score / 40) / Math.pow(p.risk, 1 / rc) }));
  const sum = raw.reduce((s, x) => s + x.w, 0);
  const investable = 100 - liquid;
  const cap = Math.min(60, 25 * rc + 10);
  let alloc = raw.map(x => ({ symbol: x.p.symbol, category: x.p.category, fa: x.p.fa, score: x.p.score, weight: Math.min(cap, x.w / sum * investable) }));
  const used = alloc.reduce((s, a) => s + a.weight, 0);
  alloc = alloc.map(a => ({ ...a, weight: +(a.weight * investable / used).toFixed(1) })).filter(a => a.weight >= 2);
  return { liquidPct: liquid, riskCoefficient: rc, allocations: alloc };
}

/** Generate options for the user: what to do now */
export async function generateOptions(save = true) {
  const [scan, pf, plans] = await Promise.all([marketScan(), portfolio(), prisma.plans.findMany({ where: { status: "active" }, include: { allocations: true } })]);
  const options: any[] = [];
  const cash = pf.items.find(i => i.asset === "TMN")?.value ?? 0;
  for (const s of scan.slice(0, 3)) if (s.score > 15) options.push({
    type: "buy", symbol: s.symbol, title: `خرید پله‌ای ${s.fa}`, score: s.score,
    why: `امتیاز ${s.score} (تکنیکال ${s.tech}، اخبار ${s.news}، مومنتوم ${s.momentum})`,
    zone: s.zone, amountTmn: Math.round(cash * 0.05 * Math.min(1, s.score / 50)) });
  for (const h of pf.items) {
    const s = scan.find(x => x.base === h.asset); if (!s || h.value < 100_000) continue;
    if (s.score < -20) options.push({ type: "sell", symbol: s.symbol, title: `کاهش ${s.fa}`, score: s.score, why: `امتیاز منفی ${s.score}`, zone: s.zone, amountTmn: Math.round(h.value * 0.3) });
    else options.push({ type: "hold", symbol: s.symbol, title: `نگهداری ${s.fa}`, score: s.score, why: `حد ضرر پیشنهادی ${Math.round(s.zone?.stop ?? 0).toLocaleString()}`, zone: s.zone });
  }
  if (pf.cashPct > 60) options.push({ type: "plan", title: "ساخت پلن سبد چندبازاری", score: 0, why: `${pf.cashPct.toFixed(0)}٪ نقد است؛ با پلن، خرید پله‌ای و هدف‌دار انجام شود` });
  for (const p of plans) {
    const v = Number(p.current_value_tmn ?? 0), s0 = Number(p.start_value_tmn ?? 0);
    if (s0 && (v / s0 - 1) * 100 >= Number(p.target_profit_pct)) options.push({ type: "take_profit", title: `پلن «${p.name}» به هدف سود رسید`, score: 50, why: "سیو سود / بستن پلن" });
    const days = (p.deadline.getTime() - Date.now()) / 86400_000;
    if (days < 3 && days > 0) options.push({ type: "deadline", title: `ددلاین پلن «${p.name}» نزدیک است (${days.toFixed(1)} روز)`, score: 40, why: "به تدریج به هدف نهایی/نقد تبدیل شود" });
  }
  const summary = `بهترین‌ها: ${scan.slice(0, 3).map(s => `${s.fa} (${s.score})`).join("، ")} | ضعیف‌ترین: ${scan.at(-1)?.fa} (${scan.at(-1)?.score})`;
  if (save) await prisma.ai_analyses.create({ data: { scope: "market", summary, score: Math.round(scan.reduce((s, x) => s + x.score, 0) / (scan.length || 1)), options: ser(options), inputs: ser(scan.map(({ signals, ...r }) => r)) } });
  return { summary, options, scan };
}
