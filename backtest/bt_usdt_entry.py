# Toman holder converting to USDT: entry methods on the same 5 tests. Start all TMN. Fee 0.25%/side (Wallex taker est.).
import json,datetime as D
d=json.load(open('usdt_2y.json'));days={}
for t,c in zip(d['t'],d['c']): days[D.datetime.fromtimestamp(t).date()]=float(c)
DT=sorted(days);P=[days[x] for x in DT];FEE=0.0025
idx=lambda s:next(i for i,x in enumerate(DT) if x>=D.date.fromisoformat(s))
TESTS=[("T1","2025-08-05","2025-11-05",10e6),("T2","2025-09-01","2026-01-31",30e6),("T3","2025-10-01","2026-03-31",50e6),("T4","2026-01-01","2026-07-01",100e6),("T5","2025-08-05","2026-11-16",12e6)]
MA20=[sum(P[max(0,i-19):i+1])/len(P[max(0,i-19):i+1]) for i in range(len(P))]
def run(m,i0,i1,cap):
    t=cap;u=0;n=0
    def buy(a,p):
        nonlocal t,u,n
        a=min(a,t)
        if a>1: t-=a;u+=a/p*(1-FEE);n+=1
    for k,i in enumerate(range(i0,i1+1)):
        p=P[i]
        if m=="E1_lump_sum" and k==0: buy(t,p)
        if m=="E2_dca_4w" and k%7==0 and k<28: buy(cap/4,p)
        if m=="E3_dca_whole_period" and k%7==0: buy(cap/max(1,(i1-i0)//7+1),p)
        if m=="E4_half_now_half_dip":
            if k==0: buy(cap/2,p)
            elif p<=MA20[i]*0.98 or k==30: buy(t,p)
        if m=="E5_keep_toman" : pass
    v=t+u*P[i1]
    return round(v),round((v/cap-1)*100,1),n
out=[]
for m in ["E1_lump_sum","E2_dca_4w","E3_dca_whole_period","E4_half_now_half_dip","E5_keep_toman"]:
    rs=[]
    for tid,s,e,cap in TESTS:
        i0=idx(s);i1=idx(e) if e<str(DT[-1]) else len(P)-1
        v,r,n=run(m,i0,i1,cap);rs.append(r);out.append(dict(method=m,test=tid,start=str(DT[i0]),end=str(DT[i1]),capital=cap,final=v,ret=r,trades=n))
    print(f"{m:22}"," ".join(f"{x:+6.1f}%" for x in rs),f"avg {sum(rs)/5:+.1f}%")
json.dump(out,open('usdt_entry_results.json','w'),indent=1)
