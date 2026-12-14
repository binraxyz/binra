import { mountHero } from '../hero.js';
import { live, loadPools, tokens, tvlUsd, activity24h, cfg } from '../chain.js';
import { esc, ti, usd, num, $, disp } from '../ui.js';

const css = `
.hero{position:relative;min-height:min(92vh,880px);display:flex;align-items:center;overflow:hidden;isolation:isolate}
.hero canvas{position:absolute;inset:0;width:100%;height:100%;z-index:-1}
.hero::before{content:"";position:absolute;inset:0;z-index:-2;background:radial-gradient(60% 55% at 70% 45%,#0f2a22 0,transparent 60%),radial-gradient(40% 40% at 88% 70%,#13203d 0,transparent 70%),radial-gradient(50% 60% at 10% 10%,#0b1219 0,transparent 70%)}
.hero::after{content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(90deg,var(--bg) 0,rgba(5,7,10,.88) 30%,rgba(5,7,10,0) 62%),linear-gradient(0deg,var(--bg) 0,transparent 25%);pointer-events:none}
.hero .wrap{width:100%;padding-top:72px;padding-bottom:110px}
.eyebrow{display:inline-flex;align-items:center;gap:10px;padding:7px 14px 7px 8px;border-radius:999px;background:#ffffff08;border:1px solid #ffffff14;font-size:14px;color:var(--ink2);margin-bottom:28px}
.eyebrow b{font-weight:600;color:var(--ink)}
.eyebrow .ti{box-shadow:none}
.hero h1{font-size:clamp(48px,7.6vw,108px);line-height:.94;letter-spacing:-.05em;font-weight:650;margin:0 0 26px;max-width:10.5ch}
.hero h1 em{font-style:normal;background:linear-gradient(90deg,var(--y),#a6ffe0 45%,var(--x));-webkit-background-clip:text;background-clip:text;color:transparent}
.hero .sub{font-size:clamp(17px,1.6vw,20px);color:var(--ink2);max-width:48ch;margin:0 0 36px;line-height:1.5}
.ctas{display:flex;flex-wrap:wrap;gap:12px}
.hstats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));margin-top:64px;max-width:760px;border-top:1px solid #ffffff14}
.hstats div{padding:18px 18px 0 0}
.hstats b{display:block;font:600 26px/1.1 var(--mono);letter-spacing:-.03em}
.hstats span{font-size:13px;color:var(--mut)}
@media(max-width:700px){.hstats{grid-template-columns:repeat(2,minmax(0,1fr));row-gap:18px}.hero{align-items:flex-end}.hero{min-height:auto}.hero .wrap{padding-top:330px;padding-bottom:56px}.hero::after{background:linear-gradient(0deg,var(--bg) 35%,rgba(5,7,10,.4) 70%,transparent)}}

.tick{border-top:1px solid var(--line);border-bottom:1px solid var(--line);background:var(--bg1);overflow:hidden;position:relative}
.tick::before,.tick::after{content:"";position:absolute;top:0;bottom:0;width:120px;z-index:1;pointer-events:none}
.tick::before{left:0;background:linear-gradient(90deg,var(--bg1),transparent)}.tick::after{right:0;background:linear-gradient(-90deg,var(--bg1),transparent)}
.tick-in{display:flex;gap:40px;width:max-content;padding:16px 0;animation:mq 70s linear infinite}
.tick:hover .tick-in{animation-play-state:paused}
.tick span{display:flex;align-items:center;gap:10px;font-size:14px;white-space:nowrap}
.tick b{font-weight:600}.tick i{font-style:normal;color:var(--mut)}
@keyframes mq{to{transform:translateX(-50%)}}

.sec{padding:130px 0 0}
.kick{display:inline-flex;align-items:center;gap:8px;color:var(--y);font-weight:600;font-size:14px;margin-bottom:18px}
.kick::before{content:"";width:18px;height:2px;background:currentColor;border-radius:2px}
.h2{font-size:clamp(34px,4.6vw,60px);line-height:1.02;letter-spacing:-.04em;font-weight:650;margin:0 0 18px;max-width:18ch}
.lede{font-size:18px;color:var(--mut);max-width:58ch;margin:0 0 48px}
.split{display:grid;grid-template-columns:minmax(0,.9fr) minmax(0,1.1fr);gap:56px;align-items:center}
@media(max-width:960px){.split{grid-template-columns:minmax(0,1fr);gap:36px}}

.sim{padding:26px}
.sim-top{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:8px}
.simbins{display:flex;align-items:flex-end;gap:3px;height:230px;margin:22px 0 10px;position:relative}
.simbins i{flex:1;border-radius:4px 4px 1px 1px;position:relative;transition:height .25s,background .25s}
.simbins i.a{box-shadow:0 0 24px #ffffff55}
.simbins i.f::after{content:"";position:absolute;inset:0;border-radius:inherit;background:repeating-linear-gradient(135deg,#ffffff30 0 3px,transparent 3px 7px)}
.simax{display:flex;justify-content:space-between;font:12px var(--mono);color:var(--mut)}
.simout{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:20px}
.simout div{background:var(--bg1);border:1px solid var(--line);border-radius:14px;padding:12px 14px}
.simout span{display:block;font-size:12px;color:var(--mut)}
.simout b{font:600 18px var(--mono)}
.leg{display:flex;gap:16px;font-size:13px;color:var(--mut);flex-wrap:wrap}
.leg i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:7px;vertical-align:-1px}

.cards3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px}
@media(max-width:900px){.cards3{grid-template-columns:minmax(0,1fr)}}
.shape{padding:26px;overflow:hidden}
.shape svg{width:100%;height:120px;margin-bottom:22px}
.shape svg rect{transition:height .5s cubic-bezier(.2,.8,.2,1),y .5s cubic-bezier(.2,.8,.2,1)}
.shape h3{font-size:22px;margin:0 0 8px;letter-spacing:-.02em}
.shape p{margin:0;color:var(--mut);font-size:15px}
.shape .use{margin-top:16px}

.feechart{padding:26px}
.feechart svg{width:100%;height:260px;overflow:visible}
.bigs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px;margin-top:22px}
.bigs b{display:block;font:600 clamp(28px,3vw,38px)/1 var(--mono);letter-spacing:-.04em;margin-bottom:8px}
.bigs span{color:var(--mut);font-size:14px}

.lo{padding:30px}
.lo-vis{display:grid;grid-template-columns:repeat(19,minmax(0,1fr));gap:4px;align-items:end;height:200px}
.lo-vis i{border-radius:4px 4px 1px 1px}
.lo-steps{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;margin-top:24px}
.lo-steps div{border-top:2px solid var(--line2);padding-top:14px}
.lo-steps div.on{border-color:var(--y)}
.lo-steps b{display:block;margin-bottom:4px}
.lo-steps span{color:var(--mut);font-size:14px}
@media(max-width:700px){.lo-steps{grid-template-columns:minmax(0,1fr)}}

.duo{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px}
@media(max-width:900px){.duo{grid-template-columns:minmax(0,1fr)}}
.chat{display:grid;gap:10px;margin-top:24px}
.msg{padding:11px 14px;border-radius:14px 14px 14px 4px;background:var(--bg3);font-size:14.5px;max-width:88%;border:1px solid var(--line)}
.msg.me{justify-self:end;border-radius:14px 14px 4px 14px;background:#0f2a21;border-color:#1d4a3a}
.kb{display:flex;gap:6px;margin-top:8px}.kb span{flex:1;text-align:center;padding:7px;border-radius:9px;background:#ffffff0a;font-size:13px;font-weight:600}
pre.code{margin:20px 0 0;background:var(--bg1);border:1px solid var(--line);border-radius:14px;padding:18px;font:13px/1.65 var(--mono);color:var(--ink2);overflow-x:auto}
pre.code .k{color:var(--x)}pre.code .s{color:var(--y)}pre.code .c{color:var(--mut)}
.tools{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}

.trust{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:1px;background:var(--line);border:1px solid var(--line);border-radius:var(--r);overflow:hidden}
.trust>div{background:var(--bg1);padding:26px}
.trust b{display:block;font:600 30px/1 var(--mono);letter-spacing:-.03em;margin-bottom:10px}
.trust span{color:var(--mut);font-size:14px}
@media(max-width:900px){.trust{grid-template-columns:repeat(2,minmax(0,1fr))}}

.faq{max-width:860px}
.faq details{border-bottom:1px solid var(--line)}
.faq summary{list-style:none;cursor:pointer;padding:22px 0;font-size:19px;font-weight:550;display:flex;justify-content:space-between;gap:20px}
.faq summary::-webkit-details-marker{display:none}
.faq summary::after{content:"+";color:var(--mut);font-weight:400;font-size:24px;line-height:1;transition:transform .2s}
.faq details[open] summary::after{transform:rotate(45deg)}
.faq p{margin:0 0 22px;color:var(--ink2);max-width:70ch}

.cta{margin-top:130px;position:relative;overflow:hidden;border-radius:28px;padding:72px 48px;text-align:center;background:radial-gradient(80% 120% at 50% 0,#123b2e 0,#0a1410 55%,#070a0d 100%);border:1px solid #1d3b31}
.cta h2{font-size:clamp(34px,5vw,64px);letter-spacing:-.045em;line-height:1;margin:0 auto 18px;max-width:16ch;font-weight:650}
.cta p{color:var(--ink2);max-width:52ch;margin:0 auto 32px;font-size:18px}
.cta .ctas{justify-content:center}
.cta-bins{position:absolute;left:0;right:0;bottom:0;height:90px;display:flex;align-items:flex-end;gap:4px;opacity:.35;pointer-events:none;padding:0 4px}
.cta-bins i{flex:1;border-radius:3px 3px 0 0}
@media(max-width:600px){.cta{padding:56px 22px 90px}}
`;

