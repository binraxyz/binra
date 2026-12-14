import * as K from '../chain.js';
import { esc, $ } from '../ui.js';

const css = `
.doc{display:grid;grid-template-columns:220px minmax(0,1fr);gap:48px;padding-top:40px}
.doc aside{position:sticky;top:96px;align-self:start;display:grid;gap:2px}
.doc aside a{padding:8px 12px;border-radius:10px;color:var(--mut);font-size:15px}
.doc aside a:hover{color:var(--ink)}.doc aside a.on{color:var(--ink);background:#ffffff0a}
.doc article{max-width:760px}
.doc h1{font-size:clamp(36px,4.4vw,52px);letter-spacing:-.04em;line-height:1;margin:0 0 16px}
.doc h2{font-size:28px;letter-spacing:-.025em;margin:56px 0 12px}
.doc h3{font-size:19px;margin:28px 0 8px}
.doc p,.doc li{color:var(--ink2);font-size:16.5px;line-height:1.7}
.doc code{font:14px var(--mono);background:var(--bg3);padding:2px 6px;border-radius:6px;overflow-wrap:anywhere}
.doc pre{background:var(--bg1);border:1px solid var(--line);border-radius:14px;padding:18px;font:13.5px/1.65 var(--mono);color:var(--ink2);overflow-x:auto}
.doc table{width:100%;border-collapse:collapse;font-size:14.5px;margin:12px 0}
.doc td,.doc th{border-bottom:1px solid var(--line);padding:11px 10px;text-align:left;vertical-align:top}
.doc th{color:var(--mut);font-weight:500}
.doc td.mono{font:13px var(--mono);overflow-wrap:anywhere}
.callout{border-left:3px solid var(--y);background:#36f1b00a;padding:14px 18px;border-radius:0 12px 12px 0;margin:20px 0}
@media(max-width:900px){.doc{grid-template-columns:minmax(0,1fr)}.doc aside{position:static;display:flex;overflow-x:auto}.doc aside a{white-space:nowrap}}
`;

const SECTIONS = [
  ['overview', 'Overview'], ['bins', 'Bins'], ['shapes', 'Shapes'], ['fees', 'Fees'], ['limit', 'Limit orders'],
  ['pools', 'Creating pools'], ['contracts', 'Contracts'], ['risks', 'Risks'],
];

