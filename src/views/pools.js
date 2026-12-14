import { live, loadPools, tvlUsd, activity24h } from '../chain.js';
import { esc, ti, usd, num, $, disp } from '../ui.js';
import { launching } from './common.js';

const css = `
.ptools{display:flex;flex-wrap:wrap;gap:10px;margin-bottom:14px}
.ptools .field{flex:1;min-width:240px;padding:4px 14px}
.ptools .field input{font:500 16px/1.2 "Geist",system-ui,sans-serif;letter-spacing:0;min-height:44px}
.pc{display:flex;align-items:center;gap:14px}
.pc b{display:block;font-size:15.5px}
.pc small{color:var(--mut);font-size:12.5px}
.bar{height:4px;border-radius:4px;background:var(--line);margin-top:6px;overflow:hidden;width:90px;margin-left:auto}
.bar i{display:block;height:100%;background:linear-gradient(90deg,var(--y),var(--x))}
.apr{color:var(--y)}
`;

export async function pools(view) {
  view.innerHTML = `<style>${css}</style><div class="wrap">
    <div class="ph"><div><h1>Pools</h1><p>Every BINRA pool on Robinhood Chain, read live from the contracts. Open one to see its bins, add liquidity, swap or place a limit order.</p></div><a class="btn pri arrow" href="#/create">Create a pool</a></div>
    <div id="pbody"></div></div>`;
  const body = $('#pbody');
  if (!live()) { body.innerHTML = launching('Pools'); return; }

  body.innerHTML = `<div class="kpi" id="pk">${['Total liquidity', 'Volume, 24h', 'Fees, 24h', 'Pools'].map((l) => `<div><span>${l}</span><b class="skel">$00.0K</b></div>`).join('')}</div>
    <div class="ptools"><div class="field"><input id="q" placeholder="Search a stock, ticker or pool address" aria-label="Search pools"></div>
    <div class="seg" id="qf" style="min-width:230px"><button data-v="all" class="on">All</button><button data-v="USDG">USDG</button><button data-v="WETH">ETH</button></div></div>
    <div class="panel flat scroll"><table class="tbl"><thead><tr>
      <th>Pool</th><th data-k="price">Price</th><th data-k="tvl" class="on">Liquidity ↓</th><th data-k="vol">Volume 24h</th><th data-k="fees">Fees 24h</th><th data-k="apr">Fee APR</th><th data-k="binStep">Bin step</th></tr></thead>
      <tbody id="pt">${Array.from({ length: 6 }, () => `<tr><td><span class="skel">NVDA / USDG pool</span></td>${'<td><span class="skel">000.00</span></td>'.repeat(6)}</tr>`).join('')}</tbody></table></div>`;

  let rows = [], q = '', f = 'all', sort = 'tvl', dir = -1;
  try {
    const ps = await loadPools();
    rows = ps.map((p) => ({ p, price: p.price, tvl: tvlUsd(p), vol: 0, fees: 0, apr: 0, binStep: p.binStep }));
    render();
    const act = await activity24h(ps).catch(() => ({}));
    rows.forEach((r) => { const a = act[r.p.pair.toLowerCase()]; if (a) { r.vol = a.vol; r.fees = a.fees; r.apr = r.tvl ? (a.fees * (1 - r.p.protocolShare / 100) * 365) / r.tvl * 100 : 0; } });
  } catch (e) {
    $('#pt').innerHTML = `<tr><td colspan="7"><div class="alert e">Could not read pools from the network. ${esc(e.shortMessage || e.message || '')}</div></td></tr>`;
    return;
  }
  render();

  function render() {
    if (!$('#pk')) return;
    const tvl = rows.reduce((s, r) => s + r.tvl, 0), vol = rows.reduce((s, r) => s + r.vol, 0), fees = rows.reduce((s, r) => s + r.fees, 0);
    $('#pk').innerHTML = [['Total liquidity', usd(tvl)], ['Volume, 24h', usd(vol)], ['Fees, 24h', usd(fees)], ['Pools', String(rows.length)]].map(([l, v]) => `<div><span>${l}</span><b>${v}</b></div>`).join('');
    const max = Math.max(1, ...rows.map((r) => r.tvl));
    const list = rows.filter((r) => (f === 'all' || r.p.Y.symbol === f) && `${r.p.X.symbol} ${r.p.X.name} ${r.p.Y.symbol} ${r.p.pair}`.toLowerCase().includes(q))
      .sort((a, b) => (a[sort] - b[sort]) * dir);
    $('#pt').innerHTML = list.map((r) => `<tr data-a="${r.p.pair}">
      <td><div class="pc"><span class="pairi">${ti(r.p.X.symbol)}${ti(r.p.Y.symbol)}</span><span><b>${esc(disp(r.p.X))} / ${esc(disp(r.p.Y))}</b><small>${esc(r.p.X.name || '')} · ${r.p.baseFee.toFixed(2)}% base fee</small></span></div></td>
      <td>${num(r.price)}<div class="mut small">${esc(disp(r.p.Y))}</div></td>
      <td>${usd(r.tvl)}<div class="bar"><i style="width:${(r.tvl / max) * 100}%"></i></div></td>
      <td>${usd(r.vol)}</td><td>${usd(r.fees)}</td><td class="apr">${r.apr ? `${r.apr.toFixed(1)}%` : '—'}</td><td>${r.binStep}</td></tr>`).join('')
      || `<tr><td colspan="7"><div class="empty"><h3>No pools match</h3><p>Try another ticker, or open the first pool for it.</p><a class="btn pri" href="#/create">Create a pool</a></div></td></tr>`;
  }

  $('#q').addEventListener('input', (e) => { q = e.target.value.toLowerCase().trim(); render(); });
  $('#qf').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; f = b.dataset.v; [...b.parentNode.children].forEach((x) => x.classList.toggle('on', x === b)); render(); });
  view.querySelector('thead').addEventListener('click', (e) => {
    const th = e.target.closest('th[data-k]'); if (!th) return;
    if (sort === th.dataset.k) dir = -dir; else { sort = th.dataset.k; dir = -1; }
    view.querySelectorAll('th[data-k]').forEach((x) => { x.classList.toggle('on', x === th); x.textContent = x.textContent.replace(/ [↑↓]$/, '') + (x === th ? (dir < 0 ? ' ↓' : ' ↑') : ''); });
    render();
  });
  $('#pt').addEventListener('click', (e) => { const tr = e.target.closest('tr[data-a]'); if (tr) location.hash = `#/pool/${tr.dataset.a}`; });
}