const SHAPES = {
  spot: { t: 'Spot', d: 'Even across the range. A balanced default that earns on any move inside it.', use: 'Any market', f: () => 1 },
  curve: { t: 'Curve', d: 'Concentrated around the price. Highest fee capture when the market is calm.', use: 'Stable or range-bound pairs', f: (a) => Math.exp(-3 * a * a) },
  bidask: { t: 'Bid-Ask', d: 'Weighted toward the edges. Buys dips and sells rallies as the price swings.', use: 'Volatile names, DCA', f: (a) => 0.15 + a * a },
};

function shapeSvg(key, n = 21) {
  const f = SHAPES[key].f;
  const w = 100 / n;
  return `<svg viewBox="0 0 100 60" preserveAspectRatio="none" aria-hidden="true">${Array.from({ length: n }, (_, i) => {
    const k = i - (n - 1) / 2; const a = Math.abs(k) / ((n - 1) / 2);
    const h = 6 + 52 * f(a) / Math.max(...Array.from({ length: n }, (_, j) => f(Math.abs(j - (n - 1) / 2) / ((n - 1) / 2))));
    const c = k < 0 ? '#36f1b0' : k > 0 ? '#7aa8ff' : '#f4f7fa';
    return `<rect x="${i * w + 0.4}" y="${60 - h}" width="${w - 0.8}" height="${h}" rx=".8" fill="${c}" opacity="${0.55 + 0.45 * (1 - a)}"/>`;
  }).join('')}</svg>`;
}

