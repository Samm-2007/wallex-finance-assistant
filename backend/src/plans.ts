/**
 * Plans: zone of assets + time window + money (own + credit) + risk + liquidity rules.
 * createPlan -> generates allocations (basket) and DCA/zone targets distributed until deadline.
 * planTick  -> revalues, checks drawdown/target/deadline, manages lifecycle.
 */
import { prisma, ser } from "./prisma";
import { buildBasket, scoreSymbol } from "./engine";
import { portfolio } from "./analytics";
import { UNIVERSE } from "./universe";

export type PlanInput = {
  name: string; description?: string; deadline: string; capital_tmn: number; credit_tmn?: number;
  liquid_reserve_pct?: number; risk_coefficient?: number; max_risk_per_trade_pct?: number;
  stop_loss_pct?: number; target_profit_pct?: number; auto_execute?: boolean; rebalance?: string;
  symbols?: string[]; allocations?: { symbol: string; target_weight: number }[]; steps?: number;
};

const ev = (plan_id: bigint, kind: string, message: string, data?: any) =>
  prisma.plan_events.create({ data: { plan_id, kind, message, data: data ? ser(data) : undefined } });

export async function createPlan(inp: PlanInput) {
  const deadline = new Date(inp.deadline);
  if (!(deadline.getTime() > Date.now())) throw new Error("ددلاین باید در آینده باشد");
  const pf = await portfolio();
  const cash = pf.items.find(i => i.asset === "TMN")?.value ?? 0;
  if (inp.capital_tmn > cash) throw new Error(`سرمایه پلن (${inp.capital_tmn}) بیشتر از نقد تومانی موجود (${Math.round(cash)}) است`);
  const rc = inp.risk_coefficient ?? 1, liquid = inp.liquid_reserve_pct ?? 20;
  const allocs = inp.allocations?.length
    ? inp.allocations.map(a => ({ symbol: a.symbol, weight: a.target_weight, category: UNIVERSE.find(u => u.symbol === a.symbol)?.category }))
    : (await buildBasket({ riskCoefficient: rc, liquidPct: liquid, symbols: inp.symbols })).allocations;

  const plan = await prisma.plans.create({ data: {
    name: inp.name, description: inp.description, deadline, capital_tmn: inp.capital_tmn, credit_tmn: inp.credit_tmn ?? 0,
    liquid_reserve_pct: liquid, risk_coefficient: rc, max_risk_per_trade_pct: inp.max_risk_per_trade_pct ?? 5,
    stop_loss_pct: inp.stop_loss_pct ?? 8, target_profit_pct: inp.target_profit_pct ?? 10, auto_execute: inp.auto_execute ?? false,
    rebalance: inp.rebalance ?? "weekly", start_value_tmn: inp.capital_tmn + (inp.credit_tmn ?? 0), current_value_tmn: inp.capital_tmn + (inp.credit_tmn ?? 0),
    allocations: { create: allocs.map(a => ({ symbol: a.symbol, category: a.category, target_weight: a.weight })) },
  }, include: { allocations: true } });
  await ev(plan.id, "created", `پلن ساخته شد: ${allocs.map(a => `${a.symbol} ${a.weight}%`).join("، ")}`);
  await generateTargets(plan.id, inp.steps ?? 3);
  return getPlan(plan.id);
}

