import * as K from './chain.js';
import { $, $$, esc, modal, short, toast } from './ui.js';
import { home } from './views/home.js';
import { pools } from './views/pools.js';
import { pool } from './views/pool.js';
import { swap } from './views/swap.js';
import { create } from './views/create.js';
import { portfolio } from './views/portfolio.js';
import { docs, bot, agents, terms } from './views/pages.js';

const view = $('#view');
const routes = { '': home, swap, pools, pool, create, portfolio, docs, bot, agents, terms };

async function route() {
  const [name = '', arg] = location.hash.replace(/^#\/?/, '').split('/');
  if (name === 'docs') { location.replace(`/docs/${arg ? `#${arg}` : ''}`); return; }
  const off = (name === 'bot' && !K.cfg.telegramBot) || (name === 'agents' && !K.cfg.mcpUrl);
  const fn = off ? home : routes[name] || home;
  $$('#nav a, #tabbar a').forEach((a) => a.classList.toggle('on', a.getAttribute('href') === `#/${name}` || (name === 'pool' && a.getAttribute('href') === '#/pools')));
  if (name !== 'docs' || !arg) window.scrollTo(0, 0);
  view.innerHTML = '';
  try {
    await fn(view, arg);
  } catch (e) {
    console.error(e);
    view.innerHTML = `<div class="wrap" style="padding-top:60px"><div class="alert e">Something went wrong loading this page: ${esc(e.shortMessage || e.message)}</div></div>`;
  }
}

/* wallet button */
function paintWallet() {
  const b = $('#wallet');
  b.textContent = K.account ? short(K.account) : 'Connect';
  b.classList.toggle('pri', !K.account);
}
function chooseWallet() {
  if (K.account) {
    modal('Wallet', `<div style="padding:0 22px 22px"><div class="field" style="padding:14px 16px"><span class="mono" style="font-size:14px;overflow-wrap:anywhere">${esc(K.account)}</span></div>
      <div style="display:flex;gap:10px;margin-top:14px"><a class="btn" style="flex:1" href="${K.addrUrl(K.account)}" target="_blank" rel="noopener">Explorer ↗</a><button class="btn" style="flex:1" id="dc">Disconnect</button></div></div>`,
    (root, close) => { $('#dc', root).onclick = () => { K.disconnect(); close(); }; });
    return;
  }
  const ws = K.wallets.length ? K.wallets : (window.ethereum ? [{ info: { name: 'Browser wallet', uuid: 'inj', icon: '' }, provider: window.ethereum }] : []);
  if (!ws.length) {
    modal('Connect a wallet', `<div style="padding:0 22px 22px"><p class="mut" style="margin-top:0">No wallet found in this browser. Install one, then reload this page.</p>
      <div style="display:grid;gap:8px">${[['MetaMask', 'https://metamask.io/download/'], ['Rabby', 'https://rabby.io/'], ['Coinbase Wallet', 'https://www.coinbase.com/wallet/downloads']].map(([n, u]) => `<a class="btn" href="${u}" target="_blank" rel="noopener">${n} ↗</a>`).join('')}</div>
      ${K.cfg.telegramBot ? '<p class="note" style="margin-top:16px">Or trade from Telegram: <a href="#/bot" style="color:var(--y)">BINRA bot</a>.</p>' : ''}</div>`);
    return;
  }
  modal('Connect a wallet', `<div class="list">${ws.map((w, i) => `<button class="li" data-i="${i}">${w.info.icon ? `<img src="${esc(w.info.icon)}" width="30" height="30" alt="" style="border-radius:8px">` : '<span class="ti" style="background:#2a3644"></span>'}<span><b>${esc(w.info.name)}</b><small>Robinhood Chain</small></span></button>`).join('')}</div>`,
    (root, close) => root.querySelector('.list').addEventListener('click', async (e) => {
      const b = e.target.closest('[data-i]'); if (!b) return;
      close();
      try { await K.connect(ws[+b.dataset.i].provider); try { localStorage.setItem('binra:wallet', ws[+b.dataset.i].info.rdns || 'injected'); } catch {} toast('Wallet connected', `<div class="mut">${short(K.account)} on ${esc(K.cfg.chainName)}</div>`); }
      catch (err) { toast('Could not connect', `<div class="mut">${esc(err.shortMessage || err.message)}</div>`, 'e'); }
    }));
}

$('#wallet').addEventListener('click', chooseWallet);
// Accept a decimal comma (0,001) in every number field: turn it into a dot before any handler reads it.
document.addEventListener('input', (e) => {
  const el = e.target;
  if (!(el instanceof HTMLInputElement) || el.inputMode !== 'decimal' || !/[,\s]/.test(el.value)) return;
  const pos = el.selectionStart;
  let v = el.value.replace(/\s/g, '');
  v = v.includes('.') ? v.replace(/,/g, '') : v.replace(/,/g, '.'); // 1,444.5 -> 1444.5 ; 0,001 -> 0.001
  el.value = v;
  try { el.setSelectionRange(pos, pos); } catch {}
}, true);
document.addEventListener('click', (e) => { if (e.target.closest('[data-connect]')) { e.preventDefault(); chooseWallet(); } });
K.onAccount(paintWallet);
window.addEventListener('hashchange', route);

await K.boot();
$$('[data-need=bot]').forEach((a) => { a.hidden = !K.cfg.telegramBot; });
$$('[data-need=mcp]').forEach((a) => { a.hidden = !K.cfg.mcpUrl; });
route();

// reconnect silently if the wallet already authorised this site
try {
  const last = localStorage.getItem('binra:wallet');
  if (last) {
    setTimeout(async () => {
      const w = K.wallets.find((x) => x.info.rdns === last)?.provider || window.ethereum;
      const accs = await w?.request({ method: 'eth_accounts' });
      if (accs?.length) await K.connect(w).catch(() => {});
    }, 300);
  }
} catch {}
