import { useEffect, useState } from "react";
import { Layers, Plus, ShieldCheck, Target } from "lucide-react";
import { api, useApi, statusLabel, sideLabel, targetLabel, fmt, fmtP, pct, cls, time } from "../api";

const def = () => ({ name: "", description: "", deadline: new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10), capital_tmn: 2_000_000, credit_tmn: 0,
  liquid_reserve_pct: 20, risk_coefficient: 1, max_risk_per_trade_pct: 5, stop_loss_pct: 8, target_profit_pct: 10, auto_execute: false, steps: 3, symbols: [] as string[] });

export default function Plans({ go }: { go: (t: string, s?: string) => void }) {
  const [plans, reload] = useApi<any[]>("/plans", 30_000);
  const [uni] = useApi<any[]>("/universe");
  const [pf] = useApi<any>("/portfolio");
  const [f, setF] = useState(def()); const [show, setShow] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [plan, reloadP] = useApi<any>(sel ? `/plans/${sel}` : null, 20_000);
  const [basket, setBasket] = useState<any>(null);
  const cash = pf?.items?.find((i: any) => i.asset === "TMN")?.value ?? 0;
  const set = (k: string, v: any) => setF(x => ({ ...x, [k]: v }));
  useEffect(() => { const q = `/ai/basket?risk=${f.risk_coefficient}&liquid=${f.liquid_reserve_pct}${f.symbols.length ? "&symbols=" + f.symbols.join(",") : ""}`;
    api(q).then(setBasket).catch(() => {}); }, [f.risk_coefficient, f.liquid_reserve_pct, f.symbols.join(",")]);
  const create = async () => { try { const p: any = await api("/plans", "POST", { ...f, deadline: new Date(f.deadline).toISOString(), symbols: f.symbols.length ? f.symbols : undefined });
    setShow(false); setF(def()); reload(); setSel(String(p.id)); } catch (e: any) { alert(e.message); } };
  const st = async (s: string) => { try { await api(`/plans/${sel}/status`, "POST", { status: s }); } catch (e: any) { alert(e.message); } reloadP(); reload(); };
  const num = (k: keyof ReturnType<typeof def>, label: string, step = 1) =>
    <label>{label}<input type="number" min={0} step={step} value={(f as any)[k]} onChange={e => set(k, Number(e.target.value))} /></label>;
  const total = f.capital_tmn + f.credit_tmn;

  return (
    <div className="grid">
      <div className="card span2"><h2>پلن‌های سرمایه‌گذاری <button onClick={() => setShow(!show)}>{show ? "بستن" : "+ پلن جدید"}</button></h2>
        <table><thead><tr><th>نام</th><th>وضعیت</th><th>سرمایه</th><th>ارزش</th><th>ددلاین</th></tr></thead><tbody>
          {plans?.map(p => { const r = p.start_value_tmn ? (p.current_value_tmn / p.start_value_tmn - 1) * 100 : null;
            return <tr key={p.id} className={"click " + (sel === String(p.id) ? "selrow" : "")} onClick={() => setSel(String(p.id))}>
              <td>{p.name}</td><td><span className={"badge st-" + p.status}>{statusLabel(p.status)}</span></td><td>{fmt(p.capital_tmn)}</td>
              <td className={cls(r)}>{fmt(p.current_value_tmn)} {r != null && <small>{pct(r)}</small>}</td><td>{time(p.deadline)}</td></tr>; })}
        </tbody></table>
        {plans?.length === 0 && !show && <div className="plan-empty"><span className="plan-empty-icon"><Layers size={32} /></span><h3>هر هدف، یک مسیر مشخص</h3><p>بودجه، بازه زمانی و میزان ریسک را مشخص کنید؛<br />سبد و پله‌های خرید پیشنهادی در یک پلن جمع می‌شوند.</p><div className="row wrap"><span><Target size={15} /> هدف و زمان‌بندی روشن</span><span><ShieldCheck size={15} /> حد سود و حد ضرر</span></div><button onClick={() => setShow(true)}><Plus size={16} />ساخت اولین پلن</button><small>پلن ابتدا به‌صورت پیش‌نویس ساخته می‌شود.</small></div>}
      </div>

      {show && <div className="card span2 tall"><h2>ساخت پلن (نقد موجود: {fmt(cash)} تومان)</h2>
        <div className="form">
          <label>نام<input value={f.name} onChange={e => set("name", e.target.value)} /></label>
          <label>ددلاین<input type="date" value={f.deadline} onChange={e => set("deadline", e.target.value)} /></label>
          {num("capital_tmn", "سرمایه (تومان)", 100000)}{num("credit_tmn", "اعتبار/وام (تومان)", 100000)}
          {num("liquid_reserve_pct", "ذخیره نقد ٪")}{num("risk_coefficient", "ضریب ریسک (۰.۵–۲)", 0.1)}
          {num("max_risk_per_trade_pct", "حداکثر ریسک هر معامله ٪")}{num("stop_loss_pct", "حد ضرر کل ٪")}
          {num("target_profit_pct", "هدف سود ٪")}{num("steps", "تعداد پله خرید")}
          <label className="chk"><input type="checkbox" checked={f.auto_execute} onChange={e => set("auto_execute", e.target.checked)} /> اجرای خودکار (نیازمند فعال بودن سفارش واقعی در حساب)</label>
          <label className="span2">توضیح<input value={f.description} onChange={e => set("description", e.target.value)} /></label>
        </div>
        <h2>بازارها (خالی = انتخاب خودکار سبد)</h2>
        <div className="row wrap">{uni?.map(u => <button key={u.symbol} className={f.symbols.includes(u.symbol) ? "" : "ghost"}
          onClick={() => set("symbols", f.symbols.includes(u.symbol) ? f.symbols.filter(s => s !== u.symbol) : [...f.symbols, u.symbol])}>{u.fa} <small>{u.category}</small></button>)}</div>
        {basket && <><h2>پیش‌نمایش سبد هوش مصنوعی</h2><table><thead><tr><th>بازار</th><th>دسته</th><th>امتیاز</th><th>وزن</th><th>مبلغ</th></tr></thead><tbody>
          {basket.allocations.map((a: any) => <tr key={a.symbol}><td>{a.fa}</td><td>{a.category}</td><td className={cls(a.score)}>{a.score}</td><td>{a.weight}٪</td><td>{fmt(total * a.weight / 100)}</td></tr>)}
          <tr><td>نقد (TMN)</td><td>reserve</td><td></td><td>{basket.liquidPct}٪</td><td>{fmt(total * basket.liquidPct / 100)}</td></tr></tbody></table></>}
        {f.capital_tmn > cash && <p className="down">سرمایه بیشتر از نقد موجود است.</p>}
        <button onClick={create} disabled={!f.name || f.capital_tmn > cash}>ساخت پلن + تولید تارگت‌ها</button>
      </div>}

      {plan && <div className="card span2 tall"><h2>{plan.name} <span className={"badge st-" + plan.status}>{statusLabel(plan.status)}</span>
        {plan.status !== "active" && <button onClick={() => st("active")}>فعال‌سازی</button>}
        {plan.status === "active" && <button className="ghost" onClick={() => st("paused")}>توقف</button>}
        <button className="ghost" onClick={async () => { await api(`/plans/${sel}/regenerate`, "POST", { steps: 3 }); reloadP(); }}>بازسازی تارگت‌ها</button>
        <button className="ghost" onClick={() => st("cancelled")}>لغو</button>
        <button className="ghost" onClick={async () => { if (confirm("حذف شود؟")) { await api(`/plans/${sel}`, "DELETE"); setSel(null); reload(); } }}>حذف</button></h2>
        <div className="kpis">
          <div><span className="muted">سرمایه + اعتبار</span><b>{fmt(+plan.capital_tmn + +plan.credit_tmn)}</b></div>
          <div><span className="muted">ارزش فعلی</span><b>{fmt(plan.current_value_tmn)}</b></div>
          <div><span className="muted">هدف سود / حد ضرر</span><b>{plan.target_profit_pct}٪ / {plan.stop_loss_pct}٪</b></div>
          <div><span className="muted">ضریب ریسک / نقد</span><b>{plan.risk_coefficient} / {plan.liquid_reserve_pct}٪</b></div>
          <div><span className="muted">ددلاین</span><b>{time(plan.deadline)}</b></div>
          <div><span className="muted">اجرای خودکار</span><b>{plan.auto_execute ? "بله" : "خیر (تأیید دستی)"}</b></div>
        </div>
        <h2>سبد</h2><div className="row wrap">{plan.allocations.map((a: any) => <span className="badge" key={a.id}>{a.symbol} {(+a.target_weight).toFixed(1)}٪</span>)}</div>
        <h2>تارگت‌ها (زیر نظر موتور زنده)</h2>
        <table><thead><tr><th>بازار</th><th>سمت</th><th>نوع</th><th>قیمت ماشه</th><th>مبلغ</th><th>ددلاین</th><th>وضعیت</th><th></th></tr></thead><tbody>
          {plan.targets.map((t: any) => <tr key={t.id}><td className="click" onClick={() => go("markets", t.symbol)}>{t.symbol}</td>
            <td className={t.side === "BUY" ? "up" : "down"}>{sideLabel(t.side)}</td><td>{targetLabel(t.trigger_type)}</td><td>{fmtP(+t.trigger_price)}</td><td>{fmt(t.amount_tmn)}</td>
            <td>{time(t.deadline)}</td><td><span className="badge">{statusLabel(t.status)}</span></td>
            <td>{t.status === "watching" && <button className="ghost" onClick={async () => { await api(`/targets/${t.id}/cancel`, "POST"); reloadP(); }}>لغو</button>}</td></tr>)}
        </tbody></table>
        <h2>رویدادها</h2>{plan.events.map((e: any) => <div className="item small" key={e.id}><span className="badge">{e.kind}</span> {e.message} <span className="muted">{time(e.created_at)}</span></div>)}
      </div>}
    </div>);
}
