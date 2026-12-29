# High-frequency "pro trader" styles on the SAME 5 tests. Spot, no leverage, start all-in BTC. Rules fixed before running.
import json,datetime as D
d=json.load(open('usdt_2y.json'));T=d['t'];C=list(map(float,d['c']));H=L=C
def ema(a,n):
    k=2/(n+1);r=[a[0]]
    for x in a[1:]: r.append(x*k+r[-1]*(1-k))
    return r
def rsi(a,n=14):
    r=[50]*len(a);g=l=0
    for i in range(1,len(a)):
        ch=a[i]-a[i-1];g=(g*(n-1)+max(ch,0))/n;l=(l*(n-1)+max(-ch,0))/n;r[i]=100-100/(1+g/l) if l else 100
    return r
E20,E50,E200,DTR=ema(C,20),ema(C,50),ema(C,200),ema(C,200*24)   # DTR ~ daily MA200 proxy
R=rsi(C);R2=rsi(C,2)
SD=[0]*len(C)
for i in range(20,len(C)):
    w=C[i-19:i+1];m=sum(w)/20;SD[i]=(sum((x-m)**2 for x in w)/20)**.5
ix=lambda s:next(i for i,t in enumerate(T) if D.datetime.fromtimestamp(t).date()>=D.date.fromisoformat(s))
TESTS=[("T1","2025-08-05","2025-11-05",10e6),("T2","2025-09-01","2026-01-31",30e6),("T3","2025-10-01","2026-03-31",50e6),("T4","2026-01-01","2026-07-01",100e6),("T5","2025-08-05","2026-11-16",12e6)]
def sig(m,i,inpos,ent):
    p=C[i]
    if m=="A_scalp_meanrev":   # RSI2 dip-buying in uptrend, quick exit
        if not inpos: return p>E200[i] and R2[i]<10
        return R2[i]>70 or p<ent*0.985
    if m=="B_hourly_trend":    # EMA20/50 cross with EMA200 filter
        if not inpos: return E20[i]>E50[i] and p>E200[i]
        return E20[i]<E50[i] or p<ent*0.98
    if m=="C_bollinger_swing": # buy lower band, sell middle/upper
        mid=E20[i]
        if not inpos: return p<mid-2*SD[i] and R[i]<30
        return p>mid+SD[i] or p<ent*0.97
    if m=="D_breakout_4h":     # 48h high breakout, trail on 24h low
        if not inpos: return i>48 and p>max(H[i-48:i])
        return p<min(L[i-24:i])
def run(m,i0,i1,cap,fee):
    btc=cap/C[i0];u=0;inpos=True;ent=C[i0];n=0;hi=cap;dd=0;win=0;last=None
    for i in range(i0,i1+1):
        p=C[i]
        if inpos and sig(m,i,True,ent):
            u=btc*p*(1-fee);btc=0;inpos=False;n+=1;win+=p>ent
        elif not inpos and sig(m,i,False,ent):
            btc=u/p*(1-fee);u=0;inpos=True;ent=p;n+=1
        v=btc*p+u;hi=max(hi,v);dd=max(dd,1-v/hi)
    v=btc*C[i1]+u
    return round(v,2),round((v/cap-1)*100,1),n,round(dd*100,1)
M=["A_scalp_meanrev","B_hourly_trend","C_bollinger_swing","D_breakout_4h"]
out=[]
for fee in (0.0025,0.001,0.0):
    print(f"\n=== fee {fee*100}% per side ===")
    for m in M:
        rs=[]
        for tid,s,e,cap in TESTS:
            i0=ix(s);i1=ix(e) if e<"2026-11-16" else len(C)-1
            v,r,n,dd=run(m,i0,i1,cap,fee);hold=(C[i1]/C[i0]-1)*100
            rs.append((tid,cap,v,r,round(r-hold,1),n,dd));out.append(dict(fee=fee,method=m,test=tid,capital=cap,final=v,ret=r,edge=round(r-hold,1),trades=n,dd=dd))
        print(f"{m:18} "+" | ".join(f"{t}:{v/1e6:6.1f}M({r:+.0f}%,{n}tr)" for t,_,v,r,_,n,_ in rs)+f" || avg edge {sum(x[4] for x in rs)/5:+.1f} trades {sum(x[5] for x in rs)}")
json.dump(out,open('usdt_active_results.json','w'),indent=1)
