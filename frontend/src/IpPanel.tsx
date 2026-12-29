import { useEffect, useState } from "react";
import { Check, ChevronDown, Copy, RefreshCw, ShieldCheck, WifiOff, X } from "lucide-react";
import { api, useApi } from "./api";
type Ip = { ip: string | null; allowedIp: string | null; match: boolean | null; wallexOk: boolean | null; wallexError: string | null; checkedAt: string };
export default function IpPanel() {
  const [state, reload, error] = useApi<Ip>("/ip", 30_000);
  const [details, setDetails] = useState(false);
  const [fresh, setFresh] = useState<Ip | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => setFresh(null), [state]);
  const s = fresh ?? state;
  const bad = s?.match === false || s?.wallexOk === false || (s && !s.ip);
  const verified = s?.match === true && s?.wallexOk === true;
  const refresh = async () => { setBusy(true); setMessage(null); try { setFresh(await api<Ip>("/ip?refresh=1")); } catch (e: any) { setMessage(e.message); } finally { setBusy(false); } };
  const copy = async () => { if (!s?.ip) return; try { await navigator.clipboard.writeText(s.ip); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { setMessage("کپی خودکار ممکن نشد؛ IP را از متن انتخاب و کپی کنید."); } };
  const allow = async () => { if (!s?.ip || !confirm(`آیا IP ${s.ip} را در تنظیمات کلید API والکس ثبت کرده‌اید؟`)) return; setBusy(true); setMessage(null); try { setFresh(await api<Ip>("/ip/allow", "POST", { ip: s.ip })); reload(); } catch (e: any) { setMessage(e.message); } finally { setBusy(false); } };
  return <div className="ip-summary"><button className={"ip-toggle " + (bad || error ? "ip-error" : "")} aria-expanded={details} onClick={() => setDetails(x => !x)}>{bad || error ? <WifiOff size={14} /> : <ShieldCheck size={14} />}<span>{error ? "اتصال قابل بررسی نیست" : bad ? "اتصال والکس نیازمند بررسی است" : verified ? "اتصال امن به والکس برقرار است" : s ? "اتصال والکس هنوز تأیید نشده" : "در حال بررسی اتصال…"}</span><ChevronDown size={12} /></button>{details && <section className="ip-details" aria-label="جزئیات اتصال"><div className="row between"><b>وضعیت اتصال والکس</b><button className="icon-button" aria-label="بستن جزئیات" onClick={() => setDetails(false)}><X size={16} /></button></div><div className="row"><span className="muted">IP فعلی:</span><b className="ip">{s?.ip ?? "—"}</b><button className="ghost" onClick={copy} disabled={!s?.ip}>{copied ? <Check size={13} /> : <Copy size={13} />}{copied ? "کپی شد" : "کپی"}</button></div><div className="row"><span className="muted">IP ثبت‌شده:</span><b className="ip">{s?.allowedIp ?? "ثبت نشده"}</b><span className={s?.match ? "up" : "down"}>{s?.match === true ? "یکسان" : s?.match === false ? "متفاوت" : "نامشخص"}</span></div><div>دسترسی خصوصی: <span className={s?.wallexOk ? "up" : "down"}>{s?.wallexOk === true ? "برقرار" : s?.wallexOk === false ? "قطع" : "نامشخص"}</span></div>{s?.wallexError && <p className="down">{s.wallexError}</p>}{bad && s?.ip && <p className="iphelp">در والکس ← تنظیمات ← کلید API، IP مجاز را به <b className="ip">{s.ip}</b> تغییر دهید. سپس ثبت را در این پنل تأیید کنید.</p>}<div className="row"><button className="ghost" disabled={busy} onClick={refresh}><RefreshCw size={13} className={busy ? "spinning" : ""} />بررسی مجدد</button>{s?.ip && s.ip !== s.allowedIp && <button disabled={busy} onClick={allow}>IP را در والکس ثبت کردم</button>}</div>{s?.checkedAt && <small className="muted">آخرین بررسی: {new Date(s.checkedAt).toLocaleTimeString("fa-IR", { timeZone: "Asia/Tehran" })}</small>}{(message || error) && <p className="down" role="alert">{message ?? error}</p>}</section>}</div>;
}
