import { useEffect, useRef } from "react";
import { createChart, ColorType, CrosshairMode, IChartApi } from "lightweight-charts";

/** Wallex candles rendered with TradingView lightweight-charts + indicators + plan targets as price lines */
export default function Chart({ data, targets = [], height = 460 }: { data: any; targets?: any[]; height?: number }) {
  const el = useRef<HTMLDivElement>(null), rsiEl = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!el.current || !data?.candles?.length) return;
    const opts = { layout: { background: { type: ColorType.Solid, color: "#191c29" }, textColor: "#a5a2bb" },
      grid: { vertLines: { color: "#292d3b" }, horzLines: { color: "#292d3b" } }, crosshair: { mode: CrosshairMode.Normal },
      timeScale: { timeVisible: true, borderColor: "#303343" }, rightPriceScale: { borderColor: "#303343" } };
    const ch: IChartApi = createChart(el.current, { ...opts, height, width: el.current.clientWidth });
    const t = (ms: number) => Math.floor(ms / 1000) as any;
    const c = ch.addCandlestickSeries({ upColor: "#22c55e", downColor: "#ef4444", borderVisible: false, wickUpColor: "#22c55e", wickDownColor: "#ef4444" });
    c.setData(data.candles.map((k: any) => ({ time: t(k.t), open: k.o, high: k.h, low: k.l, close: k.c })));
    const vol = ch.addHistogramSeries({ priceFormat: { type: "volume" }, priceScaleId: "", color: "#334155" });
    vol.priceScale().applyOptions({ scaleMargins: { top: 0.85, bottom: 0 } });
    vol.setData(data.candles.map((k: any) => ({ time: t(k.t), value: k.v, color: k.c >= k.o ? "#14532d" : "#7f1d1d" })));
    const line = (arr: any[], color: string, w = 1) => { const s = ch.addLineSeries({ color, lineWidth: w as any, priceLineVisible: false, lastValueVisible: false });
      s.setData(arr.map((v, i) => v == null ? null : { time: t(data.candles[i].t), value: v }).filter(Boolean) as any); };
    const ind = data.indicators;
    if (ind) { line(ind.sma20, "#f59e0b", 2); line(ind.ema50, "#3b82f6", 2);
      line(ind.bb.map((b: any) => b?.upper), "#64748b"); line(ind.bb.map((b: any) => b?.lower), "#64748b"); }
    for (const tg of targets) c.createPriceLine({ price: Number(tg.trigger_price), lineStyle: 2, lineWidth: 1, axisLabelVisible: true,
      color: tg.trigger_type === "stop_loss" ? "#ef4444" : tg.side === "BUY" ? "#22c55e" : "#a855f7",
      title: `${tg.trigger_type === "stop_loss" ? "SL" : tg.trigger_type === "take_profit" ? "TP" : tg.side} #${tg.id}` });
    ch.timeScale().fitContent();
    let r: IChartApi | null = null;
    if (rsiEl.current && ind) {
      r = createChart(rsiEl.current, { ...opts, height: 110, width: rsiEl.current.clientWidth });
      const rs = r.addLineSeries({ color: "#a78bfa", lineWidth: 2 });
      rs.setData(ind.rsi14.map((v: any, i: number) => v == null ? null : { time: t(data.candles[i].t), value: v }).filter(Boolean));
      rs.createPriceLine({ price: 70, color: "#ef4444", lineStyle: 2, lineWidth: 1, axisLabelVisible: false, title: "70" });
      rs.createPriceLine({ price: 30, color: "#22c55e", lineStyle: 2, lineWidth: 1, axisLabelVisible: false, title: "30" });
      r.timeScale().fitContent();
      ch.timeScale().subscribeVisibleLogicalRangeChange(rg => rg && r?.timeScale().setVisibleLogicalRange(rg));
    }
    const ro = new ResizeObserver(() => { ch.applyOptions({ width: el.current!.clientWidth }); r?.applyOptions({ width: rsiEl.current!.clientWidth }); });
    ro.observe(el.current);
    return () => { ro.disconnect(); ch.remove(); r?.remove(); };
  }, [data, targets, height]);
  return <div dir="ltr"><div ref={el} /><div ref={rsiEl} style={{ marginTop: 4 }} /></div>;
}

/** Official TradingView Advanced Chart widget (global markets: BINANCE:BTCUSDT, TVC:GOLD, TVC:USOIL, COMEX:HG1!, FX_IDC:USDCNY...) */
export function TradingViewWidget({ symbol, height = 520 }: { symbol: string; height?: number }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!el.current) return; el.current.innerHTML = "";
    const s = document.createElement("script");
    s.src = "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js"; s.async = true;
    s.innerHTML = JSON.stringify({ symbol, interval: "240", theme: "dark", style: "1", locale: "en", autosize: true, allow_symbol_change: true,
      studies: ["RSI@tv-basicstudies", "MASimple@tv-basicstudies", "BB@tv-basicstudies"], support_host: "https://www.tradingview.com" });
    el.current.appendChild(s);
  }, [symbol]);
  return <div dir="ltr" className="tradingview-widget-container" style={{ height }}><div ref={el} style={{ height: "100%" }} /></div>;
}
