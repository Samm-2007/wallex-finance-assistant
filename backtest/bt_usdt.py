# 4 methods x 5 identical tests (same period + capital). Daily signals from daily closes (built from 1h Wallex BTCUSDT).
# Rules fixed before running. Start: all capital in BTC; day 1 each method moves to its allocation (fees paid). Fee 0.1%.
import json,datetime as D
d=json.load(open('usdt_2y.json'));days={}
for t,c in zip(d['t'],d['c']): days[D.datetime.fromtimestamp(t).date()]=float(c)
DT=sorted(days);P=[days[x] for x in DT];import sys;FEE=float(sys.argv[1]) if len(sys.argv)>1 else 0.001
MA=[None]*len(P)
for i in range(199,len(P)): MA[i]=sum(P[i-199:i+1])/200
H30=[max(P[max(0,i-29):i+1]) for i in range(len(P))]
idx=lambda s:next(i for i,x in enumerate(DT) if x>=D.date.fromisoformat(s))
TESTS=[("T1","2025-08-05","2025-11-05",10e6),("T2","2025-09-01","2026-01-31",30e6),("T3","2025-10-01","2026-03-31",50e6),
       ("T4","2026-01-01","2026-07-01",100e6),("T5","2025-08-05","2026-11-16",12e6)]
class W:
    def __init__(s,cap,p): s.b=cap/p; s.u=0.0; s.n=0; s.log=[]
    def v(s,p): return s.b*p+s.u
    def buy(s,u,p,i,why):
        u=min(u,s.u)
        if u<=1e-9: return
        s.u-=u; s.b+=u/p*(1-FEE); s.n+=1; s.log.append((str(DT[i]),'BUY',round(p),round(u,2),why))
    def sell(s,b,p,i,why):
        b=min(b,s.b)
        if b<=1e-12: return
        s.b-=b; s.u+=b*p*(1-FEE); s.n+=1; s.log.append((str(DT[i]),'SELL',round(p),round(b*p,2),why))
def run(m,i0,i1,cap):
    w=W(cap,P[i0]);hi=cap;dd=0
    trend_in=True; below=0; tiers=[0.10,0.20,0.30]; done=set(); ref=None; ladder_btc=0.0; last_reb=i0
    p=P[i0]
    # initial allocation
    if m==1:
        trend_in=P[i0]>MA[i0]
        if not trend_in: w.sell(w.b*0.40,p,i0,'init: trend off (below MA200)')
    if m==2: w.sell(w.b*0.30,p,i0,'init: 30% reserve')
    if m==3: w.sell(w.b*0.30,p,i0,'init: 70/30')
    if m==4:
        trend_in=P[i0]>MA[i0]
        w.sell(w.b*(0.25+(0 if trend_in else 0.25)),p,i0,'init: 25% reserve'+('' if trend_in else ' + trend off'))
    reserve0=w.u if m in(2,4) else 0
    trend_btc = w.b*(0.25/0.75 if m==4 else 0.4) if trend_in and m in(1,4) else 0.0
    if m in(1,4) and trend_in: pass
    for i in range(i0+1,i1+1):
        p=P[i]
        if m in(1,4):  # daily MA200 trend part
            if trend_in:
                below=below+1 if p<MA[i] else 0
                if below>=2: w.sell(trend_btc,p,i,'trend off: 2 days < MA200'); trend_in=False; below=0
            elif p>MA[i]:
                part=(0.40 if m==1 else 0.25)*w.v(p)
                before=w.b; w.buy(min(part,w.u-(sum(1 for _ in [0]) and 0) if m==1 else min(part,max(0,w.u-0.25*w.v(p)*0))),p,i,'trend on: > MA200')
                trend_btc=w.b-before; trend_in=True
        if m in(2,4):  # dip ladder from 30d high
            share=0.30 if m==2 else 0.25
            if ref is None: ref=H30[i]
            if not done: ref=max(ref,H30[i])
            for t in tiers:
                if t not in done and p<=ref*(1-t):
                    amt=reserve0/3; before=w.b; w.buy(amt,p,i,f'dip -{int(t*100)}% from {round(ref)}'); ladder_btc+=w.b-before; done.add(t)
            if done and p>=ref:
                if m==2: w.sell(w.b*0.10,p,i,'back to high: refill reserve')
                else: w.sell(ladder_btc,p,i,'back to high: refill reserve'); ladder_btc=0
                done=set(); ref=H30[i]; reserve0=share*w.v(p)
        if m==3:
            bs=w.b*p/w.v(p)
            if abs(bs-0.70)>0.05 or i-last_reb>=30:
                tgt=0.70*w.v(p)
                if w.b*p>tgt: w.sell((w.b*p-tgt)/p,p,i,'rebalance 70/30')
                elif w.b*p<tgt: w.buy(tgt-w.b*p,p,i,'rebalance 70/30')
                last_reb=i
        v=w.v(p);hi=max(hi,v);dd=max(dd,1-v/hi)
    hold=cap/P[i0]*P[i1]
    return dict(final=round(w.v(P[i1]),2),ret_pct=round((w.v(P[i1])/cap-1)*100,2),hold_pct=round((hold/cap-1)*100,2),
                edge_pct=round((w.v(P[i1])-hold)/cap*100,2),trades=w.n,max_dd_pct=round(dd*100,1),log=w.log)
# hold drawdown
def hold_dd(i0,i1):
    hi=0;dd=0
    for i in range(i0,i1+1): hi=max(hi,P[i]);dd=max(dd,1-P[i]/hi)
    return round(dd*100,1)
NAMES={1:"core60_trend40_MA200",2:"dip_ladder_70_30",3:"rebalance_70_30",4:"combo_50_25_25"}
out=[]
for tid,s,e,cap in TESTS:
    i0,i1=idx(s),idx(e) if e<str(DT[-1]) else len(P)-1
    print(f"\n{tid} {DT[i0]}→{DT[i1]} ({i1-i0}d) cap {cap}  BTC {P[i0]:.0f}→{P[i1]:.0f}  HOLD {cap/P[i0]*P[i1]:.2f} ({(P[i1]/P[i0]-1)*100:+.1f}%, dd {hold_dd(i0,i1)}%)")
    for m in (1,2,3,4):
        r=run(m,i0,i1,cap);r.update(test=tid,method=m,strategy=NAMES[m],start=str(DT[i0]),end=str(DT[i1]),capital=cap,days=i1-i0,
            btc_start=round(P[i0]),btc_end=round(P[i1]),hold_dd=hold_dd(i0,i1));out.append(r)
        print(f"  M{m} {NAMES[m]:22} final {r['final']:8.2f} ({r['ret_pct']:+6.1f}%) edge {r['edge_pct']:+6.1f} tr {r['trades']:3} dd {r['max_dd_pct']}%")
json.dump(out,open('usdt_methods_results_'+str(FEE)+'.json','w'),ensure_ascii=False,indent=1)
print()
for m in (1,2,3,4):
    rs=[r for r in out if r['method']==m]
    print(f"M{m} avg ret {sum(r['ret_pct'] for r in rs)/5:+.2f}% avg edge {sum(r['edge_pct'] for r in rs)/5:+.2f} wins {sum(r['edge_pct']>0 for r in rs)}/5 avg dd {sum(r['max_dd_pct'] for r in rs)/5:.1f}% trades {sum(r['trades'] for r in rs)}")
print("HOLD avg", round(sum(r['hold_pct'] for r in out if r['method']==1)/5,2), "avg dd", sum(r['hold_dd'] for r in out if r['method']==1)/5)
