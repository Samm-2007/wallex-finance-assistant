import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUpLeft, Bell, ChartNoAxesCombined, Check, ChevronLeft, Command, Eye, EyeOff, LayoutDashboard, Menu, Moon, Newspaper, RefreshCw, Search, Settings2, ShieldCheck, Sun, Wallet, X, Layers, ReceiptText, CircleDollarSign, type LucideIcon } from "lucide-react";
import IpPanel from "./IpPanel";
import { api, useApi } from "./api";
import { useLive, useLiveStatus, notify } from "./live";
import Overview from "./tabs/Overview";
import Markets from "./tabs/Markets";
import News from "./tabs/News";
import Plans from "./tabs/Plans";
import Orders from "./tabs/Orders";
import Account from "./tabs/Account";
import Usdt from "./tabs/Usdt";

const TABS: { key: string; label: string; icon: LucideIcon; description: string }[] = [
  { key: "overview", label: "نمای کلی", icon: LayoutDashboard, description: "تصویر روشن‌تری از سرمایه‌تان داشته باشید." },
  { key: "markets", label: "بازار و نمودار", icon: ChartNoAxesCombined, description: "بازارها، نمودارها و فرصت‌های سرمایه‌گذاری" },
  { key: "plans", label: "پلن‌های سرمایه‌گذاری", icon: Layers, description: "برای سرمایه‌تان مسیر مشخص کنید." },
  { key: "orders", label: "سفارش‌ها و معاملات", icon: ReceiptText, description: "بررسی سفارش‌ها و تاریخچه معاملات" },
  { key: "news", label: "اخبار و تحلیل", icon: Newspaper, description: "نبض بازار را در خبرها دنبال کنید." },
  { key: "usdt", label: "دانشنامه تتر", icon: CircleDollarSign, description: "درس‌ها و نتایج بررسی استراتژی‌های تتر" },
  { key: "account", label: "حساب و تنظیمات", icon: Settings2, description: "موجودی‌ها، اتصال و سلامت سیستم" },
];
export default function App() {
  const [tab, setTab] = useState(() => TABS.some(t => t.key === localStorage.tab) ? localStorage.tab : "overview");
  const [symbol, setSymbol] = useState("BTCTMN");
  const [theme, setTheme] = useState(() => localStorage.getItem("wallex-theme-version") === "2-dark" ? localStorage.getItem("wallex-theme-v2") ?? "dark" : "dark");
  const [privateMode, setPrivate] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const [query, setQuery] = useState("");
  const [notifications, setNotifications] = useState(false);
  const [toasts, setToasts] = useState<{ id: number; text: string; kind: string }[]>([]);
  const [feedback, setFeedback] = useState<{ text: string; error?: boolean } | null>(null);
  const [h] = useApi<any>("/health", 30_000);
  const [dash] = useApi<any>("/dashboard", 30_000);
  const [markets] = useApi<any[]>("/markets", 60_000);
  const [busy, setBusy] = useState(false);
  const live = useLiveStatus();
  const heading = useRef<HTMLHeadingElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const current = TABS.find(t => t.key === tab)!;
  const proposed = dash?.orders?.filter((o: any) => o.status === "proposed").length ?? 0;
  const go = (t: string, s?: string) => { setTab(t); localStorage.tab = t; if (s) setSymbol(s); setMobileMenu(false); setSearch(false); setNotifications(false); window.scrollTo({ top: 0 }); requestAnimationFrame(() => heading.current?.focus()); };
  useEffect(() => { if (localStorage.getItem("wallex-theme-version") !== "2-dark") { localStorage.setItem("wallex-theme-version", "2-dark"); localStorage.setItem("wallex-theme-v2", "dark"); document.documentElement.dataset.theme = "dark"; setTheme("dark"); return; } document.documentElement.dataset.theme = theme; localStorage.setItem("wallex-theme-v2", theme); }, [theme]);
  useEffect(() => { const key = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key === "k") { e.preventDefault(); setSearch(x => !x); } if (e.key === "Escape") { setMobileMenu(false); setNotifications(false); } }; window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key); }, []);
  useEffect(() => { if (search) { dialog.current?.showModal(); } else dialog.current?.close(); }, [search]);
  useLive(useCallback((e: any) => {
    if (!["target", "alert", "ip", "error", "order"].includes(e.type)) return;
    const text = e.message ?? e.type, id = Date.now() + Math.random();
    setToasts(x => [...x.slice(-3), { id, text, kind: e.type }]); notify(text);
    setTimeout(() => setToasts(x => x.filter(t => t.id !== id)), 12_000);
  }, []));
  const sync = async () => { setBusy(true); setFeedback(null); try { const r = await api("/sync", "POST"); const errors = Object.values(r).filter(v => typeof v === "string" && /error/i.test(v)); window.dispatchEvent(new Event("wallex:refresh")); setFeedback({ text: errors.length ? "همگام‌سازی ناقص است؛ جزئیات را در حساب و تنظیمات بررسی کنید." : "اطلاعات با موفقیت به‌روز شد", error: !!errors.length }); } catch (e: any) { setFeedback({ text: e.message, error: true }); } finally { setBusy(false); } };
  return <div className={"app-shell" + (privateMode ? " privacy-on" : "")}>
    <a className="skip-link" href="#main-content">رفتن به محتوای اصلی</a>
    {mobileMenu && <button className="sidebar-scrim" aria-label="بستن منو" onClick={() => setMobileMenu(false)} />}
    <aside className={"sidebar" + (mobileMenu ? " is-open" : "")}>
      <a className="brand" href="#" onClick={e => { e.preventDefault(); go("overview"); }}><span className="brand-mark"><ChartNoAxesCombined size={25} strokeWidth={2.5} /></span><span><b>والکس<span className="brand-dot">.</span></b><small>دستیار هوشمند سرمایه</small></span></a>
      <div className="sidebar-label">فضای سرمایه‌گذاری</div>
      <nav className="main-nav" aria-label="ناوبری اصلی">{TABS.slice(0, 6).map(({ key, label, icon: Icon }) => <button key={key} className={tab === key ? "nav-item active" : "nav-item"} aria-current={tab === key ? "page" : undefined} onClick={() => go(key)}><Icon size={20} /><span>{label}</span>{key === "orders" && proposed > 0 && <span className="nav-count">{proposed.toLocaleString("fa-IR")}</span>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="sidebar-tip"><span className="tip-icon"><ShieldCheck size={21} /></span><b>{h ? h.liveOrders ? "کنترل سرمایه در دست شماست" : "با خیال آسوده بررسی کنید" : "در حال بررسی وضعیت حساب"}</b><p>{h ? h.liveOrders ? "سفارش‌های پیشنهادی را پیش از ارسال بررسی و تأیید کنید." : "سفارش واقعی غیرفعال است. پیشنهادها را پیش از تصمیم‌گیری بررسی کنید." : "وضعیت اجرای سفارش‌ها پس از اتصال نمایش داده می‌شود."}</p><button onClick={() => go("account")}>وضعیت حساب <ArrowUpLeft size={15} /></button></div>
        <button className={"nav-item " + (tab === "account" ? "active" : "")} onClick={() => go("account")}><Settings2 size={20} />حساب و تنظیمات</button>
        <div className="profile"><span className="avatar">ش</span><span><b>حساب شخصی</b><small><span className={"status-dot " + (h?.db ? "connected" : "")} />{h?.db ? "متصل به والکس" : "در حال اتصال"}</small></span><Wallet size={18} /></div>
      </div>
    </aside>
    <div className="workspace">
      <header className="topbar"><div className="row"><button className="icon-button mobile-menu" aria-label="باز کردن منو" onClick={() => setMobileMenu(true)}><Menu size={21} /></button><span className="breadcrumb">فضای شخصی <ChevronLeft size={14} /><b>{current.label}</b></span></div><div className="topbar-tools"><span className="today">{new Date().toLocaleDateString("fa-IR", { timeZone: "Asia/Tehran", weekday: "long", day: "numeric", month: "long" })}</span><button className="icon-button" aria-label={theme === "light" ? "حالت تیره" : "حالت روشن"} onClick={() => setTheme(x => x === "light" ? "dark" : "light")}>{theme === "light" ? <Moon size={19} /> : <Sun size={19} />}</button><button className="icon-button notification-button" aria-label="اعلان‌ها" aria-expanded={notifications} onClick={() => setNotifications(x => !x)}><Bell size={19} />{proposed > 0 && <i />}</button><span className="avatar small-avatar">ش</span></div></header>
      <main id="main-content" className="main-content">
        <div className="page-heading"><div><div className="eyebrow">WALLEX / YOUR FINANCIAL COMPANION</div><h1 ref={heading} tabIndex={-1}>{current.label === "نمای کلی" ? "سرمایه‌تان، در یک نگاه" : current.label}</h1><p>{current.description}</p></div><div className="page-actions"><button className="search-trigger" onClick={() => { setQuery(""); setSearch(true); }}><Search size={17} /><span>جستجو در پنل</span><kbd>⌘ K</kbd></button><button className="sync-button" onClick={sync} disabled={busy}><RefreshCw size={16} className={busy ? "spinning" : ""} />{busy ? "در حال به‌روزرسانی" : "به‌روزرسانی"}</button></div></div>
        <div className="connection-strip"><IpPanel /><div className="connection-tools"><span className={"connection-state " + (live === "live" ? "up" : "muted")}><span className={"status-dot " + (live === "live" ? "connected" : "")} />{live === "live" ? "دریافت زنده" : live === "connecting" ? "اتصال زنده…" : "به‌روزرسانی دوره‌ای"}</span><span className="strip-separator" /><button className="text-button" onClick={() => setPrivate(x => !x)} aria-pressed={privateMode}>{privateMode ? <EyeOff size={15} /> : <Eye size={15} />}<span>{privateMode ? "نمایش موجودی" : "پنهان کردن موجودی"}</span></button></div></div>
        {feedback && <div className={"feedback " + (feedback.error ? "error" : "")} role={feedback.error ? "alert" : "status"}>{feedback.error ? <Bell size={17} /> : <Check size={17} />}{feedback.text}<button className="icon-button" aria-label="بستن پیام" onClick={() => setFeedback(null)}><X size={16} /></button></div>}
        <div className="tab-content" key={tab}>{tab === "overview" && <Overview go={go} />}{tab === "markets" && <Markets symbol={symbol} setSymbol={setSymbol} />}{tab === "plans" && <Plans go={go} />}{tab === "orders" && <Orders />}{tab === "news" && <News />}{tab === "account" && <Account />}{tab === "usdt" && <Usdt />}</div>
        <footer className="app-footer"><span><ShieldCheck size={14} />{h ? h.liveOrders ? "ارسال سفارش با تأیید شما" : "سفارش واقعی غیرفعال است" : "در حال بررسی وضعیت سفارش‌ها"}</span><span>هر تصمیم بهتر، با تصویری روشن‌تر <span className="footer-dot">✦</span></span></footer>
      </main>
    </div>
    <dialog className="search-dialog" ref={dialog} onCancel={() => setSearch(false)} onClick={e => { if (e.target === dialog.current) setSearch(false); }}><div className="search-input-row"><Search size={21} /><input autoFocus aria-label="جستجوی بخش یا نماد" placeholder="نام بخش، دارایی یا نماد را بنویسید…" value={query} onChange={e => setQuery(e.target.value)} /><button className="icon-button" aria-label="بستن جستجو" onClick={() => setSearch(false)}><X size={20} /></button></div><div className="search-results"><small className="muted">دسترسی سریع</small>{TABS.filter(t => t.label.includes(query) || t.key.includes(query.toLowerCase())).map(t => <button key={t.key} onClick={() => go(t.key)}><t.icon size={19} /><span>{t.label}</span><ArrowUpLeft size={16} /></button>)}{query && markets?.filter(m => (m.symbol + m.faName).toLowerCase().includes(query.toLowerCase())).slice(0, 8).map(m => <button key={m.symbol} onClick={() => go("markets", m.symbol)}><CircleDollarSign size={19} /><span>{m.faName} <bdi>{m.symbol}</bdi></span><ArrowUpLeft size={16} /></button>)}{query && !TABS.some(t => t.label.includes(query) || t.key.includes(query.toLowerCase())) && !markets?.some(m => (m.symbol + m.faName).toLowerCase().includes(query.toLowerCase())) && <p className="empty-state">نتیجه‌ای پیدا نشد. نام دیگری را امتحان کنید.</p>}</div><div className="search-footer"><Command size={13} /> جستجوی سریع در بخش‌ها و بازارها <kbd>ESC</kbd></div></dialog>
    {notifications && <><button className="notification-scrim" aria-label="بستن اعلان‌ها" onClick={() => setNotifications(false)} /><section className="notification-panel" aria-label="اعلان‌ها"><div className="section-heading"><h2>اعلان‌ها</h2><button className="icon-button" aria-label="بستن اعلان‌ها" onClick={() => setNotifications(false)}><X size={18} /></button></div>{proposed > 0 && <button className="notification-item" onClick={() => go("orders")}><ReceiptText size={20} /><span><b>{proposed.toLocaleString("fa-IR")} سفارش منتظر بررسی شماست</b><small>مشاهده و بررسی سفارش‌های پیشنهادی</small></span><ChevronLeft size={17} /></button>}{toasts.map(t => <div className="item" key={t.id}>{t.text}</div>)}{!proposed && !toasts.length && <div className="empty-state"><Bell size={28} /><p>اعلان تازه‌ای ندارید.</p></div>}{"Notification" in window && Notification.permission === "default" && <button className="ghost" onClick={() => Notification.requestPermission()}>فعال‌سازی اعلان مرورگر</button>}</section></>}
    <div className="toasts" aria-live="polite">{toasts.map(t => <div key={t.id} className={"toast t-" + t.kind}><Bell size={18} /><span>{t.text}</span><button className="icon-button" aria-label="بستن اعلان" onClick={() => setToasts(x => x.filter(y => y.id !== t.id))}><X size={16} /></button></div>)}</div>
  </div>;
}
