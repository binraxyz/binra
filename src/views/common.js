import { esc } from '../ui.js';

// Shown only until the contracts are deployed and /config.json holds their addresses.
export const launching = (what) => `<div class="panel empty">
  <svg width="120" height="64" viewBox="0 0 120 64" aria-hidden="true" style="margin:0 auto">${Array.from({ length: 15 }, (_, i) => { const d = i - 7; const h = 8 + 50 * Math.exp(-(d * d) / 14); return `<rect x="${i * 8}" y="${64 - h}" width="6" height="${h}" rx="1.5" fill="${d < 0 ? '#36f1b0' : d > 0 ? '#7aa8ff' : '#f4f7fa'}" opacity="${0.5 + 0.5 * Math.exp(-(d * d) / 30)}"/>`; }).join('')}</svg>
  <h3>${esc(what)} open at launch</h3>
  <p>BINRA's contracts are being deployed to Robinhood Chain. This page fills in from the chain the moment they go live.</p>
  <a class="btn" href="/docs/">Read how it works</a></div>`;

export const connectPrompt = (text = 'Connect a wallet on Robinhood Chain to continue.') => `<div class="empty"><h3>Connect your wallet</h3><p>${esc(text)}</p><button class="btn pri" data-connect>Connect wallet</button></div>`;
