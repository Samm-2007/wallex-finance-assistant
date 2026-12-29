import { Elysia, t } from "elysia";
import { cors } from "@elysiajs/cors";
import { sql } from "./db";
import { prisma, ser } from "./prisma";
import { wallex } from "./wallex";
import { syncAll } from "./sync";
import { allMarkets, candles, depth, portfolio, portfolioHistory, insights, snapshotPortfolio } from "./analytics";
import { checkIp, lastIp, setSetting, ackChange } from "./ip";
import { fetchNews, newsSentiment } from "./news";
import { marketScan, buildBasket, generateOptions, scoreSymbol } from "./engine";
import { createPlan, getPlan, listPlans, setPlanStatus, generateTargets, planTick } from "./plans";
import { watchTick, onEvent, emit } from "./watcher";
import { executeOrder, trackOrders, prepare } from "./execution";
import { UNIVERSE } from "./universe";

const LIVE = () => process.env.ALLOW_LIVE_ORDERS === "true";
const B = (x: string | number) => BigInt(x);

// safe runner for schedulers
const jobs: Record<string, { last?: string; error?: string; ms?: number }> = {};
const run = (name: string, fn: () => Promise<any>) => async () => {
  const t0 = Date.now();
  try { await fn(); jobs[name] = { last: new Date().toISOString(), ms: Date.now() - t0 }; }
  catch (e: any) { jobs[name] = { last: new Date().toISOString(), error: e.message }; console.error(name, e.message); }
};

