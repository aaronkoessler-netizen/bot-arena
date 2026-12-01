// Bot-Arena: endlose Evolution + Live-Liga mit Spielgeld auf echten Kraken-Kursen (keine echten Orders).
'use strict';
const fs = require('fs');
const H4 = 14400;
const START = 195, DEATH = 100, COST = 0.7 / 6, LEVMAX = 10, NBOTS = 50, BOSS = 60 * 6, FEE = 0.0005, TREND = 120, LIGA_MAX = 12;
const BUDGET_MS = +(process.env.BUDGET_MS || 90000);
let promotedThisRun = false;
const STATE = 'state/state.json', OUT = 'docs/data.json';
let K = [];
let N,closes,emaCache,hiCache,loCache,rsi,ET;
function rebuild(){N=K.length;closes=K.map(k=>k.c);emaCache=new Map();hiCache=new Map();loCache=new Map();
 rsi=new Array(N).fill(50);let g=0,l=0;for(let i=1;i<N;i++){const d=closes[i]-closes[i-1];g=(g*13+Math.max(d,0))/14;l=(l*13+Math.max(-d,0))/14;rsi[i]=l===0?100:100-100/(1+g/l);}ET=ema(TREND);}
function ema(n){if(emaCache.has(n))return emaCache.get(n);const a=2/(n+1),e=[closes[0]];for(let i=1;i<N;i++)e.push(closes[i]*a+e[i-1]*(1-a));emaCache.set(n,e);return e;}
function hiN(n){if(hiCache.has(n))return hiCache.get(n);const a=new Array(N).fill(Infinity);for(let i=n;i<N;i++){let m=-Infinity;for(let j=i-n;j<i;j++)m=Math.max(m,K[j].h);a[i]=m;}hiCache.set(n,a);return a;}
function loN(n){if(loCache.has(n))return loCache.get(n);const a=new Array(N).fill(-Infinity);for(let i=n;i<N;i++){let m=Infinity;for(let j=i-n;j<i;j++)m=Math.min(m,K[j].l);a[i]=m;}loCache.set(n,a);return a;}
let rnd=Math.random;const R=(a,b)=>a+rnd()*(b-a),RI=(a,b)=>Math.floor(R(a,b+1)),clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const GENES={typ:[0,3,1],n:[5,60,1],dist:[1,10,0],th:[10,40,0],dir:[0,2,1],tf:[0,1,1],stop:[0.5,10,0],k:[0.7,5,0],risk:[0.5,10,0],lev:[1,10,0],hold:[2,60,1]};
const newGenome=()=>{const g={};for(const [k,[a,b,int]] of Object.entries(GENES))g[k]=int?RI(a,b):R(a,b);return g;};
const mutate=g=>{const h={...g};for(const [k,[a,b,int]] of Object.entries(GENES)){if(rnd()<0.25){const w=Math.max(1,Math.round((b-a)/6));let v=int?h[k]+RI(-w,w):h[k]+R(-(b-a)/6,(b-a)/6);if(k==='typ'&&rnd()<0.5)v=RI(a,b);h[k]=clamp(int?Math.round(v):v,a,b);}}return h;};
const cross=(x,y)=>{const g={};for(const k of Object.keys(GENES))g[k]=rnd()<0.5?x[k]:y[k];return g;};
const gkey=g=>[g.typ,Math.round(g.n/5),g.dir,g.tf,Math.round(g.stop),Math.round(g.k*2),g.typ===2?Math.round(g.th/5):g.typ===3?Math.round(g.dist):0].join('|');
function signal(g,i){if(i<TREND||i<g.n+1)return null;const c=closes[i],p=closes[i-1];let L=null;
 if(g.typ===0){const e=ema(g.n);if(p<=e[i-1]&&c>e[i])L=true;else if(p>=e[i-1]&&c<e[i])L=false;}
 else if(g.typ===1){if(c>hiN(g.n)[i])L=true;else if(c<loN(g.n)[i])L=false;}
 else if(g.typ===2){if(rsi[i]<g.th&&c>ET[i])L=true;else if(rsi[i]>100-g.th&&c<ET[i])L=false;}
 else{const e=ema(g.n)[i];if(c<e*(1-g.dist/100))L=true;else if(c>e*(1+g.dist/100))L=false;}
 if(L===null)return null;if(g.dir===1&&!L)return null;if(g.dir===2&&L)return null;if(g.tf&&(L?c<ET[i]:c>ET[i]))return null;return L;}
