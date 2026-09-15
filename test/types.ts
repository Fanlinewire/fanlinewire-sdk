/**
 * Compile-time check of the shipped declarations (src/index.d.ts).
 *
 *   npm run typecheck
 *
 * Equivalent to:
 *
 *   npx --yes -p typescript@5 tsc --noEmit --strict --target es2022 --lib es2022,dom \
 *     --module esnext --moduleResolution bundler test/types.ts
 *
 * (`npx --yes typescript@5 …` cannot work: the `typescript` package exposes two
 * bin entries — `tsc` and `tsserver` — so npx refuses to guess. Naming the bin
 * with `-p typescript@5 tsc` is required. The `--target`/`--lib` flags are
 * required too: tsc defaults to an ES5 lib, under which `AsyncIterable`,
 * `Symbol.asyncIterator` and `AbortSignal` do not exist.)
 *
 * This file is never executed. It exists so `tsc --strict` exercises every
 * exported type, and so a declaration that drifts from the implementation fails
 * a check rather than a customer's build.
 */

import FanLineWireDefault, {
  DEFAULT_API_BASE_URL,
  DEFAULT_BASE_URL,
  DROPS_LIMIT,
  FanLineWire,
  FanLineWireError,
  ODDS_PATH,
  POLITENESS_FLOOR_MS,
  SnapshotWatcher,
  TAPE_LIMIT,
  VERSION,
  americanToDecimal,
  americanToImpliedProbability,
  decimalToAmerican,
  formatAmerican,
  impliedProbabilityToAmerican,
  isFresh,
  openTape,
  snapshotAgeMs,
  type BoardCount,
  type BoardMarket,
  type BoardResponse,
  type Drop,
  type FetchMeta,
  type HealthResponse,
  type MarketStatus,
  type MarketsResponse,
  type MeResponse,
  type PlanLimits,
  type RequestOptions,
  type Snapshot,
  type SnapshotPrice,
  type TapeRow,
  type WatchOptions,
} from '../src/index.js';

/* ---------------- constants ---------------- */

const version: string = VERSION;
const publicOrigin: string = DEFAULT_BASE_URL;
const apiOrigin: string = DEFAULT_API_BASE_URL;
const oddsPath: string = ODDS_PATH;
const floorMs: number = POLITENESS_FLOOR_MS;
const tapeLimit: number = TAPE_LIMIT;
const dropsLimit: number = DROPS_LIMIT;
const staticFloor: number = FanLineWire.POLITENESS_FLOOR_MS;

/* ---------------- construction ---------------- */

const client = new FanLineWire();
const withKey = new FanLineWire({
  apiKey: 'key-from-environment',
  baseUrl: 'https://fanlinewire.com',
  apiBaseUrl: 'https://api.fanlinewire.com',
  timeoutMs: 15_000,
  politeness: true,
  minSnapshotIntervalMs: 10_000,
  userAgent: 'my-service/1.0',
});

const defaultExportIsClient: FanLineWire = new FanLineWireDefault({ apiKey: 'k' });

/* ---------------- public snapshot ---------------- */

async function readSnapshot(): Promise<void> {
  const snap: Snapshot = await client.snapshot();
  const generatedAt: string | null = snap.generated_at;
  const sequence: number | null = snap.sequence;
  const tape: TapeRow[] = snap.fixtures;
  const live: BoardCount = snap.live;
  const prematch: BoardCount = snap.prematch;
  const drops: Drop[] = snap.drops;

  const total: number = live.total + prematch.total;
  const bySport: number | undefined = prematch.by_sport['American Football'];

  const row: TapeRow | undefined = tape[0];
  if (row) {
    const status: MarketStatus = row.status;
    const inplay: boolean = row.inplay;
    const updatedAt: string | null = row.updated_at;
    const price: SnapshotPrice | undefined = row.prices[0];
    if (price) {
      // `american` is signed or null — strict null checks force the guard.
      const american: number | null = price.american;
      const decimal: number | null = americanToDecimal(american);
      const implied: number | null = americanToImpliedProbability(american);
      const label: string = formatAmerican(american);
      void [decimal, implied, label];
    }
    void [status, inplay, updatedAt];
  }

  const drop: Drop | undefined = drops[0];
  if (drop) {
    const pct: number = drop.pct;
    const from: number = drop.from;
    const to: number = drop.to;
    const outcome: string = drop.outcome;
    void [pct, from, to, outcome];
  }

  const ageMs: number | null = snapshotAgeMs(snap);
  const fresh: boolean = isFresh(snap, 120_000);
  const tradeable: TapeRow[] = openTape(snap, { limit: 5, minPriced: 2 });

  const meta: FetchMeta | null = client.lastFetch;
  const serverMs: number | null = meta ? meta.serverMs : null;

  await client.snapshot({ signal: AbortSignal.timeout(5_000), minIntervalMs: 0 });

  void [generatedAt, sequence, total, bySport, ageMs, fresh, tradeable, serverMs, withKey, oddsPath];
}

