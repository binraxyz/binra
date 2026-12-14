import { createPublicClient, createWalletClient, custom, http, erc20Abi, maxUint256, defineChain, parseAbiItem } from 'viem';
import factoryAbi from './abi/LBFactory.json';
import routerAbi from './abi/LBRouter.json';
import quoterAbi from './abi/LBQuoter.json';
import pairAbi from './abi/LBPair.json';
import lensAbi from './abi/BinraLens.json';
import limitAbi from './abi/BinraLimitOrders.json';
import { priceFromId, distributions, minOut } from './dlmm.js';

/* ------------------------------------------------------------------ config */

export const cfg = {
  chainId: 4663,
  chainName: 'Robinhood Chain',
  rpcUrl: 'https://rpc.mainnet.chain.robinhood.com',
  explorer: 'https://robin.etherscan.io',
  contracts: null, // filled from /config.json after deployment
  telegramBot: '',
  slippageBps: 50,
};
export let tokens = [];
export let chain;
export let pub;

export async function boot() {
  try {
    const r = await fetch('/config.json', { cache: 'no-store' });
    if (r.ok) Object.assign(cfg, await r.json());
  } catch {}
  tokens = (await (await fetch('/tokens.json')).json()).tokens;
  if (cfg.contracts?.weth) tokenBy('WETH').address = cfg.contracts.weth;
  if (cfg.contracts?.usdg) tokenBy('USDG').address = cfg.contracts.usdg;
  for (const [sym, a] of Object.entries(cfg.tokenAddresses || {})) if (tokenBy(sym)) tokenBy(sym).address = a;
  chain = defineChain({
    id: cfg.chainId,
    name: cfg.chainName,
    nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
    rpcUrls: { default: { http: [cfg.rpcUrl] } },
    blockExplorers: { default: { name: 'Explorer', url: cfg.explorer } },
  });
  pub = createPublicClient({ chain, transport: http(cfg.rpcUrl, { batch: true }), pollingInterval: 1_000 });
}

export const live = () => Boolean(cfg.contracts?.factory && cfg.contracts?.lens);
export const C = () => cfg.contracts;
export const tokenBy = (s) => tokens.find((t) => t.symbol === s);
export const tokenAt = (a) => tokens.find((t) => t.address.toLowerCase() === String(a).toLowerCase());
export const txUrl = (h) => `${cfg.explorer}/tx/${h}`;
export const addrUrl = (a) => `${cfg.explorer}/address/${a}`;
const read = (address, abi, functionName, args = []) => pub.readContract({ address, abi, functionName, args });
const deadline = () => BigInt(Math.floor(Date.now() / 1000) + 900);
const M128 = (1n << 128n) - 1n;
export const unpack = (b) => { const v = BigInt(b); return [v & M128, v >> 128n]; };

/* ------------------------------------------------------------------ pools */

let ethUsd = 0;
export const getEthUsd = () => ethUsd;

function shapePool(p) {
  const X = tokenAt(p.tokenX) || { symbol: p.symbolX, name: p.symbolX, decimals: p.decimalsX, address: p.tokenX };
  const Y = tokenAt(p.tokenY) || { symbol: p.symbolY, name: p.symbolY, decimals: p.decimalsY, address: p.tokenY };
  const price = priceFromId(p.activeId, p.binStep, X.decimals, Y.decimals);
  const rx = Number(p.reserveX) / 10 ** X.decimals;
  const ry = Number(p.reserveY) / 10 ** Y.decimals;
  const baseFee = (p.binStep * p.baseFactor) / 1e6; // percent
  return { pair: p.pair, X, Y, binStep: p.binStep, activeId: p.activeId, price, rx, ry, baseFee, protocolShare: p.protocolShare / 100, vol: p.volatilityAccumulator };
}

export function usdOf(pool, amountY) {
  if (pool.Y.symbol === 'USDG') return amountY;
  if (pool.Y.symbol === 'WETH') return amountY * ethUsd;
  return 0;
}
export const tvlUsd = (p) => usdOf(p, p.ry + p.rx * p.price);

export async function loadPools() {
  if (!live()) return [];
  const n = Number(await read(C().lens, lensAbi, 'getPoolCount'));
  const out = [];
  for (let i = 0; i < n; i += 50) {
    const { result } = await pub.simulateContract({ address: C().lens, abi: lensAbi, functionName: 'getPools', args: [BigInt(i), 50n] });
    out.push(...result.map(shapePool));
  }
  const ref = out.filter((p) => p.X.symbol === 'WETH' && p.Y.symbol === 'USDG').sort((a, b) => b.ry - a.ry)[0];
  ethUsd = ref ? ref.price : 0;
  return out;
}

