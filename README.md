# BINRA

Dynamic liquidity exchange for tokenized stocks on Robinhood Chain — https://binra.xyz

- Site: Vite + vanilla JS + viem. `npm ci && npm run dev`
- Every push to `main` builds and publishes the site to GitHub Pages (`.github/workflows/deploy.yml`).
- Contracts: `contracts/` — Liquidity Book v2.2 by LFJ (MIT) plus `BinraLimitOrders` and `BinraLens`. Install dependencies with `forge install` (see `contracts/.gitmodules`), then `forge test`.

## Going live
1. Open https://binra.xyz/deploy.html, connect the deployer wallet, deploy, download `config.json`.
2. Add it to `public/config.json` in this repo and commit. The site switches to live data after the next deploy.
