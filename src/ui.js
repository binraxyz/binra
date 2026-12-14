import { tokens, txUrl } from './chain.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function usd(v) {
  if (!isFinite(v)) return '—';
  const a = Math.abs(v);
  if (a >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `$${(v / 1e6).toFixed(2)}M`;
  if (a >= 1e4) return `$${(v / 1e3).toFixed(1)}K`;
  if (a >= 1) return `$${v.toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: 2 })}`;
  if (a === 0) return '$0';
  return `$${v.toPrecision(3)}`;
}
export function num(v, sig = 6) {
  if (!isFinite(v)) return '—';
  const a = Math.abs(v);
  if (a === 0) return '0';
  if (a >= 1e6) return v.toLocaleString('en-US', { maximumFractionDigits: 0 });
  if (a >= 1000) return v.toLocaleString('en-US', { maximumFractionDigits: 2 });
  if (a >= 1) return v.toLocaleString('en-US', { maximumFractionDigits: 4 });
  return v.toPrecision(Math.min(sig, 4));
}
export const pct = (v, d = 2) => `${v >= 0 ? '' : '-'}${Math.abs(v).toFixed(d)}%`;
export const short = (a) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : '');

const palette = { WETH: '#9db4ff', ETH: '#9db4ff', USDG: '#36f1b0' };
export function tcol(s) {
  if (palette[s]) return palette[s];
  let h = 7;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `hsl(${h} 72% 70%)`;
}
export const ti = (s, cls = '') => { const t = String(s).replace('WETH', 'ETH'); const n = cls.includes('s') ? (t.length > 3 ? 2 : 3) : (t.length > 4 ? 3 : 4); return `<span class="ti ${cls}" title="${esc(t)}" style="background:radial-gradient(circle at 30% 25%,#ffffffaa,transparent 45%),${tcol(s)}">${esc(t.slice(0, n))}</span>`; };
export const disp = (t) => (t.symbol === 'WETH' ? 'ETH' : t.symbol);

/* toasts */
let tbox;
export function toast(title, body = '', kind = '') {
  if (!tbox) { tbox = document.createElement('div'); tbox.className = 'toasts'; document.body.append(tbox); }
  const el = document.createElement('div');
  el.className = 'panel toast';
  el.innerHTML = `<span class="dot" style="color:${kind === 'e' ? 'var(--bad)' : kind === 'w' ? 'var(--warn)' : 'var(--y)'};margin-top:7px"></span><div><b>${esc(title)}</b>${body}</div>`;
  tbox.append(el);
  setTimeout(() => el.remove(), kind === 'e' ? 9000 : 6000);
}

/* modal */
export function modal(title, inner, onMount) {
  const layer = $('#layer');
  const bg = document.createElement('div');
  bg.className = 'modal-bg';
  bg.innerHTML = `<div class="panel modal" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="mhead"><h3>${esc(title)}</h3><button class="x" aria-label="Close">✕</button></div>${inner}</div>`;
  const close = () => { bg.remove(); document.removeEventListener('keydown', key); };
  const key = (e) => e.key === 'Escape' && close();
  bg.addEventListener('click', (e) => { if (e.target === bg || e.target.closest('.x')) close(); });
  document.addEventListener('keydown', key);
  layer.append(bg);
  onMount?.(bg, close);
  return close;
}

/* token picker */
export function pickToken(onPick, { exclude = [], filter } = {}) {
  const list = [{ ...tokens.find((t) => t.symbol === 'WETH'), symbol: 'ETH', name: 'Ether', native: true }, ...tokens]
    .filter((t) => !exclude.includes(t.symbol) && (!filter || filter(t)));
  modal('Select a token', `<div style="padding:0 22px 10px"><div class="field" style="padding:4px 14px"><input id="tq" placeholder="Search name or ticker" style="font:500 16px/1.2 Geist,system-ui,sans-serif;letter-spacing:0" aria-label="Search tokens"></div></div><div class="list" id="tl"></div>`, (root, close) => {
    const draw = (q = '') => {
      const l = list.filter((t) => `${t.symbol} ${t.name}`.toLowerCase().includes(q));
      $('#tl', root).innerHTML = l.map((t, i) => `<button class="li" data-i="${list.indexOf(t)}">${ti(t.symbol)}<span><b>${esc(t.symbol)}</b><small>${esc(t.name)}</small></span><span class="r">${t.kind === 'stock' ? 'Stock' : t.kind === 'stable' ? 'Stable' : ''}</span></button>`).join('') || '<p class="note" style="padding:12px">No token matches.</p>';
    };
    draw();
    const q = $('#tq', root);
    q.focus();
    q.addEventListener('input', () => draw(q.value.toLowerCase().trim()));
    $('#tl', root).addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) { close(); onPick(list[+b.dataset.i]); } });
  });
}

/* run a transaction with progress */
export async function runTx(btn, label, fn) {
  const old = btn.innerHTML;
  btn.disabled = true;
  const step = (t) => { btn.innerHTML = `<span class="spin"></span>${esc(t)}`; };
  step('Preparing');
  try {
    const hash = await fn(step);
    try { Object.keys(sessionStorage).filter((k) => k.startsWith('binra:act')).forEach((k) => sessionStorage.removeItem(k)); } catch {}
    toast(`${label} confirmed`, `<a href="${txUrl(hash)}" target="_blank" rel="noopener">View on explorer</a>`);
    return hash;
  } catch (e) {
    const msg = e?.shortMessage || e?.details || e?.message || String(e);
    if (/rejected|denied/i.test(msg)) toast('Cancelled in wallet', '', 'w');
    else toast(`${label} failed`, `<div class="mut">${esc(msg.slice(0, 220))}</div>`, 'e');
    return null;
  } finally {
    btn.disabled = false;
    btn.innerHTML = old;
  }
}

export const range = (el) => { const f = () => el.style.setProperty('--p', `${((el.value - el.min) / (el.max - el.min)) * 100}%`); el.addEventListener('input', f); f(); };
