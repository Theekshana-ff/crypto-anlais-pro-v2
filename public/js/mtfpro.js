import { formatPct, formatPrice, getCoinByPair, getTopCoins } from './coins.js';
import { coinBarHtml, pageHeaderHtml } from './ui.js';
import { COST } from './verdict.js';
import { killZoneList } from './datetime.js';
import { drawLook, endsFor, ideaFor, pricesFor, roomFor } from './ideaview.js';
import { fetchCandles, connectLiveKlineStream, loadAllTickers, within } from './api.js';
import { extras, flow, ahead, channel } from './mtfx.js';
import { buildMTFForecast } from './forecast.js';
import { smcTopDown, MIN_RR } from './smctd.js';
import { msnrTD, MSNR_RR } from './msnrtd.js';
import { verdict } from './verdict.js';
import { fibTD, FIB_RR, FIB_RET, FIB_EXT } from './fibtd.js';
const TFS=['5m','15m','30m','1H','4H','1D','1W'];
const PRESETS={'Scalp':['1H','15m','5m'],'Day (නිර්දේශිත)':['4H','1H','15m'],'Swing':['1D','4H','1H']};
const load=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))||d}catch{return d}};
const save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
const DEF={ob:1,fvg:1,lq:1,bos:1,msnr:1,sd:1,ma:1,ch:1},ALLK=Object.keys(DEF);
const GROUPS=[['smc','SMC',['ob','fvg','lq','bos']],['msnr','MSNR',['msnr']],['sd','S/D',['sd']],['ma','EMA',['ma']],['ch','Channel',['ch']]];
const SUB=[['ob','OB'],['fvg','FVG'],['lq','LQ'],['bos','BOS/CHoCH']];
const okTfs=a=>Array.isArray(a)&&a.length>=2&&a.length<=4&&a.every(t=>TFS.includes(t));
const obj=(k,d)=>{const v=load(k,d);return v&&typeof v==='object'&&!Array.isArray(v)?v:d};
const savedTfs=load('mp_tfs',null);
// One timeframe: the preset that contains it. A list (shared link): that list, highest first.
export const wantedTfs=(w,cur)=>{const a=(w||[]).filter(t=>TFS.includes(t));if(okTfs(a))return TFS.filter(t=>a.includes(t)).reverse();if(a.length!==1||cur.includes(a[0]))return cur;return[PRESETS['Day (නිර්දේශිත)'],PRESETS.Scalp,PRESETS.Swing].find(p=>p.includes(a[0]))||cur};
const S={live:{},expect:{},wsMap:{},lay:obj('mp_lay',{}),sym:'',tfs:okTfs(savedTfs)?savedTfs:['4H','1H','15m'],custom:Object.fromEntries(Object.entries(obj('mp_custom',{})).filter(([,t])=>okTfs(t))),tickers:[],picks:null,ew:false,run:0,views:{},app:'',plan:obj('mp_plan',{m:'all'}),td:obj('mp_td',{on:false}),mn:obj('mp_mn',{on:false}),fb:obj('mp_fb',{on:false}),clean:true}
const keysOf=k=>k==='all'?ALLK:(GROUPS.find(g=>g[0]===k)?.[2]||[k]);
const lay=tf=>({...DEF,...(S.lay[tf]||{})});
const lyState=(L,ks)=>{const n=ks.filter(k=>L[k]).length;return n===ks.length?'on':n?'part':''};
const layerRows=(tf,i)=>{const L=lay(tf),b=(k,t)=>`<button data-a="ly" data-c="${i}" data-k="${k}" class="${lyState(L,keysOf(k))}">${t}</button>`;
 return`<div class="mp-row mp-lay">${b('all','All')}${GROUPS.map(g=>b(g[0],g[1])).join('')}</div><div class="mp-row mp-lay">${SUB.map(x=>b(x[0],x[1])).join('')}</div>`};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const pm=()=>S.plan.m||(S.plan.on===false?'off':'all');
const planFor=sc=>{const m=pm();return m==='off'?null:{up:m==='short'?null:sc.up,down:m==='long'?null:sc.down,pull:sc.pull,m}};;
const f=n=>n==null?'-':formatPrice(n);
const ema=(a,n)=>{const k=2/(n+1);let e=a[0];return a.map(v=>e=v*k+e*(1-k))};
function rsi(c,n=14){let g=0,l=0;for(let i=1;i<c.length;i++){const d=c[i]-c[i-1],m=Math.min(i,n);g+=(Math.max(d,0)-g)/m;l+=(Math.max(-d,0)-l)/m}return 100-100/(1+g/(l||1e-9))}
async function candles(sym,tf,fresh){let r,c;
 for(let k=0;k<4;k++){r=await fetchCandles(sym,tf,600,fresh||k?{fresh:true}:undefined);c=(r.candles||[]).filter(x=>!x.closeTime||x.closeTime<Date.now());
  if(!S.expect[sym+tf]||(c.length&&c.at(-1).time>=S.expect[sym+tf]))break;await sleep(2500)}
 delete S.expect[sym+tf];
 if(c.length<60||r.isStale||r.isLive===false||r.dataSource==='simulated'||r.dataSource==='simulated-fallback'||r.dataQuality?.valid===false)throw Error(tf+' data නැහැ');
 const early=c.slice(0,-300).map(x=>x.close);c=c.slice(-300);c.early=early;   // run-up for EMA200 only, everything else reads the last 300
 c.live=r.livePrice||c.at(-1).close;c.forming=r.liveCandle&&r.liveCandle.time>c.at(-1).time?r.liveCandle:null;return c}
function fvgOf(c,atr){const n=c.length,out=[];for(let i=Math.max(1,n-80);i<n-1;i++){const a=c[i-1],b=c[i+1];
 let z=null;if(b.low>a.high&&b.low-a.high>atr*.3)z={d:1,lo:a.high,hi:b.low,i:i-1};else if(b.high<a.low&&a.low-b.high>atr*.3)z={d:-1,lo:b.high,hi:a.low,i:i-1};
 if(z&&z.hi-z.lo<atr*6&&!c.slice(i+2).some(y=>z.d>0?y.low<=z.lo:y.high>=z.hi))out.push(z)}return out.slice(-4)}
function analyze(c,dir){
 const n=c.length,cl=c.map(x=>x.close),e20=ema(cl,20),e50=ema(cl,50),e200=ema([...(c.early||[]),...cl],200).slice(-n),last=c[n-1];
 const atr=c.slice(-14).reduce((s,x)=>s+x.high-x.low,0)/14;
 const H=[],L=[];for(let i=3;i<n-3;i++){const w=c.slice(i-3,i+4);if(c[i].high===Math.max(...w.map(x=>x.high)))H.push({i,p:c[i].high});if(c[i].low===Math.min(...w.map(x=>x.low)))L.push({i,p:c[i].low})}
 const [h1,h2]=H.slice(-2),[l1,l2]=L.slice(-2);
 const st=h2&&l2?(h2.p>h1.p&&l2.p>l1.p?1:h2.p<h1.p&&l2.p<l1.p?-1:0):0;
 const side=last.close>e200[n-1]?1:-1,bias=st===side?st:0;
 const d=dir||bias||side;
 let zone=null;for(let i=n-5;i>n-150&&i>0;i--){const x=c[i];if((x.close-x.open)*d>=0||(c[i+3].close-x.high*(d>0)-x.low*(d<0))*d<atr)continue;if(c.slice(i+1).some(y=>d>0?y.close<x.low:y.close>x.high))continue;zone={i,lo:x.low,hi:x.high};break}
 let fvg=false,touch=false,fresh=false;
 if(zone){fvg=[1,2,3].some(k=>{const a=c[zone.i+k-1],b=c[zone.i+k+1];return b&&(d>0?b.low>a.high:b.high<a.low)});
  const inz=y=>y.low<=zone.hi&&y.high>=zone.lo;touch=c.slice(-10).some(inz);
  let visits=0,was=true;for(const y of c.slice(zone.i+4)){const z=inz(y);if(z&&!was)visits++;was=z}fresh=visits<=1}
 const piv=d>0?L:H;let sweep=null;for(let i=n-30;i<n;i++){const p=piv.filter(q=>q.i<i-3).pop();if(p&&!c.slice(p.i+1,i).some(y=>(y.close-p.p)*d<0)&&(d>0?c[i].low<p.p&&c[i].close>p.p:c[i].high>p.p&&c[i].close<p.p))sweep={i,p:d>0?c[i].low:c[i].high}}
 const opp=d>0?H:L;let bos=null;const q=opp[opp.length-1];if(q){const j=c.findIndex((y,i)=>i>q.i&&(y.close-q.p)*d>0);if(j>=n-10)bos={i:j,p:q.p,type:st===d?'BOS':'CHoCH'}}
 const a=c[n-2],body=Math.abs(last.close-last.open),wick=d>0?Math.min(last.open,last.close)-last.low:last.high-Math.max(last.open,last.close);
 const engulf=(last.close-last.open)*d>0&&(a.close-a.open)*d<0&&body>Math.abs(a.close-a.open),pin=wick>body*2;
 const vol=last.volume/(c.slice(-21,-1).reduce((s,x)=>s+x.volume,0)/20||1);
 return{c,e20,e50,e200,H,L,atr,st,side,bias,d,zone,fvg,fvgs:fvgOf(c,atr),touch,fresh,sweep,bos,engulf,pin,vol,rsi:rsi(cl),last:last.close}
}

