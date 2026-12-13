# Screenshots

Live captures from the running dashboard (mainnet, 1512px, light UI). Every number in them came
from a CoinGecko Analyst API call at capture time.

| File | What it shows |
| ---- | ------------- |
| `overview.png` | Full Overview tab: orbital chart, watchlist with per-pool status, populated audit log |
| `range-chart.png` | Orbital Range Chart with a simulated range that triggers `OUT_OF_RANGE` |
| `blink-preview.png` | Blink drawer after a real Jupiter transaction was built for a signing wallet |
| `audit-log.png` | Audit Logs tab with agent tick telemetry and endpoint citation pills |

Re-capturing:

```bash
npm run build && npm run start
# open http://localhost:3000, wait for the auto-analysis + tick, then screenshot at 1512px
```

Guidelines:

- Keep the `Powered by CoinGecko API` badge visible in every capture.
- Never include wallet balances, RPC keys or any `.env` content in a screenshot.
