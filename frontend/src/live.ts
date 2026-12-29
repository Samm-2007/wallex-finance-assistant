import { useEffect, useState } from "react";
type Ev = { type: string; message?: string; data?: any; at?: number };
const subs = new Set<(e: Ev) => void>(); let ws: WebSocket | null = null; let status = "connecting"; const sSubs = new Set<(s: string) => void>();
function connect() {
  ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`);
  ws.onopen = () => { status = "live"; sSubs.forEach(f => f(status)); };
  ws.onclose = () => { status = "offline"; sSubs.forEach(f => f(status)); setTimeout(connect, 3000); };
  ws.onmessage = m => { try { const e = JSON.parse(m.data); e.at = Date.now(); subs.forEach(f => f(e)); } catch { /* Ignore non-JSON heartbeat messages. */ } };
}
connect();
export function useLive(fn: (e: Ev) => void) { useEffect(() => { subs.add(fn); return () => { subs.delete(fn); }; }, [fn]); }
export function useLiveStatus() { const [s, setS] = useState(status); useEffect(() => { sSubs.add(setS); return () => { sSubs.delete(setS); }; }, []); return s; }
export function notify(msg: string) {
  if ("Notification" in window && Notification.permission === "granted") new Notification("دستیار والکس", { body: msg });
  try { const c = new AudioContext(), o = c.createOscillator(); o.connect(c.destination); o.frequency.value = 880; o.start(); setTimeout(() => { o.stop(); c.close(); }, 300); } catch {}
}
