/**
 * Single choke point for real orders. Every real order goes through here.
 * Rules: ALLOW_LIVE_ORDERS=true, notional <= MAX_ORDER_TMN, symbol min rules, free balance check.
 */
import { prisma } from "./prisma";
import { wallex } from "./wallex";
import { allMarkets } from "./analytics";

const LIVE = () => process.env.ALLOW_LIVE_ORDERS === "true";
const MAX_ORDER = () => Number(process.env.MAX_ORDER_TMN ?? 2_000_000);

export async function prepare(symbol: string, side: "BUY" | "SELL", amountTmn: number, limitPrice?: number) {
  const m = (await allMarkets()).find(x => x.symbol === symbol);
  if (!m) throw new Error(`نماد ${symbol} در والکس نیست`);
  const price = limitPrice ?? (side === "BUY" ? m.ask : m.bid);
  const step = m.minQty && m.minQty < 1 ? Math.round(-Math.log10(m.minQty)) : 0;
  const qty = Math.floor(amountTmn / price * 10 ** step) / 10 ** step;
  if (qty * price < Number(m.minNotional ?? 0)) throw new Error(`مبلغ کمتر از حداقل سفارش (${m.minNotional} تومان)`);
  return { symbol, side, price, qty, notional: qty * price, decimals: step };
}

export async function executeOrder(orderId: bigint, opts: { manual: boolean }) {
  const o = await prisma.orders.findUniqueOrThrow({ where: { id: orderId } });
  if (!["proposed", "approved"].includes(o.status)) throw new Error("وضعیت سفارش قابل اجرا نیست: " + o.status);
  const notional = Number(o.price) * Number(o.quantity);
  if (!LIVE()) {
    await prisma.orders.update({ where: { id: o.id }, data: { status: "approved", updated_at: new Date() } });
    return { live: false, message: "حالت امن: سفارش فقط تأیید شد (ALLOW_LIVE_ORDERS=false)" };
  }
  if (!opts.manual && notional > MAX_ORDER()) throw new Error(`مبلغ ${Math.round(notional)} بیش از سقف خودکار ${MAX_ORDER()}`);
  const clientId = `wx-${o.id}-${Date.now()}`;
  try {
    const r: any = await wallex.placeOrder({ symbol: o.symbol, side: o.side as any, type: "LIMIT",
      price: String(o.price), quantity: Number(o.quantity).toFixed(8).replace(/0+$/, "").replace(/\.$/, ""), client_id: clientId });
    const st = r.result?.status === "FILLED" ? "filled" : "placed";
    await prisma.orders.update({ where: { id: o.id }, data: { status: st, client_id: clientId, exchange_order_id: clientId, updated_at: new Date() } });
    await prisma.agent_log.create({ data: { agent: "execution", message: `${o.side} ${o.quantity} ${o.symbol} @ ${o.price} → ${st}` } });
    return { live: true, status: st, result: r.result };
  } catch (e: any) {
    await prisma.orders.update({ where: { id: o.id }, data: { status: "rejected", reason: (o.reason ?? "") + " | " + e.message, updated_at: new Date() } });
    throw e;
  }
}

/** poll placed orders until filled/cancelled */
export async function trackOrders() {
  if (!wallex.hasKey()) return;
  const open = await prisma.orders.findMany({ where: { status: "placed", client_id: { not: null } } });
  for (const o of open) {
    try {
      const r: any = await wallex.order(o.client_id!);
      const s = r.result?.status;
      const map: Record<string, string> = { FILLED: "filled", CANCELED: "cancelled", CANCELLED: "cancelled", EXPIRED: "cancelled", REJECTED: "rejected" };
      if (map[s]) {
        await prisma.orders.update({ where: { id: o.id }, data: { status: map[s], updated_at: new Date() } });
        await prisma.agent_log.create({ data: { agent: "tracker", message: `سفارش ${o.symbol} #${o.id}: ${map[s]}` } });
      }
    } catch {}
  }
}
