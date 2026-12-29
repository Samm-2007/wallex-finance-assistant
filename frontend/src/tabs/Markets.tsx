import { useEffect, useMemo, useState } from "react";
import { api, fmt, fmtP, pct, cls, useApi } from "../api";
import Chart, { TradingViewWidget } from "../Chart";

const TV: Record<string, string> = { BTCTMN: "BINANCE:BTCUSDT", ETHTMN: "BINANCE:ETHUSDT", XAUTTMN: "TVC:GOLD", PAXGTMN: "TVC:GOLD",
  SLVONTMN: "TVC:SILVER", USOONTMN: "TVC:USOIL", COPXONTMN: "COMEX:HG1!", USDTTMN: "FX_IDC:USDCNY" };
const RANGES = ["1h", "1d", "1w", "1m", "3m", "1y"];

export default function Markets({ symbol, setSymbol }: { symbol: string; setSymbol: (s: string) => void }) {
  const [markets] = useApi<any[]>("/markets", 20_000);
  const [range, setRange] = useState("1w");
  const [src, setSrc] = useState<"wallex" | "tv">("wallex");
  const [q, setQ] = useState(""); const [quote, setQuote] = useState("TMN");
  const [candles, reloadC] = useApi<any>(`/candles/${symbol}?range=${range}`, 60_000);
  const [depth] = useApi<any>(`/depth/${symbol}`, 5_000);
  const [score] = useApi<any>(`/score/${symbol}`, 120_000);
  const [targets] = useApi<any[]>("/targets?status=watching", 30_000);
  const [amt, setAmt] = useState(100000); const [side, setSide] = useState<"BUY" | "SELL">("BUY");
  const [prep, setPrep] = useState<any>(null);
  const m = markets?.find(x => x.symbol === symbol);
  const list = useMemo(() => (markets ?? []).filter(x => x.quote === quote && (x.symbol + x.faName).toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => b.volQuote - a.volQuote).slice(0, 120), [markets, q, quote]);
  useEffect(() => setPrep(null), [symbol, side, amt]);
  const symTargets = useMemo(() => (targets ?? []).filter(t => t.symbol === symbol), [targets, symbol]);
  const maxQ = Math.max(...[...(depth?.ask ?? []), ...(depth?.bid ?? [])].map((x: any) => x.sum), 1);

  return (
    <div className="mk">
      <div className="card mklist">
        <div className="row"><input aria-label="جستجوی بازار" placeholder="جستجو در بازارها…" value={q} onChange={e => setQ(e.target.value)} />
          <select aria-label="واحد بازار" value={quote} onChange={e => setQuote(e.target.value)}><option>TMN</option><option>USDT</option></select></div>
        <table><tbody>{list.map(x => <tr key={x.symbol} tabIndex={0} aria-label={`بازار ${x.faName} ${x.symbol}`} className={x.symbol === symbol ? "sel" : ""} onClick={() => setSymbol(x.symbol)} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSymbol(x.symbol); } }}>
          <td><b>{x.base}</b><div className="muted">{x.faName}</div></td><td>{fmtP(x.price)}</td><td className={cls(x.ch24)}>{pct(x.ch24)}</td></tr>)}</tbody></table>
      </div>
      <div className="mkmain">
        <div className="card">
          <div className="row between">
            <div><b className="big">{symbol}</b> <span className="big">{m && fmtP(m.price)}</span> <span className={cls(m?.ch24)}>{pct(m?.ch24)}</span>
              <span className="muted"> · H {m && fmtP(m.high)} · L {m && fmtP(m.low)} · ۷روز <span className={cls(m?.ch7d)}>{pct(m?.ch7d)}</span> · خریداران {m?.buyPct}٪</span></div>
            <div className="seg">
              <button className={src === "wallex" ? "on" : ""} onClick={() => setSrc("wallex")}>کندل والکس</button>
              <button className={src === "tv" ? "on" : ""} onClick={() => setSrc("tv")}>TradingView جهانی</button>
              {src === "wallex" && RANGES.map(r => <button key={r} className={r === range ? "on" : ""} onClick={() => setRange(r)}>{r}</button>)}
              <button className="ghost" aria-label="به‌روزرسانی نمودار" onClick={reloadC}>↻</button>
            </div>
          </div>
          {src === "wallex" ? <><Chart data={candles} targets={symTargets} />
            <div className="muted legend">🟧 SMA20 · 🟦 EMA50 · ⬜ Bollinger · 🟪 RSI14 · خطوط چین = اهداف پلن (سبز خرید، بنفش سود، قرمز حد ضرر)</div></>
            : <TradingViewWidget symbol={TV[symbol] ?? `BINANCE:${symbol.replace(/TMN$/, "USDT")}`} />}
        </div>
        <div className="grid3">
          <div className="card"><h2>تحلیل هوشمند</h2>
            {score ? <>
              <div className="score" style={{ ["--s" as any]: score.score }}><b className={cls(score.score)}>{score.score}</b><span className="muted">/100</span></div>
              <table><tbody>
                <tr><td>تکنیکال (چند تایم‌فریم)</td><td className={cls(score.tech)}>{score.tech}</td></tr>
                <tr><td>اخبار ({score.newsCount})</td><td className={cls(score.news)}>{score.news}</td></tr>
                <tr><td>مومنتوم ۳ ماه</td><td className={cls(score.momentum)}>{score.momentum}</td></tr>
                <tr><td>نوسان روزانه</td><td>{score.volatility?.toFixed(2)}٪</td></tr>
                {score.zone && <><tr><td>منطقه خرید</td><td className="up">{fmtP(score.zone.buy[0])} – {fmtP(score.zone.buy[1])}</td></tr>
                  <tr><td>منطقه فروش</td><td className="down">{fmtP(score.zone.sell[0])} – {fmtP(score.zone.sell[1])}</td></tr>
                  <tr><td>حد ضرر پیشنهادی</td><td>{fmtP(score.zone.stop)}</td></tr></>}
              </tbody></table>
              {Object.entries(score.signals).map(([k, s]: any) => s && <div key={k} className="small"><span className="badge">{k}</span> <b>{s.label}</b> <span className="muted">{s.reasons.join(" · ")}</span></div>)}
            </> : "…"}
          </div>
          <div className="card"><h2>دفتر سفارش</h2>
            <table className="book"><tbody>
              {depth?.ask.slice(0, 10).reverse().map((a: any, i: number) => <tr key={"a" + i}><td className="down">{fmtP(a.price)}</td><td>{a.qty}</td>
                <td className="bar"><i style={{ width: a.sum / maxQ * 100 + "%", background: "#7f1d1d55" }} /></td></tr>)}
              <tr><td colSpan={3} className="mid">{m && fmtP(m.price)}</td></tr>
              {depth?.bid.slice(0, 10).map((a: any, i: number) => <tr key={"b" + i}><td className="up">{fmtP(a.price)}</td><td>{a.qty}</td>
                <td className="bar"><i style={{ width: a.sum / maxQ * 100 + "%", background: "#14532d55" }} /></td></tr>)}
            </tbody></table>
          </div>
          <div className="card"><h2>سفارش سریع</h2>
            <div className="seg"><button className={side === "BUY" ? "bgup" : "ghost"} onClick={() => setSide("BUY")}>خرید</button>
              <button className={side === "SELL" ? "bgdown" : "ghost"} onClick={() => setSide("SELL")}>فروش</button></div>
            <label>مبلغ (تومان)<input type="number" min={1} value={amt} onChange={e => setAmt(+e.target.value)} /></label>
            <div className="row">{[50000, 100000, 500000, 1000000].map(v => <button key={v} className="ghost" onClick={() => setAmt(v)}>{fmt(v)}</button>)}</div>
            <button disabled={!Number.isFinite(amt) || amt <= 0} onClick={async () => { try { setPrep(await api("/orders/prepare", "POST", { symbol, side, amount_tmn: amt })); } catch (e: any) { alert(e.message); } }}>محاسبه</button>
            {prep && <div className="item">
              <div>{side} {prep.qty} @ {fmtP(prep.price)} = <b>{fmt(prep.notional)}</b> تومان</div>
              <button onClick={async () => { try { const o = await api("/orders", "POST", { symbol, side, price: prep.price, quantity: prep.qty, reason: "سفارش دستی از پنل" });
                if (confirm(`ارسال سفارش ${side} ${prep.qty} ${symbol} @ ${fmtP(prep.price)} ؟`)) { const r = await api(`/orders/${o.id}/approve`, "POST"); alert(r.message ?? `وضعیت: ${r.status}`); } } catch (e: any) { alert(e.message); } }}>ثبت و تأیید</button>
            </div>}
            <hr />
            <AlertBox symbol={symbol} price={m?.price} />
          </div>
        </div>
      </div>
    </div>
  );
}

function AlertBox({ symbol, price }: { symbol: string; price?: number }) {
  const [v, setV] = useState<number>(0); const [c, setC] = useState("above");
  return <div><h2>هشدار قیمت</h2>
    <div className="row"><select value={c} onChange={e => setC(e.target.value)}><option value="above">بالاتر از</option><option value="below">پایین‌تر از</option></select>
      <input type="number" placeholder={price ? String(Math.round(price)) : ""} value={v || ""} onChange={e => setV(+e.target.value)} />
      <button disabled={!Number.isFinite(v) || v <= 0} onClick={async () => { try { await api("/alerts", "POST", { symbol, condition: c, value: v }); alert("هشدار قیمت ثبت شد"); } catch (e: any) { alert(e.message); } }}>ثبت</button></div></div>;
}
