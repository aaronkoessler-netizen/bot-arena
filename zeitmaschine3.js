// Zeitmaschine 3.0: 8 Varianten x 12 Monate Walk-Forward auf BTC seit 2021 (Kraken). Nur Spielgeld.
const fs = require('fs');
const H4 = 14400, START = 195, DEATH = 100, LEVMAX = 10, FEE = 0.0005, TREND = 120, LIGA_MAX = 12, MONTH = 180;
let COST = 0, BOSS = 360, NBOTS = 50;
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
async function getJson(u) { for (let a = 0; a < 4; a++) { try { const r = await fetch(u); if (r.ok) return await r.json(); } catch (e) {} await new Promise(r => setTimeout(r, 2000 * (a + 1))); } throw new Error('fetch failed ' + u); }
async function fetchSym(sym, from, to) {
  let all = [];
  for (let g = 0; g < 40 && from < to; g++) {
    const j = await getJson(`https://futures.kraken.com/api/charts/v1/trade/${sym}/4h?from=${from}&to=${to}`);
    if (!j.candles || !j.candles.length) break;
    all = all.concat(j.candles); from = Math.floor(j.candles[j.candles.length - 1].time / 1000) + 1;
    if (!j.more_candles) break;
  }
  return all.map(c => ({ t: c.time / 1000 | 0, o: +c.open, h: +c.high, l: +c.low, c: +c.close }));
}
async function loadData() {
  if (process.env.LOCAL_CANDLES) return JSON.parse(fs.readFileSync(process.env.LOCAL_CANDLES, 'utf8'));
  const now = Math.floor(Date.now() / 1000), t0 = Date.UTC(2021, 0, 1) / 1000;
  const pi = await fetchSym('PI_XBTUSD', t0, now);
  const pf = await fetchSym('PF_XBTUSD', Date.UTC(2023, 0, 1) / 1000, now);
  const m = new Map(); for (const c of pi) m.set(c.t, c); for (const c of pf) m.set(c.t, c);
  return [...m.values()].filter(c => c.t + H4 <= now && c.c > 0).sort((a, b) => a.t - b.t);
}
const SEG = 6 * 30 * 6; // Halbjahr in 4h-Kerzen
function runSeg(g, s, e) { // Lauf mit Halbjahres-Abschnitten fuer Arena 2.0
  const st = newState(); let life = e - s, segStart = START, segs = [], last = Math.max(s, TREND);
  for (let i = last; i < e; i++) {
    const eq = stepBot(st, g, i);
    if (!st.alive) { life = i - s; segs.push(-1); break; }
    if ((i - last) % SEG === SEG - 1) { segs.push(eq / segStart - 1); segStart = eq; }
  }
  if (st.alive && st.pos) { const x = K[e - 1].c; st.bal += st.pos.size * (x - st.pos.e) * (st.pos.L ? 1 : -1) - FEE * st.pos.size * x; st.trades++; st.pos = null; }
  return { bal: st.alive ? st.bal : Math.min(st.bal, DEATH), alive: st.alive, life, trades: st.trades, wins: st.wins, segs };
}
function evolve(TS, TE, NB, mode, budgetMs) {
  // mode 'v1' = Arena-1-Regeln, 'v2' = Konstanz-Fitness
  const t0 = Date.now(); let pop = Array.from({ length: NBOTS }, () => ({ g: newGenome() }));
  const fit = b => {
    if (mode === 'v1') { b.r = run(b.g, TS, TE); return b.r.alive ? b.r.bal : b.r.life / (TE - TS) * DEATH; }
    b.r = runSeg(b.g, TS, TE); if (!b.r.alive) return b.r.life / (TE - TS) * DEATH;
    const s = b.r.segs, pos = s.filter(x => x > 0).length / Math.max(1, s.length), med = [...s].sort((a, c) => a - c)[Math.floor(s.length / 2)] || 0;
    b.pos = pos; return 100 + pos * 200 + med * 100 + Math.log(Math.max(b.r.bal, 1) / START) * 20;
  };
  const ev = () => { for (const b of pop) b.fit = fit(b); pop.sort((a, b) => b.fit - a.fit); };
  ev(); const quals = [], keys = new Set(); let gen = 0, lastP = -99, lastQ = 0;
  while (Date.now() - t0 < budgetMs) {
    gen++;
    if (gen % 300 === 0 && gen - lastQ >= 300) { pop = Array.from({ length: NBOTS }, () => ({ g: newGenome() })); lastQ = gen; }
    else {
      const H = Math.round(NBOTS / 2), half = pop.slice(0, H), pick = () => { const a = half[RI(0, H - 1)], b = half[RI(0, H - 1)]; return a.fit > b.fit ? a : b; };
      const next = pop.slice(0, Math.round(NBOTS / 5)).map(b => ({ g: b.g })); const fr = gen % 50 === 0 ? Math.round(NBOTS / 5) : 0;
      while (next.length < NBOTS - fr) next.push({ g: mutate(cross(pick().g, pick().g)) });
      while (next.length < NBOTS) next.push({ g: newGenome() }); pop = next;
    }
    ev();
    if (quals.length >= LIGA_MAX || gen - lastP < 20) continue;
    for (const b of pop.slice(0, 5)) {
      const ok = mode === 'v1' ? (b.r.alive && b.r.bal > START && b.r.trades >= 8) : (b.r.alive && b.r.bal > START && b.r.trades >= 20 && b.pos >= 0.7);
      if (!ok) continue; const k = gkey(b.g); if (keys.has(k)) continue;
      const boss = run(b.g, TE, NB);
      if (boss.alive && boss.bal > START && boss.trades >= 3) { keys.add(k); quals.push({ g: b.g, train: b.r.bal, boss: boss.bal }); lastP = gen; lastQ = gen; break; }
    }
  }
  return { quals, gens: gen, champ: pop[0].g };
}
const VARIANTS = {
  1: { name: 'Arena 2.0 (50 Bots)', bots: 50 },
  2: { name: 'Arena 2.0 (200 Bots)', bots: 200 },
  3: { name: 'Nur Trendfolger', bots: 200, genes: { typ: [0, 0, 1] } },
  4: { name: 'Nur Ausbrecher', bots: 200, genes: { typ: [1, 1, 1] } },
  5: { name: 'Nur Rücklauf-Käufer', bots: 200, genes: { typ: [2, 2, 1] } },
  6: { name: 'Nur Gegen-den-Strom', bots: 200, genes: { typ: [3, 3, 1] } },
  7: { name: 'Nur Long', bots: 200, genes: { dir: [1, 1, 1] } },
  8: { name: 'Vorsichtig (max. 2 % Risiko, 3x Hebel)', bots: 200, genes: { risk: [0.5, 2, 0], lev: [1, 3, 0] } }
};
async function fold(idx, vid) {
  const V = VARIANTS[vid]; NBOTS = V.bots; for (const [k, r] of Object.entries(V.genes || {})) GENES[k] = r;
  const FULL = await loadData(); const NF = 12, T = FULL.length - (NF - idx + 1) * MONTH, E = Math.min(T + MONTH, FULL.length);
  const BUD = +(process.env.BUDGET_MS || 300000);
  BOSS = 720; K = FULL.slice(0, T); rebuild();
  const ev = evolve(1, T - BOSS, T, 'v2', BUD);
  K = FULL; rebuild();
  const live = ev.quals.map(q => { const r = run(q.g, T, E); return { typ: q.g.typ, pnl: +(r.bal - START).toFixed(2), alive: r.alive, trades: r.trades, desc: describe(q.g) }; });
  const rnd = Array.from({ length: 300 }, () => run(newGenome(), T, E).bal - START);
  const out = { fold: idx, variant: vid, name: V.name, bots: NBOTS, gens: ev.gens, from: FULL[T].t, to: FULL[E - 1].t, btcFrom: FULL[T].c, btcTo: FULL[E - 1].c,
    live, random: +(rnd.reduce((a, b) => a + b, 0) / rnd.length).toFixed(2), hold: +(START * FULL[E - 1].c / FULL[T].c - START).toFixed(2) };
  console.log(V.name, 'Monat', idx, 'gens', ev.gens, 'bots', live.length, 'pnl', live.map(x => x.pnl));
  fs.mkdirSync('zm', { recursive: true }); fs.writeFileSync(`zm/r-${idx}-${vid}.json`, JSON.stringify(out));
}
function summarize() {
  const files = fs.readdirSync('zm-all', { recursive: true }).filter(f => String(f).endsWith('.json'));
  const runs = files.map(f => JSON.parse(fs.readFileSync('zm-all/' + f, 'utf8'))).sort((a, b) => a.variant - b.variant || a.fold - b.fold);
  fs.mkdirSync('docs', { recursive: true }); fs.writeFileSync('docs/zeitmaschine3.json', JSON.stringify({ updated: Date.now(), runs }));
  console.log('runs', runs.length);
}
(async () => { const a = process.argv[2]; if (a === 'sum') summarize(); else await fold(+a, +process.argv[3]); })().catch(e => { console.error(e); process.exit(1); });