const RK=()=>S.risk||(S.risk=obj('mp_risk',{bal:100,pct:1}));
const m2=n=>n>=100?n.toFixed(0):n.toFixed(2);
function riskCalc(x,bal,pct){const rk=bal*pct/100,dist=Math.abs(x.e-x.sl)||1e-12,qty=rk/(dist+x.e*COST),not=qty*x.e,slp=dist/x.e*100,lev=Math.max(1,Math.ceil(not/bal)),max=Math.max(1,Math.min(125,Math.floor(50/slp)));
 return{rk,qty,not,slp,lev,max,fee:not*COST,margin:not/lev,p1:qty*(Math.abs(x.tp1-x.e)-x.e*COST),p2:qty*(Math.abs(x.tp2-x.e)-x.e*COST)}}
function riskHTML(sc,main){const k=RK(),bal=+k.bal,pct=+k.pct;if(!(bal>0&&pct>0&&pct<=100))return'<p>Balance සහ risk % (0–100) හරියට දාන්න.</p>';
 return (pct>2?'<p class="mp-warn">⚠ Trade එකකට 2% ට වඩා risk කිරීම භයානකයි. 0.5–1% නිර්දේශිතයි.</p>':'')+[['Long',sc.up],['Short',sc.down]].map(([n,x])=>{const r=riskCalc(x,bal,pct),bad=r.lev>r.max;
  return`<p><b>${n}${main&&main.d===x.d?' (ප්‍රධාන plan)':''}</b><br>Leverage (auto): <b>${r.lev}x</b> · max safe ${r.max}x${bad?' ⚠ risk % අඩු කරන්න':''}<br>Position: ${Number(r.qty).toPrecision(4)} coins · ${m2(r.not)} USDT · margin ${m2(r.margin)}<br>SL distance ${r.slp.toFixed(2)}% · SL වැදුනොත් -${m2(r.rk)} (fee/slippage ~${m2(r.fee)} ඇතුළුව) · TP1 +${m2(r.p1)} · TP2 +${m2(r.p2)}${r.slp<.15?'<br>⚠ SL ගොඩක් ළඟයි, fee/slippage නිසා loss වැඩි වෙන්න පුළුවන්':''}</p>`}).join('')}
const HELP=`<details class="mp-card"><summary>📘 පාවිච්චි කරන විදිය (මුලින්ම කියවන්න)</summary><ol><li>Coin එක තෝරා Analyze ඔබන්න.</li><li>උඩම card එක <b>WAIT</b> නම් trade ගන්න එපා.</li><li>LONG/SHORT නම් Entry, SL, TP බලන්න. SL නැතුව trade කරන්න එපා.</li><li>Risk calculator එකේ balance දාලා position size එක ගන්න.</li><li>මුලින් paper trade කරලා Journal එකේ result බලන්න.</li></ol><p>⚠ මේක අධ්‍යාපනික විශ්ලේෂණයක්. ලාභ සහතිකයක් හෝ financial advice නෙවෙයි.</p></details>`;
const riskCard=(sc,main)=>`<div class="mp-card" id="mp-risk"><h3>Risk calculator</h3><div class="mp-row"><label>Balance (USDT) <input id="rk-bal" type="number" inputmode="decimal" value="${RK().bal}"></label><label>Risk % <input id="rk-pct" type="number" inputmode="decimal" step="0.1" value="${RK().pct}"></label></div><div id="rk-out">${riskHTML(sc,main)}</div><p class="mp-dim">Leverage auto: balance එකෙන් margin දාලා position එක අරින්න ඕන අවම leverage එක. Max safe = liquidation (~100/lev %) SL distance එකේ 2 ගුණයට වඩා ඈතින් තියෙන්න. Isolated margin ඇස්තමේන්තුවක් විතරයි, financial advice නෙවෙයි.</p></div>`;

function plan(h,l){const d=h.d,z=l.zone,edge=z&&(d>0?z.hi:z.lo),limit=!!z&&(l.last-edge)*d>0,e=limit?edge:l.last,base=[l.sweep?.p,l.zone&&(d>0?l.zone.lo:l.zone.hi)].filter(v=>v!=null&&(e-v)*d>0);
 if(!base.length)return null;const sl=(d>0?Math.min(...base):Math.max(...base))-d*l.atr*.2,r=Math.abs(e-sl);
 const lv=(d>0?h.H:h.L).map(x=>x.p).filter(p=>(p-e)*d>0).sort((a,b)=>(a-b)*d);
 return{limit,e,sl,tp1:e+d*2*r,tp2:lv.find(p=>(p-e)*d>=2*r),rr:lv.length?Math.abs(lv[0]-e)/r:null}}

