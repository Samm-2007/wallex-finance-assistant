/**
 * Live watcher: every N seconds checks targets & alerts against live prices.
 * When a target triggers -> creates an order (proposed). If plan.auto_execute && ALLOW_LIVE_ORDERS -> executes.
 */
import { prisma, ser } from "./prisma";
import { allMarkets } from "./analytics";
import { prepare, executeOrder } from "./execution";

type Listener = (ev: any) => void;
const listeners = new Set<Listener>();
export const onEvent = (l: Listener) => { listeners.add(l); return () => listeners.delete(l); };
export const emit = (ev: any) => listeners.forEach(l => { try { l(ev); } catch {} });

export async function watchTick() {
  const markets = await allMarkets(); const px = new Map(markets.map(m => [m.symbol, m]));
  const now = new Date();
  await prisma.trade_targets.updateMany({ where: { status: "watching", deadline: { lt: now } }, data: { status: "expired" } });
  const targets = await prisma.trade_targets.findMany({ where: { status: "watching", valid_from: { lte: now } }, include: { plan: true } });
  for (const t of targets) {
    if (t.plan && t.plan.status !== "active") continue;
    const m = px.get(t.symbol); if (!m) continue;
    const tp = Number(t.trigger_price);
    const hit = t.side === "BUY" ? m.ask <= tp : t.trigger_type === "stop_loss" ? m.bid <= tp : m.bid >= tp;
    if (!hit) continue;
    try {
      const base = t.symbol.replace(/TMN$/, "");
      let amount = Number(t.amount_tmn ?? 0);
      if (t.side === "SELL") { // cap to holdings
        const [b] = await prisma.$queryRaw<any[]>`SELECT free FROM balances WHERE asset=${base} ORDER BY captured_at DESC LIMIT 1`;
        amount = Math.min(amount, Number(b?.free ?? 0) * m.bid);
      }
      const p = await prepare(t.symbol, t.side as any, amount, t.side === "BUY" ? m.ask : m.bid);
      const o = await prisma.orders.create({ data: { symbol: t.symbol, side: t.side, type: "LIMIT", price: p.price, quantity: p.qty,
        status: "proposed", reason: `هدف #${t.id}: ${t.reason ?? t.trigger_type}`, plan_id: t.plan_id, target_id: t.id } });
      await prisma.trade_targets.update({ where: { id: t.id }, data: { status: "proposed", triggered_at: now, triggered_price: m.price, order_id: o.id } });
      let msg = `🎯 هدف فعال شد: ${t.side} ${t.symbol} @ ${Math.round(m.price).toLocaleString()} → سفارش پیشنهادی #${o.id}`;
      if (t.plan?.auto_execute && process.env.ALLOW_LIVE_ORDERS === "true") {
        const r = await executeOrder(o.id, { manual: false });
        await prisma.trade_targets.update({ where: { id: t.id }, data: { status: "executed" } });
        msg += ` | اجرا شد (${(r as any).status})`;
      }
      if (t.plan_id) await prisma.plan_events.create({ data: { plan_id: t.plan_id, kind: "target_hit", message: msg } });
      await prisma.agent_log.create({ data: { agent: "watcher", message: msg } });
      emit({ type: "target", message: msg, target: ser(t) });
    } catch (e: any) {
      await prisma.trade_targets.update({ where: { id: t.id }, data: { status: "cancelled", reason: (t.reason ?? "") + " | " + e.message } });
      emit({ type: "error", message: `هدف #${t.id}: ${e.message}` });
    }
  }
  // price alerts
  for (const a of await prisma.alerts.findMany({ where: { active: true } })) {
    const m = px.get(a.symbol); if (!m) continue; const v = Number(a.value);
    const hit = a.condition === "above" ? m.price >= v : a.condition === "below" ? m.price <= v : Math.abs(m.ch24) >= v;
    if (hit) {
      await prisma.alerts.update({ where: { id: a.id }, data: { active: false, fired_at: now } });
      const msg = `🔔 ${a.symbol} ${a.condition} ${v.toLocaleString()} (قیمت ${m.price.toLocaleString()}) ${a.message ?? ""}`;
      await prisma.agent_log.create({ data: { agent: "alert", message: msg } });
      emit({ type: "alert", message: msg });
    }
  }
  emit({ type: "prices", data: markets.filter(m => m.quote === "TMN").map(m => ({ s: m.symbol, p: m.price, c: m.ch24 })) });
}