export function docs(view, sub = 'overview') {
  const c = K.cfg.contracts || {};
  const row = (n, a) => `<tr><td>${n}</td><td class="mono">${a ? `<a href="${K.addrUrl(a)}" target="_blank" rel="noopener">${esc(a)}</a>` : 'published at deployment'}</td></tr>`;
  view.innerHTML = `<style>${css}</style><div class="wrap doc">
  <aside>${SECTIONS.map(([id, t]) => `<a href="#/docs/${id}" class="${id === sub ? 'on' : ''}">${t}</a>`).join('')}</aside>
  <article>
    <h1 id="d-overview">BINRA docs</h1>
    <p>BINRA is a dynamic liquidity market maker (DLMM) for Robinhood Chain. Pools split liquidity into discrete price bins. Traders get zero-slippage fills inside a bin; liquidity providers choose exactly where their capital works; anyone can place limit orders that fill on-chain.</p>
    <div class="callout">Network: Robinhood Chain, chain id ${K.cfg.chainId}. Gas is paid in ETH. Explorer: <a href="${K.cfg.explorer}" target="_blank" rel="noopener">${esc(K.cfg.explorer.replace('https://', ''))}</a>.</div>

    <h2 id="d-bins">Bins</h2>
    <p>A pool is a row of bins. Each bin holds liquidity at one fixed price, and neighbouring bins are one <em>bin step</em> apart (1 to 200 basis points). Bins above the current price hold the base token (the stock), bins below hold the quote token (USDG or ETH), and the active bin holds both.</p>
    <p>A swap fills the active bin at its price until it runs out, then moves to the next bin. A trade that fits inside one bin has no price impact; a larger one walks across bins, and its average price reflects every bin it crossed.</p>
    <p>The price of bin <code>id</code> is <code>(1 + binStep / 10000)^(id − 2^23)</code>, adjusted for the two tokens' decimals.</p>

    <h2 id="d-shapes">Shapes</h2>
    <table><thead><tr><th>Shape</th><th>Distribution</th><th>Good for</th></tr></thead><tbody>
      <tr><td>Spot</td><td>Equal weight in every bin of the range</td><td>A balanced default</td></tr>
      <tr><td>Curve</td><td>Concentrated around the current price</td><td>Calm or range-bound markets</td></tr>
      <tr><td>Bid-Ask</td><td>Weighted toward the edges of the range</td><td>Volatile names; buying dips and selling rallies</td></tr></tbody></table>
    <p>The base token is spread over bins at and above the price, the quote token over bins at and below it. One transaction creates the whole position; withdraw part or all of it at any time.</p>

    <h2 id="d-fees">Fees</h2>
    <p>Each swap pays <strong>base fee + variable fee</strong>. The base fee is set by the bin step (from 0.02% at 1 bps to 1% at 200 bps). The variable fee grows with recent volatility — how many bins the price has just crossed — and decays back as the market calms.</p>
    <p>Fees are paid to the liquidity in the bins the swap crosses. ${100 - (K.cfg.protocolSharePct ?? 10)}% goes to LPs and ${K.cfg.protocolSharePct ?? 10}% to the protocol.</p>

    <h2 id="d-limit">Limit orders</h2>
    <p>A limit order is liquidity placed in a single bin away from the price. A <strong>sell</strong> order deposits the stock into a bin above the market; a <strong>buy</strong> order deposits USDG or ETH into a bin below it.</p>
    <ol><li>When the market trades through the bin, its contents convert at that bin's exact price.</li><li>You press <b>Claim</b>. Claiming first executes the batch — pulls it out of the pool so the fill can't be undone if the price comes back — and then pays you. Anyone can call <code>execute</code> for a filled bin.</li></ol>
    <p>While the order waits, it earns swap fees whenever the price passes through its bin. Cancel any time before execution. Orders at the same bin and side share a batch and split it pro rata.</p>

    <h2 id="d-pools">Creating pools</h2>
    <p>Anyone can create a pool for any ERC-20 on Robinhood Chain against USDG or ETH, at any of the 12 open bin steps. One pool exists per token, quote asset and bin step. Creation sets the opening price and adds no liquidity.</p>
    <p>The app compares your opening price with the deepest existing BINRA market for the pair and warns from a 2% gap. From 10% it asks you to confirm, because arbitrageurs would take the first liquidity at that gap.</p>

    <h2 id="d-contracts">Contracts</h2>
    <p>Pool, router, quoter and factory are <strong>Liquidity Book v2.2 by LFJ</strong>, used unmodified under the MIT license. BINRA adds two contracts: <code>BinraLimitOrders</code> and the read-only <code>BinraLens</code>.</p>
    <table><tbody>${row('Factory', c.factory)}${row('Router', c.router)}${row('Quoter', c.quoter)}${row('Pair implementation', c.pairImplementation)}${row('Limit orders', c.limitOrders)}${row('Lens', c.lens)}${row('WETH', K.tokenBy('WETH').address)}${row('USDG', K.tokenBy('USDG').address)}</tbody></table>

    <h2 id="d-risks">Risks</h2>
    <ul>
      <li><strong>Smart contracts.</strong> Code can have bugs. The core is audited Liquidity Book code; BINRA's additions are small and covered by tests, and are being independently reviewed.</li>
      <li><strong>Impermanent loss.</strong> If the price leaves your range you end up holding one token, and its value can be lower than holding both.</li>
      <li><strong>Stock tokens.</strong> Tokenized shares are issued by Robinhood under its own terms and eligibility rules. BINRA does not issue them and cannot change them.</li>
      <li><strong>Limit order fills.</strong> A fill is final only after the batch is executed. If the price returns through the bin before anyone claims or executes it, the order reverts to unfilled, so claim soon after it fills.</li>
      ${K.cfg.telegramBot ? `<li><strong>Telegram bot wallets.</strong> The bot holds keys for wallets it creates. Keep only trading amounts there and export your key if you want self-custody.</li>` : ''}
    </ul>
  </article></div>`;
  const el = $(`#d-${sub}`); if (el && sub !== 'overview') requestAnimationFrame(() => el.scrollIntoView({ block: 'start' }));
}

