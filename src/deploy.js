// One-time browser deployment of BINRA to Robinhood Chain through the owner's wallet.
import { createPublicClient, createWalletClient, custom, http, defineChain, isAddress, getAddress, formatEther } from 'viem';
import factoryAbi from './abi/LBFactory.json';
import routerAbi from './abi/LBRouter.json';
import quoterAbi from './abi/LBQuoter.json';
import pairAbi from './abi/LBPair.json';
import lensAbi from './abi/BinraLens.json';
import limitAbi from './abi/BinraLimitOrders.json';
import code from './deploy-bytecode.json';
import { toast, esc } from './ui.js';

const CHAIN_ID = 4663;
const RPC = 'https://rpc.mainnet.chain.robinhood.com';
const EXPLORER = 'https://robin.etherscan.io';
const WETH = '0x0Bd7D308f8E1639FAb988df18A8011f41EAcAD73';
const USDG = '0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168';
const ZERO = '0x0000000000000000000000000000000000000000';
const FLASH_FEE = 5_000_000_000_000n; // 0.0005%
// binStep, baseFactor, filterPeriod, decayPeriod, reductionFactor, variableFeeControl, maxVolatilityAccumulator
const PRESETS = [
  [1, 20000, 10, 120, 5000, 2000000, 100000], [2, 15000, 10, 120, 5000, 500000, 250000], [5, 8000, 30, 600, 5000, 120000, 300000],
  [10, 10000, 30, 600, 5000, 40000, 350000], [15, 10000, 30, 600, 5000, 30000, 350000], [20, 10000, 30, 600, 5000, 20000, 350000],
  [25, 10000, 30, 600, 5000, 15000, 350000], [50, 8000, 30, 600, 5000, 8000, 350000], [80, 7500, 30, 600, 5000, 5000, 350000],
  [100, 7000, 30, 600, 5000, 4000, 350000], [125, 6400, 30, 600, 5000, 3200, 350000], [200, 5000, 30, 600, 5000, 2000, 350000],
];

const $ = (s) => document.querySelector(s);
const chain = defineChain({ id: CHAIN_ID, name: 'Robinhood Chain', nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, rpcUrls: { default: { http: [RPC] } } });
const pub = createPublicClient({ chain, transport: http(RPC), pollingInterval: 1000 });
const KEY = 'binra:deploy:v1';
let st = load();
let wallet, account;

function load() { try { return JSON.parse(localStorage.getItem(KEY)) || { done: {} }; } catch { return { done: {} }; } }
function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch {} }

// every step: id, label, run(ctx) -> { address?, hash }
function plan() {
  const s = [];
  s.push({ id: 'factory', label: 'Factory', deploy: () => ({ abi: factoryAbi, bytecode: code.LBFactory, args: [st.fee, account, FLASH_FEE] }) });
  s.push({ id: 'pairImplementation', label: 'Pair implementation', deploy: () => ({ abi: pairAbi, bytecode: code.LBPair, args: [st.done.factory.address] }) });
  s.push({ id: 'setImpl', label: 'Set pair implementation', call: () => [st.done.factory.address, factoryAbi, 'setLBPairImplementation', [st.done.pairImplementation.address]] });
  s.push({ id: 'quoteWETH', label: 'Add ETH as quote asset', call: () => [st.done.factory.address, factoryAbi, 'addQuoteAsset', [WETH]] });
  s.push({ id: 'quoteUSDG', label: 'Add USDG as quote asset', call: () => [st.done.factory.address, factoryAbi, 'addQuoteAsset', [USDG]] });
  for (const p of PRESETS) {
    s.push({ id: `preset${p[0]}`, label: `Bin step ${p[0]} (base fee ${((p[0] * p[1]) / 1e6).toFixed(2)}%)`, call: () => [st.done.factory.address, factoryAbi, 'setPreset', [p[0], p[1], p[2], p[3], p[4], p[5], st.share, p[6], true]] });
  }
  s.push({ id: 'router', label: 'Router', deploy: () => ({ abi: routerAbi, bytecode: code.LBRouter, args: [st.done.factory.address, ZERO, ZERO, ZERO, ZERO, WETH] }) });
  s.push({ id: 'quoter', label: 'Quoter', deploy: () => ({ abi: quoterAbi, bytecode: code.LBQuoter, args: [ZERO, ZERO, ZERO, st.done.factory.address, ZERO, ZERO, st.done.router.address] }) });
  s.push({ id: 'lens', label: 'Lens', deploy: () => ({ abi: lensAbi, bytecode: code.BinraLens, args: [st.done.factory.address] }) });
  s.push({ id: 'limitOrders', label: 'Limit orders', deploy: () => ({ abi: limitAbi, bytecode: code.BinraLimitOrders, args: [st.done.factory.address] }) });
  if (st.owner && st.owner.toLowerCase() !== account?.toLowerCase()) {
    s.push({ id: 'owner', label: 'Hand ownership to the owner address', call: () => [st.done.factory.address, factoryAbi, 'transferOwnership', [st.owner]] });
  }
  return s;
}

