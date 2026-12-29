import { useApi, fmt, time, ago } from "../api";

export default function Account() {
  const [h] = useApi<any>("/health", 15_000);
  const [pf] = useApi<any>("/portfolio", 30_000);
  const [ips] = useApi<any[]>("/ip/history", 60_000);
  const [an] = useApi<any[]>("/ai/analyses", 60_000);
  return (
    <div className="grid">
      <div className="card"><h2>سلامت سیستم</h2>
        <div className="item">دیتابیس: {h?.db ? "✅" : "❌"} · کلید والکس: {h?.wallexKey ? "✅" : "❌"} · سفارش واقعی: {h?.liveOrders ? "🔴 روشن" : "🟢 خاموش (امن)"} · سقف هر سفارش: {fmt(h?.maxOrderTmn)}</div>
        <table><thead><tr><th>Job</th><th>آخرین اجرا</th><th>ms</th><th>خطا</th></tr></thead><tbody>
          {Object.entries(h?.jobs ?? {}).map(([k, v]: any) => <tr key={k}><td>{k}</td><td>{v.last ? ago(v.last) : "-"}</td><td>{v.ms}</td><td className="down">{v.error ?? ""}</td></tr>)}</tbody></table>
      </div>
      <div className="card"><h2>موجودی‌ها</h2>
        <table><thead><tr><th>دارایی</th><th>مقدار</th><th>ارزش (تومان)</th><th>٪</th></tr></thead><tbody>
          {pf?.items.map((i: any) => <tr key={i.asset}><td>{i.asset}</td><td className="sensitive">{fmt(i.qty ?? i.free, 8)}</td><td className="sensitive">{fmt(i.value)}</td><td className="sensitive">{i.pct.toFixed(1)}</td></tr>)}</tbody></table>
      </div>
      <div className="card"><h2>تاریخچه IP</h2>
        <table><tbody>{ips?.map((r: any, i: number) => <tr key={i}><td dir="ltr">{r.ip}</td><td>{time(r.first_seen)}</td><td>{time(r.last_seen)}</td></tr>)}</tbody></table>
      </div>
      <div className="card span2"><h2>تحلیل‌های ذخیره‌شده (موتور + ایجنت‌ها)</h2>
        {an?.map((a: any) => <div className="item" key={a.id}><span className="badge">{a.scope}</span> {a.symbol} <b>{a.summary}</b> <span className="muted">{ago(a.created_at)}</span></div>)}
      </div>
    </div>);
}
