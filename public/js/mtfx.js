// Elliott (estimate), MSNR, Supply/Demand, patterns, OI, delta
function zigzag(a){const z=[];[...a.H.map(x=>({...x,t:1})),...a.L.map(x=>({...x,t:-1}))].sort((x,y)=>x.i-y.i).forEach(p=>{const q=z.at(-1);if(!q||q.t!==p.t)z.push(p);else if((p.p-q.p)*p.t>0)z[z.length-1]=p});return z}
export function elliott(a){const z=zigzag(a),d=a.d;
 for(let k=Math.min(6,z.length);k>=3;k--){const s=z.slice(-k);if(s[0].t!==-d)continue;const v=s.map(x=>x.p*d);
  const ok=v[2]>v[0]&&(k<4||v[3]>v[1])&&(k<5||v[4]>v[1])&&(k<6||(v[5]>v[3]&&!(v[3]-v[2]<v[1]-v[0]&&v[3]-v[2]<v[5]-v[4])));
  if(ok){const w=k===6?0:k;return{good:w===3||w===5&&false,text:w===0?'wave 5 ඉවරයි, correction එකක් එන්න පුළුවන් (පරෙස්සම්)':w===5?'wave 5 හැදෙනවා (පරෙස්සම්)':w===3?'wave 3 හැදෙනවා (trend එක්ක යන්න හොඳයි)':'wave 4 correction එක'}}}
 return{good:false,text:'පැහැදිලි impulse count එකක් නැහැ (correction වෙන්න පුළුවන්)'}}
export function extras(a){const c=a.c,n=c.length,d=a.d,lv=[];
 const add=(i,p,t)=>{if(!c.slice(i+2).some(y=>y.low<=p&&y.high>=p))lv.push({p,t})};
 for(let i=Math.max(3,n-150);i<n-3;i++){const x=c[i].close,w=c.slice(i-3,i+4).map(y=>y.close);if(x===Math.max(...w))add(i,x,'A');if(x===Math.min(...w))add(i,x,'V');
  if((c[i].close-c[i].open)*(c[i+1].close-c[i+1].open)>0&&Math.abs(c[i+1].close-c[i+1].open)>a.atr)add(i,x,'Gap')}
 lv.sort((x,y)=>Math.abs(x.p-a.last)-Math.abs(y.p-a.last));
 let sd=null;for(let i=n-3;i>n-150&&i>0;i--){const b=c[i],m=c[i+1];if(Math.abs(b.close-b.open)>a.atr*.5||(m.close-m.open)*d<a.atr*1.2)continue;
  if(c.slice(i+2).some(y=>d>0?y.close<b.low:y.close>b.high))continue;const hit=c.slice(i+3).filter(y=>y.low<=b.high&&y.high>=b.low).length;sd={i,lo:b.low,hi:b.high,fresh:hit<=3};break}
 const pats=[],P=d>0?a.L:a.H,[p1,p2,p3]=P.slice(-3);const near=(x,y)=>Math.abs(x.p-y.p)<a.atr*.6;
 const deep=(x,y)=>y.i-x.i>=5&&Math.max(...c.slice(x.i,y.i+1).map(v=>d>0?v.high-x.p:x.p-v.low))>=a.atr*1.5;   // a real swing between the two
 if(p3&&near(p2,p3)&&deep(p2,p3))pats.push(d>0?'Double bottom':'Double top');
 if(p3&&near(p1,p3)&&(p1.p-p2.p)*d>a.atr*.6&&(p3.p-p2.p)*d>a.atr*.6)pats.push(d>0?'Inverse H&S':'H&S');
 const pole=(c[n-13].close-c[n-25].close)*d,r=c.slice(-12),h=Math.max(...r.map(x=>x.high))-Math.min(...r.map(x=>x.low)),drift=(a.last-c[n-13].close)*d;
 if(pole>a.atr*4&&h<pole*.5&&drift<=0)pats.push(d>0?'Bull flag':'Bear flag');
 return{levels:lv.slice(0,4),sd,pats,ew:elliott(a)}}
export async function flow(sym,tf){const j=async u=>{try{const r=await fetch(u,{signal:AbortSignal.timeout(6000)});return r.ok?await r.json():null}catch{return null}};
 const p={'1W':'1d','1D':'1d','4H':'4h','1H':'1h','30m':'30m','15m':'15m','5m':'5m'}[tf];
 const [oi,k]=await Promise.all([j(`https://fapi.binance.com/futures/data/openInterestHist?symbol=${sym}&period=${p}&limit=12`),j(`https://data-api.binance.vision/api/v3/klines?symbol=${sym}&interval=${p}&limit=21`)]);
 const out={oi:null,delta:null};
 if(oi?.length>1)out.oi=(oi.at(-1).sumOpenInterest/oi[0].sumOpenInterest-1)*100;
 if(k?.length>6){const s=k.slice(-6,-1),v=s.reduce((t,x)=>t+ +x[5],0);if(v)out.delta=(2*s.reduce((t,x)=>t+ +x[9],0)-v)/v*100}
 return out}

// Forward-only levels: every entry is still ahead of the live price.
export function ahead(a,h,px){
 const mk=(d,e,sl,type)=>{const r=Math.abs(e-sl),next=(d>0?h.H:h.L).map(x=>x.p).filter(p=>(p-e)*d>0).sort((x,y)=>(x-y)*d)[0];return{d,type,e,sl,tp1:e+d*2*r,tp2:e+d*3*r,rr:next?Math.abs(next-e)/r:null}};
 const brk=d=>{const lv=(d>0?a.H:a.L).map(x=>x.p).filter(p=>(p-px)*d>0).sort((x,y)=>(x-y)*d)[0]??(d>0?Math.max(px,...a.c.slice(-50).map(x=>x.high)):Math.min(px,...a.c.slice(-50).map(x=>x.low))),e=lv+d*a.atr*.1,
  back=(d>0?a.L:a.H).map(x=>x.p).filter(p=>(e-p)*d>0).sort((x,y)=>(y-x)*d)[0],far=e-d*a.atr*2.5,sl=back==null?far:d>0?Math.max(back-a.atr*.2,far):Math.min(back+a.atr*.2,far);
  return mk(d,e,sl,'level එක කැඩුවොත් (breakout)')};
 const z=h.zone,edge=z&&(h.d>0?z.hi:z.lo);
 return{up:brk(1),down:brk(-1),pull:z&&(px-edge)*h.d>0&&Math.abs(px-edge)<h.atr*5?mk(h.d,edge,(h.d>0?z.lo:z.hi)-h.d*h.atr*.2,'zone එකට ආවොත් (pullback)'):null}}
export function channel(a,len=50){const y=a.c.slice(-len).map(x=>x.close),n=y.length,mx=(n-1)/2,my=y.reduce((s,v)=>s+v,0)/n;
 let t=0,b=0;y.forEach((v,i)=>{t+=(i-mx)*(v-my);b+=(i-mx)**2});const m=t/b,res=y.map((v,i)=>v-my-m*(i-mx));
 return{start:a.c.length-n,n,at:i=>my+m*(i-mx),hi:Math.max(...res),lo:Math.min(...res),slope:m}}
