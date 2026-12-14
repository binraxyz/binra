# BINRA

Dynamic liquidity exchange for tokenized stocks on Robinhood Chain — https://binra.xyz

- Site: Vite + vanilla JS + viem. `npm ci && npm run dev`
- Every push to `main` builds and publishes the site to GitHub Pages (`.github/workflows/deploy.yml`).
- Contracts: `contracts/` — Liquidity Book v2.2 by LFJ (MIT) plus `BinraLimitOrders` and `BinraLens`. Install dependencies with `forge install` (see `contracts/.gitmodules`), then `forge test`.

## Live
Contracts are deployed on Robinhood Chain; addresses are in `public/config.json` and on https://binra.xyz/docs/#contracts.
