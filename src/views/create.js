import * as K from '../chain.js';
import { esc, ti, num, $, disp, runTx, pickToken, toast } from '../ui.js';
import { launching } from './common.js';
import { idFromPrice, priceFromId } from '../dlmm.js';
import { isAddress, erc20Abi } from 'viem';

const css = `
.cr{display:grid;grid-template-columns:minmax(0,560px) minmax(0,1fr);gap:28px;align-items:start}
@media(max-width:980px){.cr{grid-template-columns:minmax(0,1fr)}}
.steps-list{display:grid;gap:14px}
.steps-list>div{display:flex;gap:14px}
.steps-list b{display:grid;place-items:center;width:30px;height:30px;border-radius:9px;background:var(--bg3);border:1px solid var(--line2);font:600 13px var(--mono);color:var(--y);flex:none}
.steps-list p{margin:3px 0 0;color:var(--ink2)}
.bsg{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:6px}
.bsg button{min-height:52px;border-radius:12px;border:1px solid var(--line);background:var(--bg1);font:600 14px var(--mono);display:grid;place-items:center;line-height:1.1}
.bsg button small{font:500 10.5px inherit;color:var(--mut)}
.bsg button.on{border-color:var(--y);background:#36f1b010;color:var(--y)}
.bsg button:disabled{opacity:.35}
@media(max-width:520px){.bsg{grid-template-columns:repeat(4,minmax(0,1fr))}}
`;

const STEPS = [1, 2, 5, 10, 15, 20, 25, 50, 80, 100, 125, 200];