export function draw(cv,a,v,p,px,L,fm,td,mn,fb,look){const idea=!v.off?look:look?.lv?{...look,idea:null}:null;const W=cv.width=cv.clientWidth*2,H=cv.height=cv.clientHeight*2||520,g=cv.getContext('2d'),n=a.c.length;L=L||DEF;
 const live=fm&&fm.time>a.c[n-1].time?fm:null,all=live?a.c.concat([live]):a.c,N=all.length;
 const end=N-v.off,s=Math.max(0,end-v.n),w=all.slice(s,end),pw=W-(p||fb||mn||td?270:200),ia=idea?all.findLastIndex(x=>x.time===idea.t):-1,slots=v.n+(v.off?0:ia>=0&&roomFor(idea)?roomFor(idea)+1:8);
 let lo=Math.min(...w.map(x=>x.low)),hi=Math.max(...w.map(x=>x.high));
 const rw=w.slice(-Math.max(20,Math.ceil(w.length/2))),rlo=Math.min(...rw.map(x=>x.low)),rhi=Math.max(...rw.map(x=>x.high));
 if(w.length>=30&&hi-lo>4*(rhi-rlo)){lo=rlo;hi=rhi}
 if(p){const sp=hi-lo||1,top=hi+sp*.5,bot=lo-sp*.5;[p.up,p.down].filter(Boolean).forEach(x=>[x.e,x.sl,x.tp1,x.tp2,x.tp3].filter(Number.isFinite).forEach(q=>{if(q<=top&&q>=bot){lo=Math.min(lo,q);hi=Math.max(hi,q)}}))}
const FB=fb&&fb.F,fr=fb&&fb.role,fh=FB&&FB.htf;
 if(fh&&fr==='htf'){[fh.leg.lo,fh.leg.hi].forEach(q=>{lo=Math.min(lo,q);hi=Math.max(hi,q)})}
 if(ia>=0){lo=Math.min(lo,...endsFor(idea));hi=Math.max(hi,...endsFor(idea))}
 const pad=(hi-lo)*.06||1;lo-=pad;hi+=pad;const Y=q=>H-(q-lo)/(hi-lo)*H;const X=i=>(i-s+.5)*pw/slots;const LB=[];g.font='20px sans-serif';g.textAlign='left';
 const hl=(q,col,t,dash=[8,6],lw=2,x0=0,off)=>{if(q==null||!isFinite(q))return;if(q<lo||q>hi){const ref=px??a.last;if(off&&t)LB.push({y:q>hi?8:H-8,col,t:(q>hi?'▲ ':'▼ ')+t+' ('+(q>ref?'+':'')+((q-ref)/ref*100).toFixed(1)+'%)'});return}g.strokeStyle=col;g.lineWidth=lw;g.setLineDash(dash);g.beginPath();g.moveTo(x0,Y(q));g.lineTo(pw,Y(q));g.stroke();g.setLineDash([]);if(t)LB.push({y:Y(q),col,t})};
 const box=(x0,q1,q2,col)=>{const x=Math.max(0,x0),y=Math.min(Y(q1),Y(q2));g.fillStyle=col;g.fillRect(x,y,pw-x,Math.abs(Y(q1)-Y(q2)))};
 g.save();g.beginPath();g.rect(0,0,pw,H);g.clip();
 const T=td&&td.T,tr=td&&td.role,tl=T&&T.ltf,tpoi=T&&T.mtf&&T.mtf.poi,rg=T&&T.htf&&T.htf.range;
 if(rg&&tr==='htf'){box(0,rg.hi,rg.eq,'rgba(239,83,80,.08)');box(0,rg.eq,rg.lo,'rgba(38,166,154,.08)')}
 if(tpoi&&(tr==='mtf'||tr==='htf'&&td.two)&&Number.isFinite(tpoi.i)){box(X(tpoi.i),tpoi.hi,tpoi.lo,'rgba(171,71,188,.22)');g.fillStyle='#ab47bc';g.fillText('POI '+tpoi.kind,Math.max(0,X(tpoi.i))+4,Y(tpoi.hi)-4)}
 if(tpoi&&tr==='ltf'&&tl&&Number.isFinite(tl.enter)){box(X(tl.enter),tpoi.hi,tpoi.lo,'rgba(171,71,188,.18)');g.fillStyle='#ab47bc';g.fillText('POI',Math.max(0,X(tl.enter))+4,Y(tpoi.hi)-4)}
 if(tr==='ltf'&&tl&&tl.zone&&Number.isFinite(tl.zone.i)){box(X(tl.zone.i),tl.zone.hi,tl.zone.lo,'rgba(33,150,243,.28)');g.fillStyle='#1e88e5';g.fillText('SMC '+tl.zone.kind,Math.max(0,X(tl.zone.i))+4,Y(tl.zone.hi)-4)}
 if(L.ob&&a.zone){const up=a.d>0;box(X(a.zone.i),a.zone.hi,a.zone.lo,up?'rgba(38,166,154,.18)':'rgba(239,83,80,.18)');g.fillStyle=up?'#26a69a':'#ef5350';g.fillText(a.fvg?'OB+FVG':'OB',Math.max(0,X(a.zone.i))+4,Y(a.zone.hi)-4)}
 if(L.fvg)a.fvgs.forEach(z=>{box(X(z.i),z.hi,z.lo,z.d>0?'rgba(66,165,245,.18)':'rgba(236,64,122,.18)');g.fillStyle=z.d>0?'#42a5f5':'#ec407a';g.fillText('FVG',Math.max(0,X(z.i))+4,Y(z.hi)-4)});
 if(L.sd&&a.x.sd){box(X(a.x.sd.i),a.x.sd.hi,a.x.sd.lo,'rgba(255,167,38,.15)');g.fillStyle='#ffa726';g.fillText(a.d>0?'Demand':'Supply',Math.max(0,X(a.x.sd.i))+4,Y(a.x.sd.hi)-4)}
 if(fh){box(0,fh.golden.hi,fh.golden.lo,'rgba(255,193,7,.17)');if(fr==='ltf'&&FB.conf){const ct=(hi-lo)*.004;box(0,FB.conf.hi+ct,FB.conf.lo-ct,'rgba(0,200,83,.25)')}}
 w.forEach((k,j)=>{const i=s+j,x=X(i),col=k.close>=k.open?'#26a69a':'#ef5350',lv=i>=n,bw=pw/v.n*.65,yt=Y(Math.max(k.open,k.close)),bh=Math.max(2,Math.abs(Y(k.open)-Y(k.close)));
  g.fillStyle=g.strokeStyle=col;g.lineWidth=2;g.globalAlpha=lv?.55:1;g.fillRect(x-1,Y(k.high),2,Y(k.low)-Y(k.high));g.fillRect(x-bw/2,yt,bw,bh);g.globalAlpha=1;
  if(lv){g.setLineDash([4,3]);g.strokeRect(x-bw/2,yt,bw,bh);g.setLineDash([])}});
 if(L.ma)[[a.e20,'#42a5f5'],[a.e50,'#ffa726'],[a.e200,'#ab47bc']].forEach(([m,col])=>{g.strokeStyle=col;g.lineWidth=2;g.beginPath();let st=0;w.forEach((_,j)=>{const i=s+j;if(i>=n)return;g[st++?'lineTo':'moveTo'](X(i),Y(m[i]))});g.stroke()});
 if(L.ch&&!v.off){const ch=channel(a);g.strokeStyle='#29b6f6';g.lineWidth=2;[ch.hi,0,ch.lo].forEach(o=>{g.setLineDash(o?[]:[4,6]);g.beginPath();g.moveTo(X(ch.start),Y(ch.at(0)+o));g.lineTo(X(n+5),Y(ch.at(ch.n+5)+o));g.stroke()});g.setLineDash([])}
 g.restore();
 if(L.lq){hl(a.H.at(-1)?.p,'#888','High');hl(a.L.at(-1)?.p,'#888','Low');if(a.sweep)hl(a.sweep.p,'#ff7043','Sweep')}
 if(L.msnr)a.x.levels.forEach(l=>hl(l.p,'#8d99ae',l.t));
 if(L.bos&&a.bos)hl(a.bos.p,'#fdd835',a.bos.type);
 if(T&&tr==='htf'){if(rg){hl(rg.hi,'#ef5350','Range High',[4,6]);hl(rg.eq,'#ffa726','EQ 50%',[10,6]);hl(rg.lo,'#26a69a','Range Low',[4,6])}if(T.htf.last)hl(T.htf.last.p,'#fdd835','HTF '+T.htf.last.type)}
 if(T&&tr==='mtf'&&T.mtf)(T.mtf.liq||[]).filter(q=>q.t!=='SwH'&&q.t!=='SwL').slice(0,5).forEach(q=>hl(q.p,'#9e9e9e',q.t,[3,5],1.5));
 if(tl&&tr==='ltf'){const mk=(i,q,col)=>{if(!Number.isFinite(i)||!Number.isFinite(q)||q<lo||q>hi||i<s||i>=end)return;g.fillStyle=col;g.beginPath();g.arc(X(i),Y(q),7,0,6.2832);g.fill()};
  if(tl.sweep){hl(tl.sweep.level,'#ff7043','Sweep '+f(tl.sweep.level),[3,5],1.5);mk(tl.sweep.i,tl.sweep.p,'#ff7043')}
  if(tl.choch){hl(tl.choch.p,'#fdd835','CHoCH '+f(tl.choch.p),[6,4],2,Math.max(0,X(tl.choch.from)));mk(tl.choch.i,tl.choch.p,'#fdd835')}}
 const MN=mn&&mn.M,mr=mn&&mn.role,ml=MN&&MN.ltf;
 if(MN&&mr!=='ltf'){const sel=MN.sel,col=l=>l.t==='Gap'?'#9e9e9e':l.side==='A'?'#ef5350':'#26a69a',list=mr==='htf'?(MN.levels||[]).slice().sort((x,y)=>Math.abs(x.p-MN.price)-Math.abs(y.p-MN.price)).slice(0,8):[MN.near&&MN.near.A,MN.near&&MN.near.V].filter(Boolean);
  list.forEach(l=>{const me=sel&&sel.p===l.p;hl(l.p,col(l),(me?'★ ':'')+l.t+' '+f(l.p),me?[]:[6,5],me?3:1.5)})}
 if(MN&&mr==='ltf'&&MN.sel){const sel=MN.sel;if(ml){box(0,ml.hi,ml.lo,'rgba(255,167,38,.16)')}hl(sel.p,sel.side==='A'?'#ef5350':'#26a69a','★ '+sel.t+' '+f(sel.p),[],2.5);
  if(ml)(ml.triggers||[]).forEach(t=>{if(Number.isFinite(t.i)&&t.i>=s&&t.i<end&&Number.isFinite(t.p)&&t.p>=lo&&t.p<=hi){g.fillStyle='#ffa726';g.beginPath();g.arc(X(t.i),Y(t.p),7,0,6.2832);g.fill();g.fillText(t.t==='Rejection wick'?'Rej':t.t==='Engulfing'?'Eng':'BOS',Math.min(pw-60,X(t.i)+10),Y(t.p)+(MN.d>0?22:-10))}if(t.t==='CHoCH/BOS')hl(t.p,'#fdd835','CHoCH/BOS '+f(t.p),[6,4],2,Math.max(0,X(t.from)))})}
 if(FB&&fh){const fp=(r,q)=>(r*100).toFixed(1)+'% '+f(q);const dg=(i,q,col)=>{if(!Number.isFinite(i)||q<lo||q>hi)return;g.fillStyle=col;g.beginPath();g.arc(X(i),Y(q),6,0,6.2832);g.fill()};
  if(fr==='htf'){const gl=fh.leg;[0,...FIB_RET,1].forEach(r=>{const q=r===0?gl.b.p:r===1?gl.a.p:fh.levels[r],gold=r===.5||r===.618;hl(q,gold?'#ffc107':r===0||r===1?'#9e9e9e':'#ffb74d','Fib '+fp(r,q),gold?[]:[6,5],gold?2.5:1.5)});
   FIB_EXT.forEach(e=>hl(fh.ext[e],'#00bfa5','Ext '+fp(e,fh.ext[e]),[3,5],1.5));dg(gl.a.i,gl.a.p,'#ffc107');dg(gl.b.i,gl.b.p,'#ffc107')}
  if(fr==='mtf'&&FB.mtf){const ml=FB.mtf;[.5,.618,.786].forEach(r=>hl(ml.levels[r],r===.786?'#bdbdbd':'#26c6da','MTF Fib '+fp(r,ml.levels[r]),[6,5],1.5));dg(ml.leg.a.i,ml.leg.a.p,'#26c6da');dg(ml.leg.b.i,ml.leg.b.p,'#26c6da');
   [.5,.618].forEach(r=>hl(fh.levels[r],'#ffc107','HTF '+fp(r,fh.levels[r]),[2,6],1.2))}
  if(fr==='ltf'){[.382,.5,.618,.786].forEach(r=>p&&Math.abs(fh.levels[r]/FB.entryLevel-1)<5e-4||hl(fh.levels[r],r===.5||r===.618?'#ffc107':'#ffb74d','HTF '+fp(r,fh.levels[r]),[2,6],r===.5||r===.618?1.8:1.2));
   if(FB.mtf)[.5,.618,.786].forEach(r=>hl(FB.mtf.levels[r],'#26c6da','MTF '+fp(r,FB.mtf.levels[r]),[2,6],1.2));
   if(!p)hl(FB.entryLevel,'#00c853','★ Fib entry '+f(FB.entryLevel),[],2.5);
   (FB.ltf&&FB.ltf.triggers||[]).forEach(t=>{if(Number.isFinite(t.i)&&t.i>=s&&t.i<end&&Number.isFinite(t.p)&&t.p>=lo&&t.p<=hi){g.fillStyle='#00c853';g.beginPath();g.arc(X(t.i),Y(t.p),7,0,6.2832);g.fill();g.fillText(t.t==='Engulfing'?'Eng':t.t==='Pin bar'?'Pin':'BOS',Math.min(pw-60,X(t.i)+10),Y(t.p)+(FB.d>0?22:-10))}})}}
 if(ia>=0){drawLook(g,idea,{X:i=>X(ia+i),Y,right:pw,bottom:H,u:2,dark:document.body.classList.contains('dark'),tags:false});g.font='20px sans-serif';g.textAlign='left';pricesFor(idea).forEach(q=>LB.push({y:Y(q.p),col:{up:'#26a69a',dn:'#ef5350',am:'#d99a00'}[q.c],t:'💡 '+f(q.p)}))}
 if(p)drawPlan(g,p,Y,lo,hi,pw,hl,box);
 const lp=live?live.close:px;if(lp!=null)hl(lp,live&&live.close<live.open?'#ef5350':'#26a69a','Live '+f(lp),[2,4],1.5);
 LB.sort((x,y)=>x.y-y.y);let prev=-1e9;LB.forEach(o=>{o.ly=Math.max(o.y,prev+22);prev=o.ly});let nx=H+16;for(let i=LB.length-1;i>=0;i--){LB[i].ly=Math.min(LB[i].ly,nx-22);nx=LB[i].ly}
 LB.forEach(o=>{g.fillStyle=o.col;g.fillText(o.t,pw+6,Math.max(14,o.ly+6))});
 return{lo,hi}}

