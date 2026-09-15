/**
 * Type declarations for fanlinewire — a zero-dependency Node.js client for the
 * FanLine Wire public odds API (real-time FanDuel Sportsbook prices).
 *
 * Docs: https://fanlinewire.com/docs
 *
 * Not a bookmaker. Data only. 18+. Not affiliated with or endorsed by FanDuel.
 */

/** Package version. */
export declare const VERSION: string;

/** Default origin for the keyless public snapshot: https://fanlinewire.com */
export declare const DEFAULT_BASE_URL: string;

/** Default origin for the keyed hosted REST API: https://api.fanlinewire.com */
export declare const DEFAULT_API_BASE_URL: string;

/** Path of the keyless public snapshot, relative to `baseUrl`. Always '/odds.json'. */
export declare const ODDS_PATH: string;

/** The documented politeness floor for the shared public snapshot: 10000 ms. */
export declare const POLITENESS_FLOOR_MS: number;

/** Maximum rows in `snapshot.fixtures` (the recent-tick tape): 20. */
export declare const TAPE_LIMIT: number;

/** Maximum rows in `snapshot.drops` (recent price moves): 12. */
export declare const DROPS_LIMIT: number;

/* ------------------------------------------------------------------ *
 * Errors
 * ------------------------------------------------------------------ */

export interface FanLineWireErrorOptions {
  /** HTTP status, or 0 for transport, politeness and validation errors. */
  status?: number;
  /** API `error` string, `http_<status>`, or a local code such as 'invalid_argument'. */
  code?: string;
  body?: unknown;
  headers?: Headers | null;
  url?: string | null;
  retryAfterMs?: number | null;
  cause?: unknown;
}

/**
 * Every failure this client surfaces.
 *
 * `status` + `code` let a `429 rate_limited` be told apart from a
 * `401 invalid_key` and a local `politeness_floor` without string matching.
 */
export declare class FanLineWireError extends Error {
  constructor(message: string, options?: FanLineWireErrorOptions);

  readonly name: 'FanLineWireError';
  /** HTTP status, or 0 when no response was involved. */
  readonly status: number;
  /** API error code, or a local code such as 'invalid_argument'. */
  readonly code: string;
  /** Parsed response body when the server sent one. */
  readonly body: unknown;
  readonly headers: Headers | null;
  readonly url: string | null;
  /** Parsed from `retry_after_ms` (preferred) or the `Retry-After` header. */
  readonly retryAfterMs: number | null;
  readonly cause?: unknown;

  /** True for HTTP 429. Honor `retryAfterMs` before retrying. */
  readonly isRateLimited: boolean;
  /** True for 401 (`invalid_key`) or 403. */
  readonly isAuthError: boolean;
  /** True when the endpoint needs an API key and this client has none. */
  readonly isMissingKey: boolean;
  /** True when the public snapshot was requested inside the 10-second floor. */
  readonly isPolitenessError: boolean;
  /** True when the same request could plausibly succeed later. */
  readonly isRetryable: boolean;
  /** `retryAfterMs` in whole seconds, rounded up. */
  readonly retryAfterSeconds: number | null;

  toJSON(): {
    name: string;
    message: string;
    status: number;
    code: string;
    retryAfterMs: number | null;
    url: string | null;
    body: unknown;
  };
}

/* ------------------------------------------------------------------ *
 * Public snapshot — GET /odds.json
 * ------------------------------------------------------------------ */

/**
 * A market's lifecycle. Only `OPEN` carries a tradeable price; `SUSPENDED` and
 * `CLOSED` rows appear in the tape and must not be shown as available.
 */
export type MarketStatus = 'OPEN' | 'SUSPENDED' | 'CLOSED' | (string & {});

/** One priced selection on the public snapshot. Exactly two fields. */
export interface SnapshotPrice {
  /** Stable ID for the selection, as a string. */
  selection_id: string;
  /**
   * American odds, as a signed integer. `null` when the selection is unpriced —
   * always guard before arithmetic.
   */
  american: number | null;
}