// LB fee model for the 20 bps preset: base = baseFactor*binStep*1e10; variable = (va*binStep)^2*vfc/100 (1e18 = 100%)
function feeAt(binsMoved, binStep = 20, baseFactor = 10000, vfc = 20000, maxVa = 350000) {
  const va = Math.min(binsMoved * 10000, maxVa);
  const base = baseFactor * binStep * 1e10;
  const variable = ((va * binStep) ** 2 * vfc) / 100;
  return (base + variable) / 1e16;
}

function extras() {
  const parts = [];
  if (cfg.telegramBot) parts.push(`    <div class="panel pad"><div class="kick">Telegram</div><h3 style="font-size:30px;letter-spacing:-.03em;margin:0 0 10px">Trade from a chat.</h3>
      <p class="mut" style="margin:0">Swaps, liquidity and limit orders, with an alert the moment a position leaves its range. Every action shows its numbers and waits for your confirmation.</p>
      <div class="chat"><div class="msg me">/limit sell 2 NVDA at 190</div><div class="msg">Sell <b>2 NVDA</b> at <b>190.02 USDG</b> · bin +21<br><span class="mut">Fills when NVDA trades above 190.02. Earns fees until then.</span><div class="kb"><span>Confirm</span><span>Cancel</span></div></div><div class="msg">Order placed. I'll message you when it fills.</div></div>
      <a class="btn" style="margin-top:22px" href="#/bot">Open the bot</a>
    </div>
`);
  if (cfg.mcpUrl) parts.push(`    <div class="panel pad"><div class="kick">Agents</div><h3 style="font-size:30px;letter-spacing:-.03em;margin:0 0 10px">Built for AI agents.</h3>
      <p class="mut" style="margin:0">An MCP server and HTTP API let agents read pools, quote trades and build unsigned transactions their own wallets sign.</p>
<pre class="code"><span class="c">// claude_desktop_config.json</span>
{ <span class="k">"mcpServers"</span>: {
    <span class="k">"binra"</span>: { <span class="k">"url"</span>: <span class="s">"${esc(cfg.mcpUrl)}"</span> }
} }</pre>
      <div class="tools">${['list_pools', 'get_bins', 'quote_swap', 'build_swap', 'build_limit_order', 'get_position'].map((t) => `<span class="pill mono">${t}</span>`).join('')}</div>
      <a class="btn" style="margin-top:22px" href="#/agents">Agents docs</a>
    </div>
`);
  return parts.length ? `<section class="sec"><div class="wrap duo">${parts.join('')}</div></section>` : '';
}