function drawPlan(g,p,Y,lo,hi,pw,hl,box){const one=p.m!=='all',pct=(x,y)=>Math.abs(x-y)/y*100;
 [['Long',p.up],['Short',p.down]].forEach(([n,x],j)=>{if(!x)return;const ye=Y(x.e),ys=Y(x.sl),yt=Y(x.tp2),bx=4+j*10,r=Math.abs(x.e-x.sl)||1e-12,pre=p.tag||(one?'':n+' ');
  const rr=t=>' · 1:'+(Math.abs(t-x.e)/r).toFixed(1);
  g.globalAlpha=.11;g.fillStyle='#26a69a';g.fillRect(34,Math.min(ye,yt),pw-34,Math.abs(ye-yt));g.fillStyle='#ef5350';g.fillRect(34,Math.min(ye,ys),pw-34,Math.abs(ye-ys));
  g.globalAlpha=.75;g.fillStyle='#26a69a';g.fillRect(bx,Math.min(ye,yt),7,Math.abs(ye-yt));g.fillStyle='#ef5350';g.fillRect(bx,Math.min(ye,ys),7,Math.abs(ye-ys));g.globalAlpha=1;
  hl(x.e,'#378add',pre+'Entry '+f(x.e),[],4,34,1);hl(x.sl,'#ef5350',pre+'SL · -'+pct(x.sl,x.e).toFixed(2)+'% '+f(x.sl),[8,6],2,34,1);
  hl(x.tp1,'#26a69a',pre+'TP1'+rr(x.tp1)+(x.be?' → BE':'')+' '+f(x.tp1),[8,6],2,34,1);hl(x.tp2,'#26a69a',pre+'TP2'+rr(x.tp2)+' '+f(x.tp2),[8,6],2,34,1);if(x.tp3!=null)hl(x.tp3,'#00bfa5',pre+'TP3'+rr(x.tp3)+' '+f(x.tp3),[8,6],2,34,1)});
 if(p.pull)hl(p.pull.e,'#42a5f5','Limit '+f(p.pull.e),[],2,34)}

export const analyzeForTest=analyze,DEF_LAYERS=DEF;
const word=d=>d>0?'Long ↑':d<0?'Short ↓':'Skip';
function describe(a,i,N,tf){const out=[`Trend: EMA200 ට ${a.side>0?'උඩින්':'යටින්'}, structure ${a.st>0?'HH/HL':a.st<0?'LH/LL':'පැහැදිලි නැහැ'}. RSI ${a.rsi.toFixed(0)}, volume ${a.vol.toFixed(1)}x`,
 a.zone?`${word(a.d)} zone (OB${a.fvg?' + FVG':''}): ${f(a.zone.lo)} – ${f(a.zone.hi)}, ${a.fresh?'fresh':'කලින් touch වෙලා'}. Price ${a.touch?'zone එකට ආවා':'තවම ආවේ නැහැ, බලා ඉන්න'}`:'ගැළපෙන OB zone එකක් නැහැ',
 `Liquidity sweep: ${a.sweep?'වුණා '+f(a.sweep.p):'නැහැ'} · ${a.bos?a.bos.type+' වුණා '+f(a.bos.p):'CHoCH/BOS නැහැ'}`];
 const x=a.x;out.push(`Elliott (ඇස්තමේන්තු): ${x.ew.text}`,`MSNR: ${x.levels.map(l=>l.t+' '+f(l.p)).join(', ')||'fresh level නැහැ'}`,`${a.d>0?'Demand':'Supply'} zone: ${x.sd?f(x.sd.lo)+' – '+f(x.sd.hi)+(x.sd.fresh?' (fresh)':''):'නැහැ'} · Pattern: ${x.pats.join(', ')||'නැහැ'}`);
 if(i===N-1)out.push(`Candle: ${a.engulf?'engulfing':a.pin?'rejection wick':'confirmation නැහැ'}`);
 return{role:i===0?'දිශාව + zone':i===N-1?'Entry':'POI refine',out}}

const fmtCd=ms=>{const t=Math.max(0,Math.ceil(ms/1000)),d=Math.floor(t/86400),h=Math.floor(t%86400/3600),m=Math.floor(t%3600/60),q=t%60,z=x=>String(x).padStart(2,'0');return d?d+'d '+h+'h':h?h+'h '+z(m)+'m':z(m)+':'+z(q)};
const pc=(x,y)=>(Math.abs(x-y)/y*100).toFixed(2);
function tdCard(T){if(!T)return'<div class="mp-card"><h3>🎯 SMC Top-Down</h3><p>Data මදි.</p></div>';
 const p=T.plan,tag=T.ok?(p.limit?'LIMIT ENTRY':'ENTER ZONE'):T.status==='NO TRADE'||T.status==='LOW QUALITY'?T.status:'WAIT';
 const row=(n,q,e)=>`<br>${n}: <b>${f(q)}</b> · ${e}`,k=RK(),bal=+k.bal,pr=+k.pct;
 let plan='';if(p){plan=`<p><b>${p.d>0?'Long ↑':'Short ↓'}</b>${p.valid?'':' (RR මදි, trade නොකරන්න)'}${row('Entry'+(p.limit?' (limit)':''),p.e,'OB/FVG edge')}${row('SL',p.sl,'-'+pc(p.sl,p.e)+'% · sweep එකෙන් පිටත')}${row('TP1',p.tp1,'+'+pc(p.tp1,p.e)+'% · 1:'+p.rr1.toFixed(1)+' · '+p.tp1t)}${p.tp2==null?'':row('TP2',p.tp2,'+'+pc(p.tp2,p.e)+'% · 1:'+p.rr2.toFixed(1)+' · '+p.tp2t)}</p>`;
  if(p.valid&&bal>0&&pr>0&&p.tp2!=null){const r=riskCalc(p,bal,pr);plan+=`<p>Leverage (auto) <b>${r.lev}x</b> · position ${m2(r.not)} USDT · loss -${m2(r.rk)} · TP2 +${m2(r.p2)}</p>`}}
 return`<div class="mp-card" id="mp-tdc"><h3>🎯 SMC Top-Down · <span class="${T.ok?'up':'mp-dim'}">${tag}</span></h3>${T.steps.map((x,i)=>`<div>${x.ok?'✅':'❌'} ${i+1}. ${x.t}${x.why?' <small class="mp-dim">· '+x.why+'</small>':''}</div>`).join('')}<p><b>${T.reason}</b></p>${T.quality?`<p>Quality: <b>${T.quality.grade}</b> (${T.quality.score}/100)<br>${T.quality.items.join('<br>')}</p>`:''}${plan}<p class="mp-dim">HTF bias (BOS/CHoCH) → Discount/Premium 50% → MTF OB/FVG POI → LTF sweep → CHoCH → OB/FVG limit. SL sweep එකට පිටින්, TP2 අවම 1:${MIN_RR}. Close වුණු candle වලින් විතරයි. Financial advice නෙවෙයි.</p></div>`}