/** One row of the recent-tick tape. */
export interface TapeRow {
  /** FanDuel's own sport name, e.g. 'Tennis', 'American Football'. */
  sport: string;
  /** The matchup, e.g. 'Zimbabwe v Australia'. */
  fixture: string;
  /** The book's market label, e.g. 'Moneyline', 'Total Runs'. Not a fixed list. */
  market: string;
  status: MarketStatus;
  /** `true` means in-play; `false` means pre-match. */
  inplay: boolean;
  /** ISO 8601 UTC timestamp of the tick that produced this row. */
  updated_at: string | null;
  prices: SnapshotPrice[];
}

/** A recent price move against the bettor. */
export interface Drop {
  fixture: string;
  market: string;
  /** The selection ID that moved. */
  outcome: string;
  /**
   * The size of the move **in implied-probability terms** — a percentage of the
   * implied probability, not a subtraction of the two American numbers.
   */
  pct: number;
  /** American odds before the move. */
  from: number;
  /** American odds after the move. */
  to: number;
  updated_at: string | null;
}

/** Market counts, in total and per FanDuel sport name. */
export interface BoardCount {
  /** Markets across every subscribed market — not just the 20-row tape. */
  total: number;
  by_sport: Record<string, number>;
}

/** Response of `GET https://fanlinewire.com/odds.json` (keyless, not metered). */
export interface Snapshot {
  /**
   * ISO 8601 UTC timestamp of the snapshot; `null` when no tick has landed.
   * Check it before describing anything as current.
   */
  generated_at: string | null;
  /** Monotonic counter. Unchanged `sequence` means nothing new happened. */
  sequence: number | null;
  /** The recent-tick tape, newest first, capped at 20 rows. */
  fixtures: TapeRow[];
  live: BoardCount;
  prematch: BoardCount;
  /** Recent price moves, newest first, capped at 12 rows. */
  drops: Drop[];
}

/* ------------------------------------------------------------------ *
 * Hosted REST API — GET https://api.fanlinewire.com/v1/*
 * ------------------------------------------------------------------ */

/** A price on the hosted board, with the decimal form alongside the American one. */
export interface BoardPrice extends SnapshotPrice {
  /** Decimal odds, computed by the service from `american`. `null` when unpriced. */
  decimal: number | null;
}

/** A market with at least one stored price. */
export interface BoardMarket {
  market_id: string;
  sport: string;
  fixture: string;
  market: string;
  inplay: boolean;
  updated_at: string | null;
  prices: BoardPrice[];
}

/** Response of `/v1/board.json` (metered). */
export interface BoardResponse {
  ok: true;
  generated_at: string | null;
  sequence: number | null;
  /** Every market holding a price — not capped like the public tape. */
  markets: BoardMarket[];
}

/** A market the collector knows about, without prices. The subscription ID source. */
export interface DiscoveryMarket {
  /** Hand this to the push WebSocket subscription. */
  market_id: string;
  sport: string;
  fixture: string;
  market: string;
  inplay: boolean;
}

/** Response of `/v1/markets` (metered). */
export interface MarketsResponse {
  ok: true;
  generated_at: string | null;
  sequence: number | null;
  markets: DiscoveryMarket[];
}

/** Feed reachability and counters, as reported by `/v1/health`. */
export interface FeedHealth {
  ok: boolean;
  generated_at: string | null;
  /** Rows currently on the recent-tick tape. */
  fixtures: number | null;
  /** Markets across every subscribed market, live + prematch. */
  markets: number | null;
  error?: string;
}

/** Response of `/v1/health` (unmetered, deliberately). */
export interface HealthResponse {
  ok: boolean;
  service: string;
  feed: FeedHealth;
}

/** Plan ceilings, as enforced per key. `null` means no ceiling on that window. */
export interface PlanLimits {
  per_sec: number | null;
  per_min: number | null;
  per_5min: number | null;
  per_day: number | null;
  /** Whether this plan includes the push WebSocket. */
  stream: boolean;
}