function paint(running) {
  const steps = plan();
  $('#steps').innerHTML = steps.map((x) => {
    const d = st.done[x.id];
    const cls = d ? 'done' : running === x.id ? 'run' : '';
    const r = d ? (d.address ? `<a href="${EXPLORER}/address/${d.address}" target="_blank" rel="noopener">${d.address.slice(0, 8)}…</a>` : `<a href="${EXPLORER}/tx/${d.hash}" target="_blank" rel="noopener">tx</a>`) : '';
    return `<div class="st ${cls}"><span class="ic">${d ? '✓' : ''}</span><span>${esc(x.label)}</span><span class="r">${r}</span></div>`;
  }).join('');
  const left = steps.filter((x) => !st.done[x.id]).length;
  $('#go').textContent = left === 0 ? 'All done' : Object.keys(st.done).length ? `Continue (${left} left)` : `Start deployment (${left} transactions)`;
  $('#go').disabled = left === 0 || !account;
  if (left === 0) showConfig();
}

async function connect() {
  const eth = window.ethereum;
  if (!eth) { toast('No wallet found', '<div class="mut">Install MetaMask or Rabby, then reload.</div>', 'e'); return; }
  [account] = await eth.request({ method: 'eth_requestAccounts' });
  account = getAddress(account);
  try { await eth.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: '0x1237' }] }); }
  catch (e) {
    if (e?.code !== 4902) throw e;
    await eth.request({ method: 'wallet_addEthereumChain', params: [{ chainId: '0x1237', chainName: 'Robinhood Chain', nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, rpcUrls: [RPC], blockExplorerUrls: [EXPLORER] }] });
  }
  wallet = createWalletClient({ chain, transport: custom(eth), account });
  if (st.deployer && st.deployer !== account) {
    toast('Different wallet', `<div class="mut">This deployment was started with ${esc(st.deployer)}. Switch back to it, or press Start over.</div>`, 'w');
  }
  const bal = await pub.getBalance({ address: account });
  $('#who').innerHTML = `<div><span>Deployer</span><b class="mono">${account.slice(0, 10)}…${account.slice(-6)}</b></div><div><span>Balance</span><b class="mono">${Number(formatEther(bal)).toFixed(4)} ETH</b></div>`;
  $('#conn').hidden = true;
  $('#form').hidden = false;
  $('#fee').value = st.fee || account;
  $('#own').value = st.owner || account;
  if (st.tg) $('#tg').value = st.tg;
  if (st.share) [...$('#ps').children].forEach((b) => b.classList.toggle('on', +b.dataset.v === st.share));
  const lock = Object.keys(st.done).length > 0;
  ['#fee', '#own'].forEach((s) => { $(s).disabled = lock; });
  const gp = await pub.getGasPrice();
  $('#cost').textContent = `About 21 million gas in total. At the current gas price that is roughly ${Number(formatEther(gp * 21_300_000n)).toFixed(5)} ETH, plus a small data fee; keep some extra.`;
  paint();
}

