// BINRA Docs: a standalone docs site at /docs/. Pages are data; the URL hash picks one (#swap, #fees ...).
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const cfg = { chainId: 4663, explorer: 'https://robin.etherscan.io', rpcUrl: 'https://rpc.mainnet.chain.robinhood.com', contracts: null, protocolSharePct: 10 };
const WETH = '0x0Bd7D308f8E1639FAb988df18A8011f41EAcAD73';
const USDG = '0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168';
const STEPS = [[1, 0.02], [2, 0.03], [5, 0.04], [10, 0.10], [15, 0.15], [20, 0.20], [25, 0.25], [50, 0.40], [80, 0.60], [100, 0.70], [125, 0.80], [200, 1.00]];

const binsViz = (f, n = 25) => `<div class="bins" aria-hidden="true">${Array.from({ length: n }, (_, i) => {
  const k = i - (n - 1) / 2, a = Math.abs(k) / ((n - 1) / 2), h = 8 + 90 * f(a);
  return `<i style="height:${h}%;background:${k < 0 ? 'var(--y)' : k > 0 ? 'var(--x)' : '#f4f7fa'};opacity:${0.55 + 0.45 * (1 - a)}"></i>`;
}).join('')}</div>`;

function pages() {
  const c = cfg.contracts || {};
  const share = cfg.protocolSharePct ?? 10;
  const addr = (a) => (a ? `<a href="${cfg.explorer}/address/${a}" target="_blank" rel="noopener">${esc(a)}</a>` : 'published at launch');
  return [
    { id: 'introduction', group: 'Getting started', title: 'Introduction', lead: 'BINRA is a dynamic liquidity exchange for tokenized stocks on Robinhood Chain.', body: `
      <p>Every BINRA pool splits liquidity into discrete <b>price bins</b>. A trade fills the active bin at its exact price, then steps to the next one. That simple design gives you three things a classic AMM curve cannot:</p>
      <ul><li><b>Zero slippage inside a bin.</b> Small trades fill at one price.</li><li><b>Fees that follow volatility.</b> Liquidity providers earn more when the market moves.</li><li><b>Native limit orders.</b> Place tokens in a single bin and they convert when the price crosses it.</li></ul>
      ${binsViz((a) => Math.exp(-3 * a * a))}
      <p class="cap">Mint bins hold the quote token (USDG or ETH), blue bins hold the stock, the white bin is the current price.</p>
      <h2 id="what-you-can-do">What you can do</h2>
      <div class="cards"><a href="#swap"><b>Swap</b><span>Trade stock tokens against USDG or ETH.</span></a><a href="#add-liquidity"><b>Provide liquidity</b><span>Earn swap fees in the range you choose.</span></a><a href="#limit-orders"><b>Place limit orders</b><span>Buy or sell at an exact price on-chain.</span></a><a href="#create-a-pool"><b>Create a pool</b><span>Open a market for any token.</span></a></div>
      <h2 id="built-on">Built on proven code</h2>
      <p>Pools, router, quoter and factory are <b>Liquidity Book v2.2 by LFJ</b>, used unmodified under the MIT license. BINRA adds two small contracts: limit orders and a read-only lens. See <a href="#contracts">Contracts</a>.</p>` },

    { id: 'connect-wallet', group: 'Getting started', title: 'Connect a wallet', lead: 'BINRA runs on Robinhood Chain. Any EVM wallet works: MetaMask, Rabby, Coinbase Wallet and others.', body: `
      <ol class="steps2"><li>Open <a href="/">binra.xyz</a> and press <b>Connect</b>.</li><li>Pick your wallet. BINRA asks it to switch to Robinhood Chain and adds the network if it is missing.</li><li>Approve the connection. Your address appears in the top-right corner.</li></ol>
      <h2 id="network">Network details</h2>
      <p>If you prefer to add the network by hand:</p>
      <div class="tw"><table><tbody><tr><th>Network name</th><td>Robinhood Chain</td></tr><tr><th>Chain ID</th><td class="mono">${cfg.chainId}</td></tr><tr><th>RPC URL</th><td class="mono">${esc(cfg.rpcUrl)}</td></tr><tr><th>Currency</th><td>ETH</td></tr><tr><th>Explorer</th><td class="mono">${esc(cfg.explorer)}</td></tr></tbody></table></div>
      <h2 id="gas">Gas</h2>
      <p>Transactions are paid in ETH on Robinhood Chain. Fees are a small fraction of a cent to a few cents, but you need some ETH in your wallet before your first trade.</p>` },

    { id: 'swap', group: 'Trading', title: 'Swap', lead: 'Trade any listed stock token against USDG or ETH at the best route across BINRA pools.', body: `
      <ol class="steps2"><li>Open <a href="/#/swap">Swap</a>.</li><li>Choose the token you pay and the token you receive.</li><li>Enter an amount. BINRA shows the rate, price impact, fee and the minimum you will receive.</li><li>Press <b>Swap</b> and confirm in your wallet. The first time you sell a token, your wallet also asks for an approval.</li></ol>
      <h2 id="route">Routing</h2>
      <p>If two tokens have no direct pool, BINRA routes through USDG or ETH, for example NVDA → USDG → TSLA. The route is shown before you confirm.</p>
      <h2 id="slippage">Price impact and slippage</h2>
      <p><b>Price impact</b> is how far your own trade moves the price as it walks across bins. A trade that fits inside the active bin has none. <b>Slippage tolerance</b> (0.1%, 0.5% or 1%) protects you if the price moves before your transaction lands: the swap reverts instead of filling worse than the minimum shown.</p>` },

    { id: 'limit-orders', group: 'Trading', title: 'Limit orders', lead: 'Buy or sell at an exact price, fully on-chain, and earn swap fees while you wait.', body: `
      <p>A BINRA limit order is liquidity in a single bin away from the current price.</p>
      <ul><li>A <b>sell</b> order puts the stock into a bin above the market.</li><li>A <b>buy</b> order puts USDG or ETH into a bin below the market.</li></ul>
      ${binsViz((a) => (a > 0.4 && a < 0.5 ? 1 : 0.25 + 0.3 * Math.exp(-4 * a * a)))}
      <h2 id="place">Placing an order</h2>
      <ol class="steps2"><li>Open a pool and select the <b>Limit order</b> tab.</li><li>Choose Buy or Sell, then set the price with the field or the − and + buttons. Prices snap to the nearest bin.</li><li>Enter the amount and confirm in your wallet.</li></ol>
      <h2 id="fill">How it fills</h2>
      <p>When the market trades through your bin, its contents convert at that bin's exact price. Until then the order earns a share of every swap that passes through it.</p>
      <h2 id="claim">Claiming</h2>
      <p>Once your order shows <b>Filled</b>, press <b>Claim</b> in the pool's Orders tab or in your Portfolio. Claiming locks the fill in and sends you the proceeds in one transaction.</p>
      <div class="call w"><span><b>Claim soon after a fill.</b> Until someone claims or executes the bin, a price that comes back through it would turn the order back into unfilled.</span></div>
      <h2 id="cancel">Cancelling</h2>
      <p>Any order that is not yet filled can be cancelled at any time from the Orders tab. You get back what the bin holds for you.</p>` },

    { id: 'how-bins-work', group: 'Liquidity', title: 'How bins work', lead: 'A pool is a row of bins, each holding liquidity at one fixed price.', body: `
      <p>Neighbouring bins are one <b>bin step</b> apart, from 1 to 200 basis points. Bins above the current price hold only the stock; bins below hold only the quote token; the active bin holds both.</p>
      <p>A swap uses up the active bin at its price, then moves to the next bin and continues. This is why small trades have no price impact and large trades show the average of every bin they cross.</p>
      <h2 id="price-formula">Bin prices</h2>
      <p>The price of bin <code>id</code> is <code>(1 + binStep / 10000) ^ (id − 8388608)</code>, adjusted for the two tokens' decimals. Each step up multiplies the price by <code>1 + binStep / 10000</code>.</p>` },

    { id: 'shapes', group: 'Liquidity', title: 'Liquidity shapes', lead: 'Choose how your deposit spreads across the bins of your range.', body: `
      <h2 id="spot">Spot</h2>${binsViz(() => 1, 21)}<p>Equal weight in every bin. A balanced default that earns on any move inside the range.</p>
      <h2 id="curve">Curve</h2>${binsViz((a) => Math.exp(-3 * a * a), 21)}<p>Concentrated around the current price. The highest fee capture when the market is calm or range-bound.</p>
      <h2 id="bid-ask">Bid-Ask</h2>${binsViz((a) => 0.15 + a * a, 21)}<p>Weighted toward the edges. Buys dips and sells rallies as the price swings; suits volatile names.</p>` },

    { id: 'add-liquidity', group: 'Liquidity', title: 'Add and remove liquidity', lead: 'Open a position in one transaction and withdraw any part of it whenever you want.', body: `
      <h2 id="add">Adding</h2>
      <ol class="steps2"><li>Open <a href="/#/pools">Pools</a> and pick a pool.</li><li>In the <b>Add</b> tab choose a shape and drag the range slider. The min and max prices update as you go.</li><li>Enter the stock amount (it goes to bins above the price) and the USDG or ETH amount (bins below). You can add just one side.</li><li>Press <b>Add liquidity</b> and confirm. Approvals are asked once per token.</li></ol>
      <h2 id="remove">Removing</h2>
      <p>In the <b>Remove</b> tab you see your position, its value and range. Choose 25%, 50%, 75%, 100% or any percentage and confirm. Nothing is locked.</p>
      <h2 id="out-of-range">Out of range</h2>
      <p>If the price moves outside your range, the position holds only one token and stops earning fees. Your <a href="/#/portfolio">Portfolio</a> marks it <b>Out of range</b>. Withdraw and add again around the new price to re-centre it.</p>` },

    { id: 'fees', group: 'Liquidity', title: 'Fees and earnings', lead: 'Every swap pays a base fee plus a variable fee that rises with volatility.', body: `
      <h2 id="base-fee">Base fee</h2><p>Set by the pool's bin step. Larger steps suit faster-moving assets and charge more.</p>
      <div class="tw"><table><thead><tr><th>Bin step</th><th>Distance between bins</th><th>Base fee</th></tr></thead><tbody>${STEPS.map(([s, f]) => `<tr><td class="mono">${s}</td><td class="mono">${(s / 100).toFixed(2)}%</td><td class="mono">${f.toFixed(2)}%</td></tr>`).join('')}</tbody></table></div>
      <h2 id="variable-fee">Variable fee</h2><p>Added on top of the base fee. It grows with how many bins the price has just crossed and decays back as the market calms, so LPs are paid most when risk is highest.</p>
      <h2 id="split">Who gets the fees</h2><p>${100 - share}% of every fee goes to the liquidity in the bins the swap crossed; ${share}% goes to the protocol. Fees are added to your position automatically and are paid out when you withdraw.</p>
      <h2 id="apr">Fee APR</h2><p>Pool pages show an estimated Fee APR from the last 24 hours of fees and the pool's current liquidity. It is a backward-looking estimate, not a promise.</p>` },

    { id: 'create-a-pool', group: 'Pools', title: 'Create a pool', lead: 'Anyone can open a market for any token on Robinhood Chain against USDG or ETH.', body: `
      <ol class="steps2"><li>Open <a href="/#/create">Create</a>.</li><li>Pick a stock token, or paste any ERC-20 address.</li><li>Choose the quote asset (USDG or ETH) and a bin step.</li><li>Enter the opening price and press <b>Create pool</b>. You land on the new pool's page to add the first liquidity.</li></ol>
      <h2 id="rules">Rules</h2><ul><li>One pool per token, quote asset and bin step.</li><li>Creating a pool adds no liquidity.</li><li>The opening price is checked against the deepest existing BINRA market for the pair. From a 2% gap you get a warning; from 10% you must confirm, because traders would take the first liquidity at that gap.</li></ul>
      <h2 id="choose-step">Choosing a bin step</h2><p>Use 5–10 for ETH and large, steady stocks; 15–25 for most stocks; 50–200 for volatile or thin markets. See <a href="#fees">Fees</a> for the full table.</p>` },

    { id: 'contracts', group: 'Protocol', title: 'Contracts', lead: 'BINRA is non-custodial: you trade and provide liquidity directly against these contracts from your own wallet.', body: `
      <div class="tw"><table><thead><tr><th>Contract</th><th>Address</th></tr></thead><tbody>
      <tr><td>Factory</td><td class="mono">${addr(c.factory)}</td></tr><tr><td>Router</td><td class="mono">${addr(c.router)}</td></tr><tr><td>Quoter</td><td class="mono">${addr(c.quoter)}</td></tr><tr><td>Pair implementation</td><td class="mono">${addr(c.pairImplementation)}</td></tr><tr><td>Limit orders</td><td class="mono">${addr(c.limitOrders)}</td></tr><tr><td>Lens</td><td class="mono">${addr(c.lens)}</td></tr>
      <tr><td>WETH</td><td class="mono">${addr(WETH)}</td></tr><tr><td>USDG</td><td class="mono">${addr(USDG)}</td></tr></tbody></table></div>
      <h2 id="source">Source code</h2><p>All code is public at <a href="https://github.com/binraxyz/binra" target="_blank" rel="noopener">github.com/binraxyz/binra</a>. The pool, router, quoter and factory are LFJ's Liquidity Book v2.2 without changes; <code>BinraLimitOrders</code> and <code>BinraLens</code> are BINRA's.</p>
      <h2 id="admin">Admin powers</h2><p>The factory owner can set fee parameters for new pools and adjust them on existing ones within the protocol's limits. The owner cannot move funds out of pools or positions.</p>` },

    { id: 'token', group: 'Protocol', title: '$BINRA token', lead: '$BINRA is the official token of BINRA, launched on Pons on Robinhood Chain.', body: `
      <div class="tw"><table><tbody>
      <tr><td>Contract</td><td class="mono">${addr('0x9a835f737751c0c28ad93f1b3a4347df4ebbfc4e')}</td></tr><tr><td>Name / symbol</td><td>Binra / BINRA</td></tr><tr><td>Total supply</td><td>1,000,000,000</td></tr><tr><td>Launched on</td><td>Pons, Robinhood Chain</td></tr>
      <tr><td>Dev allocation</td><td>5,885,001 BINRA (0.59%), 100% burned to <span class="mono">0x…dEaD</span>. <a href="https://robin.etherscan.io/tx/0xa7c4fab4fb23d3d0ff284760da455cec89e67bf8afa7e61e185e3df8d578cd68" target="_blank" rel="noopener">Burn transaction</a></td></tr></tbody></table></div>
      <div class="call i"><span>This is the only official $BINRA. Any other token named BINRA is not ours. Always check the contract address against this page and <a href="https://x.com/binra_xyz" target="_blank" rel="noopener">@binra_xyz</a>.</span></div>` },

    { id: 'roadmap', group: 'Protocol', title: 'Roadmap', lead: 'What is live and what we are building next.', body: `
      <h2 id="phase-1">Phase 1 — Launch <small class="mut">Done</small></h2><ul><li>Liquidity Book v2.2 contracts on Robinhood Chain mainnet, verified on Etherscan and Blockscout</li><li>binra.xyz: swap, pools, create pool, portfolio, docs</li><li>Native on-chain limit orders</li><li>$BINRA launched, 100% of the dev bag burned</li></ul>
      <h2 id="phase-2">Phase 2 — Liquidity <small class="mut">Q1 2027</small></h2><ul><li>Core pools: ETH/USDG and the main stock tokens</li><li>Pool analytics: volume, fees and APR per pool</li><li>Listing on DexScreener and GeckoTerminal</li><li>LP guides and bin strategy presets</li></ul>
      <h2 id="phase-3">Phase 3 — Trading tools <small class="mut">Q1–Q2 2027</small></h2><ul><li>BINRA Telegram bot: swap, limit orders and alerts from chat</li><li>Keepers that execute and claim limit orders automatically</li><li>Take-profit and stop-loss orders built on bins</li></ul>
      <h2 id="phase-4">Phase 4 — Automation <small class="mut">Q2 2027</small></h2><ul><li>Auto-rebalancing LP vaults that follow the price</li><li>MCP server so AI agents can quote, swap and provide liquidity</li><li>Public API and SDK for builders</li></ul>
      <h2 id="phase-5">Phase 5 — $BINRA <small class="mut">Q2–Q3 2027</small></h2><ul><li>Part of protocol fees used for $BINRA buybacks</li><li>LP and trader points program</li><li>Integrations with Robinhood Chain aggregators</li></ul>
      <p class="mut">Timing is a target, not a promise. Updates on <a href="https://x.com/binra_xyz" target="_blank" rel="noopener">@binra_xyz</a>.</p>` },

    { id: 'risks', group: 'Protocol', title: 'Risks', lead: 'Read this before you deposit.', body: `
      <ul><li><b>Smart contracts.</b> Code can have bugs. The core is audited Liquidity Book code; BINRA's additions are small and tested, with an independent review planned.</li><li><b>Impermanent loss.</b> If the price leaves your range you end up holding one token, which can be worth less than holding both.</li><li><b>Stock tokens.</b> Tokenized shares are issued by Robinhood under its own terms and eligibility rules. BINRA does not issue them and cannot change them.</li><li><b>Limit order fills.</b> A fill is final once claimed or executed. Claim soon after a fill.</li><li><b>Market risk.</b> Prices can move fast. Nothing on BINRA is investment advice.</li></ul>
      <div class="call i"><span>BINRA never holds your funds. Keep your seed phrase private: no one from BINRA will ever ask for it.</span></div>` },

    { id: 'faq', group: 'Protocol', title: 'FAQ', lead: 'Short answers to common questions.', body: `
      <h3>Does BINRA charge a fee on top of the pool fee?</h3><p>No. You pay only the pool's swap fee and network gas.</p>
      <h3>Can I lose money as a liquidity provider?</h3><p>Yes. Fees can be outweighed by impermanent loss when prices move far. See <a href="#risks">Risks</a>.</p>
      <h3>Why is my position not earning?</h3><p>It is probably out of range. Check your <a href="/#/portfolio">Portfolio</a>.</p>
      <h3>My limit order shows Filled. What now?</h3><p>Press Claim. See <a href="#limit-orders">Limit orders</a>.</p>
      <h3>Who can create pools?</h3><p>Anyone. See <a href="#create-a-pool">Create a pool</a>.</p>
      <h3>Where do I follow updates?</h3><p>On X: <a href="https://x.com/binra_xyz" target="_blank" rel="noopener">@binra_xyz</a>.</p>` },
  ];
}