export async function loadPool(pair) {
  return shapePool(await read(C().lens, lensAbi, 'getPool', [pair]));
}

export async function loadBins(pool, radius = 60) {
  const bins = await read(C().lens, lensAbi, 'getBins', [pool.pair, radius]);
  return bins.map((b) => {
    const id = Number(b.id);
    const x = Number(b.reserveX) / 10 ** pool.X.decimals;
    const y = Number(b.reserveY) / 10 ** pool.Y.decimals;
    const price = priceFromId(id, pool.binStep, pool.X.decimals, pool.Y.decimals);
    return { id, k: id - pool.activeId, x, y, price, valueY: y + x * price };
  });
}

export async function loadUserBins(pool, user, radius = 200) {
  const bins = await read(C().lens, lensAbi, 'getUserBins', [pool.pair, user, radius]);
  return bins.map((b) => ({ id: Number(b.id), shares: b.shares, x: Number(b.amountX) / 10 ** pool.X.decimals, y: Number(b.amountY) / 10 ** pool.Y.decimals }));
}

/* 24h activity from Swap events, scanned in chunks. Cached per session for 2 minutes. */
const SWAP = parseAbiItem('event Swap(address indexed sender, address indexed to, uint24 id, bytes32 amountsIn, bytes32 amountsOut, uint24 volatilityAccumulator, bytes32 totalFees, bytes32 protocolFees)');
export async function activity24h(pools) {
  const key = `binra:act:${cfg.chainId}:${pools.length}`;
  try { const c = JSON.parse(sessionStorage.getItem(key)); if (c && Date.now() - c.t < 120_000) return c.v; } catch {}
  const latest = await pub.getBlock();
  const past = await pub.getBlock({ blockNumber: latest.number > 100_000n ? latest.number - 100_000n : 0n });
  const perSec = Number(latest.number - past.number) / Math.max(1, Number(latest.timestamp - past.timestamp));
  const from = latest.number - BigInt(Math.ceil(perSec * 86_400));
  const byPair = Object.fromEntries(pools.map((p) => [p.pair.toLowerCase(), { vol: 0, fees: 0, swaps: 0 }]));
  const step = 50_000n;
  for (let a = from < 0n ? 0n : from; a <= latest.number; a += step) {
    const b = a + step - 1n > latest.number ? latest.number : a + step - 1n;
    const logs = await pub.getLogs({ address: pools.map((p) => p.pair), event: SWAP, fromBlock: a, toBlock: b }).catch(() => []);
    for (const l of logs) {
      const p = pools.find((x) => x.pair.toLowerCase() === l.address.toLowerCase());
      const s = byPair[l.address.toLowerCase()];
      const [ix, iy] = unpack(l.args.amountsIn);
      const [fx, fy] = unpack(l.args.totalFees);
      const inY = Number(iy) / 10 ** p.Y.decimals + (Number(ix) / 10 ** p.X.decimals) * p.price;
      const feeY = Number(fy) / 10 ** p.Y.decimals + (Number(fx) / 10 ** p.X.decimals) * p.price;
      s.vol += usdOf(p, inY); s.fees += usdOf(p, feeY); s.swaps++;
    }
  }
  try { sessionStorage.setItem(key, JSON.stringify({ t: Date.now(), v: byPair })); } catch {}
  return byPair;
}

/* ------------------------------------------------------------------ quotes */

export async function quote(tin, tout, amountIn) {
  const a = tin.native ? tokenBy('WETH').address : tin.address;
  const b = tout.native ? tokenBy('WETH').address : tout.address;
  const quoteAssets = [tokenBy('USDG').address, tokenBy('WETH').address].map((x) => x.toLowerCase());
  const direct = quoteAssets.includes(a.toLowerCase()) || quoteAssets.includes(b.toLowerCase());
  const route = direct ? [a, b] : [a, tokenBy('USDG').address, b];
  let q = await read(C().quoter, quoterAbi, 'findBestPathFromAmountIn', [route, amountIn]);
  if (!direct && q.amounts.at(-1) === 0n) q = await read(C().quoter, quoterAbi, 'findBestPathFromAmountIn', [[a, tokenBy('WETH').address, b], amountIn]);
  if (q.amounts.at(-1) === 0n) throw new Error('No liquidity for this pair yet.');
  const out = q.amounts.at(-1);
  const ideal = q.virtualAmountsWithoutSlippage.at(-1);
  return { q, out, impact: ideal > 0n ? Number(((ideal - out) * 10000n) / ideal) / 100 : 0, fee: q.fees.reduce((s, f) => s + Number(f), 0) / 1e16 };
}