async function run() {
  const fee = $('#fee').value.trim(), own = $('#own').value.trim();
  if (!isAddress(fee) || !isAddress(own)) return toast('Check the addresses', '', 'w');
  if (!st.deployer) Object.assign(st, { deployer: account, fee: getAddress(fee), owner: getAddress(own), share: +$('#ps .on').dataset.v });
  st.tg = $('#tg').value.trim();
  if (st.deployer !== account) return toast('Wrong wallet', `<div class="mut">Connect ${esc(st.deployer)}.</div>`, 'e');
  if (!st.startBlock) st.startBlock = Number(await pub.getBlockNumber());
  save();
  $('#go').disabled = true;
  ['#fee', '#own'].forEach((s) => { $(s).disabled = true; });
  for (const step of plan()) {
    if (st.done[step.id]) continue;
    paint(step.id);
    try {
      let hash, address;
      if (step.deploy) {
        hash = await wallet.deployContract(step.deploy());
        const r = await pub.waitForTransactionReceipt({ hash });
        if (r.status !== 'success') throw new Error('Deployment reverted');
        address = r.contractAddress;
      } else {
        const [to, abi, fn, args] = step.call();
        const { request } = await pub.simulateContract({ account, address: to, abi, functionName: fn, args });
        hash = await wallet.writeContract(request);
        const r = await pub.waitForTransactionReceipt({ hash });
        if (r.status !== 'success') throw new Error(`${fn} reverted`);
      }
      st.done[step.id] = { hash, ...(address ? { address } : {}) };
      save();
    } catch (e) {
      const msg = e?.shortMessage || e?.message || String(e);
      toast(/reject|denied/i.test(msg) ? 'Paused' : 'Step failed', `<div class="mut">${esc(step.label)}: ${esc(msg.slice(0, 200))}. Press Continue to retry.</div>`, 'w');
      paint();
      return;
    }
  }
  paint();
  toast('BINRA is deployed', '<div class="mut">Download config.json below.</div>');
}

function config() {
  const d = st.done;
  return {
    chainId: CHAIN_ID, chainName: 'Robinhood Chain', rpcUrl: RPC, explorer: EXPLORER,
    contracts: { factory: d.factory.address, router: d.router.address, quoter: d.quoter.address, lens: d.lens.address, limitOrders: d.limitOrders.address, pairImplementation: d.pairImplementation.address, weth: WETH, usdg: USDG },
    owner: st.owner, feeRecipient: st.fee, startBlock: st.startBlock, telegramBot: st.tg || '', mcpUrl: '', slippageBps: 50, protocolSharePct: st.share / 100,
  };
}
function showConfig() {
  const text = JSON.stringify(config(), null, 1);
  $('#out').hidden = false;
  $('#cfg').textContent = text;
  $('#dl').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = 'config.json'; a.click(); };
  $('#cp').onclick = async () => { try { await navigator.clipboard.writeText(text); toast('Copied'); } catch { toast('Copy failed, select the text instead', '', 'w'); } };
  if (st.owner.toLowerCase() !== st.deployer.toLowerCase()) toast('One more step', `<div class="mut">From ${esc(st.owner)} call acceptOwnership() on the factory.</div>`, 'w');
}

$('#conn').onclick = () => connect().catch((e) => toast('Could not connect', `<div class="mut">${esc(e.shortMessage || e.message)}</div>`, 'e'));
$('#go').onclick = () => run();
$('#ps').onclick = (e) => { const b = e.target.closest('button'); if (!b || Object.keys(st.done).length) return; [...b.parentNode.children].forEach((x) => x.classList.toggle('on', x === b)); };
$('#reset').onclick = () => { if (Object.keys(st.done).length && !$('#reset').dataset.sure) { $('#reset').dataset.sure = '1'; $('#reset').textContent = 'Press again to forget this deployment'; return; } st = { done: {} }; save(); location.reload(); };
if (Object.keys(st.done).length && plan().every((x) => st.done[x.id])) showConfig();