/** For each allocation: split budget into N buy steps inside buy zone (DCA through time), + take-profit & stop targets */
export async function generateTargets(planId: bigint, stepsIn = 3) {
  const plan = await prisma.plans.findUniqueOrThrow({ where: { id: planId }, include: { allocations: true } });
  const total = Number(plan.capital_tmn) + Number(plan.credit_tmn);
  const start = Date.now(), end = plan.deadline.getTime(), span = end - start;
  const maxTrade = total * Number(plan.max_risk_per_trade_pct) / 100 * 4; // max notional per single order
  for (const a of plan.allocations) {
    let steps = stepsIn;
    const budget = total * Number(a.target_weight) / 100;
    const s = await scoreSymbol(a.symbol); if (!s.price || !s.zone) continue;
    if (budget < 60_000) { await ev(plan.id, "note", `${a.symbol}: بودجه ${Math.round(budget)} کمتر از حداقل سفارش — رد شد`); continue; }
    steps = Math.max(1, Math.min(steps, Math.floor(budget / 60_000)));
    const top = s.price * 0.998, bottom = Math.max(s.zone.buy[0], s.price * (1 - s.volatility * 3 / 100));
    for (let i = 0; i < steps; i++) {
      const price = top - (top - bottom) * (i / Math.max(1, steps - 1));
      const amount = Math.min(budget / steps, maxTrade);
      await prisma.trade_targets.create({ data: { plan_id: plan.id, symbol: a.symbol, side: "BUY", trigger_type: "dca",
        trigger_price: Math.round(price), amount_tmn: Math.round(amount),
        valid_from: new Date(start + span * 0.6 * (i / steps)), deadline: plan.deadline,
        reason: `پله ${i + 1}/${steps} خرید ${a.symbol} — منطقه خرید` } });
    }
    const tp = s.price * (1 + Number(plan.target_profit_pct) / 100 * Number(plan.risk_coefficient));
    await prisma.trade_targets.create({ data: { plan_id: plan.id, symbol: a.symbol, side: "SELL", trigger_type: "take_profit",
      trigger_price: Math.round(tp), amount_tmn: Math.round(budget * 0.5), deadline: plan.deadline, reason: "حد سود: فروش ۵۰٪ موقعیت" } });
    await prisma.trade_targets.create({ data: { plan_id: plan.id, symbol: a.symbol, side: "SELL", trigger_type: "stop_loss",
      trigger_price: Math.round(s.price * (1 - Number(plan.stop_loss_pct) / 100)), amount_tmn: Math.round(budget), deadline: plan.deadline, reason: "حد ضرر" } });
  }
  await ev(plan.id, "note", `اهداف معاملاتی (${stepsIn} پله برای هر دارایی + حد سود/ضرر) ساخته شد`);
}

export const getPlan = async (id: bigint) => ser(await prisma.plans.findUnique({ where: { id },
  include: { allocations: true, targets: { orderBy: [{ status: "asc" }, { symbol: "asc" }] }, events: { orderBy: { created_at: "desc" }, take: 50 } } }));
export const listPlans = async () => ser(await prisma.plans.findMany({ orderBy: { created_at: "desc" },
  include: { allocations: true, _count: { select: { targets: true } } } }));

export async function setPlanStatus(id: bigint, status: string) {
  const p = await prisma.plans.update({ where: { id }, data: { status } });
  if (status === "cancelled" || status === "completed")
    await prisma.trade_targets.updateMany({ where: { plan_id: id, status: "watching" }, data: { status: "cancelled" } });
  await ev(id, status === "active" ? "activated" : status, `وضعیت پلن: ${status}`);
  return ser(p);
}

/** Revalue plans from filled plan orders; enforce drawdown/target/deadline */
export async function planTick() {
  const plans = await prisma.plans.findMany({ where: { status: "active" } });
  if (!plans.length) return;
  const pf = await portfolio(); const px = new Map(pf.items.map(i => [i.asset, i.price]));
  for (const p of plans) {
    const orders = await prisma.orders.findMany({ where: { plan_id: p.id, status: "filled" } });
    let spent = 0, value = 0;
    const pos: Record<string, number> = {};
    for (const o of orders) {
      const n = Number(o.price) * Number(o.quantity), base = o.symbol.replace(/TMN$/, "");
      if (o.side === "BUY") { spent += n; pos[base] = (pos[base] ?? 0) + Number(o.quantity); }
      else { spent -= n; pos[base] = (pos[base] ?? 0) - Number(o.quantity); }
    }
    for (const [b, q] of Object.entries(pos)) value += q * (px.get(b) ?? 0);
    const startV = Number(p.start_value_tmn), cur = startV - spent + value;
    await prisma.plans.update({ where: { id: p.id }, data: { current_value_tmn: cur } });
    const pnl = (cur / startV - 1) * 100;
    if (pnl <= -Number(p.stop_loss_pct)) { await setPlanStatus(p.id, "paused"); await ev(p.id, "risk", `افت ${pnl.toFixed(1)}٪ — پلن متوقف شد (حد ضرر کل)`); }
    if (pnl >= Number(p.target_profit_pct)) await ev(p.id, "target_hit", `سود ${pnl.toFixed(1)}٪ — به هدف رسید`);
    if (p.deadline.getTime() < Date.now()) { await setPlanStatus(p.id, "completed"); await ev(p.id, "completed", `ددلاین رسید. نتیجه: ${pnl.toFixed(2)}٪`); }
  }
}