/** Response of `/v1/me` (unmetered). */
export interface MeResponse {
  ok: boolean;
  /** 'free' | 'basic' | 'full' (retired plan names may still appear on live keys). */
  plan: string;
  limits: PlanLimits;
  /** Whether this key may open the push WebSocket. */
  stream: boolean;
  /** ISO 8601 date the plan is paid through, or `null`. */
  paid_until: string | null;
}

/** Metadata for the most recent response. */
export interface FetchMeta {
  url: string;
  status: number;
  /** When this client received the response, ISO 8601. */
  fetchedAt: string;
  /** `X-Server-Ms`: the time the server spent building the document. */
  serverMs: number | null;
}

/* ------------------------------------------------------------------ *
 * Options
 * ------------------------------------------------------------------ */

/** Options accepted by every request. */
export interface RequestOptions {
  /** Abort the request. */
  signal?: AbortSignal;
  /** Per-request timeout override, in ms. */
  timeoutMs?: number;
}

export interface SnapshotOptions extends RequestOptions {
  /**
   * Override the politeness floor for this call, in ms. `0` disables the check.
   * The public snapshot is a shared endpoint; raising this is polite, lowering
   * it is not.
   */
  minIntervalMs?: number;
}

export interface MarketsQuery extends RequestOptions {
  /** State slug: `nj`, `ny`, `pa`. Passed through to the service. */
  region?: string;
}

export interface FanLineWireOptions {
  /**
   * Key for the hosted REST API (`/v1/*`). Not needed for `snapshot()`.
   * Free keys: https://fanlinewire.com/#getkey
   */
  apiKey?: string;
  /** Public origin. Default 'https://fanlinewire.com'. */
  baseUrl?: string;
  /** Hosted REST origin. Default 'https://api.fanlinewire.com'. */
  apiBaseUrl?: string;
  /** Alternative fetch implementation, e.g. node-fetch on older runtimes. */
  fetch?: typeof globalThis.fetch;
  /** Per-request timeout, in ms. Default 15000. */
  timeoutMs?: number;
  /** Override the default User-Agent. */
  userAgent?: string;
  /** Enforce the 10-second floor on `snapshot()`. Default true. */
  politeness?: boolean;
  /** The floor itself, in ms. Default 10000. */
  minSnapshotIntervalMs?: number;
}

/* ------------------------------------------------------------------ *
 * Polite polling — watch()
 * ------------------------------------------------------------------ */

export interface WatchOptions {
  /**
   * Gap between polls, in ms. Default 10000. Clamped **up** to the politeness
   * floor — asking for 1000 gives 10000, because the floor is a floor.
   */
  intervalMs?: number;
  /**
   * Called once per snapshot. Supplying it disables buffering, which means the
   * returned watcher cannot be used with `for await`.
   */
  onSnapshot?: (snapshot: Snapshot) => void;
  /** Called per error. Without it, the first error ends the watcher. */
  onError?: (error: unknown) => void;
  /** Stops the watcher when aborted. */
  signal?: AbortSignal;
  /** First backoff step after an error, in ms. Default 1000. */
  baseMs?: number;
  /** Backoff ceiling, in ms. Default 30000. */
  maxMs?: number;
}

/**
 * A polite poller over the keyless public snapshot — **not** the push WebSocket,
 * and not named like one. FanLine Wire's push transport is an AWS AppSync
 * GraphQL WebSocket on the Full plan; this re-fetches `/odds.json` at or above
 * the documented 10-second floor.
 */
export declare class SnapshotWatcher implements AsyncIterable<Snapshot> {
  constructor(client: FanLineWire, options?: WatchOptions);

  /** The gap actually used, after the floor is applied. */
  readonly intervalMs: number;
  /** Snapshots delivered so far. */
  readonly snapshots: number;
  /** Polls that raised an error. */
  readonly errors: number;
  /** Resolves when the watcher stops; rejects if it fails unrecoverably. */
  readonly done: Promise<void>;
  readonly closed: boolean;

  /** Stop polling. Safe to call more than once. */
  close(): void;