function mnCard(T){if(!T)return'<div class="mp-card"><h3>🎯 MSNR</h3><p>Data මදි.</p></div>';
 const p=T.plan,tag=T.ok?(p.limit?'LIMIT ENTRY':'ENTER ZONE'):T.status==='NO TRADE'?'NO TRADE':'WAIT',row=(n,q,e)=>`<br>${n}: <b>${f(q)}</b> · ${e}`,k=RK(),bal=+k.bal,pr=+k.pct;
 let plan='';if(p){plan=`<p><b>${p.d>0?'Buy ↑':'Sell ↓'}</b>${p.valid?'':' (RR මදි, trade නොකරන්න)'}${row('Entry'+(p.limit?' (limit)':''),p.e,T.ltf&&T.ltf.triggers.some(x=>x.t==='CHoCH/BOS')?'break & retest':'confirmation close')}${row('SL',p.sl,'-'+pc(p.sl,p.e)+'% · level/wick එකට පිටින්')}${row('TP1',p.tp1,'+'+pc(p.tp1,p.e)+'% · 1:2 · hit වුණාම SL → breakeven')}${row('TP2',p.tp2,'+'+pc(p.tp2,p.e)+'% · 1:'+p.rr2.toFixed(1)+' · '+p.tp2t)}</p>`;
  if(p.valid&&bal>0&&pr>0){const r=riskCalc(p,bal,pr);plan+=`<p>Leverage (auto) <b>${r.lev}x</b> · position ${m2(r.not)} USDT · loss -${m2(r.rk)} · TP2 +${m2(r.p2)}</p>`}}
 return`<div class="mp-card" id="mp-mnc"><h3>🎯 MSNR · <span class="${T.ok?'up':'mp-dim'}">${tag}</span></h3>${T.steps.map((x,i)=>`<div>${x.ok?'✅':'❌'} ${i+1}. ${x.t}${x.why?' <small class="mp-dim">· '+x.why+'</small>':''}</div>`).join('')}<p><b>${T.reason}</b></p>${plan}<p class="mp-dim">Close price level (A peak / V valley / Gap), fresh විතරයි → storyline → HTF level එකට price ඒවිට rejection / engulfing / CHoCH → SL level/wick එකට පිටින් → TP1 1:2, TP2 ඊළඟ opposite fresh level. Close වුණු candle වලින් විතරයි. Financial advice නෙවෙයි.</p></div>`}
function fibCard(T){if(!T)return'<div class="mp-card"><h3>🎯 Fibonacci</h3><p>Data මදි.</p></div>';
 const p=T.plan,tag=T.ok?(p.limit?'LIMIT ENTRY':'ENTER ZONE'):T.status==='NO TRADE'?'NO TRADE':'WAIT',row=(n,q,e)=>`<br>${n}: <b>${f(q)}</b> · ${e}`,k=RK(),bal=+k.bal,pr=+k.pct,h=T.htf;const pc2=r=>(r*100).toFixed(1)+'%';
 let plan='';if(p){plan=`<p><b>${p.d>0?'Long ↑':'Short ↓'}</b>${p.valid?'':' (RR මදි, trade නොකරන්න)'}${row('Entry'+(p.limit?' (limit)':''),p.e,T.conf?'HTF + MTF Fib confluence':'HTF 61.8% (confluence නැහැ)')}${row('SL',p.sl,'-'+pc(p.sl,p.e)+'% · HTF 78.6% ට පිටින්')}${row('TP1',p.tp1,'+'+pc(p.tp1,p.e)+'% · 1:'+p.rr1.toFixed(1)+' · '+p.tp1t)}${row('TP2',p.tp2,'+'+pc(p.tp2,p.e)+'% · 1:'+p.rr2.toFixed(1)+' · '+p.tp2t)}${row('TP3',p.tp3,'+'+pc(p.tp3,p.e)+'% · 1:'+p.rr3.toFixed(1)+' · '+p.tp3t)}</p>`;
  if(p.valid&&bal>0&&pr>0){const r=riskCalc(p,bal,pr);plan+=`<p>Leverage (auto) <b>${r.lev}x</b> · position ${m2(r.not)} USDT · loss -${m2(r.rk)} · TP2 +${m2(r.p2)}</p>`}}
 const lvls=h?`<p class="mp-dim">HTF swing ${f(h.leg.a.p)} → ${f(h.leg.b.p)} · retrace දැන් ${pc2(Math.max(0,h.retr))}<br>${FIB_RET.map(r=>pc2(r)+' '+f(h.levels[r])).join(' · ')}<br>Golden zone ${f(h.golden.lo)} – ${f(h.golden.hi)} · Ext ${FIB_EXT.map(e=>pc2(e)+' '+f(h.ext[e])).join(' · ')}</p>`:'';
 return`<div class="mp-card" id="mp-fbc"><h3>🎯 Fibonacci · <span class="${T.ok?'up':'mp-dim'}">${tag}</span></h3>${T.steps.map((x,i)=>`<div>${x.ok?'✅':'❌'} ${i+1}. ${x.t}${x.why?' <small class="mp-dim">· '+x.why+'</small>':''}</div>`).join('')}<p><b>${T.reason}</b></p>${plan}${lvls}<p class="mp-dim">HTF trend → swing ${'low→high (Up) / high→low (Down)'} Fib → 38.2 / 50 / 61.8 (golden 50–61.8) → lower TF swing Fib overlap = confluence → engulfing / pin bar / structure break → SL HTF 78.6% ට පිටින් → TP: prior swing, 127.2%, 161.8%. TP2 අවම 1:${FIB_RR}. Close වුණු candle වලින් විතරයි. Financial advice නෙවෙයි.</p></div>`}
function vdCard(V){const p=V.plan,k=RK(),bal=+k.bal,pr=+k.pct*V.riskFactor,go=V.action!=='WAIT';
 let h=`<div class="mp-card" id="mp-vd"><h3>🧭 Trade තීරණය: <span class="${V.action==='LONG'?'up':V.action==='SHORT'?'dn':'mp-dim'}">${go?V.action+' · Grade '+V.grade:'WAIT (trade එපා)'}</span></h3><p>${V.why}</p>`;
 if(p){h+=`<p>${go?'':'<small class="mp-dim">බලා ඉන්න level (තවම order දාන්න එපා)</small><br>'}<b>${V.by} ${p.d>0?'Long ↑':'Short ↓'}</b> · Entry <b>${f(p.e)}</b>${p.limit?' (limit)':''} · price එකෙන් ${V.dist.toFixed(1)}%<br>SL <b>${f(p.sl)}</b> · TP1 ${f(p.tp1)}${p.tp2==null?'':' · TP2 '+f(p.tp2)}<br>Fee/slippage පස්සේ R:R 1:${V.netRR.toFixed(1)}</p>`;
  if(go&&bal>0&&pr>0&&p.tp2!=null){const r=riskCalc(p,bal,pr);h+=`<p>Risk ${pr.toFixed(2)}% · position ${m2(r.not)} USDT · leverage ${Math.min(r.lev,r.max)}x · loss -${m2(r.rk)}${r.lev>r.max?' ⚠ risk % අඩු කරන්න':''}</p>`}}
 return h+'<p class="mp-dim">මේක අදහස විතරයි, පරණ data එක්ක test කරලා නැහැ. Trade ගන්න උඩ තියෙන 4H card එක බලන්න. A = SMC + Fib දෙකම · B = එකක් confirm + තව එකක් දිශාව · C = තනි method (risk භාගයයි). Win වෙන බවට සහතිකයක් නැහැ. Financial advice නෙවෙයි.</p></div>'}
