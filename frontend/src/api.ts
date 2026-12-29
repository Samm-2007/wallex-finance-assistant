export const api = async <T = any>(p: string, method = "GET", body?: unknown, signal?: AbortSignal): Promise<T> => {
  const r = await fetch("/api" + p, { method, signal, headers: body ? { "Content-Type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || (j && j.error)) throw new Error(j?.error ?? `HTTP ${r.status}`);
  return j;
};
export const fmt = (n: any, d = 0) => n == null || isNaN(Number(n)) ? "-" : Number(n).toLocaleString("en-US", { maximumFractionDigits: d });
export const fmtP = (n: number) => n >= 1000 ? fmt(n) : n >= 1 ? fmt(n, 2) : fmt(n, 8);
export const pct = (n: any) => n == null ? "-" : `${Number(n) >= 0 ? "+" : ""}${Number(n).toFixed(2)}%`;
export const cls = (n: any) => Number(n) > 0 ? "up" : Number(n) < 0 ? "down" : "";
export const ago = (d: string) => { const s = (Date.now() - new Date(d).getTime()) / 1000;
  return s < 60 ? "لحظاتی پیش" : s < 3600 ? `${Math.floor(s / 60)} دقیقه پیش` : s < 86400 ? `${Math.floor(s / 3600)} ساعت پیش` : `${Math.floor(s / 86400)} روز پیش`; };
export const time = (d: string) => d ? new Date(d).toLocaleString("fa-IR") : "-";
export const statusLabel = (status: string) => ({ proposed: "منتظر بررسی", draft: "پیش‌نویس", active: "فعال", paused: "متوقف", cancelled: "لغوشده", filled: "تکمیل‌شده", partially_filled: "بخشی تکمیل‌شده", placed: "ارسال‌شده", open: "باز", failed: "ناموفق", completed: "تکمیل‌شده", watching: "در حال پایش", triggered: "فعال‌شده", expired: "منقضی‌شده", simulated: "شبیه‌سازی‌شده" }[status] ?? status);
export const sideLabel = (side: string) => ({ BUY: "خرید", SELL: "فروش", buy: "خرید", sell: "فروش", deposit: "واریز", withdraw: "برداشت" }[side] ?? side);
export const targetLabel = (type: string) => ({ dca: "خرید پله‌ای", take_profit: "حد سود", stop_loss: "حد ضرر" }[type] ?? type);
import { useEffect, useState, useCallback } from "react";
export function useApi<T = any>(path: string | null, refreshMs = 0): [T | null, () => void, string | null] {
  const [result, setResult] = useState<{ path: string; data: T } | null>(null);
  const [err, setErr] = useState<{ path: string; message: string } | null>(null);
  const [revision, setRevision] = useState(0);
  const load = useCallback(() => setRevision(n => n + 1), []);
  useEffect(() => {
    if (!path) return;
    let controller: AbortController | null = null;
    const request = () => {
      controller?.abort();
      controller = new AbortController();
      const signal = controller.signal;
      api<T>(path, "GET", undefined, signal).then(data => {
        if (!signal.aborted) { setResult({ path, data }); setErr(null); }
      }).catch(e => { if (!signal.aborted) setErr({ path, message: e.message }); });
    };
    request();
    const interval = refreshMs ? setInterval(request, refreshMs) : undefined;
    window.addEventListener("wallex:refresh", request);
    return () => { controller?.abort(); clearInterval(interval); window.removeEventListener("wallex:refresh", request); };
  }, [path, refreshMs, revision]);
  return [result?.path === path ? result.data : null, load, err?.path === path ? err.message : null];
}
