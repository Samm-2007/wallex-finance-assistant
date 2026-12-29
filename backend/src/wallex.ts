// Wallex REST client. API key read ONLY from env, never logged.
const BASE = process.env.WALLEX_BASE_URL ?? "https://api.wallex.ir";
const KEY = process.env.WALLEX_API_KEY ?? "";

async function call(path: string, opts: RequestInit = {}, priv = false) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (priv) { if (!KEY) throw new Error("WALLEX_API_KEY is not set"); headers["X-API-Key"] = KEY; }
  const res = await fetch(BASE + path, { ...opts, headers, signal: AbortSignal.timeout(15000) });
  const body: any = await res.json().catch(() => ({}));
  if (!res.ok || body?.success === false) throw new Error(`Wallex ${res.status}: ${JSON.stringify(body?.message ?? body).slice(0, 300)}`);
  return body;
}

export type OrderReq = { symbol: string; side: "BUY" | "SELL"; type: "LIMIT" | "MARKET"; price?: string; quantity: string; client_id: string };
export const wallex = {
  hasKey: () => !!KEY,
  markets: () => call("/v1/markets"),
  balances: () => call("/v1/account/balances", {}, true),
  openOrders: () => call("/v1/account/openOrders", {}, true),
  trades: () => call("/v1/account/trades", {}, true),
  fees: () => call("/v1/account/fee", {}, true),
  order: (clientId: string) => call(`/v1/account/orders/${encodeURIComponent(clientId)}`, {}, true),
  cancelOrder: (clientId: string) => call(`/v1/account/orders?clientOrderId=${encodeURIComponent(clientId)}`, { method: "DELETE" }, true),
  placeOrder: (o: OrderReq) => call("/v1/account/orders", { method: "POST", body: JSON.stringify(o) }, true),
};
