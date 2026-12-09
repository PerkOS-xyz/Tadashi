import json, time, urllib.request, datetime as dt
import subprocess
def get(u):
    for i in range(4):
        r=subprocess.run(["curl","-s","-A","Mozilla/5.0","-H","accept: application/json",u],capture_output=True,text=True,timeout=40)
        try:
            d=json.loads(r.stdout)
            if isinstance(d,dict) and d.get("status",{}).get("error_code")==429: raise ValueError("429")
            return d
        except Exception:
            time.sleep(20)
    return None
pairs=[("nvidia-xstock","NVDA"),("wrapped-nvidia-xstock","NVDA"),("tesla-xstock","TSLA"),("apple-xstock","AAPL"),("sp500-xstock","SPY"),("coinbase-xstock","COIN"),("microstrategy-xstock","MSTR"),("alphabet-xstock","GOOGL"),("amazon-xstock","AMZN"),("meta-xstock","META"),("robinhood-xstock","HOOD")]
fri_close=int(dt.datetime(2026,12,4,21,0,tzinfo=dt.timezone.utc).timestamp())
wk_start=int(dt.datetime(2026,12,5,0,0,tzinfo=dt.timezone.utc).timestamp()); wk_end=int(dt.datetime(2026,12,7,14,0,tzinfo=dt.timezone.utc).timestamp())
closes={}
for tk in sorted(set(t for _,t in pairs)):
    y=get(f"https://query1.finance.yahoo.com/v8/finance/chart/{tk}?interval=1d&period1={fri_close-86400*3}&period2={fri_close+3600}")
    try:
        r=y["chart"]["result"][0]; ts=r["timestamp"]; cs=r["indicators"]["quote"][0]["close"]
        closes[tk]=[c for t,c in zip(ts,cs) if c][-1]
    except Exception: closes[tk]=None
out=[]
for cg,tk in pairs:
    m=get(f"https://api.coingecko.com/api/v3/coins/{cg}/market_chart/range?vs_currency=usd&from={wk_start}&to={wk_end}")
    pts=[p for p in (m or {}).get("prices",[]) if wk_start*1000<=p[0]<=wk_end*1000]
    c=closes.get(tk)
    if c and pts:
        prem=[(p[1]/c-1)*100 for p in pts]
        out.append((cg,tk,round(c,2),len(pts),round(min(prem),2),round(sum(prem)/len(prem),2),round(max(prem),2)))
    else: out.append((cg,tk,c,len(pts),None,None,None))
    time.sleep(15)
print("cg id | ticker | Fri close (Yahoo) | weekend points | min% | avg% | max%")
for r in out: print(" | ".join(map(str,r)))
time.sleep(30)
nv=get("https://api.coingecko.com/api/v3/rwas/nvidia")
print("RWA nvidia:", json.dumps(nv)[:1500] if nv else None)
