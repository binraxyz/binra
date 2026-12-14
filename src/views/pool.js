import * as K from '../chain.js';
import { esc, ti, usd, num, $, disp, runTx, range, short, toast } from '../ui.js';
import { launching } from './common.js';
import { toUnits, fromUnits, weight, priceFromId, idFromPrice } from '../dlmm.js';
import { parseUnits } from 'viem';

const css = `
.pg{display:grid;grid-template-columns:minmax(0,1.45fr) minmax(360px,1fr);gap:18px;align-items:start}
@media(max-width:1020px){.pg{grid-template-columns:minmax(0,1fr)}}
.phd{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:18px;padding:30px 0 24px}
.phd h1{font-size:clamp(32px,4vw,46px);letter-spacing:-.035em;margin:0;line-height:1}
.phd .tags{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.pprice{text-align:right}.pprice b{display:block;font:600 clamp(28px,3vw,40px)/1 var(--mono);letter-spacing:-.03em}
.chart{padding:22px 22px 18px}
.chart-h{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
.chart-h h3{margin:0;font-size:16px}
.cv{position:relative;height:300px;margin-top:16px}
.cv canvas{width:100%;height:100%}
.tip{position:absolute;pointer-events:none;background:#0b1016f2;border:1px solid var(--line2);border-radius:12px;padding:10px 12px;font:12.5px/1.5 var(--mono);white-space:nowrap;transform:translate(-50%,-110%);display:none;z-index:2}
.axis{display:flex;justify-content:space-between;font:12px var(--mono);color:var(--mut);margin-top:10px}
.axis b{color:var(--ink)}
.zoom{display:flex;gap:6px}
.zoom button{min-width:40px;min-height:34px;border-radius:9px;border:1px solid var(--line);color:var(--mut);font:600 13px var(--mono)}
.zoom button.on{color:var(--ink);border-color:var(--line2);background:#ffffff08}
.tiles{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-top:18px}
.tiles>div{background:var(--bg1);border:1px solid var(--line);border-radius:14px;padding:12px 14px}
.tiles span{display:block;font-size:12px;color:var(--mut);margin-bottom:4px}
.tiles b{font:600 17px var(--mono)}
.tiles small{display:block;color:var(--mut);font-size:11.5px;margin-top:2px}
@media(max-width:700px){.tiles{grid-template-columns:repeat(2,minmax(0,1fr))}}
.act{padding:0 0 22px;position:sticky;top:90px}
.tabs{display:flex;gap:2px;padding:8px 10px 0;border-bottom:1px solid var(--line);overflow-x:auto}
.tabs button{padding:14px 12px;color:var(--mut);font-weight:600;font-size:14.5px;border-bottom:2px solid transparent;white-space:nowrap}
.tabs button.on{color:var(--ink);border-color:var(--y)}
.pane{padding:4px 22px 0}
.prev{display:flex;align-items:flex-end;gap:2px;height:74px;margin:14px 0 4px}
.prev i{flex:1;border-radius:2px 2px 0 0;min-height:2px}
.mm{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.mm>div{background:var(--bg1);border:1px solid var(--line);border-radius:14px;padding:10px 14px}
.mm span{display:block;font-size:12px;color:var(--mut)}
.mm b{font:600 16px var(--mono)}
.field.sm input{font-size:20px}
.flip{display:grid;place-items:center;width:42px;height:42px;margin:-8px auto;position:relative;z-index:1;border-radius:12px;background:var(--bg3);border:1px solid var(--line2);font-size:18px}
.flip:hover{border-color:#3a4859}
.step{display:flex;gap:8px;align-items:center}
.step button{width:44px;height:44px;border-radius:12px;border:1px solid var(--line2);font-size:20px;flex:none}
.olist{display:grid;gap:8px;margin-top:14px}
.oi{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:12px 14px;border-radius:14px;background:var(--bg1);border:1px solid var(--line);font-size:14px}
.oi .btn{min-height:36px;padding:0 14px;font-size:13px}
`;