let P = [];
function sidebar(list, q) {
  const side = $('#side');
  if (q) {
    side.innerHTML = `<h5>${list.length ? 'Results' : 'No results'}</h5>` + list.map((p) => `<a class="hit" href="#${p.id}"><b>${esc(p.title)}</b><small>${esc(p.group)}</small></a>`).join('');
    return;
  }
  const groups = [...new Set(P.map((p) => p.group))];
  side.innerHTML = groups.map((g) => `<h5>${esc(g)}</h5>` + P.filter((p) => p.group === g).map((p) => `<a href="#${p.id}" data-id="${p.id}">${esc(p.title)}</a>`).join('')).join('');
}

function show() {
  const id = location.hash.slice(1) || 'introduction';
  let p = P.find((x) => x.id === id), anchor = null;
  if (!p) { p = P.find((x) => x.body.includes(`id="${id}"`)) || P[0]; anchor = id; }
  const i = P.indexOf(p);
  document.title = `${p.title} · BINRA Docs`;
  $('#art').innerHTML = `<div class="crumb">${esc(p.group)}</div><h1>${esc(p.title)}</h1><p class="lead">${esc(p.lead)}</p>${p.body}`;
  const prev = P[i - 1], next = P[i + 1];
  $('#pn').innerHTML = `${prev ? `<a href="#${prev.id}"><small>Previous</small><b>${esc(prev.title)}</b></a>` : ''}${next ? `<a class="next" href="#${next.id}"><small>Next</small><b>${esc(next.title)}</b></a>` : ''}`;
  document.querySelectorAll('#side a[data-id]').forEach((a) => a.classList.toggle('on', a.dataset.id === p.id));
  const hs = [...document.querySelectorAll('#art h2[id]')];
  $('#toc').innerHTML = hs.length ? `<h5>On this page</h5>${hs.map((h) => `<a href="#${h.id}" data-h="${h.id}">${esc(h.textContent)}</a>`).join('')}` : '';
  $('#side').classList.remove('open'); $('#menu').setAttribute('aria-expanded', 'false');
  if (anchor) document.getElementById(anchor)?.scrollIntoView(); else scrollTo(0, 0);
}