const app = new Elysia()
  .use(cors())
  .onError(({ error, set }) => { set.status = set.status && set.status !== 200 ? set.status : 400; return { error: (error as any)?.message ?? String(error) }; })
  .get("/api/health", async () => ({ ok: true, db: (await sql`select 1 as x`)[0].x === 1, wallexKey: wallex.hasKey(), liveOrders: LIVE(),
    maxOrderTmn: Number(process.env.MAX_ORDER_TMN ?? 2_000_000), jobs }))

  // ---- legacy dashboard ----
  .get("/api/dashboard", async () => {
    const [prices, balances, decisions, actions, predictions, txs, orders, log] = await Promise.all([
      sql`SELECT DISTINCT ON (symbol) symbol,last_price,bid,ask,change_24h,volume_24h,captured_at FROM market_snapshots ORDER BY symbol, captured_at DESC`,
      sql`SELECT DISTINCT ON (asset) asset,free,locked,value_tmn,captured_at FROM balances ORDER BY asset, captured_at DESC`,
      sql`SELECT * FROM decisions ORDER BY created_at DESC LIMIT 20`,
      sql`SELECT * FROM action_items WHERE status IN ('todo','doing') ORDER BY CASE priority WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, created_at`,
      sql`SELECT * FROM predictions ORDER BY created_at DESC LIMIT 20`,
      sql`SELECT id,type,symbol,price,quantity,total,fee,executed_at FROM transactions ORDER BY executed_at DESC LIMIT 50`,
      sql`SELECT * FROM orders ORDER BY created_at DESC LIMIT 50`,
      sql`SELECT * FROM agent_log ORDER BY created_at DESC LIMIT 40`,
    ]);
    return { prices, balances, decisions, actions, predictions, txs, orders, log };
  })
  .post("/api/sync", async () => { const r = await syncAll(); await snapshotPortfolio(); return r; })

  // ---- market / charts ----
  .get("/api/learnings", async ({ query }) => ser(await prisma.learnings.findMany({ where: { asset: (query.asset as string) ?? "BTC" }, orderBy: { confidence: "desc" } })))
  .get("/api/knowledge/:asset", async ({ params, set }) => { const f = Bun.file(`${import.meta.dir}/../../knowledge/${params.asset.toLowerCase().replace(/[^a-z]/g, "")}.json`); if (!(await f.exists())) { set.status = 404; return { error: "not found" }; } return f.json(); })
  .get("/api/backtests", async () => ser(await prisma.backtests.findMany({ orderBy: { created_at: "desc" }, omit: { trade_log: true } })))
  .get("/api/universe", () => UNIVERSE)
  .get("/api/markets", () => allMarkets())
  .get("/api/candles/:symbol", ({ params, query }) => candles(params.symbol, (query.range as string) ?? "1w"))
  .get("/api/depth/:symbol", ({ params }) => depth(params.symbol))
  .get("/api/score/:symbol", ({ params }) => scoreSymbol(params.symbol))

  // ---- portfolio ----
  .get("/api/portfolio", () => portfolio())
  .get("/api/portfolio/history", () => portfolioHistory())
  .get("/api/insights", () => insights())

  // ---- news ----
  .get("/api/news", async ({ query }) => ser(await prisma.news.findMany({
    where: query.asset ? { assets: { has: String(query.asset) } } : {}, orderBy: { published_at: "desc" }, take: Number(query.limit ?? 60) })))
  .get("/api/news/sentiment", () => newsSentiment())
  .post("/api/news/refresh", async () => ({ added: await fetchNews() }))

  // ---- AI / engine ----
  .get("/api/ai/scan", () => marketScan())
  .get("/api/ai/options", () => generateOptions(false))
  .post("/api/ai/analyze", () => generateOptions(true))
  .get("/api/ai/analyses", async () => ser(await prisma.ai_analyses.findMany({ orderBy: { created_at: "desc" }, take: 20 })))
  .post("/api/ai/analyses", async ({ body }) => ser(await prisma.ai_analyses.create({ data: body as any })), {
    body: t.Object({ scope: t.String(), summary: t.String(), symbol: t.Optional(t.String()), score: t.Optional(t.Number()),
      options: t.Optional(t.Any()), inputs: t.Optional(t.Any()), created_by: t.Optional(t.String()) }) })
  .get("/api/ai/basket", ({ query }) => buildBasket({ riskCoefficient: Number(query.risk ?? 1), liquidPct: Number(query.liquid ?? 20),
    symbols: query.symbols ? String(query.symbols).split(",") : undefined }))
  // full context for an AI agent in one call
  .get("/api/ai/context", async () => {
    const [pf, scan, sent, plans, news, targets, orders, ip] = await Promise.all([portfolio(), marketScan(), newsSentiment(), listPlans(),
      prisma.news.findMany({ orderBy: { published_at: "desc" }, take: 15, where: { impact: { in: ["high", "medium"] } } }),
      prisma.trade_targets.findMany({ where: { status: { in: ["watching", "proposed"] } } }),
      prisma.orders.findMany({ orderBy: { created_at: "desc" }, take: 15 }), lastIp()]);
    return ser({ now: new Date(), liveOrders: LIVE(), ip, portfolio: pf, scan: scan.map(({ signals, ...s }) => s), newsSentiment: sent,
      topNews: news.map(n => ({ t: n.title, s: n.sentiment, a: n.assets, at: n.published_at })), plans, targets, orders });
  })

  // ---- plans ----
  .get("/api/plans", () => listPlans())
  .get("/api/plans/:id", ({ params }) => getPlan(B(params.id)))
  .post("/api/plans", ({ body }) => createPlan(body as any), {
    body: t.Object({ name: t.String(), description: t.Optional(t.String()), deadline: t.String(), capital_tmn: t.Number(),
      credit_tmn: t.Optional(t.Number()), liquid_reserve_pct: t.Optional(t.Number()), risk_coefficient: t.Optional(t.Number()),
      max_risk_per_trade_pct: t.Optional(t.Number()), stop_loss_pct: t.Optional(t.Number()), target_profit_pct: t.Optional(t.Number()),
      auto_execute: t.Optional(t.Boolean()), rebalance: t.Optional(t.String()), symbols: t.Optional(t.Array(t.String())),
      allocations: t.Optional(t.Array(t.Object({ symbol: t.String(), target_weight: t.Number() }))), steps: t.Optional(t.Number()) }) })
  .post("/api/plans/:id/status", ({ params, body }) => setPlanStatus(B(params.id), body.status), { body: t.Object({ status: t.String() }) })
  .post("/api/plans/:id/regenerate", async ({ params, body }) => {
    await prisma.trade_targets.updateMany({ where: { plan_id: B(params.id), status: "watching" }, data: { status: "cancelled" } });
    await generateTargets(B(params.id), body?.steps ?? 3); return getPlan(B(params.id));
  }, { body: t.Optional(t.Object({ steps: t.Optional(t.Number()) })) })
  .delete("/api/plans/:id", async ({ params }) => ser(await prisma.plans.delete({ where: { id: B(params.id) } })))

  // ---- targets & alerts ----
  .get("/api/targets", async ({ query }) => ser(await prisma.trade_targets.findMany({
    where: query.status ? { status: String(query.status) } : {}, orderBy: { created_at: "desc" }, take: 200 })))
  .post("/api/targets", async ({ body }) => ser(await prisma.trade_targets.create({ data: { ...body, deadline: new Date(body.deadline),
    plan_id: body.plan_id ? B(body.plan_id) : undefined } as any })), {
    body: t.Object({ symbol: t.String(), side: t.String(), trigger_price: t.Number(), amount_tmn: t.Number(), deadline: t.String(),
      trigger_type: t.Optional(t.String()), plan_id: t.Optional(t.Number()), reason: t.Optional(t.String()) }) })
  .post("/api/targets/:id/cancel", async ({ params }) => ser(await prisma.trade_targets.update({ where: { id: B(params.id) }, data: { status: "cancelled" } })))
  .get("/api/alerts", async () => ser(await prisma.alerts.findMany({ orderBy: { created_at: "desc" }, take: 50 })))
  .post("/api/alerts", async ({ body }) => ser(await prisma.alerts.create({ data: body as any })), {
    body: t.Object({ symbol: t.String(), condition: t.String(), value: t.Number(), message: t.Optional(t.String()) }) })
  .delete("/api/alerts/:id", async ({ params }) => ser(await prisma.alerts.delete({ where: { id: B(params.id) } })))

  // ---- orders ----
  .post("/api/orders/prepare", ({ body }) => prepare(body.symbol, body.side as any, body.amount_tmn, body.price), {
    body: t.Object({ symbol: t.String(), side: t.String(), amount_tmn: t.Number(), price: t.Optional(t.Number()) }) })
  .post("/api/orders", async ({ body }) => {
    const p = body.amount_tmn ? await prepare(body.symbol, body.side as any, body.amount_tmn, body.price) : null;
    return ser(await prisma.orders.create({ data: { symbol: body.symbol, side: body.side, type: "LIMIT", status: "proposed",
      price: p?.price ?? body.price!, quantity: p?.qty ?? body.quantity!, reason: body.reason, plan_id: body.plan_id ? B(body.plan_id) : undefined } }));
  }, { body: t.Object({ symbol: t.String(), side: t.String(), price: t.Optional(t.Number()), quantity: t.Optional(t.Number()),
      amount_tmn: t.Optional(t.Number()), reason: t.Optional(t.String()), plan_id: t.Optional(t.Number()) }) })
  .post("/api/orders/:id/approve", async ({ params }) => {
    const r = await executeOrder(B(params.id), { manual: true });
    await prisma.trade_targets.updateMany({ where: { order_id: B(params.id) }, data: { status: (r as any).live ? "executed" : "proposed" } });
    setTimeout(run("sync", syncAll), 2000); return r;
  })
  .post("/api/orders/:id/cancel", async ({ params }) => {
    const o = await prisma.orders.findUniqueOrThrow({ where: { id: B(params.id) } });
    if (o.status === "placed" && o.client_id) await wallex.cancelOrder(o.client_id);
    return ser(await prisma.orders.update({ where: { id: o.id }, data: { status: "cancelled", updated_at: new Date() } }));
  })
  .get("/api/orders/open", async () => (await wallex.openOrders()).result)

  // ---- legacy decisions/actions/predictions/log ----
  .post("/api/decisions", ({ body }) => sql`INSERT INTO decisions ${sql(body as any)} RETURNING *`, {
    body: t.Object({ title: t.String(), kind: t.Optional(t.String()), summary: t.Optional(t.String()), rationale: t.Optional(t.String()),
      symbols: t.Optional(t.Array(t.String())), confidence: t.Optional(t.Number()) }) })
  .patch("/api/decisions/:id", ({ params, body }) => sql`UPDATE decisions SET ${sql(body as any)}, resolved_at = CASE WHEN ${(body as any).status ?? "open"} <> 'open' THEN now() END WHERE id=${params.id} RETURNING *`, {
    body: t.Object({ status: t.Optional(t.String()), outcome: t.Optional(t.String()) }) })
  .post("/api/actions", ({ body }) => sql`INSERT INTO action_items ${sql(body as any)} RETURNING *`, {
    body: t.Object({ title: t.String(), detail: t.Optional(t.String()), priority: t.Optional(t.String()), decision_id: t.Optional(t.Number()) }) })
  .patch("/api/actions/:id", ({ params, body }) => sql`UPDATE action_items SET status=${body.status}, done_at = CASE WHEN ${body.status}='done' THEN now() END WHERE id=${params.id} RETURNING *`, {
    body: t.Object({ status: t.String() }) })
  .post("/api/predictions", ({ body }) => sql`INSERT INTO predictions ${sql(body as any)} RETURNING *`, {
    body: t.Object({ symbol: t.String(), horizon: t.String(), direction: t.Optional(t.String()), target_price: t.Optional(t.Number()),
      price_at_prediction: t.Optional(t.Number()), confidence: t.Optional(t.Number()), rationale: t.Optional(t.String()), due_at: t.Optional(t.String()) }) })
  .post("/api/transactions", ({ body }) => sql`INSERT INTO transactions ${sql(body as any)} RETURNING *`, {
    body: t.Object({ type: t.String(), symbol: t.Optional(t.String()), asset: t.Optional(t.String()), price: t.Optional(t.Number()),
      quantity: t.Optional(t.Number()), total: t.Optional(t.Number()), fee: t.Optional(t.Number()), note: t.Optional(t.String()) }) })
  .post("/api/log", ({ body }) => sql`INSERT INTO agent_log ${sql(body as any)} RETURNING *`, { body: t.Object({ message: t.String(), agent: t.Optional(t.String()) }) })

  // ---- IP ----
  .get("/api/ip", async ({ query }) => (query.refresh || !lastIp()) ? await checkIp() : lastIp())
  .get("/api/ip/history", () => sql`SELECT * FROM ip_history ORDER BY last_seen DESC LIMIT 20`)
  .post("/api/ip/allow", async ({ body }) => { await setSetting("allowed_ip", body.ip); ackChange(); return checkIp(); }, { body: t.Object({ ip: t.String() }) })

  // ---- live websocket ----
  .ws("/ws", {
    open(ws) { (ws.data as any).off = onEvent(ev => ws.send(JSON.stringify(ev))); ws.send(JSON.stringify({ type: "hello", live: LIVE() })); },
    close(ws) { (ws.data as any).off?.(); },
  })
  .listen(Number(process.env.PORT ?? 3001));

// ---- schedulers ----
const every = (ms: number, name: string, fn: () => Promise<any>) => { const r = run(name, fn); setInterval(r, ms); setTimeout(r, 1500); };
every(5 * 60_000, "sync", async () => { await syncAll(); await snapshotPortfolio(); });
every(15_000, "watch", watchTick);
every(30_000, "orders", trackOrders);
every(60_000, "plans", planTick);
every(60_000, "ip", async () => { const prev = lastIp(); const n = await checkIp();
  if (prev?.ip && n.ip && prev.ip !== n.ip) emit({ type: "ip", message: `IP عوض شد: ${prev.ip} → ${n.ip}` });
  if (prev?.wallexOk && n.wallexOk === false) emit({ type: "error", message: "اتصال به والکس قطع شد" }); });
every(10 * 60_000, "news", fetchNews);
every(30 * 60_000, "analyze", () => generateOptions(true));

console.log(`backend on :${app.server?.port} (live orders: ${LIVE()})`);
