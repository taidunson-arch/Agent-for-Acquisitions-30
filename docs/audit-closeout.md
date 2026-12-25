# ACQ/4.0 audit closeout

Development verification • December 24, 2026 • Not a production deployment

## What changed for acquisitions

The deal list now reads structured inputs instead of raw broker text. The model still determines pricing and verdicts; analyst notes are advisory. A lender quote is still required. No downloaded market rate silently changes a saved deal.

## 1 • Analyst, feeds and intake

1.1 — Debt uses only DGS10 and SOFR. Market research skips national rates; committee uses both sets. No review loads HUD. The market directory parses HUD in a worker. A live directory check returned 23 Raleigh properties dated December 8.

1.2 — Public data requests have independent deadlines and failure backoff. Rate and local feeds time out after three seconds; the separate HUD download allows eight seconds plus six for parsing. Across three cold Raleigh checks, Zillow took 183–394 ms and Wake County took 538–763 ms. A simulated SOFR outage did not trigger a new request after 61 seconds. Unavailable sources are not citable.

1.3 — Source requests share an in-flight promise and cache by URL within each process, including calibration and dashboard consumers. Four simulated markets plus calibration downloaded Zillow and Treasury once each. Separate server instances may each download a copy.

1.4 — Validation retains complete findings with known citations, removes invalid keys, warns about partial recovery, and rejects answers without supported findings. Citation membership is not proof that an interpretation is correct.

1.5 — Database history retains questions, validated findings and citations by firm, deal, mode and evidence revision. Reloading requires no paid call. Edits preserve historical notes; external evidence expires after 15 minutes. An explicit rerun can generate a new version. Deleting a deal also deletes its analyst notes.

1.6 — Document parsing allows 30 seconds with no SDK retries. Timeout or unusable output falls back to labeled-field extraction with a warning.

1.7 — A shared client handles bounded requests. Reviews stream progress, not unvalidated model text, and use a 3,072-token output limit. Review and broker extraction model requests allow 45 seconds each. Larger schedule outputs retain additional room.

1.8 — PostgreSQL coordinates admission across servers. Reviews allow six starts per user and twelve per firm per minute. Intake allows three concurrent files per user and six per firm. Reservations expire after interruptions.

1.9 — File reading and extraction run in groups of up to three. Successful extracts survive a partial package failure for retry within the open page. Users must retry or skip failed files before importing.

1.10 — Deterministic table parsing searches beyond the first 80 lines and scans the first supported table without retrying every header. With 50,000 repeated headers, rent-roll and T-12 tests took 117 ms and 172 ms in isolation. Model input includes up to 96,000 characters, sampling twelve regions for larger files. Omitted character counts are flagged. Partial AI schedules are withheld; partial direct extracts cannot be applied automatically. Sampling is not exhaustive document review.

1.11 — Failures are classified without logging file text or model output. Timeout, missing summary, malformed JSON, invalid fields and provider limits have distinct categories.

## 2 • Portfolio and database

2.1 — Headline calculations omit both sensitivity grids. Bounded firm-specific calculation caches use current inputs; portfolio work yields between files.

2.2 — Scenarios reuse operating schedules by growth rate. Five full report comparisons matched the prior corrected engine except generation timestamps, including a 2,000-line renovation case.

2.3 — Portfolio, detail and preview queries omit raw document contents. Input size is bounded.

2.4 — Approval checks are batched. Submitted grids participate in revision validation, while signing and closing recompute the full model. Five approvals required eight statements on the list instead of 55.

2.5 — Session-bound verified email can be reused for 15 seconds; membership and permissions are checked each request. Ownership and activity receipt share a round trip. Protected access still requires an audit record.

2.6 — Added seven portfolio indexes and indexes for review history and quota reservations. Versioned SQL is additive.

2.7 — Bounded pool, idle error handling, serial transaction reads, read-only execution views, and batched checklist edits replace unbounded waits and redundant row updates.

2.8 — Removed idle access polling and broad focus refetching. Mutations refresh affected queries. Deal editing compares immutable inputs rather than serializing the whole deal on each render.

## 3 • Financial correctness and safeguards

3.1 — Enabled income limits bind at zero for acquisitions with nonpositive NOI. Development and unfinanced cases remain distinct.

3.2 — Reconciliation checks published flows and financing rather than repeating the same formulas. Frozen Excel controls are separate; they do not certify the entire workbook.

3.3 — Coverage counts distinct source types. Duplicate OMs do not increase confidence or establish a cross-document comparison.

3.4 — Advisory exposure changes alone do not invalidate approvals. Binding count breaches and material case edits still prevent closing. Approvals predating the corrected DCF 12.0 rules require fresh review.

3.5 — Fallback extraction handles grouped amounts, K and million suffixes, negative NOI and zero vacancy.

3.6 — Dashboard rates show FRED source and observation date, stale status or unavailability. The 6.35% agency value is a dated model assumption, not a quote. No invented weekly or quarterly movements remain in the strip.

3.7 — Seller-facing letters omit internal negotiating limits. No feasible bid suppresses the offer.

3.8 — Create/checklist, document/application and default policy changes are transactional, with rollback and intervening-edit checks.

3.9 — Server input bounds guard modeling and extracted values. Historical records remain readable.

3.10 — Full UUIDs, unused code removal, exposure warnings, specific parse errors, a standard test command and a CI workflow with disposable PostgreSQL address the smaller findings.

## Measurement limits

Live public rate retrieval measured 301–461 ms cold, two downloads totaling 305,897 bytes. Warm repeats used no downloads and took 8–18 ms. The uploaded audit reported 3.7 seconds and ten files on another machine. These are evidence timings only, not model response times.

Portfolio results below are single observations on synthetic development data, not production percentiles. The annual microbenchmark was slightly slower. The 25-deal HTTP benchmark used five monthly deals and 75 documents of 200,000 bytes each. Bytes measure database result fields. The first number in each HTTP workload is the number of approvals. Report names show rent-roll lines and hold years; zero lines means annual.

Automated checks use simulated identities and AI responses. No paid model run, live sign-in, signed-in browser session, hosted CI run, production migration or production load test was performed. For reproduction use pnpm test, pnpm run typecheck, pnpm bench:portfolio and pnpm --filter @workspace/scripts exec tsx ../artifacts/api-server/market.bench.ts in development.
