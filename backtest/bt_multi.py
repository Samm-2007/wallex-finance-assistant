# 10 out-of-sample scenarios. Rules v2 fixed BEFORE running (lessons: no leverage, trend-only, skip chop,
# 3xATR trailing stop, + 24h cooldown after a stop-out). Start fully in BTC.
import json,datetime as D,random
d=json.load(open('btc_2y.json'));TT=d['t'];OO,HH,LL,CC=[list(map(float,d[k])) for k in 'ohlc']
def ema(a,n):
    k=2/(n+1);r=[a[0]]
    for x in a[1:]: r.append(x*k+r[-1]*(1-k))
    return r
def rsi(a,n=14):
    r=[50]*len(a);g=l=0
    for i in range(1,len(a)):
        ch=a[i]-a[i-1];g=(g*(n-1)+max(ch,0))/n;l=(l*(n-1)+max(-ch,0))/n;r[i]=100-100/(1+g/l) if l else 100
    return r
FEE=0.001
F_,S_,TR_,R_=ema(CC,24),ema(CC,72),ema(CC,200),rsi(CC)
A_=[HH[0]-LL[0]]
for i in range(1,len(CC)): A_.append((A_[-1]*13+max(HH[i]-LL[i],abs(HH[i]-CC[i-1]),abs(LL[i]-CC[i-1])))/14)
f=lambda t:D.datetime.fromtimestamp(t).strftime('%Y-%m-%d')
def run(i0,i1,cap,cooldown=24):
    # indicators computed on full history up to i (causal); warm-up uses data before i0 = allowed (past)
    btc=cap/CC[i0];usdt=0;inpos=True;peak=CC[i0];stop=CC[i0]-3*A_[i0];last_stop=-10**9;tr=[];eq_hi=cap;mdd=0
    for i in range(i0,i1):
        p=CC[i];slope=(TR_[i]-TR_[i-24])/TR_[i-24];chop=abs(F_[i]-S_[i])/p<0.004
        if inpos:
            peak=max(peak,p);stop=max(stop,peak-3*A_[i])
            why='trail' if p<stop else 'trend_down' if (F_[i]<S_[i] and p<TR_[i] and slope<0 and not chop) else None
            if why: usdt=btc*p*(1-FEE);btc=0;inpos=False;tr.append((TT[i],'SELL',p,why));last_stop=i if why=='trail' else last_stop
        elif i-last_stop>=cooldown:
            why='trend_up' if (F_[i]>S_[i] and p>TR_[i] and slope>0 and not chop and R_[i]<70) else None
            if why: btc=usdt/p*(1-FEE);usdt=0;inpos=True;peak=p;stop=p-3*A_[i];tr.append((TT[i],'BUY',p,why))
        v=btc*p+usdt;eq_hi=max(eq_hi,v);mdd=max(mdd,1-v/eq_hi)
    end=btc*CC[i1-1]+usdt;hold=cap/CC[i0]*CC[i1-1]
    return dict(start=f(TT[i0]),end=f(TT[i1-1]),days=round((TT[i1-1]-TT[i0])/86400),capital=cap,btc_start=round(CC[i0]),btc_end=round(CC[i1-1]),
        final=round(end,2),pnl=round(end-cap,2),ret_pct=round((end/cap-1)*100,2),hold_final=round(hold,2),hold_pct=round((hold/cap-1)*100,2),
        edge_pct=round((end/cap-hold/cap)*100,2),trades=len(tr),max_dd_pct=round(mdd*100,1),log=[(f(t[0]),t[1],round(t[2]),t[3]) for t in tr])
random.seed(7);N=len(CC);H=24
sc=[(30,50),(60,120),(90,300),(120,1000),(45,75),(180,500),(30,2000),(75,200),(150,120),(365,1000)]
res=[]
for k,(days,cap) in enumerate(sc):
    L=days*H;i0=random.randint(250,N-L-1)
    r=run(i0,i0+L,cap);r['id']=k+1;res.append(r)
json.dump(res,open('multi_results.json','w'),ensure_ascii=False,indent=1)
for r in res: print(f"{r['id']:2} {r['start']}→{r['end']} {r['days']:3}d cap{r['capital']:5} BTC {r['btc_start']}→{r['btc_end']} ({r['hold_pct']:+6.1f}%) | bot {r['final']:8.2f} ({r['ret_pct']:+6.1f}%) edge{r['edge_pct']:+6.1f} tr{r['trades']:3} dd{r['max_dd_pct']}%")
w=sum(r['edge_pct']>0 for r in res);print("beat hold:",w,"/10  avg ret",round(sum(r['ret_pct'] for r in res)/10,2),"avg hold",round(sum(r['hold_pct'] for r in res)/10,2))