const planOf=(X,tag)=>X&&X.plan&&X.plan.valid?{up:X.d>0?X.plan:null,down:X.d<0?X.plan:null,m:'smc',tag:tag+(X.quality?X.quality.grade+' ':'')}:null;
function liveStop(){(S.stops||[]).forEach(x=>{try{x()}catch{}});S.stops=[];S.liveKey='';S.wsMap={};clearTimeout(S.pt);S.pt=0;clearTimeout(S.rt)}
function tickUI(root){if(!root.isConnected)return;const t=S.tfs.at(-1),k=S.live[t];
 root.querySelectorAll('.mp-cd').forEach(el=>{const q=S.live[el.dataset.t];el.textContent=q?'⏱ '+fmtCd(q.closeTime+1-Date.now()):''});
 root.querySelectorAll('.mp-lv').forEach(el=>{const ok=S.wsMap[el.dataset.t];el.textContent=ok?'● LIVE':'● LIVE (poll)';el.classList.toggle('off',!ok)});
 if(k)root.querySelectorAll('.mp-px').forEach(el=>el.textContent=f(k.close))}
async function pollLive(root){if(S.polling||!root.isConnected)return;const miss=S.tfs.filter(t=>!S.wsMap[t]);if(!miss.length)return;S.polling=true;const sym=S.sym;
 try{await Promise.all(miss.map(async t=>{const r=await fetchCandles(sym,t,60,{fresh:true}),k=r.liveCandle;if(!k||sym!==S.sym||!r.isLive)return;const o=S.live[t];
  if(o&&k.time>o.time){S.expect[sym+t]=o.time;clearTimeout(S.rt);S.rt=setTimeout(()=>{if(root.isConnected)analyse(root,true,true)},500)}
  if(!o||k.time>=o.time)S.live[t]=k}));if(S.paintFn){S.tfs.forEach((_,i)=>S.paintFn(i));tickUI(root)}}catch{}finally{S.polling=false}}
function liveStart(root,sym,tfs,paint){S.paintFn=paint;const key=sym+'|'+tfs.join();if(S.liveKey===key)return;liveStop();S.liveKey=key;S.live={};
 S.stops=tfs.map(t=>connectLiveKlineStream(sym,t,k=>{if(!root.isConnected){liveStop();return}
  if(k.isClosed){S.live[t]=null;S.expect[sym+t]=k.time;clearTimeout(S.rt);S.rt=setTimeout(()=>{if(root.isConnected&&!root.querySelector('#mp-risk input:focus'))analyse(root,true,true)},1500);return}
  S.live[t]=k;if(!S.pt)S.pt=setTimeout(()=>{S.pt=0;if(root.isConnected&&S.paintFn){tfs.forEach((_,i)=>S.paintFn(i));tickUI(root)}},350)},ok=>{S.wsMap[t]=ok;tickUI(root)}))}