export async function create(view) {
  view.innerHTML = `<style>${css}</style><div class="wrap">
    <div class="ph"><div><h1>Create a pool</h1><p>Open a market for any Robinhood Chain token against USDG or ETH. One pool per token, quote asset and bin step.</p></div></div>
    <div class="cr"><div id="cf"></div>
    <div class="panel pad"><h3 style="margin:0 0 18px">How it works</h3><div class="steps-list">
      <div><b>1</b><div><strong>Pick the token and quote</strong><p>Stock tokens are listed; any ERC-20 can be pasted by address.</p></div></div>
      <div><b>2</b><div><strong>Choose a bin step</strong><p>Smaller steps suit steady prices; larger ones suit fast movers. It also sets the base fee.</p></div></div>
      <div><b>3</b><div><strong>Set the opening price</strong><p>BINRA compares it with the deepest existing BINRA market for the pair. From a 2% gap it warns you; from 10% it asks you to confirm, because the first liquidity would be traded away at that gap.</p></div></div>
      <div><b>4</b><div><strong>Add the first liquidity</strong><p>Creating a pool adds no funds. You land on the pool page to deposit.</p></div></div>
    </div></div></div></div>`;
  if (!K.live()) { $('#cf').innerHTML = launching('Pool creation'); return; }

  let X = { ...K.tokenBy('NVDA') }, Q = 'USDG', step = 20, open = [];
  try { open = await K.openBinSteps(); } catch {}
  $('#cf').innerHTML = `<div class="panel pad">
    <div class="lbl" style="margin-top:0"><span>Token</span><button id="paste">Paste address</button></div>
    <button class="tokbtn sel" id="tk" style="width:100%;justify-content:flex-start;min-height:54px;border-radius:16px;padding-left:12px"></button>
    <div id="pa" hidden><div class="field" style="margin-top:10px;padding:4px 14px"><input id="pai" class="mono" placeholder="0x…" style="font:500 15px var(--mono)" aria-label="Token address"></div></div>
    <div class="lbl"><span>Quote asset</span></div>
    <div class="seg" id="qs"><button data-v="USDG" class="on">${ti('USDG', 's')} USDG</button><button data-v="WETH">${ti('ETH', 's')} ETH</button></div>
    <div class="lbl"><span>Bin step</span><span id="bsd" class="mono"></span></div>
    <div class="bsg" id="bs">${STEPS.map((s) => `<button data-v="${s}" ${open.includes(s) ? '' : 'disabled'} class="${s === step ? 'on' : ''}">${s}<small>${(s / 100).toFixed(2)}%</small></button>`).join('')}</div>
    <div class="lbl"><span>Opening price</span><span id="qu"></span></div>
    <div class="field"><input id="pr" inputmode="decimal" placeholder="0.00" aria-label="Opening price"></div>
    <div id="chk" style="margin-top:12px"></div>
    <label class="check" id="cfw" hidden style="margin-top:12px"><input type="checkbox" id="cfm"> I understand the gap and want this opening price</label>
    <button class="btn pri full lg" id="go" style="margin-top:18px">Create pool</button></div>`;

  let ref = null, exists = null;
  const paint = async () => {
    $('#tk').innerHTML = `${ti(X.symbol, '')}<span style="text-align:left"><b style="display:block">${esc(X.symbol)}</b><small class="mut">${esc(X.name || X.address)}</small></span>`;
    $('#qu').textContent = `${disp(K.tokenBy(Q))} per ${X.symbol}`;
    $('#bsd').textContent = `${(step / 100).toFixed(2)}% between bins`;
    ref = null; exists = null;
    try {
      const list = await K.existingPools(X, K.tokenBy(Q));
      exists = list.find((p) => Number(p.binStep) === step);
      let best = null;
      for (const p of list) { const pl = await K.loadPool(p.LBPair); const depth = K.tvlUsd(pl); if (!best || depth > best.depth) best = { depth, price: pl.price }; }
      ref = best?.price ?? null;
    } catch {}
    check();
  };
  const check = () => {
    const v = parseFloat($('#pr').value); const c = $('#chk'); const go = $('#go');
    $('#cfw').hidden = true; go.disabled = false;
    if (exists) { c.innerHTML = `<div class="alert w">A ${esc(X.symbol)}/${esc(disp(K.tokenBy(Q)))} pool with bin step ${step} already exists. <a href="#/pool/${exists.LBPair}" style="text-decoration:underline">Open it</a> or pick another step.</div>`; go.disabled = true; return; }
    if (!v) { c.innerHTML = ref ? `<div class="alert ok">Reference: ${num(ref)} on the deepest BINRA ${esc(X.symbol)} pool.</div>` : `<div class="note">No existing BINRA market for this pair. Check the price yourself before creating.</div>`; return; }
    const id = idFromPrice(v, step, X.decimals, K.tokenBy(Q).decimals);
    const snapped = priceFromId(id, step, X.decimals, K.tokenBy(Q).decimals);
    let msg = `<div class="note">Opens at bin ${id - 2 ** 23 >= 0 ? '+' : ''}${id - 2 ** 23} · exact price ${num(snapped)}</div>`;
    if (ref) {
      const gap = Math.abs(v / ref - 1) * 100;
      if (gap >= 2) msg = `<div class="alert w">${gap.toFixed(1)}% away from the reference price ${num(ref)}.</div>` + msg;
      if (gap >= 10) { $('#cfw').hidden = false; go.disabled = !$('#cfm').checked; }
    }
    c.innerHTML = msg;
  };
  $('#pr').oninput = check; $('#cfm').onchange = check;
  $('#tk').onclick = () => pickToken((t) => { X = t; paint(); }, { exclude: ['ETH', 'WETH', 'USDG'] });
  $('#paste').onclick = () => { $('#pa').hidden = !$('#pa').hidden; $('#pai').focus(); };
  $('#pai').onchange = async (e) => {
    const a = e.target.value.trim();
    if (!isAddress(a)) return toast('Not a valid address', '', 'w');
    try {
      const [symbol, decimals, name] = await Promise.all(['symbol', 'decimals', 'name'].map((f) => K.pub.readContract({ address: a, abi: erc20Abi, functionName: f })));
      X = { address: a, symbol, decimals: Number(decimals), name }; paint();
    } catch { toast('That address is not an ERC-20 token on this network', '', 'e'); }
  };
  $('#qs').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; Q = b.dataset.v; [...b.parentNode.children].forEach((x) => x.classList.toggle('on', x === b)); paint(); };
  $('#bs').onclick = (e) => { const b = e.target.closest('button'); if (!b || b.disabled) return; step = +b.dataset.v; [...b.parentNode.children].forEach((x) => x.classList.toggle('on', x === b)); paint(); };
  $('#go').onclick = async () => {
    if (!K.account) return document.querySelector('#wallet').click();
    const v = parseFloat($('#pr').value); if (!v) return toast('Enter an opening price', '', 'w');
    const Yt = K.tokenBy(Q);
    const id = idFromPrice(v, step, X.decimals, Yt.decimals);
    const h = await runTx($('#go'), 'Pool creation', (s) => K.createPool(X, Yt, id, step, s));
    if (h) { const l = await K.existingPools(X, Yt); const p = l.find((q) => Number(q.binStep) === step); if (p) location.hash = `#/pool/${p.LBPair}`; }
  };
  paint();
}