export async function pool(view, addr) {
  view.innerHTML = `<style>${css}</style><div class="wrap" id="pw"></div>`;
  const W = $('#pw');
  if (!K.live()) { W.innerHTML = `<div class="ph"><div><h1>Pool</h1></div></div>${launching('Pools')}`; return; }

  let P, bins = [], fee = { total: 0, base: 0 }, act = {}, zoom = 40, sel = null, tab = 'add';
  try {
    P = await K.loadPool(addr);
  } catch {
    W.innerHTML = `<div class="ph"><div><h1>Pool not found</h1><p>No BINRA pool at ${esc(short(addr))} on this network.</p></div><a class="btn" href="#/pools">All pools</a></div>`;
    return;
  }
  const Y = disp(P.Y), X = disp(P.X);

  W.innerHTML = `
    <a href="#/pools" class="mut small" style="display:inline-block;margin-top:26px">← All pools</a>
    <div class="phd"><div style="display:flex;gap:16px;align-items:center"><span class="pairi">${ti(P.X.symbol, 'l')}${ti(P.Y.symbol, 'l')}</span><div><h1>${esc(X)} / ${esc(Y)}</h1>
      <div class="tags"><span class="pill">Bin step ${P.binStep}</span><span class="pill">Base fee ${P.baseFee.toFixed(2)}%</span><a class="pill" href="${K.addrUrl(P.pair)}" target="_blank" rel="noopener">${short(P.pair)} ↗</a></div></div></div>
      <div class="pprice"><b id="pp">${num(P.price)}</b><span class="mut small">${esc(Y)} per ${esc(X)}</span></div></div>
    <div class="pg">
      <div>
        <div class="panel chart"><div class="chart-h"><h3>Liquidity by bin</h3>
          <div class="leg" style="display:flex;gap:14px;font-size:12.5px;color:var(--mut)"><span><i style="display:inline-block;width:9px;height:9px;border-radius:2px;background:var(--y);margin-right:6px"></i>${esc(Y)}</span><span><i style="display:inline-block;width:9px;height:9px;border-radius:2px;background:var(--x);margin-right:6px"></i>${esc(X)}</span><span><i style="display:inline-block;width:9px;height:9px;border-radius:2px;background:var(--warn);margin-right:6px"></i>Selection</span></div>
          <div class="zoom" id="zm">${[20, 40, 60].map((z) => `<button data-z="${z}" class="${z === zoom ? 'on' : ''}">±${z}</button>`).join('')}</div></div>
          <div class="cv"><canvas id="bc" role="img" aria-label="Liquidity in each price bin around the current price"></canvas><div class="tip" id="tip"></div></div>
          <div class="axis" id="axl"></div>
          <div class="tiles" id="tl">${['Liquidity', 'Fee now', 'Volume, 24h', 'Fee APR'].map((l) => `<div><span>${l}</span><b class="skel">000.0</b></div>`).join('')}</div>
        </div>
      </div>
      <div class="panel act"><div class="tabs" id="tabs">${[['add', 'Add'], ['remove', 'Remove'], ['swap', 'Swap'], ['limit', 'Limit order'], ['orders', 'Orders']].map(([v, l]) => `<button data-v="${v}" class="${v === tab ? 'on' : ''}">${l}</button>`).join('')}</div><div class="pane" id="pane"></div></div>
    </div>`;

  /* ---------------- chart ---------------- */
  const cv = $('#bc'), tip = $('#tip'), ctx = cv.getContext('2d');
  let geo = [];
  function draw() {
    if (!cv.isConnected) return cro?.disconnect();
    const r = cv.getBoundingClientRect(); const d = Math.min(devicePixelRatio || 1, 2);
    cv.width = r.width * d; cv.height = r.height * d; ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.clearRect(0, 0, r.width, r.height);
    const vis = bins.filter((b) => Math.abs(b.k) <= zoom);
    if (!vis.length) return;
    const max = Math.max(...vis.map((b) => b.valueY), 1e-18);
    const bw = r.width / vis.length, gap = Math.min(2, bw * 0.18);
    geo = vis.map((b, i) => ({ b, x: i * bw, w: bw }));
    ctx.strokeStyle = '#1c2530'; ctx.lineWidth = 1;
    for (let g = 1; g <= 3; g++) { const y = r.height - (r.height * g) / 4; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(r.width, y); ctx.stroke(); }
    for (const { b, x, w } of geo) {
      const h = (b.valueY / max) * (r.height - 14);
      const inSel = sel && b.k >= sel[0] && b.k <= sel[1];
      const hy = b.valueY ? (b.y / b.valueY) * h : 0;
      ctx.globalAlpha = sel && !inSel ? 0.35 : 1;
      ctx.fillStyle = '#36f1b0'; ctx.fillRect(x + gap / 2, r.height - hy, w - gap, hy);
      ctx.fillStyle = '#7aa8ff'; ctx.fillRect(x + gap / 2, r.height - h, w - gap, h - hy);
      if (b.k === 0) { ctx.globalAlpha = 0.55; ctx.strokeStyle = '#f4f7fa'; ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.moveTo(x + w / 2, 0); ctx.lineTo(x + w / 2, r.height - h - 4); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1; ctx.strokeStyle = '#f4f7fa'; ctx.lineWidth = 1.5; ctx.strokeRect(x + gap / 2 + .75, r.height - h + .75, w - gap - 1.5, h - 1.5); ctx.lineWidth = 1; }
      if (inSel) { ctx.globalAlpha = 1; ctx.fillStyle = '#ffbe5c'; ctx.fillRect(x + gap / 2, r.height - 3, w - gap, 3); }
    }
    ctx.globalAlpha = 1;
    $("#axl").innerHTML = `<span>${num(vis[0].price)}</span><b>${num(P.price)} now</b><span>${num(vis.at(-1).price)}</span>`;
  }
  var cro = new ResizeObserver(draw); cro.observe(cv);
  cv.addEventListener('pointermove', (e) => {
    const r = cv.getBoundingClientRect(); const x = e.clientX - r.left;
    const g = geo.find((q) => x >= q.x && x < q.x + q.w); if (!g) { tip.style.display = 'none'; return; }
    tip.style.display = 'block'; tip.style.left = `${Math.min(Math.max(x, 90), r.width - 90)}px`; tip.style.top = `${e.clientY - r.top}px`;
    tip.innerHTML = `Bin ${g.b.k > 0 ? '+' : ''}${g.b.k} · ${num(g.b.price)} ${esc(Y)}<br><span style="color:var(--x)">${num(g.b.x)} ${esc(X)}</span> · <span style="color:var(--y)">${num(g.b.y)} ${esc(Y)}</span>`;
  });
  cv.addEventListener('pointerleave', () => { tip.style.display = 'none'; });
  $('#zm').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; zoom = +b.dataset.z; [...b.parentNode.children].forEach((x) => x.classList.toggle('on', x === b)); draw(); });

  async function refresh() {
    P = await K.loadPool(addr);
    $('#pp').textContent = num(P.price);
    bins = await K.loadBins(P, 60);
    fee = await K.feeNow(P).catch(() => fee);
    draw();
    const tvl = K.tvlUsd(P);
    const a = act[P.pair.toLowerCase()] || { vol: 0, fees: 0 };
    const apr = tvl ? (a.fees * (1 - P.protocolShare / 100) * 365) / tvl * 100 : 0;
    $('#tl').innerHTML = `<div><span>Liquidity</span><b>${usd(tvl)}</b><small>${num(P.rx)} ${esc(X)} · ${num(P.ry)} ${esc(Y)}</small></div>
      <div><span>Fee now</span><b>${fee.total.toFixed(2)}%</b><small>base ${fee.base.toFixed(2)}% + volatility</small></div>
      <div><span>Volume, 24h</span><b>${usd(a.vol)}</b><small>${a.swaps || 0} swaps</small></div>
      <div><span>Fee APR</span><b class="pos">${apr ? `${apr.toFixed(1)}%` : '—'}</b><small>${100 - P.protocolShare}% of fees to LPs</small></div>`;
  }
  await refresh();
  K.loadPools().then((ps) => K.activity24h(ps)).then((a) => { act = a; refresh(); }).catch(() => {});

  /* ---------------- panes ---------------- */
  const pane = $('#pane');
  const bal = async (t) => (K.account ? Number(fromUnits(await K.balanceOf(t), t.decimals, 8)) : null);
  const tokX = () => (P.X.symbol === 'WETH' && useNative ? { ...P.X, native: true, symbol: 'ETH' } : P.X);
  const tokY = () => (P.Y.symbol === 'WETH' && useNative ? { ...P.Y, native: true, symbol: 'ETH' } : P.Y);
  let useNative = true, shape = 'spot', width = 10, swapBuy = true, side = 'sell', limitId = null;
  const needWallet = (btn) => { if (!K.account) { btn.textContent = 'Connect wallet'; btn.dataset.connect = '1'; return true; } return false; };

  const panes = {
    async add() {
      sel = [-width, width]; draw();
      const ws = Array.from({ length: 2 * width + 1 }, (_, i) => weight(shape, i - width, width)); const mx = Math.max(...ws);
      pane.innerHTML = `
        <div class="lbl"><span>Shape</span></div>
        <div class="seg" id="sh">${[['spot', 'Spot'], ['curve', 'Curve'], ['bidask', 'Bid-Ask']].map(([v, l]) => `<button data-v="${v}" class="${v === shape ? 'on' : ''}">${l}</button>`).join('')}</div>
        <div class="lbl"><span>Range</span><span class="mono">${2 * width + 1} bins</span></div>
        <input type="range" id="wd" min="0" max="60" value="${width}" aria-label="Range half-width in bins">
        <div class="prev">${ws.map((w, i) => { const k = i - width; return `<i style="height:${(w / mx) * 100}%;background:${k < 0 ? 'var(--y)' : k > 0 ? 'var(--x)' : '#f4f7fa'}"></i>`; }).join('')}</div>
        <div class="mm"><div><span>Min price</span><b>${num(priceFromId(P.activeId - width, P.binStep, P.X.decimals, P.Y.decimals))}</b></div><div><span>Max price</span><b>${num(priceFromId(P.activeId + width, P.binStep, P.X.decimals, P.Y.decimals))}</b></div></div>
        <div class="lbl"><span>${esc(X)} · goes to bins above the price</span><button data-max="x">Max <span id="bx"></span></button></div>
        <div class="field sm"><input id="ax" inputmode="decimal" placeholder="0.0" aria-label="${esc(X)} amount">${ti(P.X.symbol, 's')}<b>${esc(X)}</b></div>
        <div class="lbl"><span>${esc(Y)} · goes to bins below the price</span><button data-max="y">Max <span id="by"></span></button></div>
        <div class="field sm"><input id="ay" inputmode="decimal" placeholder="0.0" aria-label="${esc(Y)} amount">${ti(P.Y.symbol, 's')}<b>${esc(Y)}</b></div>
        ${P.X.symbol === 'WETH' || P.Y.symbol === 'WETH' ? `<label class="check" style="margin-top:14px"><input type="checkbox" id="nat" ${useNative ? 'checked' : ''}> Pay with ETH instead of WETH</label>` : ''}
        <div class="rows" id="as" style="margin:16px 0"></div>
        <button class="btn pri full lg" id="go">Add liquidity</button>
        <p class="note" style="margin-top:12px">One transaction (plus a one-time approval per token). Your position earns on every swap that crosses its bins. Withdraw any time.</p>`;
      range($('#wd'));
      $('#sh').onclick = (e) => { const b = e.target.closest('button'); if (b) { shape = b.dataset.v; panes.add(); } };
      $('#wd').oninput = (e) => { width = +e.target.value; panes.add(); };
      const nat = $('#nat'); if (nat) nat.onchange = () => { useNative = nat.checked; panes.add(); };
      const bx = await bal(tokX()), by = await bal(tokY());
      if (bx != null) { $('#bx').textContent = num(bx); $('#by').textContent = num(by); }
      pane.querySelectorAll('[data-max]').forEach((b) => b.onclick = () => { const isX = b.dataset.max === 'x'; const v = isX ? bx : by; if (v != null) { $(isX ? '#ax' : '#ay').value = String(isX && tokX().native ? Math.max(0, v - 0.002) : v); summary(); } });
      const summary = () => {
        const x = parseFloat($('#ax').value) || 0, y = parseFloat($('#ay').value) || 0;
        const v = K.usdOf(P, y + x * P.price);
        $('#as').innerHTML = x || y ? `<div><span>Deposit value</span><b class="mono">${usd(v)}</b></div><div><span>Bins</span><b class="mono">${x ? width + 1 : 0} ${esc(X)} · ${y ? width + 1 : 0} ${esc(Y)}</b></div>` : '';
      };
      $('#ax').oninput = summary; $('#ay').oninput = summary;
      const go = $('#go');
      if (needWallet(go)) return;
      go.onclick = async () => {
        let ax, ay;
        try { ax = toUnits($('#ax').value || '0', P.X.decimals); ay = toUnits($('#ay').value || '0', P.Y.decimals); } catch { return toast('Enter valid amounts', '', 'w'); }
        if (!ax && !ay) return toast('Enter an amount', '', 'w');
        const h = await runTx(go, 'Deposit', (step) => K.addLiquidity(P, ax, ay, shape, width, useNative, step));
        if (h) { await refresh(); panes.add(); }
      };
    },

    async remove() {
      sel = null; draw();
      if (!K.account) { pane.innerHTML = `<div class="empty" style="padding:40px 0"><p>Connect a wallet to see your position.</p><button class="btn pri" data-connect>Connect wallet</button></div>`; return; }
      pane.innerHTML = `<div class="empty" style="padding:30px 0"><span class="spin" style="margin:0 auto"></span></div>`;
      const ub = await K.loadUserBins(P, K.account);
      if (!ub.length) { pane.innerHTML = `<div class="empty" style="padding:40px 0"><h3>No position here</h3><p>Add liquidity to start earning fees in this pool.</p><button class="btn" id="toadd">Add liquidity</button></div>`; $('#toadd').onclick = () => setTab('add'); return; }
      const ids = ub.map((b) => b.id); const lo = Math.min(...ids), hi = Math.max(...ids);
      sel = [lo - P.activeId, hi - P.activeId]; draw();
      const sx = ub.reduce((s, b) => s + b.x, 0), sy = ub.reduce((s, b) => s + b.y, 0);
      const inR = P.activeId >= lo && P.activeId <= hi;
      pane.innerHTML = `
        <div class="lbl"><span>Your position</span><span class="pill ${inR ? 'g' : 'w'}"><span class="dot"></span>${inR ? 'In range' : 'Out of range'}</span></div>
        <div class="mm"><div><span>${esc(X)}</span><b>${num(sx)}</b></div><div><span>${esc(Y)}</span><b>${num(sy)}</b></div></div>
        <div class="rows" style="margin-top:12px"><div><span>Value</span><b class="mono">${usd(K.usdOf(P, sy + sx * P.price))}</b></div><div><span>Bins</span><b class="mono">${ub.length}</b></div><div><span>Range</span><b class="mono">${num(priceFromId(lo, P.binStep, P.X.decimals, P.Y.decimals))} – ${num(priceFromId(hi, P.binStep, P.X.decimals, P.Y.decimals))}</b></div></div>
        <div class="lbl"><span>Withdraw</span><b class="mono" id="rp" style="color:var(--ink)">100%</b></div>
        <input type="range" id="rr" min="1" max="100" value="100" aria-label="Percent to withdraw">
        <div class="seg" id="rq" style="margin:10px 0 18px">${[25, 50, 75, 100].map((v) => `<button data-v="${v}" class="${v === 100 ? 'on' : ''}">${v}%</button>`).join('')}</div>
        <button class="btn pri full lg" id="go">Withdraw</button>`;
      const rr = $('#rr'); range(rr);
      const setP = (v) => { rr.value = v; rr.dispatchEvent(new Event('input')); };
      rr.addEventListener('input', () => { $('#rp').textContent = `${rr.value}%`; [...$('#rq').children].forEach((b) => b.classList.toggle('on', +b.dataset.v === +rr.value)); });
      $('#rq').onclick = (e) => { const b = e.target.closest('button'); if (b) setP(b.dataset.v); };
      $('#go').onclick = async () => { const h = await runTx($('#go'), 'Withdrawal', (step) => K.removeLiquidity(P, ub, +rr.value, step)); if (h) { await refresh(); panes.remove(); } };
    },

    async swap() {
      sel = null; draw();
      const tin = swapBuy ? tokY() : tokX(), tout = swapBuy ? tokX() : tokY();
      pane.innerHTML = `
        <div class="lbl"><span>You pay</span><button id="mx">Balance <span id="bi">—</span></button></div>
        <div class="field"><input id="si" inputmode="decimal" placeholder="0" aria-label="Amount to pay"><span class="tokbtn">${ti(tin.symbol, 's')}${esc(disp(tin))}</span></div>
        <button class="flip" id="fl" aria-label="Switch direction">↓</button>
        <div class="lbl" style="margin-top:6px"><span>You receive</span></div>
        <div class="field"><input id="so" readonly placeholder="0" aria-label="Amount to receive"><span class="tokbtn">${ti(tout.symbol, 's')}${esc(disp(tout))}</span></div>
        <div class="rows" id="sr" style="margin:16px 0"></div>
        <button class="btn pri full lg" id="go">Swap</button>`;
      const b = await bal(tin); if (b != null) $('#bi').textContent = num(b);
      $('#mx').onclick = () => { if (b != null) { $('#si').value = String(tin.native ? Math.max(0, b - 0.002) : b); q(); } };
      $('#fl').onclick = () => { swapBuy = !swapBuy; panes.swap(); };
      let last = null, seq = 0;
      const q = async () => {
        const my = ++seq; last = null;
        let amt; try { amt = toUnits($('#si').value || '0', tin.decimals); } catch { return; }
        if (!amt) { $('#so').value = ''; $('#sr').innerHTML = ''; return; }
        $('#sr').innerHTML = '<div><span>Finding the best route…</span></div>';
        try {
          const r = await K.quote(tin, tout, amt); if (my !== seq) return;
          last = { amt, r };
          const out = Number(fromUnits(r.out, tout.decimals, 8)); const inn = Number($('#si').value);
          $('#so').value = num(out);
          const px = swapBuy ? inn / out : out / inn;
          $('#sr').innerHTML = `<div><span>Price</span><b class="mono">${num(px)} ${esc(Y)}</b></div><div><span>Price impact</span><b class="mono ${r.impact > 2 ? 'neg' : ''}">${r.impact.toFixed(2)}%</b></div><div><span>Fee</span><b class="mono">${r.fee.toFixed(2)}%</b></div><div><span>Minimum received</span><b class="mono">${num(out * (1 - K.cfg.slippageBps / 1e4))} ${esc(disp(tout))}</b></div>`;
        } catch (e) { if (my === seq) $('#sr').innerHTML = `<div class="alert e">${esc(e.shortMessage || 'No route for this amount.')}</div>`; }
      };
      let tmo; $('#si').oninput = () => { clearTimeout(tmo); tmo = setTimeout(q, 250); };
      const go = $('#go'); if (needWallet(go)) return;
      go.onclick = async () => { if (!last) return toast('Enter an amount', '', 'w'); const h = await runTx(go, 'Swap', (step) => K.swap(tin, tout, last.amt, last.r, step)); if (h) { await refresh(); panes.swap(); } };
    },

    async limit() {
      if (limitId == null || (side === 'sell' ? limitId <= P.activeId : limitId >= P.activeId)) limitId = P.activeId + (side === 'sell' ? 5 : -5);
      sel = [limitId - P.activeId, limitId - P.activeId]; draw();
      const price = priceFromId(limitId, P.binStep, P.X.decimals, P.Y.decimals);
      const tin = side === 'sell' ? P.X : P.Y;
      pane.innerHTML = `
        <div class="seg acc" id="sd" style="margin-top:16px">${[['buy', `Buy ${esc(X)}`], ['sell', `Sell ${esc(X)}`]].map(([v, l]) => `<button data-v="${v}" class="${v === side ? 'on' : ''}">${l}</button>`).join('')}</div>
        <div class="lbl"><span>Limit price, ${esc(Y)} per ${esc(X)}</span><span class="mono ${side === 'sell' ? 'pos' : 'neg'}">${(price / P.price * 100 - 100).toFixed(2)}% vs market</span></div>
        <div class="step"><button id="dn" aria-label="Lower price by one bin">−</button><div class="field sm" style="flex:1"><input id="lp" inputmode="decimal" value="${num(price).replace(/,/g, '')}" aria-label="Limit price"></div><button id="up" aria-label="Raise price by one bin">+</button></div>
        <div class="lbl"><span>${side === 'sell' ? `${esc(X)} to sell` : `${esc(Y)} to spend`}</span><button id="mx">Balance <span id="bi">—</span></button></div>
        <div class="field sm"><input id="la" inputmode="decimal" placeholder="0.0" aria-label="Order amount">${ti(tin.symbol, 's')}<b>${esc(disp(tin))}</b></div>
        <div class="rows" id="ls" style="margin:16px 0"></div>
        <button class="btn pri full lg" id="go">Place ${side} order</button>
        <p class="note" style="margin-top:12px">Your tokens sit in one bin at this exact price. When the market crosses it the order fills; until then it earns swap fees. Cancel any time before it fills.</p>`;
      $('#sd').onclick = (e) => { const b = e.target.closest('button'); if (b) { side = b.dataset.v; limitId = null; panes.limit(); } };
      const clamp = (id) => (side === 'sell' ? Math.max(id, P.activeId + 1) : Math.min(id, P.activeId - 1));
      $('#up').onclick = () => { limitId = clamp(limitId + 1); panes.limit(); };
      $('#dn').onclick = () => { limitId = clamp(limitId - 1); panes.limit(); };
      $('#lp').onchange = (e) => { const v = parseFloat(e.target.value); if (v > 0) { limitId = clamp(idFromPrice(v, P.binStep, P.X.decimals, P.Y.decimals)); panes.limit(); } };
      const b = await bal(tin); if (b != null) $('#bi').textContent = num(b);
      $('#mx').onclick = () => { if (b != null) { $('#la').value = String(b); sum(); } };
      const sum = () => { const a = parseFloat($('#la').value) || 0; $('#ls').innerHTML = a ? `<div><span>You receive when filled</span><b class="mono">${side === 'sell' ? `${num(a * price)} ${esc(Y)}` : `${num(a / price)} ${esc(X)}`}</b></div><div><span>Fill bin</span><b class="mono">${limitId - P.activeId > 0 ? '+' : ''}${limitId - P.activeId}</b></div><div><span>Trading fee</span><b class="mono pos">none, you earn it</b></div>` : ''; };
      $('#la').oninput = sum;
      const go = $('#go'); if (needWallet(go)) return;
      go.onclick = async () => {
        let amt; try { amt = toUnits($('#la').value || '0', tin.decimals); } catch { return toast('Enter a valid amount', '', 'w'); }
        if (!amt) return toast('Enter an amount', '', 'w');
        const h = await runTx(go, 'Limit order', (step) => K.placeLimit(P, side, limitId, amt, step));
        if (h) { await refresh(); setTab('orders'); }
      };
    },

    async orders() {
      sel = null; draw();
      if (!K.account) { pane.innerHTML = `<div class="empty" style="padding:40px 0"><p>Connect a wallet to see your orders in this pool.</p><button class="btn pri" data-connect>Connect wallet</button></div>`; return; }
      pane.innerHTML = `<div class="empty" style="padding:30px 0"><span class="spin" style="margin:0 auto"></span></div>`;
      const os = await K.myOrders(P.pair);
      if (!os.length) { pane.innerHTML = `<div class="empty" style="padding:40px 0"><h3>No orders yet</h3><p>Place a limit order to buy or sell at an exact price.</p><button class="btn" id="tol">New limit order</button></div>`; $('#tol').onclick = () => setTab('limit'); return; }
      pane.innerHTML = `<div class="olist">${os.map((o) => {
        const t = o.side === 'sell' ? P.X : P.Y; const pr = priceFromId(o.binId, P.binStep, P.X.decimals, P.Y.decimals);
        const st = o.closed ? '<span class="pill">Closed</span>' : o.filled ? `<button class="btn pri" data-claim="${o.id}">Claim</button>` : `<button class="btn" data-cancel="${o.id}">Cancel</button>`;
        return `<div class="oi"><div><b>#${o.id} · ${o.side === 'sell' ? 'Sell' : 'Buy'} ${esc(X)}</b><div class="mut small mono">${num(Number(fromUnits(o.amount, t.decimals, 8)))} ${esc(disp(t))} @ ${num(pr)}</div></div>${st}</div>`;
      }).join('')}</div>`;
      pane.querySelectorAll('[data-claim]').forEach((b) => b.onclick = async () => { if (await runTx(b, 'Claim', () => K.claimLimit(b.dataset.claim))) panes.orders(); });
      pane.querySelectorAll('[data-cancel]').forEach((b) => b.onclick = async () => { if (await runTx(b, 'Cancel', () => K.cancelLimit(b.dataset.cancel))) { await refresh(); panes.orders(); } });
    },
  };

  const setTab = (v) => { tab = v; [...$('#tabs').children].forEach((x) => x.classList.toggle('on', x.dataset.v === v)); panes[v]().catch((e) => { pane.innerHTML = `<div class="alert e" style="margin-top:16px">${esc(e.shortMessage || e.message)}</div>`; }); };
  $('#tabs').onclick = (e) => { const b = e.target.closest('button'); if (b) setTab(b.dataset.v); };
  setTab(tab);
  const off = K.onAccount(() => { if (!$('#pane')) return off(); setTab(tab); });
  const iv = setInterval(() => { if (!$('#bc')) return clearInterval(iv); refresh().catch(() => {}); }, 20000);
  void parseUnits;
}