export async function home(view) {
  const stocks = tokens.filter((t) => t.kind === 'stock');
  view.innerHTML = `<style>${css}</style>
  <section class="hero"><canvas id="hc" aria-hidden="true"></canvas><div class="wrap">
    <a class="eyebrow" href="#/pools"><span class="pairi">${['NVDA', 'TSLA', 'AAPL'].map((s) => ti(s, 's')).join('')}</span><span><b>${stocks.length} stock tokens</b> on Robinhood Chain</span></a>
    <h1>Liquidity, <em>bin&nbsp;by&nbsp;bin.</em></h1>
    <p class="sub">BINRA is the dynamic liquidity exchange for tokenized stocks. Swaps inside a bin fill at one price, fees rise when the market moves, and every order lands exactly where you put it.</p>
    <div class="ctas"><a class="btn pri lg arrow" href="#/swap">Launch app</a><a class="btn lg" href="#/pools">Explore pools</a></div>
    <div class="hstats" id="hstats">${['Total liquidity', 'Volume, 24h', 'Fees to LPs, 24h', 'Pools'].map((l) => `<div><b class="skel">$000.0K</b><span>${l}</span></div>`).join('')}</div>
  </div></section>

  <div class="tick" aria-label="Supported stock tokens"><div class="tick-in" id="tick"></div></div>

  <section class="sec"><div class="wrap split">
    <div>
      <div class="kick">Why bins</div>
      <h2 class="h2">One price per bin. Zero slippage inside it.</h2>
      <p class="lede">A pool is a row of price bins. A trade fills the active bin at its exact price, then steps to the next. Drag the slider and watch the order walk the book.</p>
      <div class="leg"><span><i style="background:var(--y)"></i>Quote token (USDG)</span><span><i style="background:var(--x)"></i>Stock token</span><span><i style="background:#fff"></i>Active bin</span></div>
    </div>
    <div class="panel sim">
      <div class="sim-top"><div class="seg acc" id="simside" style="width:220px"><button data-v="buy" class="on">Buy</button><button data-v="sell">Sell</button></div><span class="pill">Bin step 1%</span></div>
      <div class="lbl"><span>Trade size</span><b class="mono" id="simsz" style="color:var(--ink)"></b></div>
      <input type="range" id="simr" min="0" max="100" value="18" aria-label="Trade size">
      <div class="simbins" id="simb" role="img" aria-label="Bins being filled by the trade"></div>
      <div class="simax"><span>95.10</span><span>price</span><span>105.10</span></div>
      <div class="simout"><div><span>Bins crossed</span><b id="so1">0</b></div><div><span>Average price</span><b id="so2">100.00</b></div><div><span>Slippage</span><b id="so3">0.00%</b></div></div>
    </div>
  </div></section>

  <section class="sec"><div class="wrap">
    <div class="kick">Shape your liquidity</div>
    <h2 class="h2">Three shapes, any range.</h2>
    <p class="lede">Choose how your capital spreads across bins. Set the width from a single bin to hundreds. Withdraw any time; nothing is locked.</p>
    <div class="cards3">${Object.entries(SHAPES).map(([k, s]) => `<div class="panel shape">${shapeSvg(k)}<h3>${s.t}</h3><p>${s.d}</p><div class="use"><span class="pill">${s.use}</span></div></div>`).join('')}</div>
  </div></section>

  <section class="sec"><div class="wrap split">
    <div class="panel feechart"><div class="leg" style="justify-content:space-between"><span>Swap fee on a 20 bps pool</span><span class="mono">fee vs. recent price movement</span></div><svg id="fee" role="img" aria-label="Swap fee rising from 0.20% to about 1.18% as the price moves more bins"></svg></div>
    <div>
      <div class="kick">Dynamic fees</div>
      <h2 class="h2">LPs earn the most when risk is highest.</h2>
      <p class="lede" style="margin-bottom:10px">Every swap pays a base fee plus a variable part driven by how far the price has just moved. It climbs in a sell-off and decays as the market calms, so liquidity providers are paid for volatility instead of absorbing it.</p>
      <div class="bigs"><div><b>0.02–1%</b><span>base fee by bin step</span></div><div><b>90%</b><span>of fees to LPs</span></div><div><b>12</b><span>bin steps, 1–200 bps</span></div></div>
    </div>
  </div></section>

  <section class="sec"><div class="wrap">
    <div class="kick">Native limit orders</div>
    <h2 class="h2">Set a price. Get filled. Earn while you wait.</h2>
    <p class="lede">A BINRA limit order is liquidity in a single bin. When the market crosses it, your tokens are converted at that exact price — and until then the order collects swap fees like any LP position.</p>
    <div class="panel lo"><div class="lo-vis" id="lov"></div>
      <div class="lo-steps" id="los"><div class="on"><b>1 · Place</b><span>Sell 2 NVDA at a bin above the market. Tokens sit in that bin.</span></div><div><b>2 · Cross</b><span>Buyers push the price through the bin. It converts to USDG at your price.</span></div><div><b>3 · Claim</b><span>Claim your proceeds at the order's price. Claiming also locks the fill in.</span></div></div>
    </div>
  </div></section>

  ${extras()}

  <section class="sec"><div class="wrap">
    <div class="kick">Built on proven code</div>
    <h2 class="h2">The core is Liquidity Book. We didn't rewrite it.</h2>
    <p class="lede">Pools, router, quoter and factory are LFJ's Liquidity Book v2.2 — audited and battle-tested across multiple chains — used unmodified under its MIT license. BINRA's additions are small, separate contracts.</p>
    <div class="trust"><div><b>v2.2</b><span>Liquidity Book core, unmodified</span></div><div><b>322</b><span>contract tests passing</span></div><div><b>0</b><span>upgrade paths on pool contracts</span></div><div><b>MIT</b><span>open-source license</span></div></div>
  </div></section>

  <section class="sec"><div class="wrap faq">
    <div class="kick">FAQ</div><h2 class="h2">Questions</h2>
    ${[
      ['What can I trade?', 'Tokenized stocks issued by Robinhood on Robinhood Chain — NVDA, TSLA, AAPL, SPY and more — against USDG or ETH. BINRA does not issue these tokens; their eligibility and terms are Robinhood\'s.'],
      ['How do I earn as a liquidity provider?', 'Every swap that crosses your bins pays you a share of its fee. Pick a shape and a range; the closer your liquidity sits to where trading happens, the more you earn. Withdraw any time.'],
      ['What happens if the price leaves my range?', 'Your position stops earning and holds only one token. BINRA marks it as out of range in your portfolio so you can withdraw and re-centre it.'],
      ['How do limit orders fill?', 'Your tokens sit in a single bin. When the market trades through that bin they convert at its price. Claim once the price has passed it: claiming locks the fill in so it cannot be undone.'],
      ['Who can create a pool?', 'Anyone, for any token against USDG or ETH, at any of the 12 bin steps. The app checks your starting price against existing markets and warns you about gaps.'],
      ['What are the risks?', 'Smart-contract risk, impermanent loss, and the stock tokens\' own terms. Read the risks section of the docs before you deposit.'],
    ].map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('')}
  </div></section>

  <div class="wrap"><div class="cta"><h2>Put liquidity where it counts.</h2><p>Open a position on Robinhood Chain in one transaction.</p><div class="ctas"><a class="btn pri lg arrow" href="#/pools">Provide liquidity</a><a class="btn lg" href="#/swap">Swap</a></div>
    <div class="cta-bins">${Array.from({ length: 60 }, (_, i) => { const d = i - 30; const h = 10 + 85 * Math.exp(-(d * d) / 160); return `<i style="height:${h}%;background:${d < 0 ? 'var(--y)' : d > 0 ? 'var(--x)' : '#fff'}"></i>`; }).join('')}</div></div></div>
  `;

  mountHero($('#hc'));

  // ticker
  const tick = (prices = {}) => {
    if (!$('#tick')) return;
    const items = stocks.map((t) => `<span>${ti(t.symbol, 's')}<b>${esc(t.symbol)}</b><i>${esc(t.name)}</i>${prices[t.symbol] ? `<b class="mono">${num(prices[t.symbol])}</b>` : ''}</span>`).join('');
    $('#tick').innerHTML = items + items;
  };
  tick();

  // simulator: 21 bins, price 100 at center, 1% step, 1000 units of value per bin
  let side = 'buy';
  const N = 21, C0 = 10, P = (k) => 100 * 1.01 ** (k - C0) / 1.01 ** 0;
  const sim = () => {
    const amt = +$('#simr').value / 100 * 6.5; // bins worth of value
    $('#simsz').textContent = `${(amt * 1000).toLocaleString('en-US', { maximumFractionDigits: 0 })} USDG`;
    let left = amt, cost = 0, units = 0, crossed = 0;
    const fill = new Array(N).fill(0);
    const dir = side === 'buy' ? 1 : -1;
    for (let k = C0; k >= 0 && k < N && left > 0; k += dir) {
      const cap = k === C0 ? 0.5 : 1;
      const use = Math.min(left, cap);
      fill[k] = use / cap; left -= use; cost += use * 1000; units += (use * 1000) / P(k); crossed += 1;
    }
    const newActive = C0 + dir * (crossed - 1);
    $('#simb').innerHTML = Array.from({ length: N }, (_, k) => {
      const base = 0.35 + 0.65 * Math.exp(-((k - C0) ** 2) / 40);
      let col = k < C0 ? 'var(--y)' : k > C0 ? 'var(--x)' : '#f4f7fa';
      if (fill[k] >= 1 && k !== C0) col = side === 'buy' ? 'var(--y)' : 'var(--x)';
      if (k === newActive) col = '#f4f7fa';
      return `<i class="${k === newActive ? 'a' : ''} ${fill[k] > 0 ? 'f' : ''}" style="height:${base * 100}%;background:${col}"></i>`;
    }).join('');
    const avg = units ? cost / units : 100;
    $('#so1').textContent = crossed ? crossed - 1 : 0;
    $('#so2').textContent = avg.toFixed(2);
    $('#so3').textContent = `${Math.abs(avg / 100 - 1) * 100 < 0.005 ? '0.00' : (Math.abs(avg / 100 - 1) * 100).toFixed(2)}%`;
  };
  $('#simr').addEventListener('input', sim);
  $('#simside').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; side = b.dataset.v; [...b.parentNode.children].forEach((x) => x.classList.toggle('on', x === b)); sim(); });
  sim();

  // fee chart
  const svg = $('#fee');
  const drawFee = () => {
    if (!svg.isConnected) return fro?.disconnect();
    const w = svg.clientWidth || 600, h = 260, pl = 44, pb = 28, pt = 12;
    const xs = Array.from({ length: 36 }, (_, i) => i);
    const max = feeAt(35);
    const X = (i) => pl + (i / 35) * (w - pl - 8), Y = (f) => pt + (1 - f / (max * 1.08)) * (h - pt - pb);
    const pts = xs.map((i) => `${X(i)},${Y(feeAt(i))}`).join(' ');
    const grid = [0, 0.25, 0.5, 0.75, 1, 1.25].filter((v) => v <= max * 1.08).map((v) => `<line x1="${pl}" x2="${w}" y1="${Y(v)}" y2="${Y(v)}" stroke="#1c2530"/><text x="${pl - 8}" y="${Y(v) + 4}" fill="#7f8b98" font-size="11" text-anchor="end" font-family="Geist Mono">${v.toFixed(2)}%</text>`).join('');
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    svg.innerHTML = `<defs><linearGradient id="fg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#36f1b0" stop-opacity=".35"/><stop offset="1" stop-color="#36f1b0" stop-opacity="0"/></linearGradient></defs>${grid}
      <polygon points="${X(0)},${Y(0)} ${pts} ${X(35)},${Y(0)}" fill="url(#fg)"/><polyline points="${pts}" fill="none" stroke="#36f1b0" stroke-width="2.5"/>
      <line x1="${pl}" x2="${w}" y1="${Y(feeAt(0))}" y2="${Y(feeAt(0))}" stroke="#7aa8ff" stroke-dasharray="4 5"/><text x="${w - 4}" y="${Y(feeAt(0)) - 8}" fill="#7aa8ff" font-size="12" text-anchor="end">base fee 0.20%</text>
      <circle cx="${X(35)}" cy="${Y(max)}" r="5" fill="#fff"/><text x="${X(35) - 10}" y="${Y(max) + 4}" fill="#f4f7fa" font-size="12" text-anchor="end" font-family="Geist Mono">${max.toFixed(2)}%</text>
      <text x="${pl}" y="${h - 6}" fill="#7f8b98" font-size="11">calm</text><text x="${w}" y="${h - 6}" fill="#7f8b98" font-size="11" text-anchor="end">35 bins moved</text>`;
  };
  var fro = new ResizeObserver(drawFee); fro.observe(svg);

  // limit order visual, animated through three stages
  let st = 0;
  const lov = () => {
    const act = st === 0 ? 9 : st === 1 ? 14 : 12;
    $('#lov').innerHTML = Array.from({ length: 19 }, (_, i) => {
      const order = i === 13;
      const h = order ? 92 : 25 + 55 * Math.exp(-((i - 9) ** 2) / 22);
      let c = i < act ? 'var(--y)' : i > act ? 'var(--x)' : '#f4f7fa';
      if (order) c = st === 0 ? 'repeating-linear-gradient(135deg,#7aa8ff 0 6px,#a8c6ff 6px 12px)' : 'repeating-linear-gradient(135deg,#36f1b0 0 6px,#8affd6 6px 12px)';
      return `<i style="height:${h}%;background:${c};opacity:${order || Math.abs(i - act) < 6 ? 1 : 0.5};${order ? 'box-shadow:0 0 30px #7aa8ff66' : ''}"></i>`;
    }).join('');
    [...$('#los').children].forEach((d, i) => d.classList.toggle('on', i <= st));
  };
  lov();
  const loi = setInterval(() => { if (!$('#lov')) return clearInterval(loi); st = (st + 1) % 3; lov(); }, 2600);

  // live stats
  const hs = $('#hstats');
  if (!live()) {
    hs.innerHTML = [['Pool creation', 'Open'], ['Stock tokens', String(stocks.length)], ['Quote assets', 'USDG · ETH'], ['Bin steps', '1–200 bps']].map(([l, v]) => `<div><b>${v}</b><span>${l}</span></div>`).join('');
    return;
  }
  try {
    const pools = await loadPools();
    const act = await activity24h(pools).catch(() => ({}));
    const tvl = pools.reduce((s, p) => s + tvlUsd(p), 0);
    const vol = Object.values(act).reduce((s, a) => s + a.vol, 0);
    if (!hs.isConnected) return;
    const fees = Object.values(act).reduce((s, a) => s + a.fees, 0) * (1 - (pools[0]?.protocolShare || 10) / 100);
    hs.innerHTML = [[usd(tvl), 'Total liquidity'], [usd(vol), 'Volume, 24h'], [usd(fees), 'Fees to LPs, 24h'], [String(pools.length), 'Pools']].map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('');
    const prices = {};
    pools.filter((p) => p.Y.symbol === 'USDG').sort((a, b) => b.ry - a.ry).forEach((p) => { if (!prices[p.X.symbol]) prices[p.X.symbol] = p.price; });
    tick(prices);
  } catch {
    if (hs.isConnected) hs.innerHTML = `<div style="grid-column:1/-1"><span>Network data unavailable right now.</span></div>`;
  }
  void disp;
}