function newState(){return{bal:START,pos:null,alive:true,trades:0,wins:0};}
function stepBot(st,g,i,log){const k=K[i];st.bal-=COST;
 if(st.pos){const p=st.pos,L=p.L;let ex=null,why='';
  if(L){if(k.l<=p.stop){ex=Math.min(k.o,p.stop);why='Stop';}else if(k.h>=p.tg){ex=Math.max(k.o,p.tg);why='Ziel';}}
  else{if(k.h>=p.stop){ex=Math.max(k.o,p.stop);why='Stop';}else if(k.l<=p.tg){ex=Math.min(k.o,p.tg);why='Ziel';}}
  if(ex===null&&(k.t-p.t)/H4>=g.hold){ex=k.c;why='Zeit';}
  if(ex!==null){const pnl=p.size*(ex-p.e)*(L?1:-1)-FEE*p.size*ex;st.bal+=pnl;st.trades++;if(pnl>0)st.wins++;st.pos=null;if(log)log.push({tIn:p.t,tOut:k.t,L,e:p.e,x:ex,pnl,why});}}
 const eq=st.bal+(st.pos?st.pos.size*(k.c-st.pos.e)*(st.pos.L?1:-1):0);
 if(eq<DEATH){st.alive=false;st.diedT=k.t;return eq;}
 if(!st.pos){const L=signal(g,i);if(L!==null){const sd=k.c*g.stop/100;const size=Math.min(st.bal*g.risk/100/sd,st.bal*Math.min(g.lev,LEVMAX)/k.c);if(size>0){st.bal-=FEE*size*k.c;st.pos={L,e:k.c,stop:L?k.c-sd:k.c+sd,tg:L?k.c+sd*g.k:k.c-sd*g.k,size,t:k.t};}}}
 return eq;}
function run(g,s,e){const st=newState();let life=e-s;for(let i=Math.max(s,TREND);i<e;i++){stepBot(st,g,i);if(!st.alive){life=i-s;break;}}
 if(st.alive&&st.pos){const x=K[e-1].c;st.bal+=st.pos.size*(x-st.pos.e)*(st.pos.L?1:-1)-FEE*st.pos.size*x;st.trades++;st.pos=null;}
 return{bal:st.alive?st.bal:Math.min(st.bal,DEATH),alive:st.alive,life,trades:st.trades,wins:st.wins};}
