import { api, useApi, statusLabel, sideLabel, targetLabel, fmt, fmtP, time } from "../api";

export default function Orders() {
  const [dash, reload] = useApi<any>("/dashboard", 15_000);
  const [open, reloadO] = useApi<any>("/orders/open", 20_000);
  const [targets, reloadT] = useApi<any[]>("/targets", 30_000);
  const [alerts, reloadA] = useApi<any[]>("/alerts", 30_000);
  const [h] = useApi<any>("/health", 30_000);
  const act = async (p: string, m = "POST", msg?: string) => { if (msg && !confirm(msg)) return;
    try { await api(p, m); } catch (e: any) { alert(e.message); } reload(); reloadO(); reloadT(); reloadA(); };
  return (
    <div className="grid">
      <div className="card span2"><h2>سفارش‌ها {h && !h.liveOrders && <span className="warn">حالت بررسی: سفارش واقعی غیرفعال است</span>}</h2>
        <table><thead><tr><th>#</th><th>بازار</th><th>سمت</th><th>قیمت</th><th>مقدار</th><th>مبلغ</th><th>وضعیت</th><th>دلیل</th><th>زمان</th><th></th></tr></thead><tbody>
          {dash?.orders.map((o: any) => <tr key={o.id}><td>{o.id}</td><td>{o.symbol}</td><td className={o.side === "BUY" ? "up" : "down"}>{sideLabel(o.side)}</td>
            <td>{fmtP(+o.price)}</td><td>{fmt(o.quantity, 8)}</td><td>{fmt(+o.price * +o.quantity)}</td><td><span className="badge">{statusLabel(o.status)}</span></td>
            <td className="muted">{o.reason}</td><td>{time(o.created_at)}</td>
            <td>{o.status === "proposed" && <><button onClick={() => act(`/orders/${o.id}/approve`, "POST", `سفارش ${sideLabel(o.side)} ${o.symbol} به مبلغ ${fmt(+o.price * +o.quantity)} تومان ارسال شود؟`)}>تأیید</button>
              <button className="ghost" onClick={() => act(`/orders/${o.id}/cancel`)}>لغو</button></>}
              {["placed", "open", "partially_filled"].includes(o.status) && <button className="ghost" onClick={() => act(`/orders/${o.id}/cancel`, "POST", "لغو در والکس؟")}>لغو</button>}</td></tr>)}
        </tbody></table>
      </div>
      <div className="card"><h2>سفارش‌های باز در والکس</h2>
        {(open?.orders ?? []).length === 0 ? <p className="muted">سفارش بازی نیست.</p> :
          <table><tbody>{open.orders.map((o: any) => <tr key={o.clientOrderId}><td>{o.symbol}</td><td>{sideLabel(o.side)}</td><td>{fmtP(+o.price)}</td><td>{o.origQty}</td><td>{statusLabel(o.status)}</td></tr>)}</tbody></table>}
      </div>
      <div className="card"><h2>معاملات انجام‌شده</h2>
        <table><tbody>{dash?.txs.map((t: any) => <tr key={t.id}><td>{t.symbol}</td><td className={t.type === "buy" ? "up" : "down"}>{sideLabel(t.type)}</td>
          <td>{fmtP(+t.price)}</td><td>{fmt(t.quantity, 8)}</td><td>{fmt(t.total)}</td><td className="muted">{time(t.executed_at)}</td></tr>)}</tbody></table>
      </div>
      <div className="card"><h2>تارگت‌ها</h2>
        <table><tbody>{targets?.slice(0, 60).map((t: any) => <tr key={t.id}><td>{t.symbol}</td><td className={t.side === "BUY" ? "up" : "down"}>{sideLabel(t.side)}</td>
          <td>{targetLabel(t.trigger_type)}</td><td>{fmtP(+t.trigger_price)}</td><td><span className="badge">{statusLabel(t.status)}</span></td></tr>)}</tbody></table>
      </div>
      <div className="card"><h2>هشدارهای قیمت</h2>
        <table><tbody>{alerts?.map((a: any) => <tr key={a.id}><td>{a.symbol}</td><td>{a.condition ?? a.direction}</td><td>{fmtP(+(a.price ?? a.value))}</td>
          <td>{a.triggered_at ? "فعال شد" : "منتظر"}</td><td><button className="ghost" onClick={() => act(`/alerts/${a.id}`, "DELETE")}>×</button></td></tr>)}</tbody></table>
      </div>
    </div>);
}