async function analyse(root,quiet,fresh){const id=++S.run,box=root.querySelector('#mp-out'),sym=S.sym,tfs=S.tfs.slice();if(!quiet)box.textContent=`${sym} analyze කරනවා…`;
 try{const [data,fl]=await Promise.all([Promise.all(tfs.map(t=>candles(sym,t,fresh))),flow(sym,tfs.at(-1))]);if(id!==S.run)return;
 const h=analyze(data[0]),d=h.bias||h.side,as=data.map((c,i)=>i?analyze(c,d):h),l=as.at(-1),mid=as[Math.max(0,as.length-2)],ref=data.at(-1).at(-1).close,px=data.at(-1).live,sc=ahead(l,h,ref),fc=buildMTFForecast(Object.fromEntries(tfs.map((t,i)=>[t,{candles:data[i],isLive:true,dataQuality:{valid:true}}])),tfs,tfs.at(-1));
 const lean=fc.ok?(fc.overall.lean.startsWith('Bull')?1:fc.overall.lean.startsWith('Bear')?-1:0):0,dir=lean&&lean===h.bias?lean:0,main=dir?(sc.pull||(dir>0?sc.up:sc.down)):null;
 let T=null,MN=null;try{T=smcTopDown(data,tfs,px)}catch{T=null}try{MN=msnrTD(data,tfs,px)}catch{MN=null}
 let FB=null;try{FB=fibTD(data,tfs,px)}catch{FB=null}
 as.forEach(a=>a.x=extras(a));const inside=z=>z&&data[0].slice(-10).some(y=>y.low<=z.hi&&y.high>=z.lo);
 const keyHit=(h.touch&&h.fresh)||(h.x.sd?.fresh&&inside(h.x.sd))||h.x.levels.some(v=>inside({lo:v.p,hi:v.p}));
 const chk=[[h.bias!==0,'HTF bias පැහැදිලියි (EMA200 + structure)',1],[S.ew||h.x.ew.good,'Elliott count bias එකට ගැළපෙනවා'],[keyHit,'Price fresh Key/MSNR/Supply-Demand zone එකක',1],[mid.zone&&h.zone&&mid.zone.lo<=h.zone.hi&&mid.zone.hi>=h.zone.lo,'Setup OB/FVG zone එක තුළ'],[!!(mid.sweep||l.sweep),'Liquidity sweep'],[l.bos&&h.touch,'LTF CHoCH/BOS',1],[(l.engulf||l.pin)&&l.vol>=1.5,'Candle + volume confirmation',1],[main&&main.rr>=2,'R:R අවම 1:2 (ළඟම HTF level එකට)']];
 const score=chk.filter(x=>x[0]).length,go=score>=6&&chk.every(x=>!x[2]||x[0]);
 const row=(t,x)=>`<p><b>${t}</b> ${x.d>0?'Long':'Short'} · ${x.type}<br>Entry ${f(x.e)} · SL ${f(x.sl)} · TP1 ${f(x.tp1)} · TP2 ${f(x.tp2)}</p>`;
 const eta=t=>{const m={'5m':5,'15m':15,'30m':30,'1H':60,'4H':240,'1D':1440,'1W':10080}[t]*6;return m<120?m+' min':m<2880?m/60+' h':m/1440+' days'};
 const future=`<div class="mp-card"><h3>Forecast: ${dir>0?'උඩට යන්න බර ↑':dir<0?'පහළට යන්න බර ↓':'පැහැදිලි දිශාවක් නැහැ, බලා ඉන්න'}</h3><p>දැන් price <b class=\"mp-px\">${f(px)}</b>${fc.ok?` · engine: ${fc.overall.lean}, up odds ${Math.round(fc.overall.upProb*100)}%, confidence ${fc.overall.confidence}`:' · forecast engine data මදි'}</p>${as.map((a,i)=>{const ch=channel(a),e=ch.at(ch.n+5);return`<p>${tfs[i]} channel, ඊළඟ ${eta(tfs[i])}: ${f(e+ch.lo)} – ${f(e+ch.hi)} (${ch.slope>0?'ඉහළට':'පහළට'} බෑවුම)${px>e+ch.hi?' · price channel එකට උඩින්':px<e+ch.lo?' · price channel එකට යටින්':''}</p>`}).join('')}${main?row('ප්‍රධාන plan:',main):''}${row('උඩට ගියොත්:',sc.up)}${row('පහළට ගියොත්:',sc.down)}<p>Price entry level එකට එනකම් trade නැහැ. Channel එක ඇස්තමේන්තුවක් විතරයි.</p></div>`;
 box.innerHTML=(data[0].length<200?`<p class="mp-warn">⚠ ${sym} ${tfs[0]} history කෙටියි (candle ${data[0].length}). EMA200 bias එක විශ්වාස කරන්න බැහැ.</p>`:'')+vdCard(verdict(T,FB,MN,px))+future+riskCard(sc,main)+`<p>Update වුණේ ${new Date().toLocaleTimeString()} · Entry/SL/TP ගණනය කරන්නේ <b>close වුණු candle</b> වලින් විතරයි. Candle එකක් close වුණාම auto update වෙනවා. Live candle එක චාර්ට් එකේ තත්පරෙන් තත්පරේ චලනය වෙනවා (dotted outline), ඒකෙන් plan එක වෙනස් වෙන්නේ නැහැ.</p><div id="mp-tdwrap">${S.td.on?tdCard(T):''}</div><div id="mp-mnwrap">${S.mn.on?mnCard(MN):''}</div><div id="mp-fbwrap">${S.fb.on?fibCard(FB):''}</div><div class="mp-card"><h3>${sym}: ${go?word(d)+' setup ready':'Setup තවම ready නැහැ'} (${score}/8)</h3>${chk.map((x,i)=>`<div>${x[0]?'✅':'❌'} ${i+1}. ${x[1]}${x[2]?' *':''}</div>`).join('')}<label><input type="checkbox" id="mp-ew" ${S.ew?'checked':''}> Elliott මම බලලා හරි (manual)</label><p>Open Interest: ${fl.oi==null?'data නැහැ':fl.oi.toFixed(1)+'% '+(fl.oi>0?'(වැඩි වෙනවා)':'(අඩු වෙනවා)')} · Delta: ${fl.delta==null?'data නැහැ':fl.delta.toFixed(0)+'% '+(fl.delta*d>0?'(bias එකට සහාය)':'(bias එකට විරුද්ධ)')}</p></div>`+
 as.map((a,i)=>{const x=describe(a,i,as.length,tfs[i]);return`${i?'<div class="mp-zoom">↓ zone එක zoom</div>':''}<div class="mp-card"><h3>${tfs[i]} · ${x.role} <small class=\"mp-lv off\" data-t=\"${tfs[i]}\">○ …</small> <small class=\"mp-cd\" data-t=\"${tfs[i]}\"></small></h3>${layerRows(tfs[i],i)}${i===as.length-1?`<div class="mp-row">${[['all','All'],['long','Long'],['short','Short'],['off','Off']].map(b=>`<button data-a="pm" data-m="${b[0]}" data-c="${i}" class="${pm()===b[0]?'on':''}">${b[1]}</button>`).join('')}<button data-a="td" data-c="${i}" id="mp-tdb" class="mp-td ${S.td.on?'on':''}">🎯 SMC Plan ${S.td.on?'On':'Off'}</button><button data-a="mn" data-c="${i}" id="mp-mnb" class="mp-td mp-mn ${S.mn.on?'on':''}">🎯 MSNR Plan ${S.mn.on?'On':'Off'}</button><button data-a="fb" data-c="${i}" id="mp-fbb" class="mp-td mp-fb ${S.fb.on?'on':''}">🎯 Fib Plan ${S.fb.on?'On':'Off'}</button></div>`:''}<canvas></canvas><div class="mp-row">${[['l','◀'],['i','+'],['o','−'],['r','▶'],['x','Reset']].map(b=>`<button data-c="${i}" data-a="${b[0]}">${b[1]}</button>`).join('')}</div>${x.out.map(t=>`<p>${t}</p>`).join('')}</div>`}).join('');
 const cvs=box.querySelectorAll('canvas');const views=tfs.map(t=>S.views[sym+t]||=({n:80,off:0}));
 const rl=(X,i)=>i===0?'htf':i===as.length-1?'ltf':X&&X.role&&X.role.mtf===i?'mtf':'mid';
 const paint=i=>{if(cvs[i].isConnected)draw(cvs[i],as[i],views[i],i===as.length-1?(S.td.on?planOf(T,'SMC '):S.mn.on?planOf(MN,'MSNR '):S.fb.on?planOf(FB,'Fib '):planFor(sc)):null,S.live[tfs[i]]?.close??px,(S.clean&&(S.td.on||S.mn.on||S.fb.on)?{ma:lay(tfs[i]).ma}:lay(tfs[i])),S.live[tfs[i]],S.td.on&&T?{T,role:rl(T,i),two:as.length===2}:null,S.mn.on&&MN?{M:MN,role:rl(MN,i)}:null,S.fb.on&&FB?{F:FB,role:rl(FB,i)}:null,ideas[i]())};
 const ideas=as.map((a,i)=>ideaFor(cvs[i],()=>({pair:sym,tf:tfs[i],k:a.c}),()=>paint(i),{n:i}));
  liveStart(root,sym,tfs,paint);data.forEach((c,i)=>{if(c.forming&&(!S.live[tfs[i]]||S.live[tfs[i]].time<c.forming.time))S.live[tfs[i]]=c.forming});
 ['bal','pct'].forEach(k=>{const el=box.querySelector('#rk-'+k);el.oninput=()=>{RK()[k]=el.value;save('mp_risk',RK());box.querySelector('#rk-out').innerHTML=riskHTML(sc,main)}});
 as.forEach((_,i)=>paint(i));tickUI(root);S.last=Date.now();
 cvs.forEach((cv,i)=>{let x0=null,o0=0;cv.style.touchAction='pan-y';cv.onpointerdown=e=>{x0=e.clientX;o0=views[i].off;try{cv.setPointerCapture(e.pointerId)}catch{}};
  cv.onpointermove=e=>{if(x0==null)return;const v=views[i],len=as[i].c.length,slot=cv.clientWidth/(v.n+(v.off?0:8));v.off=Math.max(0,Math.min(o0+Math.round((e.clientX-x0)/slot),len-v.n));paint(i)};cv.onpointerup=cv.onpointercancel=()=>{x0=null}});
 box.onclick=e=>{const b=e.target.closest('[data-a]');if(!b)return;const i=+b.dataset.c,v=views[i],len=as[i].c.length,k=b.dataset.a;
  const modes=()=>{save('mp_td',S.td);save('mp_mn',S.mn);save('mp_fb',S.fb);const t1=box.querySelector('#mp-tdb'),t2=box.querySelector('#mp-mnb'),t3=box.querySelector('#mp-fbb');t1.classList.toggle('on',S.td.on);t2.classList.toggle('on',S.mn.on);t3.classList.toggle('on',S.fb.on);t3.textContent='🎯 Fib Plan '+(S.fb.on?'On':'Off');t1.textContent='🎯 SMC Plan '+(S.td.on?'On':'Off');t2.textContent='🎯 MSNR Plan '+(S.mn.on?'On':'Off');box.querySelector('#mp-tdwrap').innerHTML=S.td.on?tdCard(T):'';box.querySelector('#mp-mnwrap').innerHTML=S.mn.on?mnCard(MN):'';box.querySelector('#mp-fbwrap').innerHTML=S.fb.on?fibCard(FB):'';as.forEach((_,j)=>paint(j))};
  if(k==='td'||k==='mn'||k==='fb'){const was=S[k].on;S.td.on=false;S.mn.on=false;S.fb.on=false;S[k].on=!was;S.clean=true;modes();return}
  if(k==='pm'){if(S.td.on||S.mn.on||S.fb.on){S.td.on=false;S.mn.on=false;S.fb.on=false;modes()}S.plan={m:b.dataset.m};save('mp_plan',S.plan);box.querySelectorAll('[data-a=pm]').forEach(x=>x.classList.toggle('on',x.dataset.m===S.plan.m));paint(i);return}
  if(k==='ly'){if(S.clean){S.clean=false;as.forEach((_,j)=>paint(j))}const tf=tfs[i],Ls=lay(tf),ks=keysOf(b.dataset.k),on=ks.every(q=>Ls[q]);ks.forEach(q=>Ls[q]=on?0:1);S.lay[tf]=Ls;save('mp_lay',S.lay);b.closest('.mp-card').querySelectorAll('[data-a=ly]').forEach(x=>x.className=lyState(Ls,keysOf(x.dataset.k)));paint(i);return}
  if(k==='x'){v.n=80;v.off=0}if(k==='i')v.n=Math.max(30,v.n-20);if(k==='o')v.n=Math.min(len,v.n+20);if(k==='l')v.off+=15;if(k==='r')v.off-=15;v.off=Math.max(0,Math.min(v.off,len-v.n));paint(i)};
 box.querySelector('#mp-ew').onchange=e=>{S.ew=e.target.checked;analyse(root)};
 }catch(e){if(id!==S.run)return;const m='Live data ගන්න බැරි වුණා: '+e.message+'. Analyze ඔබලා නැවත උත්සාහ කරන්න.';if(quiet){box.onclick=null;box.textContent=m+' (පරණ signal එක අයින් කළා)'}else box.textContent=m}}

const logo=b=>`<span class="mp-logo">${b[0]}<img src="https://assets.coincap.io/assets/icons/${b.toLowerCase()}@2x.png" alt=""></span>`;
async function score(t){const c=await candles(t.symbol,'4H'),a=analyze(c),ch=+t.priceChangePercent,d=ch>=0?1:-1;
 const n=[Math.abs(ch)>=3&&Math.abs(ch)<=15,(a.last-a.e50.at(-1))*d>0&&(a.last-a.e200.at(-1))*d>0,d>0?a.rsi>=50&&a.rsi<=70:a.rsi>=30&&a.rsi<=50,a.vol>=1.5,a.st===d].filter(Boolean).length;
 return{s:t.symbol,d,ch,n,v:+t.quoteVolume}}
// Scan state lives in S and is painted on whatever MTF page is open now: the page is rebuilt when a preset or coin is tapped.
function scanUI(){const root=document.querySelector('#mp');if(!root)return;const b=root.querySelector('#mp-scr'),n=S.scan;
 b.disabled=!!n;b.textContent=n?'Scan වෙනවා…':'↻ Scan';if(n)root.querySelector('#mp-note').textContent=`Coin scan කරනවා ${n.done}/${n.all}…`;else picks(root)}