const TYPN=['Trendfolger','Ausbrecher','Rücklauf-Käufer','Gegen-den-Strom'];
const fmt=(x,d=0)=>(+x).toLocaleString('de-DE',{minimumFractionDigits:d,maximumFractionDigits:d});const usd=(x,d=0)=>fmt(x,d)+' USD';
const dt=t=>new Date(t*1000).toLocaleString('de-DE',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
function describe(g){const t=g.typ===0?`handelt, wenn der Kurs den ${g.n}er-Durchschnitt kreuzt`:g.typ===1?`steigt beim Ausbruch aus den letzten ${g.n} Kerzen ein`:g.typ===2?`kauft überverkauft (RSI < ${fmt(g.th)}) im Aufwärtstrend, verkauft überkauft im Abwärtstrend`:`handelt, wenn der Kurs ${fmt(g.dist,1)} % vom ${g.n}er-Durchschnitt entfernt ist`;
 return `${TYPN[g.typ]}: ${t} · ${g.dir===1?'nur Long':g.dir===2?'nur Short':'Long und Short'}${g.tf&&g.typ!==2?' · nur mit dem Trend':''} · Stop ${fmt(g.stop,1)} % · Ziel ${fmt(g.k,1)}× · Risiko ${fmt(g.risk,1)} % · Hebel max. ${fmt(Math.min(g.lev,LEVMAX))}× · hält max. ${fmt(g.hold/6,1)} Tage`;}
async function fetchCandles() {
  const now = Math.floor(Date.now() / 1000);
  let from = now - 366 * 86400, all = [];
  for (let g = 0; g < 8; g++) {
    const r = await fetch(`https://futures.kraken.com/api/charts/v1/trade/PF_XBTUSD/4h?from=${from}&to=${now}`);
    if (!r.ok) throw new Error('Kraken HTTP ' + r.status);
    const j = await r.json();
    if (!j.candles || !j.candles.length) break;
    all = all.concat(j.candles);
    from = Math.floor(j.candles[j.candles.length - 1].time / 1000) + 1;
    if (!j.more_candles) break;
  }
  const seen = new Set();
  return all.filter(c => !seen.has(c.time) && seen.add(c.time))
    .map(c => ({ t: c.time / 1000 | 0, o: +c.open, h: +c.high, l: +c.low, c: +c.close }))
    .filter(c => c.t + H4 <= now)
    .sort((a, b) => a.t - b.t);
}
function fresh() { return { gen: 0, idc: NBOTS, era: 1, pop: Array.from({ length: NBOTS }, (_, i) => ({ id: i + 1, g: newGenome(), born: 1 })), hist: [], firstSurv: null, quals: 0, liga: [], log: [], keys: [], lastPromo: null, runs: 0 }; }
let S;
function log(m) { S.log.unshift({ t: Date.now(), m }); S.log = S.log.slice(0, 300); console.log(m); }
function evalPop() {
  const TS = 1, TE = N - BOSS;
  for (const b of S.pop) { b.r = run(b.g, TS, TE); b.fit = b.r.alive ? b.r.bal : b.r.life / (TE - TS) * DEATH; }
  S.pop.sort((a, b) => b.fit - a.fit);
}
function generation() {
  const TE = N - BOSS, n = S.pop.length;
  if (S.gen % 300 === 0 && S.gen > 0 && S.gen - (S.lastPromo || 0) >= 300) {
    S.era = (S.era || 1) + 1;
    S.pop = Array.from({ length: n }, () => ({ id: ++S.idc, g: newGenome(), born: S.gen + 1 }));
    if (S.era % 10 === 0) log(`Generation ${S.gen}: Zeitalter ${S.era} beginnt (Massensterben, weil 300 Generationen lang kein Bot den Endboss geschafft hat).`);
  } else {
    const elite = Math.max(2, Math.round(n * 0.2)), half = S.pop.slice(0, Math.round(n / 2));
    const pick = () => { const a = half[RI(0, half.length - 1)], b = half[RI(0, half.length - 1)]; return a.fit > b.fit ? a : b; };
    const next = S.pop.slice(0, elite).map(b => ({ id: b.id, g: b.g, born: b.born }));
    const fr = (S.gen % 50 === 0) ? 10 : 0;
    while (next.length < n - fr) next.push({ id: ++S.idc, g: mutate(cross(pick().g, pick().g)), born: S.gen + 1 });
    while (next.length < n) next.push({ id: ++S.idc, g: newGenome(), born: S.gen + 1 });
    S.pop = next;
  }
  evalPop(); S.gen++;
  const alive = S.pop.filter(b => b.r.alive).length;
  S.hist.push([+(alive / n * 100).toFixed(1), +(S.pop.reduce((a, b) => a + b.r.life, 0) / n / 6).toFixed(1)]);
  if (S.hist.length > 3000) S.hist = S.hist.filter((_, i) => i % 2 === 0);
  if (alive && S.firstSurv === null) { S.firstSurv = S.gen; log(`Generation ${S.gen}: Der erste Bot überlebt das ganze Training.`); }
  if (promotedThisRun || S.gen - (S.lastPromo ?? -99) < 20) return;
  for (const b of S.pop.slice(0, 5)) {
    if (!(b.r.alive && b.r.bal > START && b.r.trades >= 8)) continue;
    const k = gkey(b.g); if (S.keys.includes(k)) continue;
    const boss = run(b.g, TE, N);
    if (boss.alive && boss.bal > START && boss.trades >= 3) {
      S.keys.push(k);
      if (S.liga.filter(x => x.st.alive).length >= LIGA_MAX) { promotedThisRun = true; log(`B${b.id} hat sich qualifiziert, aber die Live-Liga ist voll.`); break; }
      const lt = K[N - 1].t;
      S.liga.push({ id: b.id, g: b.g, startT: lt, lastT: lt, st: newState(), log: [], eq: [[lt, START]], train: Math.round(b.r.bal), boss: Math.round(boss.bal) });
      S.quals++; S.lastPromo = S.gen; promotedThisRun = true;
      log(`Beförderung! B${b.id} (${TYPN[b.g.typ]}) überlebt Training (${Math.round(b.r.bal)} USD) und Endboss (${Math.round(boss.bal)} USD) und handelt ab jetzt live mit ${START} USD Spielgeld.`);
      break;
    }
  }
}
function processLive() {
  for (const b of S.liga) {
    if (!b.st.alive) continue;
    for (let i = 0; i < N; i++) {
      const k = K[i]; if (k.t <= b.lastT) continue;
      const hadPos = !!b.st.pos, tr = b.st.trades;
      const eq = stepBot(b.st, b.g, i, b.log); b.lastT = k.t; b.eq.push([k.t, +eq.toFixed(2)]); if (b.eq.length > 1000) b.eq.shift();
      if (b.st.trades > tr) { const l = b.log[b.log.length - 1]; log(`B${b.id}: ${l.L ? 'Long' : 'Short'} geschlossen (${l.why}) bei ${Math.round(l.x)} USD → ${l.pnl >= 0 ? '+' : ''}${l.pnl.toFixed(2)} USD`); }
      if (!b.st.alive) { log(`B${b.id} ist in der Live-Liga gestorben (${eq.toFixed(0)} USD).`); break; }
      if (b.st.pos && (!hadPos || b.st.trades > tr)) { const p = b.st.pos; log(`B${b.id} eröffnet ${p.L ? 'Long' : 'Short'} bei ${Math.round(p.e)} USD · Stop ${Math.round(p.stop)} · Ziel ${Math.round(p.tg)}`); }
    }
    if (b.log.length > 200) b.log = b.log.slice(-200);
  }
}
function exportData() {
  const P = S.pop, n = P.length, h = S.hist;
  const step = Math.max(1, Math.ceil(h.length / 600));
  const data = {
    updated: Date.now(), gen: S.gen, era: S.era, runs: S.runs, firstSurv: S.firstSurv, quals: S.quals,
    alive: P.filter(b => b.r.alive).length, n, life: h.length ? h[h.length - 1][1] : 0,
    hist: h.filter((_, i) => i % step === 0 || i === h.length - 1),
    champ: { id: P[0].id, born: P[0].born, bal: Math.round(P[0].r.bal), alive: P[0].r.alive, trades: P[0].r.trades, desc: describe(P[0].g) },
    liga: S.liga.map(b => ({ id: b.id, typ: b.g.typ, desc: describe(b.g), startT: b.startT, st: b.st, train: b.train, boss: b.boss, log: b.log.slice(-40), eq: b.eq.slice(-400) })),
    log: S.log.slice(0, 120),
    candles: K.slice(-120).map(k => [k.t, k.o, k.h, k.l, k.c]),
    data: { from: K[0].t, to: K[N - 1].t, n: N, bossFrom: K[N - BOSS].t }
  };
  fs.mkdirSync('docs', { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(data));
}
(async () => {
  const t0 = Date.now();
  K = process.env.LOCAL_CANDLES ? JSON.parse(fs.readFileSync(process.env.LOCAL_CANDLES, 'utf8')) : await fetchCandles();
  if (K.length < 1000) throw new Error('zu wenige Kerzen: ' + K.length);
  rebuild();
  try { S = JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch (e) { S = null; }
  if (!S || !S.pop) { S = fresh(); log(`Arena gestartet: ${NBOTS} Zufalls-Bots, je ${START} USD, Tod unter ${DEATH} USD, Leben kostet 0,70 USD pro Tag.`); }
  S.runs = (S.runs || 0) + 1;
  processLive();
  evalPop();
  const g0 = S.gen;
  while (Date.now() - t0 < BUDGET_MS) generation();
  log(`Lauf ${S.runs}: ${S.gen - g0} Generationen gerechnet (jetzt Generation ${S.gen}), Daten bis ${new Date(K[N - 1].t * 1000 + H4 * 1000).toISOString().slice(0, 16).replace('T', ' ')} UTC.`);
  fs.mkdirSync('state', { recursive: true });
  fs.writeFileSync(STATE, JSON.stringify({ ...S, pop: S.pop.map(b => ({ id: b.id, g: b.g, born: b.born })) }));
  exportData();
})().catch(e => { console.error(e); process.exit(1); });
