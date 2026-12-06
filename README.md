[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![Rank](https://make.fun/badge/token-radar-01/enl784819-commits/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01)
[![Reward](https://make.fun/badge/token-radar-01/enl784819-commits/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01)

# Token Radar — which pre-token protocol is worth farming next?

A token launch radar built for make.fun's **Build the best token launch radar**
bounty ($1,325 in USDC). It reads a sealed DefiLlama snapshot (758 protocols,
40 on the watchlist), ranks every rankable pre-token protocol by implied value,
and hands in a web dashboard with the board, a detail view per protocol, farm
plans, and a live-token view.

## The value model (radar-2)

Implied value is derived only from the snapshot's own figures — no protocol
name is ever special-cased:

```
multiple(category) = median(mcap / TVL) over that category's traded protocols
implied = TVL × multiple × growth × maturity × breadth
growth    = 1 + clamp(7d change, −60%, +120%) × 0.5
maturity  = 0.6 + 0.4 × min(age, 1095d) / 1095d
breadth   = 1 + 0.02 × min(chains, 5)
```

The category multiple is calibrated at run time from the snapshot's own
token-bearing protocols (a category with fewer than 4 priced protocols falls
back to the global median). The board holds only protocols that record no
token; traded protocols are shown separately at their market cap.

## Layout

- `main.ts` — the program: reads the snapshot, writes `board.json`, the
  dashboard's `data.js`, and `dossier.json` (via `vendor/makefun-board.ts`).
- `lib/model.ts` — the model, the board, the farm plans.
- `dashboard/` — the static page (no network): board, detail view, live view,
  model page. Sortable, filterable, searchable.
- `screenshots/` — three renders of the dashboard: the board, a detail view,
  a filtered view.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
```

Node 22.18 or later. The program runs twice and writes identical bytes.