const searchText = (p) => `${p.title} ${p.group} ${p.lead} ${p.body.replace(/<[^>]+>/g, ' ')}`.toLowerCase();

async function boot() {
  try { const r = await fetch('/config.json', { cache: 'no-store' }); if (r.ok) Object.assign(cfg, await r.json()); } catch {}
  P = pages();
  sidebar(P);
  show();
  addEventListener('hashchange', show);
  $('#q').addEventListener('input', (e) => { const q = e.target.value.trim().toLowerCase(); sidebar(q ? P.filter((p) => searchText(p).includes(q)) : P, q); if (q) { $('#side').classList.add('open'); } });
  addEventListener('keydown', (e) => { if (e.key === '/' && document.activeElement !== $('#q')) { e.preventDefault(); $('#q').focus(); } if (e.key === 'Escape') { $('#q').value = ''; sidebar(P); show(); } });
  $('#menu').addEventListener('click', () => { const o = $('#side').classList.toggle('open'); $('#menu').setAttribute('aria-expanded', String(o)); });
  // highlight current section in the right-hand table of contents
  const io = new IntersectionObserver((es) => es.forEach((en) => { if (en.isIntersecting) document.querySelectorAll('#toc a').forEach((a) => a.classList.toggle('on', a.dataset.h === en.target.id)); }), { rootMargin: '-80px 0px -70% 0px' });
  new MutationObserver(() => document.querySelectorAll('#art h2[id]').forEach((h) => io.observe(h))).observe($('#art'), { childList: true });
  document.querySelectorAll('#art h2[id]').forEach((h) => io.observe(h));
}
boot();