/* ------------------------------------------------------------------ wallet */

let provider = null;
export let account = null;
const listeners = new Set();
export const onAccount = (f) => { listeners.add(f); return () => listeners.delete(f); };
const emit = () => listeners.forEach((f) => f(account));

export const wallets = [];
if (typeof window !== 'undefined') {
  window.addEventListener('eip6963:announceProvider', (e) => {
    if (!wallets.some((w) => w.info.uuid === e.detail.info.uuid)) wallets.push(e.detail);
  });
  window.dispatchEvent(new Event('eip6963:requestProvider'));
}

export async function connect(p) {
  provider = p || window.ethereum;
  if (!provider) throw new Error('No wallet found. Install MetaMask, Rabby or another EVM wallet.');
  const [a] = await provider.request({ method: 'eth_requestAccounts' });
  await ensureChain();
  account = a;
  provider.on?.('accountsChanged', (l) => { account = l[0] || null; emit(); });
  
  emit();
  return a;
}

export function disconnect() {
  account = null; provider = null;
  try { localStorage.removeItem('binra:wallet'); } catch {}
  emit();
}

async function ensureChain() {
  const hex = `0x${cfg.chainId.toString(16)}`;
  try {
    await provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: hex }] });
  } catch (e) {
    if (e?.code !== 4902 && e?.data?.originalError?.code !== 4902) throw e;
    await provider.request({ method: 'wallet_addEthereumChain', params: [{ chainId: hex, chainName: cfg.chainName, nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, rpcUrls: [cfg.rpcUrl], blockExplorerUrls: [cfg.explorer] }] });
  }
}

const wc = () => {
  if (!account) throw new Error('Connect a wallet first.');
  return createWalletClient({ chain, transport: custom(provider), account });
};

async function send(address, abi, functionName, args = [], value) {
  await ensureChain();
  const w = wc();
  const { request } = await pub.simulateContract({ account, address, abi, functionName, args, value });
  const hash = await w.writeContract(request);
  const r = await pub.waitForTransactionReceipt({ hash });
  if (r.status !== 'success') throw new Error('Transaction reverted');
  return { hash, request };
}

async function approve(token, spender, amount, onStep) {
  const al = await read(token, erc20Abi, 'allowance', [account, spender]);
  if (al >= amount) return;
  onStep?.('Approve the token in your wallet');
  await send(token, erc20Abi, 'approve', [spender, maxUint256]);
}

export async function balanceOf(t, who = account) {
  if (!who) return 0n;
  if (t.native) return pub.getBalance({ address: who });
  return read(t.address, erc20Abi, 'balanceOf', [who]);
}

/* ------------------------------------------------------------------ actions */

export async function swap(tin, tout, amountIn, qt, onStep) {
  const path = { pairBinSteps: qt.q.binSteps, versions: qt.q.versions, tokenPath: qt.q.route };
  const min = minOut(qt.out, cfg.slippageBps);
  if (tin.native) { onStep?.('Confirm the swap'); return (await send(C().router, routerAbi, 'swapExactNATIVEForTokens', [min, path, account, deadline()], amountIn)).hash; }
  await approve(tin.address, C().router, amountIn, onStep);
  onStep?.('Confirm the swap');
  const fn = tout.native ? 'swapExactTokensForNATIVE' : 'swapExactTokensForTokens';
  return (await send(C().router, routerAbi, fn, [amountIn, min, path, account, deadline()])).hash;
}

export async function addLiquidity(pool, amountX, amountY, shape, width, useNative, onStep) {
  const d = distributions(shape, width);
  const p = {
    tokenX: pool.X.address, tokenY: pool.Y.address, binStep: BigInt(pool.binStep),
    amountX, amountY, amountXMin: minOut(amountX, 100), amountYMin: minOut(amountY, 100),
    activeIdDesired: BigInt(pool.activeId), idSlippage: 5n,
    deltaIds: d.deltaIds, distributionX: d.distributionX, distributionY: d.distributionY,
    to: account, refundTo: account, deadline: deadline(),
  };
  const nativeX = useNative && pool.X.symbol === 'WETH';
  const nativeY = useNative && pool.Y.symbol === 'WETH';
  if (amountX > 0n && !nativeX) await approve(pool.X.address, C().router, amountX, onStep);
  if (amountY > 0n && !nativeY) await approve(pool.Y.address, C().router, amountY, onStep);
  onStep?.('Confirm the deposit');
  if (nativeX || nativeY) return (await send(C().router, routerAbi, 'addLiquidityNATIVE', [p], nativeX ? amountX : amountY)).hash;
  return (await send(C().router, routerAbi, 'addLiquidity', [p])).hash;
}

