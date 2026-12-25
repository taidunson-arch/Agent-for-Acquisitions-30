# Portfolio performance — development benchmark

Run `pnpm bench:portfolio` against a development database with the schema applied. The benchmark uses a disposable firm, a loopback HTTP server, synthetic identities and real PostgreSQL, records actual committee submissions, reviews and approvals, then removes the fixtures. Never point it at production. The baseline used the same workload before the performance changes (without the cache reset hook), after the financial corrections.

25 deals: 20 annual and five 168-line five-year monthly deals. Each has three documents with 200,000 bytes of raw text apiece. Detail is the first monthly deal. Cold resets the process calculation caches, not PostgreSQL or the JS runtime. Warm immediately repeats the request. SQL includes transaction control and activity writes observed through 10 ms after the request; bytes are PostgreSQL result field payloads, not browser transfer size. Delay is maximum observed event-loop delay with 1 ms sampling. Standalone reports are synchronous, with the number of rent roll lines (0 means annual) and years shown. All other rows start with the number of approved deals.

Single observations in the same workspace, not percentile estimates or a production SLA. Runtime warm-up and concurrent load matter, especially for the first annual report (slightly slower here). No Clerk network, remote browser, LLM or market-feed time is included.

| Workload | Elapsed ms before → after | SQL before → after | Bytes before → after | Max delay ms before → after |
|---|---:|---:|---:|---:|
| report-0-5 | 40.1 → 47.0 | 0 → 0 | 0 → 0 | 41.3 → 48.4 |
| report-168-5 | 293.2 → 37.8 | 0 → 0 | 0 → 0 | 294.4 → 39.1 |
| report-168-10 | 505.3 → 44.7 | 0 → 0 | 0 → 0 | 506.7 → 46.3 |
| report-400-10 | 1015.6 → 34.0 | 0 → 0 | 0 → 0 | 1016.6 → 35.2 |
| report-2000-10 | 4886.0 → 51.9 | 0 → 0 | 0 → 0 | 4890.6 → 53.1 |
| 0-list-cold | 1517.8 → 110.5 | 5 → 7 | 15130920 → 130923 | 1438.6 → 13.4 |
| 0-list-warm | 1493.8 → 18.3 | 5 → 7 | 15130920 → 130923 | 1362.1 → 2.6 |
| 0-summary-cold | 1452.3 → 76.5 | 5 → 7 | 15130920 → 130923 | 1404.0 → 14.3 |
| 0-summary-warm | 1487.2 → 16.7 | 5 → 7 | 15130920 → 130923 | 1457.5 → 2.0 |
| 0-detail-cold | 340.2 → 36.4 | 9 → 9 | 739518 → 119143 | 293.6 → 13.2 |
| 0-detail-warm | 288.3 → 14.3 | 9 → 9 | 739518 → 119143 | 268.0 → 2.7 |
| 0-stress-cold | 158.9 → 126.2 | 5 → 5 | 118651 → 118652 | 130.2 → 16.4 |
| 0-stress-warm | 113.1 → 19.2 | 5 → 5 | 118651 → 118652 | 105.3 → 3.7 |
| 5-list-cold | 3023.8 → 84.3 | 55 → 8 | 19236344 → 165650 | 1437.6 → 15.3 |
| 5-list-warm | 2882.2 → 12.4 | 55 → 8 | 19236344 → 165650 | 1420.8 → 1.6 |
| 5-summary-cold | 2949.3 → 67.3 | 55 → 8 | 19236344 → 165650 | 1451.2 → 10.5 |
| 5-summary-warm | 2800.6 → 16.2 | 55 → 8 | 19236344 → 165650 | 1343.2 → 1.6 |
| 5-detail-cold | 670.0 → 29.8 | 19 → 10 | 1558694 → 126109 | 319.3 → 11.3 |
| 5-detail-warm | 550.7 → 16.5 | 19 → 10 | 1558694 → 126109 | 261.8 → 4.9 |
| 5-stress-cold | 106.6 → 32.0 | 5 → 5 | 118676 → 118677 | 99.1 → 5.9 |
| 5-stress-warm | 97.6 → 10.3 | 5 → 5 | 118676 → 118677 | 90.4 → 2.4 |

## Interpretation and limits

- The approval check adds one query to the list, not a transaction per approval. Consistent snapshots cost two additional transaction statements on unapproved lists. Raw files stay out of model reads. The list still reads structured inputs, and projected history for approvals grows with revisions.
- Lists skip sensitivity calculations. For approved rows only, the submitted grids participate in a fresh comparison against the signed revision. Signing and closing rebuild the whole file. Bump the model version for material financial changes. Benchmark parity check: full reports matched the prior engine except generation time on annual and 7, 168, 400 and 2,000-line ten-year cases with renovation costs and downtime.
- Bounded per-process computation caches expire after 60 seconds and use firm, model and current input data. Writes on other instances are visible on the next read. Portfolio loops yield between deals; a single large model still consumes synchronous CPU. These are not stress tests of concurrent users.
- Every authenticated request still checks membership. The verified primary address for a bound account can be reused within its session for 15 seconds, so an external primary-address change may take that long to register. Role changes and membership revocation do not depend on this TTL. Activity receipts remain mandatory before protected actions.
- `pnpm test` exercises real routes, isolation, access revocation, batch checklist writes, concurrent change rejection, approval validity and financial checks. The CI workflow uses a fresh PostgreSQL service and no live identity or AI keys. The additive index SQL can be reapplied to a development schema without deleting data.