async function screen(){if(S.scan||!S.tickers.length)return;
 const top=S.tickers.slice(0,40).filter(t=>Math.abs(+t.priceChangePercent)<=20),found=[],t0=Date.now(),end=t0+40000;S.scan={done:0,all:top.length};scanUI();
 // six at a time; a slow coin is skipped and never holds up the others
 await Promise.all(Array.from({length:6},async()=>{while(top.length&&Date.now()<end){try{found.push(await within(score(top.shift()),10000))}catch{}S.scan.done++;scanUI()}}));
 await sleep(Math.max(0,900-Date.now()+t0));      // answers from memory come at once: still show that a scan ran
 S.scan=null;S.at=Date.now()-(found.length?0:240000);
 if(found.length||!S.picks){S.picks=found.sort((a,b)=>b.n-a.n||b.v-a.v).slice(0,6);S.seen=new Date().toLocaleTimeString('en-GB')+` · coins ${found.length}`}
 scanUI()}
function picks(root){if(!S.picks)return;root.querySelector('#mp-picks').innerHTML=S.picks.map(x=>`<button class="mp-coin ${x.s===S.sym?'on':''}" data-s="${x.s}">${logo(x.s.replace('USDT',''))}<b>${x.s.replace('USDT','')}</b><small class="${x.ch>=0?'up':'dn'}">${x.ch>0?'+':''}${x.ch.toFixed(1)}%</small><small>${x.n}/5</small></button>`).join('');
 root.querySelector('#mp-note').textContent=S.picks.length?`Top 40 scan එකෙන් හොඳම ${S.picks.length} (ලකුණු 5න්). 3ට අඩු නම් දුර්වලයි. ✓ ${S.seen}`:'Coin data ගන්න බැරි වුණා. Scan ආයෙ ඔබන්න.'}
function killzones(root){const sl=S.tz!=='UTC',off=sl?5.5:0,now=new Date(),h=now.getUTCHours()+now.getUTCMinutes()/60;
 const Z=killZoneList(now).map((z,i)=>[...z,['#a78bfa','#60a5fa','#fb923c'][i]]);
 const hm=x=>{const v=(x+off)%24;return String(Math.floor(v)).padStart(2,'0')+':'+(v%1?'30':'00')};
 const act=Z.find(z=>h>=z[1]&&h<z[2]),next=Z.find(z=>z[1]>h)||Z[0],mins=Math.round(((next[1]-h+24)%24)*60);
 root.querySelector('#mp-kz').innerHTML=`<div class="mp-head"><h3>Kill zones (${sl?'SLST +05:30':'UTC'})</h3><button id="mp-tz">${sl?'UTC':'SLST'} බලන්න</button></div>
 <div class="mp-bar">${Z.map(z=>`<i style="left:${(z[1]+off)/24*100}%;width:${(z[2]-z[1])/24*100}%;background:${z[3]}"></i>`).join('')}<u style="left:${(h+off)%24/24*100}%"></u></div>
 <div class="mp-grid">${Z.map(z=>`<div class="${z===act?'on':''}"><b>${z[0]}</b>${hm(z[1])}–${hm(z[2])}</div>`).join('')}</div>
 <p>දැන්: <b>${act?act[0]+' kill zone':'Off-session (Kill zone නැත)'}</b> · ඊළඟ ${next[0]} තව ${Math.floor(mins/60)}h ${mins%60}m</p>`;
 root.querySelector('#mp-tz').onclick=()=>{S.tz=sl?'UTC':'SLST';killzones(root)}}
export function mountMtfPro(app,symbol,pick,want){const nt=wantedTfs(want,S.tfs);if(nt.join()!==S.tfs.join()){S.tfs=nt;save('mp_tfs',nt);app.querySelector('#mp')?.remove()}
 if(symbol&&symbol!==S.app){S.app=S.sym=symbol;app.querySelector('#mp')?.remove()}if(app.querySelector('#mp'))return false;S.sym=S.sym||'BTCUSDT';
 const all={...PRESETS,...S.custom};
 app.innerHTML=`<div id="mp">${pageHeaderHtml('Multi-Timeframe')}${coinBarHtml(getCoinByPair(S.sym),'data-live-price="1"',getCoinByPair(S.sym).live?undefined:'…')}<div data-plan-here></div>
 <div class="mp-head"><h3>හොඳම coins</h3><button id="mp-scr">↻ Scan</button></div><div id="mp-picks"></div><p id="mp-note">Coin list load වෙනවා…</p>
 <div class="mp-presets">${Object.entries(all).map(([n,t])=>`<button data-p="${n}" class="${t.join()===S.tfs.join()?'on':''}"><b>${n.replace(/ \(.*/,'')}</b><small>${t.join(' › ')}</small></button>`).join('')}</div>
 <details><summary>Custom timeframes (2–4)</summary><div class="mp-row">${TFS.map(t=>`<label><input type="checkbox" value="${t}">${t}</label>`).join('')}<input id="mp-name" placeholder="Preset නම"><button id="mp-add">Add</button><button id="mp-del">මකන්න</button></div></details>
 ${HELP}<section class="mp-card" id="mp-kz"></section><div id="mp-out"></div></div>`;
 const root=app.querySelector('#mp');
 root.addEventListener('error',e=>{if(e.target.tagName==='IMG'&&e.target.closest('.mp-logo'))e.target.remove()},true);
 const timer=setInterval(()=>{if(!root.isConnected){clearInterval(timer);liveStop();return}if(document.hidden)return;killzones(root);const ws=S.tfs.every(t=>S.wsMap[t]);if(!root.querySelector('#mp-risk input:focus')&&Date.now()-(S.last||0)>(ws?300000:55000))analyse(root,true);if(Date.now()-(S.at||0)>300000)screen()},30000);
 const cd=setInterval(()=>{if(!root.isConnected){clearInterval(cd);return}if(!document.hidden)tickUI(root)},1000);
 const pl=setInterval(()=>{if(!root.isConnected){clearInterval(pl);return}if(!document.hidden)pollLive(root)},6000);
 const go=s=>{S.ew=false;pick&&pick(s)};
 const redraw=()=>{app.innerHTML='';pick&&pick(S.sym)};
 root.querySelector('#mp-scr').onclick=()=>{const b=root.querySelector('#mp-scr');b.disabled=true;b.textContent='Scan වෙනවා…';loadTickers(true)};
 root.querySelector('#mp-picks').onclick=e=>{const b=e.target.closest('[data-s]');if(b)go(b.dataset.s)};
 root.querySelectorAll('[data-p]').forEach(b=>b.onclick=()=>{S.tfs=all[b.dataset.p];save('mp_tfs',S.tfs);redraw()});
 const del=root.querySelector('#mp-del');del.hidden=!Object.keys(S.custom).length;del.onclick=()=>{S.custom={};S.tfs=PRESETS['Day (නිර්දේශිත)'];save('mp_custom',{});save('mp_tfs',S.tfs);redraw()};
 root.querySelector('#mp-add').onclick=()=>{const t=[...root.querySelectorAll('details input:checked')].map(x=>x.value).reverse();if(!okTfs(t)){root.querySelector('#mp-note').textContent='Custom preset එකට timeframes 2ක් ඉඳන් 4ක් තෝරන්න.';return}const n=(root.querySelector('#mp-name').value||t.join('/')).replace(/[<>"&]/g,'');S.custom[n]=t;S.tfs=t;save('mp_custom',S.custom);save('mp_tfs',t);redraw()};
 const ready=()=>{if(S.picks)picks(root);if(Date.now()-(S.at||0)>300000)screen();if(S.scan)scanUI()};
 // The coin list of the whole app (several sources, already loaded on most visits), not a request of its own.
 const list=()=>{S.tickers=getTopCoins('volume',60).filter(c=>c.live&&!/^(USDC|FDUSD|TUSD|USDP|USD1|EUR|DAI)$/.test(c.base)).map(c=>({symbol:c.pair,priceChangePercent:c.change,quoteVolume:c.vol||0}));return S.tickers.length};
 const loadTickers=async tap=>{if(!list()){await loadAllTickers();list()}if(!root.isConnected)return;
  const me=getCoinByPair(S.sym),px=root.querySelector('[data-live-price]'),ch=root.querySelector('[data-live-pct]');
  if(me.live&&px&&!S.live[S.tfs.at(-1)]){px.textContent=formatPrice(me.price);ch.textContent=formatPct(me.change);ch.className='live-pct-val '+(me.change>=0?'up':'down')}
  if(!S.tickers.length){scanUI();root.querySelector('#mp-note').textContent='Coin list load වුණේ නැහැ. Internet බලලා Scan ආයෙ ඔබන්න.';return}
  if(tap)screen();else ready()};
  loadTickers();
 killzones(root);analyse(root);return true}
