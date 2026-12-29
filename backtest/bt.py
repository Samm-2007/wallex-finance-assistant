import json,datetime as D
d=json.load(open('btc_1h.json'));T,O,H,L,C=d['t'],[float(x) for x in d['o']],[float(x) for x in d['h']],[float(x) for x in d['l']],[float(x) for x in d['c']]
def ema(a,n):
    k=2/(n+1);r=[a[0]]
    for x in a[1:]: r.append(x*k+r[-1]*(1-k))
    return r
def rsi(a,n=14):
    r=[50]*len(a);g=l=0
    for i in range(1,len(a)):
        ch=a[i]-a[i-1];g=(g*(n-1)+max(ch,0))/n;l=(l*(n-1)+max(-ch,0))/n;r[i]=100-100/(1+g/l) if l else 100
    return r
e9,e21,e55,R=ema(C,5),ema(C,13),ema(C,34),rsi(C)
FEE=0.001; LEV=5; MAXLOSS=13/120  # liquidation when position (120) drops to 107 → ~10.8% x? see note
eq=20.0; pos=None; trades=[]; START=55
for i in range(START,len(C)-1):
    p=C[i]
    if pos:
        side,ent,n,sl,tp,ti=pos; o=i
        lo,hi=L[i],H[i]
        adverse=(ent-lo)/ent if side=='L' else (hi-ent)/ent
        exitp=why=None
        if adverse*LEV>=13/20: exitp=ent*(1-13/20/LEV) if side=='L' else ent*(1+13/20/LEV); why='LIQ'
        elif side=='L' and lo<=sl: exitp,why=sl,'SL'
        elif side=='S' and hi>=sl: exitp,why=sl,'SL'
        elif side=='L' and hi>=tp: exitp,why=tp,'TP'
        elif side=='S' and lo<=tp: exitp,why=tp,'TP'
        elif (side=='L' and e9[i]<e21[i]) or (side=='S' and e9[i]>e21[i]): exitp,why=C[i],'X'
        if exitp:
            pnl=(exitp-ent)/ent*n*(1 if side=='L' else -1)-FEE*n*2
            eq+=pnl; trades.append((T[ti],side,ent,T[i],exitp,why,n,pnl,eq)); pos=None
            if eq<=0: break
    if not pos:
        up=e9[i]>e21[i] and e9[i-1]<=e21[i-1]; dn=e9[i]<e21[i] and e9[i-1]>=e21[i-1]
        side='L' if up and C[i]>e55[i] and R[i]<70 else 'S' if dn and C[i]<e55[i] and R[i]>30 else None
        if side:
            ent=O[i+1]; n=eq*LEV
            pos=(side,ent,n, ent*(0.988 if side=='L' else 1.012), ent*(1.02 if side=="L" else 0.98), i+1)
if pos:
    side,ent,n,_,_,ti=pos; pnl=(C[-1]-ent)/ent*n*(1 if side=='L' else -1)-FEE*n*2; eq+=pnl; trades.append((T[ti],side,ent,T[-1],C[-1],'END',n,pnl,eq))
f=lambda t:D.datetime.fromtimestamp(t).strftime('%m-%d %H:%M')
for k,t in enumerate(trades,1): print(f"{k:2} {t[1]} {f(t[0])} {t[2]:>8.0f} -> {f(t[3])} {t[4]:>8.0f} {t[5]:3} pos{t[6]:6.1f} pnl{t[7]:+6.2f} eq{t[8]:6.2f}")
w=sum(t[7]>0 for t in trades);print("trades",len(trades),"win",w,"final",round(eq,2),"BTC",C[START],"->",C[-1],f(T[START]),f(T[-1]))