export function bot(view) {
  const link = K.cfg.telegramBot;
  view.innerHTML = `<style>${css}.cmds{display:grid;gap:0}.cmds div{display:grid;grid-template-columns:minmax(0,240px) minmax(0,1fr);gap:16px;padding:14px 0;border-bottom:1px solid var(--line)}.cmds code{color:var(--y);background:none;padding:0}@media(max-width:600px){.cmds div{grid-template-columns:minmax(0,1fr);gap:4px}}</style>
  <div class="wrap doc" style="grid-template-columns:minmax(0,1fr)"><article style="max-width:880px">
    <h1>BINRA bot</h1><p>Everything the app does, from a Telegram chat. The bot creates a Robinhood Chain wallet for you, shows every trade's numbers, and waits for your confirmation before sending anything.</p>
    ${link ? `<a class="btn pri lg arrow" href="${esc(link)}" target="_blank" rel="noopener">Open in Telegram</a>` : ''}
    <h2>Commands</h2><div class="cmds">${[
      ['/start', 'Creates your wallet. Keys are encrypted at rest; export yours any time.'], ['/wallet', 'Address and balances'],
      ['/swap 100 USDG NVDA', 'Quote with price, impact and fee, then confirm'], ['/add NVDA curve 10 0.5 100', 'Add liquidity: token, shape, half-width in bins, stock amount, USDG amount'],
      ['/remove NVDA', 'Withdraw your position in a pool'], ['/positions', 'Value, bins and whether each position is in range'],
      ['/limit sell 2 NVDA at 190', 'Limit order in the matching bin; claimed for you when it fills'], ['/orders · /cancel 12', 'Open orders and cancellation'],
      ['/alerts on|off', 'Messages when a position leaves its range or an order fills'], ['/export', 'Shows your private key; the message deletes itself after a minute'],
    ].map(([a, b]) => `<div><code class="mono">${a}</code><span class="mut">${b}</span></div>`).join('')}</div>
    <h2>Limits during the first phase</h2><p>Up to 1 ETH of value per swap, deposit or order. Private chats only. No bot fee.</p>
  </article></div>`;
}

export function agents(view) {
  view.innerHTML = `<style>${css}</style><div class="wrap doc" style="grid-template-columns:minmax(0,1fr)"><article>
    <h1>Agents API</h1><p>AI agents can read BINRA pools, quote trades and build transactions through an MCP server. Read tools need no key. Write tools return <em>unsigned</em> transactions; the agent's own wallet signs and sends them, so BINRA never holds an agent's keys.</p>
    <h2>Connect</h2><pre>{
  "mcpServers": {
    "binra": { "url": "${esc(K.cfg.mcpUrl)}" }
  }
}</pre>
    <h2>Tools</h2><table><thead><tr><th>Tool</th><th>Returns</th></tr></thead><tbody>${[
      ['list_pools', 'Every pool: pair, bin step, price, reserves, base fee'], ['get_pool', 'One pool with its current fee and active bin'],
      ['get_bins', 'Liquidity per bin around the price'], ['quote_swap', 'Best route, output amount, price impact and fee'],
      ['build_swap', 'Unsigned swap transaction (to, data, value) with slippage protection'], ['build_add_liquidity', 'Unsigned add-liquidity transaction for a shape and range'],
      ['build_limit_order', 'Unsigned limit order transaction'], ['get_position', "An address's bins, value and range in a pool"],
    ].map(([a, b]) => `<tr><td class="mono">${a}</td><td>${b}</td></tr>`).join('')}</tbody></table>
    <p>Approvals are returned as separate unsigned transactions when an allowance is missing.</p>
  </article></div>`;
}

export function terms(view) {
  view.innerHTML = `<style>${css}</style><div class="wrap doc" style="grid-template-columns:minmax(0,1fr)"><article>
    <h1>Terms of use</h1>
    <p>BINRA is an interface to smart contracts on Robinhood Chain. Using it means interacting directly with those contracts from your own wallet; BINRA never takes custody of funds you trade or deposit through this website.</p>
    <p>Tokenized stocks are issued by Robinhood and are subject to Robinhood's terms, including who may hold them. You are responsible for complying with the laws that apply to you.</p>
    <p>The software is provided as is, without warranty. Digital assets are volatile and smart contracts can fail; you may lose some or all of what you deposit. Nothing on this site is investment advice.</p>
    ${K.cfg.telegramBot ? `<p>The Telegram bot is a separate, custodial service: it holds keys for the wallets it creates on your behalf. Use it only for amounts you are comfortable keeping there.</p>` : ''}
  </article></div>`;
}