  [Symbol.asyncIterator](): AsyncIterator<Snapshot>;
}

/* ------------------------------------------------------------------ *
 * Odds maths
 * ------------------------------------------------------------------ */

/** Convert American odds to decimal odds. `null` for `null`, `0` or non-finite input. */
export declare function americanToDecimal(american: number | null | undefined): number | null;

/** Convert decimal odds (must be > 1) to American odds, rounded to a whole number. */
export declare function decimalToAmerican(decimal: number): number | null;

/**
 * The break-even probability American odds imply, margin included. This is not
 * a devigged fair value — removing the book's margin is your decision.
 */
export declare function americanToImpliedProbability(
  american: number | null | undefined,
): number | null;

/** Invert `americanToImpliedProbability`. `null` outside 0–1. */
export declare function impliedProbabilityToAmerican(probability: number): number | null;

/** American odds as a display string: '+500', '-1150', or '—' when unpriced. */
export declare function formatAmerican(american: number | null | undefined): string;

/** Age of a snapshot in ms, measured against `generated_at`. */
export declare function snapshotAgeMs(
  snapshot: Pick<Snapshot, 'generated_at'> | null | undefined,
  now?: number,
): number | null;

/** Whether the snapshot is young enough to describe as current. Default 120000 ms. */
export declare function isFresh(
  snapshot: Pick<Snapshot, 'generated_at'> | null | undefined,
  maxAgeMs?: number,
  now?: number,
): boolean;

/**
 * The tradeable rows of the tape: `status === 'OPEN'` with at least `minPriced`
 * (default 2) priced selections.
 */
export declare function openTape(
  snapshot: Pick<Snapshot, 'fixtures'> | null | undefined,
  options?: { limit?: number; minPriced?: number },
): TapeRow[];

/* ------------------------------------------------------------------ *
 * Client
 * ------------------------------------------------------------------ */

/**
 * Client for the FanLine Wire public odds API.
 *
 * ```js
 * import { FanLineWire } from 'fanlinewire';
 *
 * const client = new FanLineWire();               // public snapshot, no key
 * const snap = await client.snapshot();
 * console.log(snap.live.total, snap.prematch.total);
 * ```
 */
export declare class FanLineWire {
  constructor(options?: FanLineWireOptions);

  /** The documented politeness floor for the public snapshot, in ms. */
  static readonly POLITENESS_FLOOR_MS: number;

  readonly apiKey: string | null;
  readonly baseUrl: string;
  readonly apiBaseUrl: string;
  readonly timeoutMs: number;
  readonly politeness: boolean;
  readonly minSnapshotIntervalMs: number;
  readonly userAgent: string;
  readonly fetchImpl: typeof globalThis.fetch;
  /** Metadata for the most recent response, or `null` before the first call. */
  readonly lastFetch: FetchMeta | null;

  /**
   * `GET /odds.json` — the keyless public snapshot. No key, not metered, but
   * shared: fetched no faster than once every 10 seconds.
   *
   * @throws {FanLineWireError} `code: 'politeness_floor'` inside the floor.
   */
  snapshot(options?: SnapshotOptions): Promise<Snapshot>;

  /** `/v1/board.json` — every market holding a price, with decimal forms. Metered. */
  board(options?: RequestOptions): Promise<BoardResponse>;

  /** `/v1/markets` — the discovery catalog (`market_id` source for subscriptions). Metered. */
  markets(options?: MarketsQuery): Promise<MarketsResponse>;

  /** `/v1/health` — feed reachability and counters. Unmetered. */
  health(options?: RequestOptions): Promise<HealthResponse>;

  /** `/v1/me` — this key's plan, ceilings and stream entitlement. Unmetered. */
  me(options?: RequestOptions): Promise<MeResponse>;

  /**
   * Poll the public snapshot politely and indefinitely. Not a WebSocket: the
   * push transport is an AWS AppSync GraphQL WebSocket on the Full plan, which
   * this client does not implement.
   */
  watch(options?: WatchOptions): SnapshotWatcher;
}

export default FanLineWire;
