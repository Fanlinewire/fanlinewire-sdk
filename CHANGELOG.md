# Changelog

All notable changes to this package are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

Nothing yet. Ideas under consideration, in priority order:

- A `subscription` transport for the AWS AppSync GraphQL WebSocket on the Full
  plan. It is deliberately absent until it is actually implemented and tested —
  a method named `stream()` that silently polls would be a lie in a package
  people route money through.
- Optional persistence of the tape and `drops[]` between polls, for line-movement
  history the public endpoint does not publish.
- A CLI (`fanlinewire odds --sport Tennis`) wrapping the same two transports.

## [0.1.0] - 2026-09-15

Initial release.

### Added

- `FanLineWire` client with a zero-dependency HTTP layer built on the global
  `fetch` (Node.js 18+). No `dependencies`, no transitive installs.
- `snapshot()` — the keyless public document at `GET https://fanlinewire.com/odds.json`.
  No API key, no signup, not metered.
- **Politeness floor enforced in code, not just documented.** The public snapshot
  is a shared endpoint with a documented one-fetch-per-10-seconds limit, so
  `snapshot()` tracks the last fetch and refuses inside the floor with
  `code: 'politeness_floor'` and a `retryAfterMs` — **without sending a request**.
  Override per call with `snapshot({ minIntervalMs })`, or raise the floor
  client-side with `minSnapshotIntervalMs`. The tracking is per client instance:
  that is all one process can know, so several instances each hold their own
  window and the README says plainly that the caller must pace them together.
- `watch()` — a polite poller returning a `SnapshotWatcher`. Async-iterable or
  callback-driven (`onSnapshot` disables buffering), paced at or above the floor
  and never below it (`intervalMs: 1000` is clamped up to 10000), with jittered
  backoff on errors, idle-free shutdown (`close()` wakes a pending sleep so a
  stopped watcher cannot hold the event loop open), and `done` resolving on stop
  / rejecting on unrecoverable failure.
- **No WebSocket implementation and no method pretending to be one.** The push
  transport is an AWS AppSync GraphQL subscription on the Full plan; the README,
  the CHANGELOG and the source comments all say so rather than implying parity.
- Keyed hosted REST methods: `board()` (`/v1/board.json` — the uncapped board,
  each price carrying `decimal`), `markets({ region })` (`/v1/markets` — the
  discovery catalog that supplies `market_id` for subscriptions), `health()`
  (`/v1/health`, unmetered) and `me()` (`/v1/me`, unmetered).
- Client-side refusal of keyed routes with no key: `code: 'missing_api_key'`,
  `status: 0`, and no request sent — so a missing key cannot look like a 401.
- `FanLineWireError` carrying `status`, `code`, `body`, `headers`, `url` and
  `retryAfterMs`, with `isRateLimited`, `isAuthError`, `isMissingKey`,
  `isPolitenessError`, `isRetryable` and `retryAfterSeconds`, so a
  `429 rate_limited` is programmatically distinguishable from a `401 invalid_key`
  and from a local floor violation.
- `retryAfterMs` resolves both forms of `Retry-After` (delta-seconds and
  HTTP-date) and prefers the more precise `retry_after_ms` response field.
- Odds helpers — `americanToDecimal`, `decimalToAmerican`,
  `americanToImpliedProbability`, `impliedProbabilityToAmerican`,
  `formatAmerican` — plus freshness and selection helpers
  (`isFresh`, `snapshotAgeMs`, `openTape`). `americanToDecimal` matches the hosted
  API's own `decimal` field exactly (verified against the live board); no helper
  invents a devigged probability the endpoint does not publish.
- `lastFetch` metadata on the client, including `serverMs` from the snapshot's
  `X-Server-Ms` response header.
- ESM (`src/index.js`) and CommonJS (`src/index.cjs`) entry points behind an
  `exports` map, with hand-written TypeScript declarations (`src/index.d.ts`).
- `scripts/build-cjs.mjs` (`npm run build:cjs`) generates the CommonJS entry from
  the ESM source and fails the build on an unrecognised `export` statement, so
  the two module systems cannot drift silently.
- `test/types.ts` (`npm run typecheck`) type-checks every exported symbol under
  `tsc --strict`.
- Runnable examples: `examples/quickstart.mjs` (keyless, one fetch, no signup),
  `examples/watch.mjs` (polite polling, bounded), `examples/keyed.mjs` (the
  hosted REST flow, and what a keyless client reports instead).
- MIT `LICENSE` and a brand notice: not a bookmaker, 18+, not affiliated with or
  endorsed by FanDuel.

### Notes

- Verified live against `https://fanlinewire.com/odds.json` on 2026-09-15: 6 live
  and 1,258 pre-match markets, a 20-row tape and 12 price drops on a single
  keyless fetch, with `X-Server-Ms` at 1.6–1.9 ms.
- The keyed `/v1` routes were **not** exercised against the live service: that
  needs a paid key, and no key was used for this release. Their request shape is
  taken from the API's own documentation and from the delivery service's
  contract; treat the first run against a real key as the confirmation.