/* ---------------- hosted REST (keyed) ---------------- */

async function readHosted(): Promise<void> {
  const board: BoardResponse = await withKey.board();
  const markets: BoardMarket[] = board.markets;
  const first: BoardMarket | undefined = markets[0];
  if (first) {
    const id: string = first.market_id;
    const decimal: number | null = first.prices[0]?.decimal ?? null;
    void [id, decimal];
  }

  const discovery: MarketsResponse = await withKey.markets({ region: 'nj' });
  const marketId: string | undefined = discovery.markets[0]?.market_id;

  const health: HealthResponse = await withKey.health();
  const feedOk: boolean = health.feed.ok;
  const feedError: string | undefined = health.feed.error;

  const me: MeResponse = await withKey.me();
  const plan: string = me.plan;
  const limits: PlanLimits = me.limits;
  const stream: boolean = me.stream;

  const opts: RequestOptions = { signal: AbortSignal.timeout(1_000), timeoutMs: 2_000 };
  await client.health(opts);

  void [marketId, feedOk, feedError, plan, limits, stream, version, publicOrigin, apiOrigin, floorMs, tapeLimit, dropsLimit, staticFloor];
}

/* ---------------- errors ---------------- */

function handleError(err: unknown): string {
  if (!(err instanceof FanLineWireError)) return 'not a FanLineWireError';

  const status: number = err.status;
  const code: string = err.code;
  const body: unknown = err.body;
  const retryAfterMs: number | null = err.retryAfterMs;
  const retryAfterSeconds: number | null = err.retryAfterSeconds;
  const rateLimited: boolean = err.isRateLimited;
  const auth: boolean = err.isAuthError;
  const missingKey: boolean = err.isMissingKey;
  const politeness: boolean = err.isPolitenessError;
  const retryable: boolean = err.isRetryable;
  const asJson: string = JSON.stringify(err.toJSON());

  if (rateLimited && retryAfterMs !== null) {
    setTimeout(() => {}, retryAfterMs);
  }

  return [status, code, rateLimited, auth, missingKey, politeness, retryable, retryAfterSeconds, body, asJson]
    .map(String)
    .join(' ');
}

/* ---------------- odds maths ---------------- */

const decimalFromAmerican: number | null = americanToDecimal(-1150);
const decimalFromNull: number | null = americanToDecimal(null);
const americanFromDecimal: number | null = decimalToAmerican(1.95);
const implied: number | null = americanToImpliedProbability(500);
const americanFromImplied: number | null = impliedProbabilityToAmerican(0.202);
const printable: string = formatAmerican(null);

/* ---------------- polite polling ---------------- */

async function poll(): Promise<void> {
  const options: WatchOptions = {
    intervalMs: 10_000,
    signal: AbortSignal.timeout(60_000),
    onError: (err: unknown) => void err,
  };

  const watcher: SnapshotWatcher = client.watch({ ...options, onSnapshot: (snap: Snapshot) => void snap.sequence });
  watcher.close();
  await watcher.done;

  const iterated: SnapshotWatcher = client.watch({ intervalMs: 15_000 });
  for await (const snap of iterated) {
    const sequence: number | null = snap.sequence;
    if (sequence === null) break;
  }
  const counts: [number, number, boolean] = [iterated.snapshots, iterated.errors, iterated.closed];
  void [watcher.intervalMs, counts, defaultExportIsClient];
}

void [readSnapshot, readHosted, handleError, poll];
void [decimalFromAmerican, decimalFromNull, americanFromDecimal, implied, americanFromImplied, printable];
