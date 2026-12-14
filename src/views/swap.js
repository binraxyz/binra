import * as K from '../chain.js';
import { esc, ti, num, $, disp, runTx, pickToken, toast } from '../ui.js';
import { launching } from './common.js';
import { toUnits, fromUnits } from '../dlmm.js';

const css = `
.sw{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,460px) minmax(0,1fr);padding-top:56px}
.sw>.panel{grid-column:2}
.sw h1{font-size:clamp(34px,4vw,48px);letter-spacing:-.035em;margin:0 0 6px;line-height:1}
.sw .hd{display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:18px;grid-column:2}
.box{background:var(--bg1);border:1px solid var(--line);border-radius:18px;padding:16px}
.box .bt{display:flex;justify-content:space-between;font-size:13px;color:var(--mut);margin-bottom:6px}
.box .row{display:flex;align-items:center;gap:12px}
.box input{flex:1;border:0;background:none;outline:none;font:500 34px/1.2 var(--mono);letter-spacing:-.03em;min-height:52px}
.box input::placeholder{color:#3a4654}
.box .bot{display:flex;justify-content:space-between;font-size:13px;color:var(--mut);margin-top:4px}
.box .bot button{color:var(--y);font-weight:600;font-size:13px}
.flip2{display:grid;place-items:center;width:46px;height:46px;margin:-14px auto;position:relative;z-index:1;border-radius:14px;background:var(--bg3);border:4px solid var(--bg2);font-size:18px;transition:transform .2s}
.flip2:hover{transform:rotate(180deg)}
.route{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:13px}
.route i{color:var(--mut);font-style:normal}
.slip{display:flex;gap:6px}.slip button{padding:6px 10px;border-radius:9px;border:1px solid var(--line);font:600 12.5px var(--mono);color:var(--mut)}.slip button.on{color:var(--ink);border-color:var(--y)}
@media(max-width:700px){.sw{grid-template-columns:minmax(0,1fr)}.sw>.panel,.sw .hd{grid-column:1}}
`;

export async function swap(view) {
  view.innerHTML = `<style>${css}</style><div class="wrap"><div class="sw">
    <div class="hd"><div><h1>Swap</h1><p class="mut" style="margin:0">Best route across BINRA pools.</p></div><div class="slip" id="sl" aria-label="Slippage tolerance">${[10, 50, 100].map((b) => `<button data-b="${b}" class="${b === K.cfg.slippageBps ? 'on' : ''}">${b / 100}%</button>`).join('')}</div></div>
    <div class="panel pad" id="sb"></div></div></div>`;
  if (!K.live()) { $('#sb').outerHTML = `<div style="grid-column:2">${launching('Swaps')}</div>`; return; }
  $('#sl').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; K.cfg.slippageBps = +b.dataset.b; [...b.parentNode.children].forEach((x) => x.classList.toggle('on', x === b)); quote(); };

  let tin = { ...K.tokenBy('USDG') }, tout = { ...K.tokenBy('NVDA') }, last = null, seq = 0;
  const box = $('#sb');
  box.innerHTML = `
    <div class="box"><div class="bt"><span>You pay</span></div><div class="row"><input id="ai" inputmode="decimal" placeholder="0" aria-label="Amount to pay"><button class="tokbtn sel" id="ti"></button></div><div class="bot"><span id="vi"></span><button id="bi"></button></div></div>
    <button class="flip2" id="fl" aria-label="Switch tokens">↓</button>
    <div class="box"><div class="bt"><span>You receive</span></div><div class="row"><input id="ao" readonly placeholder="0" aria-label="Amount to receive"><button class="tokbtn sel" id="to"></button></div><div class="bot"><span id="vo"></span><span id="bo"></span></div></div>
    <div class="rows" id="sr" style="margin:18px 4px"></div>
    <button class="btn pri full lg" id="go">Swap</button>`;

  const paint = async () => {
    $('#ti').innerHTML = `${ti(tin.symbol, 's')}${esc(disp(tin))}`;
    $('#to').innerHTML = `${ti(tout.symbol, 's')}${esc(disp(tout))}`;
    $('#bi').textContent = ''; $('#bo').textContent = '';
    const go = $('#go');
    if (!K.account) { go.textContent = 'Connect wallet'; go.dataset.connect = '1'; return; }
    delete go.dataset.connect; go.textContent = 'Swap';
    const [a, b] = await Promise.all([K.balanceOf(tin), K.balanceOf(tout)]);
    const fa = Number(fromUnits(a, tin.decimals, 8));
    $('#bi').textContent = `Balance ${num(fa)}`;
    $('#bi').onclick = () => { $('#ai').value = String(tin.native ? Math.max(0, fa - 0.002) : fa); quote(); };
    $('#bo').textContent = `Balance ${num(Number(fromUnits(b, tout.decimals, 8)))}`;
  };

  async function quote() {
    const my = ++seq; last = null;
    let amt; try { amt = toUnits($('#ai').value || '0', tin.decimals); } catch { return; }
    if (!amt) { $('#ao').value = ''; $('#sr').innerHTML = ''; return; }
    $('#sr').innerHTML = '<div><span>Finding the best route…</span></div>';
    try {
      const r = await K.quote(tin, tout, amt); if (my !== seq) return;
      last = { amt, r };
      const out = Number(fromUnits(r.out, tout.decimals, 8)), inn = Number($('#ai').value);
      $('#ao').value = num(out);
      const route = r.q.route.map((a) => K.tokenAt(a)).map((t, i, arr) => `${ti(t?.symbol || '?', 's')}<b>${esc(t ? disp(t) : '?')}</b>${i < arr.length - 1 ? `<i>→ ${r.q.binSteps[i]} bps →</i>` : ''}`).join('');
      $('#sr').innerHTML = `<div><span>Rate</span><b class="mono">1 ${esc(disp(tin))} = ${num(out / inn)} ${esc(disp(tout))}</b></div>
        <div><span>Price impact</span><b class="mono ${r.impact > 2 ? 'neg' : ''}">${r.impact.toFixed(2)}%</b></div>
        <div><span>Fee</span><b class="mono">${r.fee.toFixed(2)}%</b></div>
        <div><span>Minimum received</span><b class="mono">${num(out * (1 - K.cfg.slippageBps / 1e4))} ${esc(disp(tout))}</b></div>
        <div><span>Route</span><span class="route">${route}</span></div>`;
    } catch (e) { if (my === seq) $('#sr').innerHTML = `<div class="alert w">${esc(e.shortMessage || e.message)}</div>`; }
  }

  let t; $('#ai').oninput = () => { clearTimeout(t); t = setTimeout(quote, 250); };
  $('#fl').onclick = () => { [tin, tout] = [tout, tin]; $('#ai').value = $('#ao').value.replace(/,/g, ''); paint(); quote(); };
  $('#ti').onclick = () => pickToken((x) => { if (x.symbol === disp(tout)) [tin, tout] = [tout, tin]; else tin = x; paint(); quote(); });
  $('#to').onclick = () => pickToken((x) => { if (x.symbol === disp(tin)) [tin, tout] = [tout, tin]; else tout = x; paint(); quote(); });
  $('#go').onclick = async (e) => {
    if (e.currentTarget.dataset.connect) return;
    if (!last) return toast('Enter an amount', '', 'w');
    const h = await runTx($('#go'), 'Swap', (step) => K.swap(tin, tout, last.amt, last.r, step));
    if (h) { $('#ai').value = ''; $('#ao').value = ''; $('#sr').innerHTML = ''; paint(); }
  };
  const off = K.onAccount(() => { if (!$('#sb')) return off(); paint(); });
  paint();
}
