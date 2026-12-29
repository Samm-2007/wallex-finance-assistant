import { useApi, fmt, cls } from "../api";

const sgn = (n: number) => `${n >= 0 ? "+" : ""}${n.toFixed(1)}`;

export default function Usdt() {
  const [k] = useApi<any>("/knowledge/usdt");
  const [learn] = useApi<any[]>("/learnings?asset=USDT");
  if (!k) return <p className="muted">در حال بارگذاری دانشنامه تتر…</p>;
  const d = k.data, mt = k.method_tests, at = k.active_trading_tests, et = k.entry_tests;
  const tests = ["T1", "T2", "T3", "T4", "T5"];
  return (
    <div className="grid">
      <div className="card span2"><h2>دانشنامه تتر (USDTTMN)</h2>
        <div className="row wrap">
          <div className="stat"><small>شروع داده ({d.from})</small><b>{fmt(d.price_start)}</b></div>
          <div className="stat"><small>اکنون</small><b>{fmt(d.price_now)}</b></div>
          <div className="stat"><small>رشد</small><b className="up">×{d.growth_x}</b></div>
          <div className="stat"><small>بیشترین افت</small><b className="down">-{d.max_drawdown_pct}%</b></div>
          <div className="stat"><small>پنجره‌های ۳۰ روزه مثبت</small><b>{d.rolling_30d_up_share}</b></div>
        </div>
        <p>{k.key_fact}</p>
      </div>

      <div className="card span2"><h2>سیاست فعلی</h2>
        <ul>{Object.entries(k.current_policy).map(([a, b]) => <li key={a}><b>{a}:</b> {String(b)}</li>)}</ul>
      </div>

      <div className="card span2"><h2>۴ روش × ۵ تست (کارمزد {mt.fee}) — hold میانگین {sgn(mt.hold_avg_pct)}%</h2>
        <table><thead><tr><th>روش</th>{tests.map(t => <th key={t}>{t}</th>)}<th>میانگین</th><th>Edge</th><th>معامله</th><th>DD</th></tr></thead>
          <tbody>{[1, 2, 3, 4].map(m => { const rs = mt.rows.filter((r: any) => r.method === m); const s: any = Object.values(mt.summary)[m - 1];
            return <tr key={m}><td>M{m} {rs[0]?.strategy}</td>{rs.map((r: any) => <td key={r.test} className={cls(r.ret_pct)}>{sgn(r.ret_pct)}%</td>)}
              <td>{sgn(s.avg_ret)}%</td><td className={cls(s.avg_edge)}>{sgn(s.avg_edge)}</td><td>{s.trades}</td><td>{s.dd}%</td></tr>; })}</tbody></table>
        <small className="muted">تست‌ها: {k.tests.map((t: any) => `${t[0]} ${t[1]} (${t[2]})`).join(" · ")}</small>
      </div>

      <div className="card"><h2>ترید فعال ساعتی — Edge نسبت به hold</h2>
        <table><thead><tr><th>سبک</th><th>0.25%</th><th>0.1%</th><th>0%</th><th>معامله</th></tr></thead>
          <tbody>{Object.entries(at.avg_edge).map(([n, v]: any) => <tr key={n}><td>{n}</td>
            {["0.25%", "0.1%", "0%"].map(f => <td key={f} className={cls(v[f])}>{sgn(v[f])}</td>)}<td>{v.trades}</td></tr>)}</tbody></table>
      </div>

      <div className="card"><h2>روش ورود از تومان — بازده میانگین</h2>
        <table><tbody>{Object.entries(et.avg_ret).map(([n, v]: any) => <tr key={n}><td>{n}</td><td className={cls(v)}>{sgn(v)}%</td></tr>)}</tbody></table>
      </div>

      <div className="card span2"><h2>درس‌ها (دیتابیس)</h2>
        {(learn?.length ? learn : k.lessons).map((l: any, i: number) => <div className="item" key={i}>
          <span className="badge">{Number(l.confidence).toFixed(2)}</span> <b>{l.title}</b><div className="muted">{l.lesson}</div></div>)}
      </div>
    </div>);
}
