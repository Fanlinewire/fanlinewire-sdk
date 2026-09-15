# fanlinewire — a zero-dependency Node.js client for the real-time FanDuel odds API

**Real-time FanDuel odds as JSON from the [FanLine Wire](https://fanlinewire.com) public API** — live & in-play and pre-match FanDuel Sportsbook prices (moneyline, spread, totals) over a keyless snapshot and a keyed REST API, with no dependencies at all.

One class, five methods, no dependencies, no build step, and `npm install` pulls nothing but this package.

```js
import { FanLineWire } from 'fanlinewire';

const client = new FanLineWire();          // no API key, no signup
const snapshot = await client.snapshot();

console.log(snapshot.live.total, snapshot.prematch.total);
console.log(snapshot.fixtures[0].fixture, snapshot.fixtures[0].prices);
```

<!-- The output in this README was produced by `node examples/quickstart.mjs` against the live
     endpoint on 2026-09-15. Odds move constantly; only the shape is stable. -->

- **Zero dependencies.** A single `src/` directory using the global `fetch`. Nothing is installed alongside it.
- **Node.js 18+**, ESM and CommonJS, with hand-written TypeScript declarations.
- **The public snapshot needs no key.** One `GET https://fanlinewire.com/odds.json`, not metered, not rate-limited per plan — shared, so the client enforces the documented one-fetch-per-10-seconds floor for you.
- **Typed errors.** A `429 rate_limited` is distinguishable from a `401 invalid_key` and from a local `politeness_floor` in code, not by string matching.
- **Runnable examples** that work with no signup and no environment variable.
- MIT licensed.

## Install

```bash
npm install fanlinewire
```

## Quickstart

This runs as-is. Save it as `quickstart.mjs` and run `node quickstart.mjs`:

```js
import { FanLineWire, isFresh } from 'fanlinewire';

const client = new FanLineWire();                 // keyless public snapshot
const snapshot = await client.snapshot();         // ONE fetch

console.log(snapshot.generated_at, `fresh: ${isFresh(snapshot)}`);
console.log(`live ${snapshot.live.total} / prematch ${snapshot.prematch.total} markets`);

for (const row of snapshot.fixtures) {
  console.log(
    row.status,
    row.inplay ? 'live' : 'prematch',
    row.fixture,
    row.market,
    row.prices.map((p) => p.american).join(' / '),
  );
}
```

The repository ships the same thing with formatting, drop reporting and freshness checks: `node examples/quickstart.mjs`. Real output from that script, unedited:

```
FanLine Wire quickstart — keyless public snapshot

GET https://fanlinewire.com/odds.json
  generated_at : 2026-09-15T08:01:02.472Z  (age 1822ms)
  sequence     : 105602
  X-Server-Ms  : 1.9
  fresh        : true  (fresh = younger than 2 minutes)

Board coverage (every subscribed market, not just the tape)
  live      6 markets — Tennis 4, Cricket 2
  prematch  1258 markets — American Football 368, Basketball 183, Soccer 151, Ice Hockey 123 (+15 more)

Recent-tick tape (20 of max 20 rows, newest first)
Sport        Board     Status     Market                Game                                         American odds
-----------  --------  ---------  --------------------  -------------------------------------------  --------------
Cricket      live      OPEN       Moneyline             Zimbabwe v Australia                         +550 / -1100
Tennis       live      OPEN       Moneyline             Filip Peliwo v Tai Leonard Sach              -1100 / +550
Tennis       live      OPEN       Moneyline             Artur Kukasian v Vladimir Osminkin           +800 / -3500
Baseball     prematch  OPEN       Total Runs            KT Wiz @ Hanwha Eagles                       -124 / +100
Baseball     prematch  OPEN       Moneyline             KT Wiz @ Hanwha Eagles                       -194 / +156
Baseball     prematch  OPEN       Run Line              KT Wiz @ Hanwha Eagles                       -118 / -106
Cricket      live      OPEN       Moneyline             Sierra Leone v Uganda                        +3000 / -20000
Tennis       live      OPEN       Moneyline             Thanh Minh Truong v Florent Bax              +1100 / -3500
Tennis       prematch  SUSPENDED  Moneyline             Blake Ellis v Hiroki Moriya                  -102 / -130
Ice Hockey   prematch  OPEN       Total Goals (60 Min)  HC Lausanne v EV Zug                         -122 / +100
Rugby Union  prematch  OPEN       Spread                Bayonne v Clermont                           -108 / -114
Rugby Union  prematch  OPEN       Spread                Castres v Toulon                             -106 / -116
Basketball   prematch  OPEN       Spread                Promitheas Patras BC v BC Vienna             -120 / -110
Ice Hockey   prematch  OPEN       Spread (60 Min)       Aalborg Pirates v Herlev Eagles              +104 / -128
Ice Hockey   prematch  OPEN       Moneyline             Aalborg Pirates v Herlev Eagles              -152 / +124
Tennis       prematch  OPEN       Moneyline             Dabrowski/Stefani v Pereira/Souza            -4000 / +1200
Cricket      prematch  OPEN       Moneyline             Afghanistan v India                          +710 / -1300
Ice Hockey   prematch  OPEN       Total Goals (60 Min)  HC Litvinov v HC Kometa Brno                 +110 / -134
Basketball   prematch  OPEN       Moneyline             Gambusinos De Fresnillo v Santos Del Potosi  -128 / +100
Basketball   prematch  OPEN       Spread                Gambusinos De Fresnillo v Santos Del Potosi  -112 / -112

Tradeable rows (OPEN + 2 priced selections): 19
  Zimbabwe v Australia — Moneyline: +550 (decimal 6.5) vs -1100 (decimal 1.091)
  Filip Peliwo v Tai Leonard Sach — Moneyline: -1100 (decimal 1.091) vs +550 (decimal 6.5)
  Artur Kukasian v Vladimir Osminkin — Moneyline: +800 (decimal 9) vs -3500 (decimal 1.029)

Price moves against the bettor (12 of max 12, newest first)
Game                                Market      Selection  Move             From   To
----------------------------------  ----------  ---------  ---------------  -----  -----
Filip Peliwo v Tai Leonard Sach     Moneyline   34980507   +46.15% implied  +850   +550
Artur Kukasian v Vladimir Osminkin  Moneyline   28081303   +1.27% implied   -2400  -3500
KT Wiz @ Hanwha Eagles              Total Runs  Over       +1.49% implied   -120   -124
KT Wiz @ Hanwha Eagles              Moneyline   KT Wiz     +1.09% implied   -188   -194
KT Wiz @ Hanwha Eagles              Run Line    KT Wiz     +2.46% implied   -112   -118
Thanh Minh Truong v Florent Bax     Moneyline   11510039   +1.27% implied   -2400  -3500
Artur Kukasian v Vladimir Osminkin  Moneyline   39675331   +6.25% implied   +750   +700
Filip Peliwo v Tai Leonard Sach     Moneyline   7366916    +4.71% implied   -950   -1800
Artur Kukasian v Vladimir Osminkin  Moneyline   39675331   +5.88% implied   +800   +750
Thanh Minh Truong v Florent Bax     Moneyline   93972291   +9.09% implied   +1100  +1000
Filip Peliwo v Tai Leonard Sach     Moneyline   7366916    +10.67% implied  -460   -1000
Artur Kukasian v Vladimir Osminkin  Moneyline   28081303   +2.62% implied   -1450  -2400

  pct is the change in implied probability, not a subtraction of American odds.
  from/to are the American odds before and after the move.

Done. ONE fetch, no key, no dependencies. Docs: https://fanlinewire.com/docs
```

Odds move by the second, so your numbers will differ. Nothing here is cacheable.

## Field reference

### `snapshot` — `GET https://fanlinewire.com/odds.json`

The document the keyless endpoint returns, exactly as it arrives. `client.snapshot()` hands it to you unchanged: no field is renamed, added or dropped.

| Field | Type | Meaning |
| --- | --- | --- |
| `generated_at` | `string \| null` | ISO 8601 UTC timestamp of the newest tick that entered the tape. **It can be a few seconds behind your fetch** — measure freshness against this, not against your clock. `null` only when no tick has landed. |
| `sequence` | `number \| null` | Monotonic counter, incremented on every collector tick. An unchanged `sequence` between two reads means nothing new happened — cheaper to compare than to diff the tape. |
| `fixtures[]` | `TapeRow[]` | The recent-tick tape, newest first, **capped at 20 rows**. A view of what is moving, not the board. |
| `live.total` | `number` | Live/in-play markets across **every** subscribed market. Use this to describe coverage, never `fixtures.length`. |
| `live.by_sport` | `Record<string, number>` | Per-sport counts under FanDuel's own sport names (`Tennis`, `American Football`, …). Zero-valued sports are present. |
| `prematch.total` | `number` | Pre-match markets across every subscribed market. |
| `prematch.by_sport` | `Record<string, number>` | Per-sport counts, pre-match. |
| `drops[]` | `Drop[]` | Recent price moves **against the bettor**, newest first, **capped at 12 rows**. |

### `TapeRow` — one row of `fixtures[]`

| Field | Type | Meaning |
| --- | --- | --- |
| `sport` | `string` | FanDuel's own sport name: `Tennis`, `Cricket`, `Ice Hockey`, `Basketball`, `Baseball`, `Rugby Union`, `American Football`, … Not a fixed list. |
| `fixture` | `string` | The matchup: `'Zimbabwe v Australia'`, `'KT Wiz @ Hanwha Eagles'`. Presentation text — do not key on it. |
| `market` | `string` | The book's own market label: `Moneyline`, `Spread`, `Spread (60 Min)`, `Total Runs`, `Total Goals (60 Min)`, `Run Line`, plus outright and futures labels. No fixed closed list is promised. |
| `status` | `'OPEN' \| 'SUSPENDED' \| 'CLOSED' \| string` | **Only `OPEN` carries a tradeable price.** `SUSPENDED` means the book pulled the market — a review, a big play, a line reset — and it usually reopens. `CLOSED` is dead. |
| `inplay` | `boolean` | `true` = in-play/live. `false` = pre-match. Independent of `status`. |
| `updated_at` | `string \| null` | ISO 8601 UTC timestamp of the tick that produced this row. |
| `prices[]` | `SnapshotPrice[]` | The priced selections on this market. |

### `SnapshotPrice` — one selection

| Field | Type | Meaning |
| --- | --- | --- |
| `selection_id` | `string` | Stable ID for the selection, as a string. Keep it a string: it is an ID, not a number. |
| `american` | `number \| null` | **American odds as a signed integer.** `+550` arrives as `550`, `-1100` as `-1100`. **`null` when the selection is unpriced** — guard before arithmetic or you will render `null` as a price. |

The public snapshot carries those two fields per price and nothing else. There is **no** `decimal`, `handicap`, `runnerStatus` or per-price `marketStatus` here: those are the push WebSocket's shape. Status sits on the row (`status`), not on each price.

### `Drop` — one row of `drops[]`

| Field | Type | Meaning |
| --- | --- | --- |
| `fixture` | `string` | The matchup. |
| `market` | `string` | The market label. |
| `outcome` | `string` | What moved: a `selection_id` where the feed has one (`'34980507'`), otherwise the runner's own label (`'Over'`, `'KT Wiz'`). Treat it as an opaque label. |
| `pct` | `number` | **The size of the move in implied-probability terms** — a percentage *change* in implied probability, not a subtraction of the two American numbers. `-1450 → -2400` is `+2.62%`, not `950`. |
| `from` | `number` | American odds before the move. |
| `to` | `number` | American odds after the move. |
| `updated_at` | `string \| null` | ISO 8601 UTC timestamp of the move. |

`from → to` with `pct` is the whole line-movement record this endpoint publishes. There is no history endpoint: if you need more than the last 12 moves, snapshot the document yourself and store the deltas.

### Hosted REST API — `https://api.fanlinewire.com/v1/*` (keyed)

| Client method | Route | Metered | Returns |
| --- | --- | --- | --- |
| `board()` | `GET /v1/board.json` | yes | `{ ok, generated_at, sequence, markets: BoardMarket[] }` — every market holding a price, **not** capped at 20 rows, each price carrying `decimal` alongside `american`. |
| `markets(options)` | `GET /v1/markets` | yes | `{ ok, generated_at, sequence, markets: DiscoveryMarket[] }` — the discovery catalog: every known market with its `market_id`, **no prices**. `market_id` is what the push subscription takes. `region` (`nj`, `ny`, `pa`) passes through. |
| `health()` | `GET /v1/health` | **no** | `{ ok, service, feed: { ok, generated_at, fixtures, markets } }` — feed reachability and counters. |
| `me()` | `GET /v1/me` | **no** | `{ ok, plan, limits, stream, paid_until }` — this key's plan, ceilings and stream entitlement. |

`health()` and `me()` are unmetered on purpose: an outage must never look like a rate limit, and you must be able to read your own plan while rate-limited. `board()` and `markets()` are metered against your plan.

A plain (non-WebSocket) request to `/v1/stream` returns `426 upgrade_required`. That is the API telling you the push transport is a WebSocket, and it is the right answer — see below.

## Error handling

Every failure — HTTP, transport, politeness or argument — is one class carrying `status`, `code` and `body`:

```js
import { FanLineWire, FanLineWireError } from 'fanlinewire';

try {
  await client.board();
} catch (err) {
  if (!(err instanceof FanLineWireError)) throw err;

  err.status;            // 429
  err.code;              // 'rate_limited'
  err.body;              // the parsed JSON error body
  err.retryAfterMs;      // 4483  (from retry_after_ms, or the Retry-After header)
  err.retryAfterSeconds; // 5
  err.isRateLimited;     // true
  err.isAuthError;       // false
  err.isMissingKey;      // false
  err.isPolitenessError; // false
  err.isRetryable;       // true
}
```

Server codes:

| Status | `code` | Meaning |
| --- | --- | --- |
| `401` | `invalid_key` | Missing, unknown or revoked key on a `/v1` route. |
| `404` | `not_found` | No such route. |
| `405` | `method_not_allowed` | The API is read-only; everything is `GET`. |
| `426` | `upgrade_required` | `/v1/stream` is a WebSocket; you fetched it with HTTP. |
| `429` | `rate_limited` | Plan ceiling reached. Body carries `window`, `limit`, `retry_after_ms`; header carries `Retry-After`. |
| `502` | `feed_unavailable` | The odds feed is temporarily unreachable upstream. Retry shortly — not a client error. |

Client-side codes, where no HTTP request was involved: `invalid_argument`, `missing_api_key`, `politeness_floor`, `timeout`, `network_error`, `aborted`, `invalid_json`, `callback_error`. A `missing_api_key` means you called a keyed method on a client constructed without a key — status `0` proves nothing was sent:

```js
new FanLineWire().board();   // FanLineWireError: status 0, code 'missing_api_key'
```

Honor `Retry-After`. A rejected request is not counted against your other windows, so backing off correctly costs nothing. This client never silently retries a REST call — you decide:

```js
async function withBackoff(fn, attempts = 3) {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (err) {
      if (!(err instanceof FanLineWireError) || !err.isRetryable || i >= attempts) throw err;
      await new Promise((r) => setTimeout(r, err.retryAfterMs ?? 1000));
    }
  }
}
```

## Limits and politeness

| Endpoint | Ceiling | Enforced by |
| --- | --- | --- |
| `https://fanlinewire.com/odds.json` | **1 fetch per 10 seconds** — a politeness floor on a shared public endpoint | this client (`politeness_floor` error), and you |
| `/v1/board.json`, `/v1/markets` | Free **100 req/day** · Basic **1,000 req/day** · Full **30 req/sec**, no daily cap | the API, per key |
| `/v1/health`, `/v1/me` | unmetered | — |
| push WebSocket | Full plan only | the API |

The 10-second floor is not a quota. It is a shared endpoint: everyone hitting it hits the same one. So `snapshot()` tracks the last public fetch and, inside the floor, **refuses locally without making a request**:

Note the scope of that tracking: it is **per client instance**, because that is the only thing one process can know about. Two `FanLineWire` objects (or two processes) each get their own 10-second window, and the endpoint's floor applies to the total. If you run more than one client against the public snapshot, pace them together yourself — or share a single instance.

```js
try {
  await client.snapshot();
  await client.snapshot();          // too soon
} catch (err) {
  err.code;            // 'politeness_floor'
  err.status;          // 0 — no HTTP request was sent
  err.retryAfterMs;    // e.g. 9999
  err.isRetryable;     // true
}
```

Lower the floor only when you have a reason the operator would accept (`snapshot({ minIntervalMs: 0 })`), or raise it — raising it is always fine:

```js
const client = new FanLineWire({ minSnapshotIntervalMs: 30_000 });   // one fetch per 30s
```

For anything continuous, `watch()` paces itself and cannot go below the floor:

```js
const watcher = client.watch({ intervalMs: 10_000, signal: AbortSignal.timeout(60_000) });

for await (const snapshot of watcher) {
  console.log(snapshot.sequence, snapshot.live.total);
}
```

`watch()` is honest about what it is: **polling, not push.** It re-fetches `/odds.json` at or above the floor. `intervalMs: 1000` is clamped up to 10000, because the floor is a floor. Pass `onSnapshot` and it does not buffer, so a slow consumer cannot grow the process's memory. On error it backs off with jitter (1s → 30s) and, without an `onError` handler, ends with the error rather than silently swallowing it.

**The push transport is an AWS AppSync GraphQL WebSocket, included on the Full plan ($149/month), and this client does not implement it.** There is deliberately no method here named `subscribe()` or `stream()`. If you need true pushes — event-driven updates that arrive when the book moves, with runner-level detail and decimal odds — the WebSocket is documented at <https://fanlinewire.com/fanduel-websocket-api>, and you would connect to `wss://api.fanlinewire.com/v1/stream?key=…` yourself (`ws` or any GraphQL subscription client).

## Odds conversions

The public snapshot publishes American odds, so that is the number this package converts — it never re-prices anything:

| Helper | Example |
| --- | --- |
| `americanToDecimal(-1150)` | `1.087` — the same value the hosted REST `decimal` field carries |
| `americanToDecimal(null)` | `null` — unpriced stays unpriced |
| `decimalToAmerican(1.95)` | `-105` |
| `americanToImpliedProbability(500)` | `0.166667` — break-even probability **with** the book's margin in it |
| `impliedProbabilityToAmerican(0.166667)` | `500` |
| `formatAmerican(-20000)` | `'-20000'`; `formatAmerican(null)` is `'—'` |
| `isFresh(snapshot, 120_000)` | `true` when `generated_at` is younger than two minutes |
| `snapshotAgeMs(snapshot)` | `1822` |
| `openTape(snapshot, { limit: 5 })` | The `OPEN` rows with at least two priced selections — the tradeable subset |

`americanToImpliedProbability()` includes the vig. Subtracting the margin is your modelling decision, not this package's. There is no devigged probability in the public snapshot, and none is invented here.

## FAQ

**Does FanDuel have an API?**
No — not a public one. **FanDuel publishes no public odds API.** There is no documented endpoint, no developer portal, no API key to request, and its app talks to a private AWS AppSync GraphQL backend that requires FanDuel's own credentials and is not licensed for third-party use. Anyone selling you "the FanDuel API" is either reselling an odds feed of their own or scraping the app. Full write-up: <https://fanlinewire.com/fanduel-api-explained>.

**So how do I get FanDuel odds as JSON?**
`GET https://fanlinewire.com/odds.json` — no key, no signup, no account:

```bash
curl -s https://fanlinewire.com/odds.json | head -c 600
```

It is refreshed continuously from FanLine Wire's subscription to FanDuel's own market feed and carries the recent-tick tape, live/pre-match market counts and recent price drops. For the full board, `market_id`s and decimal odds, a key adds the hosted REST API. That is what this package wraps, and the keyless path is the one that needs nothing.

**Is this the official FanDuel odds API?**
No. FanLine Wire is an independent data service. It is not a bookmaker, it is not affiliated with or endorsed by FanDuel, and FanDuel is a trademark of its respective owner. Data is provided for informational purposes, 18+, and it is not betting advice.

**Can I get live FanDuel odds?**
Yes. `inplay: true` on a tape row means the market is in-play; `live.total` counts live/in-play markets right now (6 at the time of the run above, against 1,258 pre-match). Two things to respect: only `status: 'OPEN'` rows carry a tradeable price — a `SUSPENDED` in-play market is one the book has pulled mid-event, and it usually reopens — and `generated_at` tells you how current the data is, so check it (`isFresh()`) before rendering anything as live.

**How fresh is the data, and how often can I poll?**
Updates are event-driven: a burst of ticks during live action, quiet when nothing is happening, and quiet is normal. The public snapshot refreshes continuously, and the politeness floor is **one fetch per 10 seconds** — enforced by this client, not just documented. For genuine push updates, the WebSocket on the Full plan is the right transport; polling is the fallback.

**Does it work without a key?**
Yes, entirely. `new FanLineWire()` and `await client.snapshot()` need no key, no account and no email address. Keys only unlock the hosted REST API's fuller board and the push WebSocket.

**Why is `american` sometimes `null`?**
Because the selection is unpriced: the book has no live price for it, or it is settled. It is not `0` and it is not `-100` — it is `null`, so guard before arithmetic. `formatAmerican(null)` renders `'—'` and `openTape()` skips those rows for you.

**Does the snapshot have decimal odds?**
No. The public snapshot carries `selection_id` and `american` per price. The hosted REST board adds a `decimal` field, and the push WebSocket carries `decimalDisplayOdds` too.

**Is there history or closing-line value?**
No backfill. The snapshot is a live window: 20 tape rows and 12 drops. If you need line movement over time, store the snapshots yourself — `sequence` and `updated_at` are enough to deduplicate.

**What markets are covered?**
Moneyline, spread and totals are the core markets, live and pre-match. The feed follows the book's own market set alongside them, so outright and futures markets appear too — the run above carried `Run Line`, `Spread`, `Spread (60 Min)`, `Total Runs` and `Total Goals (60 Min)` next to `Moneyline`. There is no fixed closed list: what is published is visible in the snapshot itself. Regions are scoped by state slug — `nj`, `ny`, `pa`.

## TypeScript

Declarations ship with the package (`src/index.d.ts`) — no `@types` package. They cover the snapshot, tape row, price and drop payloads, the hosted REST responses, the error class, the helpers and the watcher options.

```ts
import { FanLineWire, FanLineWireError, isFresh, type Snapshot, type TapeRow } from 'fanlinewire';

const client = new FanLineWire();
const snapshot: Snapshot = await client.snapshot();

const open: TapeRow[] = snapshot.fixtures.filter((row) => row.status === 'OPEN');
const american: number | null = open[0]?.prices[0]?.american ?? null;   // signed int or null

try {
  await new FanLineWire({ apiKey: process.env.FANLINEWIRE_API_KEY }).board();
} catch (err) {
  if (err instanceof FanLineWireError) console.error(err.status, err.code, err.retryAfterMs);
}
```

The declarations are checked in CI-shaped fashion by [`test/types.ts`](test/types.ts), which imports every export under `--strict`:

```bash
npm run typecheck
# npx --yes -p typescript@5 tsc --noEmit --strict --target es2022 --lib es2022,dom \
#   --module esnext --moduleResolution bundler test/types.ts
```

Note the `-p typescript@5 tsc`: the `typescript` package ships two binaries (`tsc` and `tsserver`), so `npx typescript@5` alone cannot guess. The `--target`/`--lib` flags matter too — tsc defaults to an ES5 library, under which `AsyncIterable` and `Symbol.asyncIterator` (used by `watch()`) do not exist.

## CommonJS

```js
const { FanLineWire } = require('fanlinewire');
```

Both entry points are backed by the same implementation: `src/index.cjs` is generated from `src/index.js` by `npm run build:cjs`, which fails loudly rather than dropping an export it does not recognise. A default import works from either module system.

## What this client does not do

- **It is not a bookmaker and not a bet-placement or settlement tool.** The API is read-only; every route is `GET`. 18+.
- **It does not implement the push WebSocket.** That transport is an AWS AppSync GraphQL subscription on the Full plan ($149/month). `watch()` polls politely instead, and says so.
- **It does not compute devigged probabilities.** `americanToImpliedProbability()` is the break-even probability including the margin.
- **It does not store history.** There is no backfill endpoint; snapshot the document yourself.
- **It does not guarantee freshness.** Check `generated_at` (`isFresh()`); the snapshot timestamp can trail your fetch by seconds.
- **It is not affiliated with or endorsed by FanDuel.** FanDuel is a trademark of its respective owner. FanLine Wire is an independent odds data service; this package is a thin transport over its public API.

## Links

- **[API documentation](https://fanlinewire.com/docs)** — every field, parameter and error, with the same definitions this client uses.
- **[Does FanDuel have an API?](https://fanlinewire.com/fanduel-api-explained)** — what the app's private AppSync backend is, and the legitimate routes to FanDuel odds.
- **[The push WebSocket](https://fanlinewire.com/fanduel-websocket-api)** — subscription shape, chunking limits, update pace.
- **[Machine-readable reference](https://fanlinewire.com/llms.txt)** — the long-form LLM reference, including the polite demo task.
- **[FanLine Wire](https://fanlinewire.com)** — plans and free key signup.
- **[Service status](https://fanlinewire.com/status)** — rolling 24-hour availability.

## License

[MIT](./LICENSE) © FanLineWire
