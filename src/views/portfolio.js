import * as K from '../chain.js';
import { esc, ti, usd, num, $, disp, runTx, short } from '../ui.js';
import { launching, connectPrompt } from './common.js';
import { priceFromId, fromUnits } from '../dlmm.js';

const css = `
.plist{display:grid;gap:12px}
.pr{display:grid;grid-template-columns:minmax(0,1.4fr) repeat(3,minmax(0,1fr)) auto;gap:16px;align-items:center;padding:18px 20px}
.pr b{font:600 15px var(--mono)}.pr span.m{display:block;font-size:12px;color:var(--mut);margin-bottom:2px}
.rangebar{position:relative;height:6px;border-radius:6px;background:var(--line);margin-top:8px}
.rangebar i{position:absolute;top:0;bottom:0;border-radius:6px;background:linear-gradient(90deg,var(--y),var(--x))}
.rangebar em{position:absolute;top:-4px;width:2px;height:14px;background:#fff;border-radius:2px}
@media(max-width:820px){.pr{grid-template-columns:repeat(2,minmax(0,1fr))}.pr>:first-child{grid-column:1/-1}}
h2.sub{font-size:22px;letter-spacing:-.02em;margin:40px 0 14px}
`;

export async function portfolio(view) {
  view.innerHTML = `<style>${css}</style><div class="wrap"><div class="ph"><div><h1>Portfolio</h1><p>Your positions and limit orders across every BINRA pool.</p></div><span id="who" class="pill mono"></span></div><div id="pb"></div></div>`;
  const pb = $('#pb');
  if (!K.live()) { pb.innerHTML = launching('Portfolios'); return; }
  const render = async () => {
    if (!$('#pb')) return;
    if (!K.account) { $('#who').textContent = ''; pb.innerHTML = `<div class="panel">${connectPrompt('Connect a wallet to see your liquidity, fees and orders.')}</div>`; return; }
    $('#who').textContent = short(K.account);
    pb.innerHTML = `<div class="kpi" id="pk">${['Liquidity', 'Positions', 'In range', 'Open orders'].map((l) => `<div><span>${l}</span><b class="skel">$000</b></div>`).join('')}</div><div class="plist" id="pl"><div class="panel empty"><span class="spin" style="margin:0 auto"></span></div></div><h2 class="sub">Limit orders</h2><div class="plist" id="ol"><div class="panel empty"><span class="spin" style="margin:0 auto"></span></div></div>`;
    const pools = await K.loadPools();
    const mine = [];
    for (const p of pools) {
      const ub = await K.loadUserBins(p, K.account).catch(() => []);
      if (!ub.length) continue;
      const ids = ub.map((b) => b.id); const lo = Math.min(...ids), hi = Math.max(...ids);
      const x = ub.reduce((s, b) => s + b.x, 0), y = ub.reduce((s, b) => s + b.y, 0);
      mine.push({ p, lo, hi, x, y, v: K.usdOf(p, y + x * p.price), inR: p.activeId >= lo && p.activeId <= hi });
    }
    const orders = await K.myOrders();
    const openOrders = orders.filter((o) => !o.closed);
    $('#pk').innerHTML = [['Liquidity', usd(mine.reduce((s, m) => s + m.v, 0))], ['Positions', String(mine.length)], ['In range', `${mine.filter((m) => m.inR).length} / ${mine.length}`], ['Open orders', String(openOrders.length)]].map(([l, v]) => `<div><span>${l}</span><b>${v}</b></div>`).join('');
    $('#pl').innerHTML = mine.map(({ p, lo, hi, x, y, v, inR }) => {
      const span = Math.max(hi - lo, 1), pad = span * 0.5, a = lo - pad, b = hi + pad;
      const L = ((lo - a) / (b - a)) * 100, Wd = ((hi - lo) / (b - a)) * 100, A = Math.min(100, Math.max(0, ((p.activeId - a) / (b - a)) * 100));
      return `<a class="panel pr" href="#/pool/${p.pair}"><div style="display:flex;gap:12px;align-items:center"><span class="pairi">${ti(p.X.symbol)}${ti(p.Y.symbol)}</span><div style="flex:1"><strong>${esc(p.X.symbol)} / ${esc(disp(p.Y))}</strong> <span class="pill ${inR ? 'g' : 'w'}" style="margin-left:6px"><span class="dot"></span>${inR ? 'In range' : 'Out of range'}</span><div class="rangebar"><i style="left:${L}%;width:${Wd}%"></i><em style="left:${A}%"></em></div></div></div>
        <div><span class="m">Value</span><b>${usd(v)}</b></div><div><span class="m">${esc(p.X.symbol)}</span><b>${num(x)}</b></div><div><span class="m">${esc(disp(p.Y))}</span><b>${num(y)}</b></div>
        <div><span class="m">Range</span><b>${num(priceFromId(lo, p.binStep, p.X.decimals, p.Y.decimals))}–${num(priceFromId(hi, p.binStep, p.X.decimals, p.Y.decimals))}</b></div></a>`;
    }).join('') || `<div class="panel empty"><h3>No positions yet</h3><p>Pick a pool and add liquidity to start earning swap fees.</p><a class="btn pri" href="#/pools">Browse pools</a></div>`;
    $('#ol').innerHTML = orders.map((o) => {
      const p = pools.find((q) => q.pair.toLowerCase() === o.pair.toLowerCase()); if (!p) return '';
      const t = o.side === 'sell' ? p.X : p.Y; const pr = priceFromId(o.binId, p.binStep, p.X.decimals, p.Y.decimals);
      const st = o.closed ? '<span class="pill">Closed</span>' : o.filled ? `<button class="btn pri" data-claim="${o.id}">Claim</button>` : `<button class="btn" data-cancel="${o.id}">Cancel</button>`;
      return `<div class="panel pr"><div style="display:flex;gap:12px;align-items:center"><span class="pairi">${ti(p.X.symbol)}${ti(p.Y.symbol)}</span><div><strong>#${o.id} · ${o.side === 'sell' ? 'Sell' : 'Buy'} ${esc(p.X.symbol)}</strong><div class="mut small">${esc(p.X.symbol)} / ${esc(disp(p.Y))}</div></div></div>
        <div><span class="m">Amount</span><b>${num(Number(fromUnits(o.amount, t.decimals, 8)))} ${esc(disp(t))}</b></div><div><span class="m">Price</span><b>${num(pr)}</b></div><div><span class="m">Status</span><b>${o.closed ? 'Closed' : o.filled ? 'Filled' : 'Open'}</b></div><div>${st}</div></div>`;
    }).join('') || `<div class="panel empty"><h3>No limit orders</h3><p>Open a pool and use the Limit order tab to buy or sell at an exact price.</p></div>`;
    pb.querySelectorAll('[data-claim]').forEach((b) => b.onclick = async () => { if (await runTx(b, 'Claim', () => K.claimLimit(b.dataset.claim))) render(); });
    pb.querySelectorAll('[data-cancel]').forEach((b) => b.onclick = async () => { if (await runTx(b, 'Cancel', () => K.cancelLimit(b.dataset.cancel))) render(); });
  };
  const off = K.onAccount(() => { if (!$('#pb')) return off(); render(); });
  render().catch((e) => { pb.innerHTML = `<div class="alert e">${esc(e.shortMessage || e.message)}</div>`; });
}