export async function removeLiquidity(pool, bins, pct, onStep) {
  const ok = await read(pool.pair, pairAbi, 'isApprovedForAll', [account, C().router]);
  if (!ok) { onStep?.('Allow the router to withdraw'); await send(pool.pair, pairAbi, 'approveForAll', [C().router, true]); }
  onStep?.('Confirm the withdrawal');
  const ids = bins.map((b) => BigInt(b.id));
  const amts = bins.map((b) => (b.shares * BigInt(pct)) / 100n);
  return (await send(C().router, routerAbi, 'removeLiquidity', [pool.X.address, pool.Y.address, pool.binStep, 0n, 0n, ids, amts, account, deadline()])).hash;
}

export async function createPool(X, Y, activeId, binStep, onStep) {
  onStep?.('Confirm pool creation');
  return (await send(C().router, routerAbi, 'createLBPair', [X.address, Y.address, activeId, binStep])).hash;
}

export async function existingPools(X, Y) {
  if (!live()) return [];
  return read(C().factory, factoryAbi, 'getAllLBPairs', [X.address, Y.address]);
}
export const openBinSteps = async () => (live() ? (await read(C().factory, factoryAbi, 'getOpenBinSteps')).map(Number) : []);
export const isQuoteAsset = (t) => read(C().factory, factoryAbi, 'isQuoteAsset', [t.address]);

/* limit orders: type 0 BID, 1 ASK */
export async function placeLimit(pool, side, binId, amount, onStep) {
  const tin = side === 'sell' ? pool.X : pool.Y;
  await approve(tin.address, C().limitOrders, amount, onStep);
  onStep?.('Confirm the order');
  return (await send(C().limitOrders, limitAbi, 'placeOrder', [pool.pair, side === 'sell' ? 1 : 0, binId, amount])).hash;
}
export const claimLimit = async (id) => (await send(C().limitOrders, limitAbi, 'claim', [BigInt(id)])).hash;
export const cancelLimit = async (id) => (await send(C().limitOrders, limitAbi, 'cancel', [BigInt(id)])).hash;
export const executeLimit = async (o) => (await send(C().limitOrders, limitAbi, 'execute', [o.pair, o.type, o.binId])).hash;

const PLACED = parseAbiItem('event OrderPlaced(uint256 indexed orderId, address indexed owner, address indexed pair, uint8 orderType, uint24 binId, uint256 amount, uint256 liquidity)');
export async function myOrders(pairFilter) {
  if (!account || !C()?.limitOrders) return [];
  const logs = await pub.getLogs({ address: C().limitOrders, event: PLACED, args: { owner: account, ...(pairFilter ? { pair: pairFilter } : {}) }, fromBlock: BigInt(cfg.startBlock || 0) }).catch(() => []);
  const out = [];
  for (const l of logs) {
    const id = l.args.orderId;
    const [, pair, type, binId, batchId, liquidity, closed] = await read(C().limitOrders, limitAbi, 'orders', [id]);
    const batch = await read(C().limitOrders, limitAbi, 'getBatch', [pair, type, binId, batchId]);
    const filled = batch.executed || (await read(C().limitOrders, limitAbi, 'isFilled', [pair, type, binId]));
    out.push({ id: id.toString(), pair, type: Number(type), side: Number(type) === 1 ? 'sell' : 'buy', binId: Number(binId), amount: l.args.amount, liquidity, closed, executed: batch.executed, filled });
  }
  return out.reverse();
}

/** Current total swap fee of a pool, in percent (base + volatility part). */
export async function feeNow(pool) {
  const s = await read(pool.pair, pairAbi, 'getStaticFeeParameters');
  const v = await read(pool.pair, pairAbi, 'getVariableFeeParameters');
  const bs = BigInt(pool.binStep);
  const base = BigInt(s[0]) * bs * 10n ** 10n;
  const prod = BigInt(v[0]) * bs;
  const variable = (prod * prod * BigInt(s[4]) + 99n) / 100n;
  return { total: Number(base + variable) / 1e16, base: Number(base) / 1e16 };
}
