# Spot BTC<->USDT, no leverage. Start: 120 USDT worth of BTC.
# Lessons from 1-month test: no leverage, trade only with the main trend, avoid choppy markets, fewer trades.
import json,datetime as D
d=json.load(open('btc_4m.json'));T=d['t'];O,H,L,C=[list(map(float,d[k])) for k in 'ohlc']
def ema(a,n):
    k=2/(n+1);r=[a[0]]
    for x in a[1:]: r.append(x*k+r[-1]*(1-k))
    return r
def rsi(a,n=14):
    r=[50]*len(a);g=l=0
    for i in range(1,len(a)):
        ch=a[i]-a[i-1];g=(g*(n-1)+max(ch,0))/n;l=(l*(n-1)+max(-ch,0))/n;r[i]=100-100/(1+g/l) if l else 100
    return r
def atr(n=14):
    r=[H[0]-L[0]]
    for i in range(1,len(C)): tr=max(H[i]-L[i],abs(H[i]-C[i-1]),abs(L[i]-C[i-1])); r.append((r[-1]*(n-1)+tr)/n)
    return r
F,S,TR,R,A=ema(C,24),ema(C,72),ema(C,200),rsi(C),atr()   # ~1d / 3d / 8d trend
FEE=0.001
btc=120/C[0]; usdt=0.0; trades=[]; peak_px=C[0]; inpos=True; stop=None
f=lambda t:D.datetime.fromtimestamp(t).strftime('%Y-%m-%d %H:%M')
def trade(i,side,why):
    global btc,usdt,inpos,stop,peak_px
    p=C[i]
    if side=='SELL': usdt=btc*p*(1-FEE); btc=0; inpos=False
    else: btc=usdt/p*(1-FEE); usdt=0; inpos=True; peak_px=p; stop=p-3*A[i]
    trades.append((T[i],side,p,why,btc*p+usdt))
for i in range(200,len(C)):
    p=C[i]; slope=(TR[i]-TR[i-24])/TR[i-24]*100
    chop=abs(F[i]-S[i])/p*100<0.4        # trend too weak → do nothing
    if inpos:
        peak_px=max(peak_px,p); stop=max(stop or 0,peak_px-3*A[i])
        if p<stop: trade(i,'SELL','trailing stop 3×ATR')
        elif F[i]<S[i] and p<TR[i] and slope<0 and not chop: trade(i,'SELL','downtrend (EMA24<EMA72, price<EMA200)')
    else:
        if F[i]>S[i] and p>TR[i] and slope>0 and not chop and R[i]<70: trade(i,'BUY','uptrend confirmed')
        elif R[i]<22 and p<TR[i]*0.93 and (not trades or T[i]-trades[-1][0]>3*86400): trade(i,'BUY','deep oversold bounce')
end=btc*C[-1]+usdt
print(f"start {f(T[0])} BTC={C[0]:.0f}  end {f(T[-1])} BTC={C[-1]:.0f}")
for k,t in enumerate(trades,1): print(f"{k:2} {f(t[0])} {t[1]:4} {t[2]:>9.0f}  value={t[4]:7.2f}  {t[3]}")
eq=[];b=120/C[0];u=0;j=0
print(f"final {end:.2f} USDT ({(end/120-1)*100:+.1f}%) | buy&hold {120/C[0]*C[-1]:.2f} ({(C[-1]/C[0]-1)*100:+.1f}%) | trades {len(trades)}")
