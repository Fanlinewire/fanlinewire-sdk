'use strict';

/*
 * GENERATED FILE — do not edit.
 *
 * CommonJS build of src/index.js, emitted by scripts/build-cjs.mjs.
 * Edit src/index.js and run `npm run build:cjs`.
 */

/**
 * fanlinewire — zero-dependency Node.js client for the FanLine Wire public odds API.
 *
 * FanLine Wire (https://fanlinewire.com) is a real-time odds data service for
 * FanDuel Sportsbook prices: moneyline, spread and totals as the core markets,
 * plus the futures and outright markets the book publishes, live & in-play and
 * pre-match.
 *
 * Two things this client wraps, and one it does not:
 *
 *   GET https://fanlinewire.com/odds.json      keyless public snapshot
 *   GET https://api.fanlinewire.com/v1/*       keyed REST (market discovery)
 *   wss://api.fanlinewire.com/v1/stream        NOT implemented — see below
 *
 * The public snapshot carries `selection_id` and `american` (American odds as a
 * signed integer, `null` when unpriced) per price, plus the recent-tick tape
 * (capped at 20 rows) and recent price drops (capped at 12). It is refreshed
 * continuously and must not be polled faster than once every 10 seconds. That
 * floor is a politeness limit on a shared public endpoint, not a plan quota.
 *
 * The hosted REST API is keyed and metered per plan (Free 100 req/day,
 * Basic 1,000 req/day, Full 30 req/sec). It adds the fuller board: every market
 * with a stored price, a decimal form of each price, and the discovery catalog.
 *
 * The push transport is an AWS AppSync GraphQL WebSocket included on the Full
 * plan ($149/month). **This client does not implement it.** `streamPrices()`
 * here is not a WebSocket and is not named like one: `watch()` polls the public
 * snapshot politely at or above the 10-second floor. For true pushes, use the
 * subscription on the hosted API directly.
 *
 * Docs:  https://fanlinewire.com/docs
 * Keys:  https://fanlinewire.com/#getkey
 *
 * Not a bookmaker. Data only. 18+. Not affiliated with or endorsed by FanDuel;
 * FanDuel is a trademark of its respective owner.
 *
 * @module fanlinewire
 */

/** Package version. */
const VERSION = '0.1.0';

/** Default origin for the keyless public snapshot. */
const DEFAULT_BASE_URL = 'https://fanlinewire.com';

/** Default origin for the keyed hosted REST API. */
const DEFAULT_API_BASE_URL = 'https://api.fanlinewire.com';

/** Path of the keyless public snapshot, relative to `baseUrl`. */
const ODDS_PATH = '/odds.json';

/**
 * The documented politeness floor for the shared public snapshot: one fetch per
 * 10 seconds. Enforced by `snapshot()` unless you lower it deliberately.
 */
const POLITENESS_FLOOR_MS = 10_000;

/** Maximum rows in `snapshot.fixtures` (the recent-tick tape). */
const TAPE_LIMIT = 20;

/** Maximum rows in `snapshot.drops` (recent price moves). */
const DROPS_LIMIT = 12;

const DEFAULT_TIMEOUT_MS = 15_000;

/**
 * HTTP statuses where retrying the identical request cannot help:
 * bad or revoked key (401), forbidden (403), no such route (404),
 * read-only API (405), and the WebSocket-only stream path (426).
 */
const FATAL_STATUSES = new Set([401, 403, 404, 405, 426]);

/**
 * Error thrown for every failure this client surfaces: a non-2xx response, a
 * transport failure, or invalid arguments.
 *
 * @property {number} status            HTTP status, or 0 for local errors.
 * @property {string} code              The API's `error` string (`invalid_key`,
 *                                      `rate_limited`, `feed_unavailable`, …),
 *                                      `http_<status>`, or a local code such as
 *                                      `invalid_argument`, `missing_api_key`,
 *                                      `politeness_floor`, `timeout`.
 * @property {unknown} body             Parsed response body when the server sent one.
 * @property {Headers|null} headers
 * @property {string|null} url
 * @property {number|null} retryAfterMs Parsed from `retry_after_ms` or `Retry-After`.
 */
class FanLineWireError extends Error {
  constructor(message, options = {}) {
    super(message);
    const {
      status = 0,
      code = 'unknown_error',
      body = null,
      headers = null,
      url = null,
      retryAfterMs = null,
      cause,
    } = options;

    this.name = 'FanLineWireError';
    this.status = status;
    this.code = code;
    this.body = body;
    this.headers = headers;
    this.url = url;
    this.retryAfterMs = retryAfterMs;
    if (cause !== undefined) this.cause = cause;
  }

  /** True for HTTP 429 (`rate_limited`). Honor `retryAfterMs` before retrying. */
  get isRateLimited() {
    return this.status === 429;
  }

  /** True for 401 (`invalid_key`) or 403. */
  get isAuthError() {
    return this.status === 401 || this.status === 403;
  }

  /** True when the request needed an API key and this client has none. */
  get isMissingKey() {
    return this.code === 'missing_api_key';
  }

  /** True when the public snapshot was requested inside the 10-second floor. */
  get isPolitenessError() {
    return this.code === 'politeness_floor';
  }

  /** True when the same request could plausibly succeed later. */
  get isRetryable() {
    return (
      this.status === 0 ||
      this.status === 429 ||
      this.status >= 500 ||
      this.code === 'politeness_floor'
    );
  }

  /** `retryAfterMs` in whole seconds, rounded up. Convenience for `setTimeout`. */
  get retryAfterSeconds() {
    return this.retryAfterMs == null ? null : Math.ceil(this.retryAfterMs / 1000);
  }

  toJSON() {
    return {
      name: this.name,
      message: this.message,
      status: this.status,
      code: this.code,
      retryAfterMs: this.retryAfterMs,
      url: this.url,
      body: this.body,
    };
  }
}

/* ------------------------------------------------------------------ *
 * small helpers
 * ------------------------------------------------------------------ */

function invalidArgument(message) {
  return new FanLineWireError(message, { status: 0, code: 'invalid_argument' });
}

/** Exponential backoff with full jitter, capped. */
function backoffDelay(attempt, baseMs, maxMs) {
  const ceiling = Math.min(maxMs, baseMs * 2 ** Math.max(0, attempt - 1));
  return Math.round(Math.random() * ceiling);
}

function trimBase(url) {
  return String(url).replace(/\/+$/, '');
}

/** Minimal unbounded async queue — backs the watcher's async-iterable surface. */
class AsyncQueue {
  constructor() {
    this._items = [];
    this._waiters = [];
    this._closed = false;
    this._error = null;
  }

  get closed() {
    return this._closed;
  }

  push(value) {
    if (this._closed) return;
    const waiter = this._waiters.shift();
    if (waiter) waiter.resolve({ value, done: false });
    else this._items.push(value);
  }

  close(error = null) {
    if (this._closed) return;
    this._closed = true;
    this._error = error;
    const waiters = this._waiters;
    this._waiters = [];
    for (const waiter of waiters) {
      if (error) waiter.reject(error);
      else waiter.resolve({ value: undefined, done: true });
    }
  }

  next() {
    if (this._items.length) return Promise.resolve({ value: this._items.shift(), done: false });
    if (this._closed) {
      if (this._error) return Promise.reject(this._error);
      return Promise.resolve({ value: undefined, done: true });
    }
    return new Promise((resolve, reject) => {
      this._waiters.push({ resolve, reject });
    });
  }
}

/* ------------------------------------------------------------------ *
 * odds maths — the only arithmetic this package does
 *
 * American odds are what FanLine Wire publishes on the public snapshot, so
 * these are conversions *out of* that published number, never a re-pricing of
 * it. They match the hosted REST API's own `decimal` field exactly.
 * ------------------------------------------------------------------ */

/**
 * Convert American odds to decimal odds (the hosted REST API's `decimal` field).
 *
 * @param {number|null|undefined} american
 * @returns {number|null} `null` for `null`, `0` or a non-finite input.
 *
 * @example
 * americanToDecimal(-1150); // 1.087
 * americanToDecimal(500);   // 6
 */
function americanToDecimal(american) {
  if (american === null || american === undefined) return null;
  const a = Number(american);
  if (!Number.isFinite(a) || a === 0) return null;
  const decimal = a > 0 ? 1 + a / 100 : 1 + 100 / Math.abs(a);
  return Math.round(decimal * 1000) / 1000;
}

/**
 * Convert decimal odds to American odds, rounded to a whole number.
 *
 * @param {number} decimal Must be greater than 1.
 * @returns {number|null}
 */
function decimalToAmerican(decimal) {
  const d = Number(decimal);
  if (!Number.isFinite(d) || d <= 1) return null;
  return d >= 2 ? Math.round((d - 1) * 100) : Math.round(-100 / (d - 1));
}

/**
 * The break-even probability American odds imply, margin included. This is not
 * a devigged fair value and not a tip: subtracting the book's margin is your
 * modelling decision, not this package's.
 *
 * @param {number|null|undefined} american
 * @returns {number|null}
 */
function americanToImpliedProbability(american) {
  if (american === null || american === undefined) return null;
  const a = Number(american);
  if (!Number.isFinite(a) || a === 0) return null;
  const p = a > 0 ? 100 / (a + 100) : Math.abs(a) / (Math.abs(a) + 100);
  return Math.round(p * 1e6) / 1e6;
}

/**
 * Invert {@link americanToImpliedProbability}.
 *
 * @param {number} probability 0–1.
 * @returns {number|null} Signed American odds, or `null` outside 0–1.
 */
function impliedProbabilityToAmerican(probability) {
  const p = Number(probability);
  if (!Number.isFinite(p) || p <= 0 || p >= 1) return null;
  return p >= 0.5 ? Math.round(-100 * (p / (1 - p))) : Math.round(100 * ((1 - p) / p));
}

/**
 * American odds as a display string: `+500`, `-1150`, or `—` when unpriced.
 *
 * @param {number|null|undefined} american
 * @returns {string}
 */
function formatAmerican(american) {
  if (american === null || american === undefined) return '—';
  const a = Number(american);
  if (!Number.isFinite(a)) return '—';
  return a > 0 ? `+${a}` : String(a);
}

/**
 * Age of a snapshot in milliseconds, measured against `generated_at`.
 *
 * @param {{generated_at?: string|null}} snapshot
 * @param {number} [now=Date.now()] Injectable clock, for tests.
 * @returns {number|null} `null` when the snapshot carries no usable timestamp.
 */
function snapshotAgeMs(snapshot, now = Date.now()) {
  const stamp = snapshot && snapshot.generated_at;
  if (typeof stamp !== 'string' || stamp === '') return null;
  const parsed = Date.parse(stamp);
  if (!Number.isFinite(parsed)) return null;
  return now - parsed;
}

/**
 * Whether the snapshot is young enough to describe as current.
 *
 * The public endpoint is refreshed continuously, so a snapshot older than a
 * couple of minutes means something upstream is wrong, not that the board is
 * quiet. Check this before rendering odds as live.
 *
 * @param {{generated_at?: string|null}} snapshot
 * @param {number} maxAgeMs Default 120000 (two minutes).
 * @param {number} [now=Date.now()]
 * @returns {boolean}
 */
function isFresh(snapshot, maxAgeMs = 120_000, now = Date.now()) {
  const age = snapshotAgeMs(snapshot, now);
  return age !== null && age <= maxAgeMs;
}

/**
 * The tradeable rows of the recent-tick tape: `status === 'OPEN'` with at least
 * `minPriced` priced selections. Only `OPEN` markets carry a tradeable price —
 * `SUSPENDED` and `CLOSED` rows are present in the tape and must not be shown as
 * available.
 *
 * @param {{fixtures?: Array<{status?: string, prices?: Array<{american: number|null}>}>}} snapshot
 * @param {{limit?: number, minPriced?: number}} [options]
 * @returns {Array<object>} The matching tape rows, in tape order.
 */
function openTape(snapshot, options = {}) {
  const { limit, minPriced = 2 } = options;
  const rows = (snapshot && Array.isArray(snapshot.fixtures) ? snapshot.fixtures : []).filter(
    (row) =>
      row &&
      row.status === 'OPEN' &&
      Array.isArray(row.prices) &&
      row.prices.filter((p) => p && p.american !== null && p.american !== undefined).length >=
        minPriced,
  );
  return limit === undefined ? rows : rows.slice(0, Math.max(0, Number(limit) || 0));
}

/* ------------------------------------------------------------------ *
 * SnapshotWatcher — the object returned by watch()
 * ------------------------------------------------------------------ */

/**
 * A polite poller over the keyless public snapshot.
 *
 * This is **not** the push WebSocket. It re-fetches `/odds.json` no faster than
 * `intervalMs` (default and minimum: the documented 10-second floor) and yields
 * every snapshot it receives.
 *
 * Use it as an async iterable (`for await (const snap of watcher)`) or pass
 * `onSnapshot`. When `onSnapshot` is supplied the watcher does not buffer, so a
 * slow consumer cannot grow the process's memory.
 */
class SnapshotWatcher {
  constructor(client, options = {}) {
    this.client = client;

    const requested = Number(options.intervalMs ?? POLITENESS_FLOOR_MS);
    if (!Number.isFinite(requested) || requested <= 0) {
      throw invalidArgument(`intervalMs must be a positive number, received ${JSON.stringify(options.intervalMs)}`);
    }
    // The floor is a floor: a caller asking for 1s gets 10s, not a warning.
    this.intervalMs = client.politeness ? Math.max(requested, client.minSnapshotIntervalMs) : requested;

    /** Caller-supplied abort signal. */
    this.signal = options.signal || null;
    this.onSnapshot = typeof options.onSnapshot === 'function' ? options.onSnapshot : null;
    this.onError = typeof options.onError === 'function' ? options.onError : null;
    this.baseBackoffMs = options.baseMs ?? 1_000;
    this.maxBackoffMs = options.maxMs ?? 30_000;

    this._queue = this.onSnapshot ? null : new AsyncQueue();
    this._closed = false;
    this._finished = false;
    /** Sleepers currently waiting out the gap, so `close()` can wake them. */
    this._waiters = new Set();

    /** Snapshots delivered so far. */
    this.snapshots = 0;
    /** Polls that raised an error. */
    this.errors = 0;

    /** Resolves when the watcher stops; rejects if it fails unrecoverably. */
    this.done = new Promise((resolve, reject) => {
      this._resolveDone = resolve;
      this._rejectDone = reject;
    });
    // A rejection is only observed if the caller awaits `done`; attaching a
    // no-op catch prevents an unhandled-rejection crash for callback-style use.
    this.done.catch(() => {});

    if (this.signal) {
      if (this.signal.aborted) this.close();
      else this.signal.addEventListener('abort', () => this.close(), { once: true });
    }

    this._run();
  }

  /** Stop polling. Safe to call more than once. */
  close() {
    if (this._closed) return;
    this._closed = true;
    // Wake any sleeper between polls: a closed watcher must not hold the event
    // loop open for the rest of its interval.
    for (const settle of [...this._waiters]) settle();
    this._finish(null);
  }

  get closed() {
    return this._closed;
  }

  /** Sleep `ms`, or until `close()` — whichever comes first. @internal */
  _wait(ms) {
    if (this._closed) return Promise.resolve();
    return new Promise((resolve) => {
      let settled = false;
      const settle = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this._waiters.delete(settle);
        resolve();
      };
      const timer = setTimeout(settle, Math.max(0, ms));
      this._waiters.add(settle);
    });
  }

  [Symbol.asyncIterator]() {
    return {
      next: () => {
        if (!this._queue) {
          return Promise.reject(
            new FanLineWireError(
              'This watcher was created with an onSnapshot callback and does not buffer, so it cannot be ' +
                'iterated. Use either onSnapshot or `for await`, not both.',
              { code: 'invalid_argument' },
            ),
          );
        }
        return this._queue.next();
      },
      return: async () => {
        this.close();
        return { value: undefined, done: true };
      },
    };
  }

  _finish(error) {
    if (this._finished) return;
    this._finished = true;
    if (this._queue) this._queue.close(error);
    if (error) this._rejectDone(error);
    else this._resolveDone();
  }

  _deliver(snapshot) {
    if (this._closed) return;
    this.snapshots += 1;
    if (this.onSnapshot) {
      try {
        this.onSnapshot(snapshot);
      } catch (err) {
        if (this.onError) this.onError(err);
        else this._abortWith(err);
      }
      return;
    }
    this._queue.push(snapshot);
  }

  _abortWith(err) {
    const error =
      err instanceof FanLineWireError
        ? err
        : new FanLineWireError(`onSnapshot callback threw: ${err && err.message}`, {
            status: 0,
            code: 'callback_error',
            cause: err,
          });
    this._closed = true;
    this._finish(error);
  }

  async _run() {
    let failures = 0;

    while (!this._closed) {
      const startedAt = Date.now();
      let delay;

      try {
        // Politeness is owned by this loop (it paces to the floor itself), so
        // the per-call floor check is disabled here to avoid double-counting.
        const snapshot = await this.client.snapshot({ signal: this.signal, minIntervalMs: 0 });
        failures = 0;
        this._deliver(snapshot);
        delay = Math.max(0, this.intervalMs - (Date.now() - startedAt));
      } catch (err) {
        if (this._closed) break;

        const error =
          err instanceof FanLineWireError
            ? err
            : new FanLineWireError(err && err.message ? err.message : String(err), {
                status: 0,
                code: 'network_error',
                cause: err,
              });

        this.errors += 1;
        if (!this.onError) {
          this._closed = true;
          this._finish(error);
          return;
        }
        this.onError(error);
        if (this._closed) break;

        failures += 1;
        if (FATAL_STATUSES.has(error.status)) {
          // A 401 will not start working on the next poll.
          this._closed = true;
          this._finish(error);
          return;
        }
        delay =
          error.code === 'politeness_floor' && Number.isFinite(error.retryAfterMs)
            ? Math.max(error.retryAfterMs, this.intervalMs)
            : backoffDelay(failures, this.baseBackoffMs, this.maxBackoffMs);
      }

      await this._wait(delay);
    }

    this._closed = true;
    this._finish(null);
  }
}

/* ------------------------------------------------------------------ *
 * FanLineWire
 * ------------------------------------------------------------------ */

/**
 * Client for the FanLine Wire public odds API.
 *
 * @example
 * import { FanLineWire } from 'fanlinewire';
 *
 * const client = new FanLineWire();            // public snapshot, no key
 * const snapshot = await client.snapshot();
 * console.log(snapshot.live.total, snapshot.prematch.total);
 *
 * @example
 * const keyed = new FanLineWire({ apiKey: process.env.FANLINEWIRE_API_KEY });
 * const { markets } = await keyed.board();     // hosted REST, metered
 */
class FanLineWire {
  /**
   * @param {object} [options]
   * @param {string} [options.apiKey]              Key for the hosted REST API. Not needed for `snapshot()`.
   * @param {string} [options.baseUrl]             Public origin. Default https://fanlinewire.com
   * @param {string} [options.apiBaseUrl]          Hosted REST origin. Default https://api.fanlinewire.com
   * @param {typeof fetch} [options.fetch]         Override the fetch implementation.
   * @param {number} [options.timeoutMs=15000]     Per-request timeout.
   * @param {string} [options.userAgent]           Override the default User-Agent.
   * @param {boolean} [options.politeness=true]    Enforce the 10-second floor on `snapshot()`.
   * @param {number} [options.minSnapshotIntervalMs=10000] The floor itself.
   */
  constructor(options = {}) {
    const {
      apiKey,
      baseUrl = DEFAULT_BASE_URL,
      apiBaseUrl = DEFAULT_API_BASE_URL,
      fetch: fetchImpl,
      timeoutMs = DEFAULT_TIMEOUT_MS,
      userAgent,
      politeness = true,
      minSnapshotIntervalMs = POLITENESS_FLOOR_MS,
    } = options;

    if (apiKey !== undefined && apiKey !== null && (typeof apiKey !== 'string' || apiKey.trim() === '')) {
      throw invalidArgument('apiKey must be a non-empty string when supplied.');
    }
    if (!Number.isFinite(Number(minSnapshotIntervalMs)) || Number(minSnapshotIntervalMs) < 0) {
      throw invalidArgument(
        `minSnapshotIntervalMs must be a non-negative number, received ${JSON.stringify(minSnapshotIntervalMs)}`,
      );
    }

    /** @type {string|null} */
    this.apiKey = apiKey ? String(apiKey).trim() : null;
    /** @type {string} */
    this.baseUrl = trimBase(baseUrl);
    /** @type {string} */
    this.apiBaseUrl = trimBase(apiBaseUrl);
    /** @type {number} */
    this.timeoutMs = timeoutMs;
    /** @type {boolean} */
    this.politeness = politeness !== false;
    /** @type {number} */
    this.minSnapshotIntervalMs = Number(minSnapshotIntervalMs);
    /** @type {string} */
    this.userAgent =
      userAgent || `fanlinewire-node/${VERSION} (+https://fanlinewire.com/docs)`;

    /**
     * Metadata for the most recent response: `{ url, status, fetchedAt, serverMs }`.
     * `serverMs` comes from the snapshot's `X-Server-Ms` header — the time the
     * server spent building the document.
     * @type {{url: string, status: number, fetchedAt: string, serverMs: number|null}|null}
     */
    this.lastFetch = null;

    const resolvedFetch = fetchImpl || globalThis.fetch;
    if (typeof resolvedFetch !== 'function') {
      throw invalidArgument(
        'No global fetch found. Node.js 18+ is required, or pass a fetch implementation via `new FanLineWire({ fetch })`.',
      );
    }
    /** @type {typeof fetch} */
    this.fetchImpl = resolvedFetch;

    this._lastSnapshotAt = 0;
  }

  /** The documented politeness floor for the public snapshot, in milliseconds. */
  static get POLITENESS_FLOOR_MS() {
    return POLITENESS_FLOOR_MS;
  }

  /* ---------------- transport ---------------- */

  /** @internal */
  _headers(extra = {}) {
    /** @type {Record<string,string>} */
    const headers = {
      accept: 'application/json',
      'user-agent': this.userAgent,
    };
    if (this.apiKey) headers['x-api-key'] = this.apiKey;
    return Object.assign(headers, extra);
  }

  /** @internal */
  _buildUrl(base, path, params = {}) {
    // Resolved against `base + '/'` so a base with a path prefix (a reverse
    // proxy, or a local mock host) is preserved.
    const url = new URL(String(path).replace(/^\/+/, ''), `${base}/`);
    for (const [key, value] of Object.entries(params)) {
      if (value === undefined || value === null || value === '') continue;
      url.searchParams.set(key, String(value));
    }
    return url;
  }

  /** @internal */
  _requireKey(what) {
    if (!this.apiKey) {
      throw new FanLineWireError(
        `${what} is part of the keyed hosted REST API at ${this.apiBaseUrl}. Pass a key: ` +
          'new FanLineWire({ apiKey: process.env.FANLINEWIRE_API_KEY }). Free keys: https://fanlinewire.com/#getkey',
        { status: 0, code: 'missing_api_key' },
      );
    }
  }

  /** @internal Convert a non-2xx response into a FanLineWireError. */
  async _errorFromResponse(response, url) {
    let text = '';
    try {
      text = await response.text();
    } catch {
      /* body already consumed or unreadable */
    }

    let body = null;
    if (text) {
      try {
        body = JSON.parse(text);
      } catch {
        body = text;
      }
    }

    let code = `http_${response.status}`;
    let message = `${response.status} ${response.statusText || 'request failed'} — ${url}`;
    if (body && typeof body === 'object') {
      if (typeof body.error === 'string' && body.error) code = body.error;
      if (typeof body.message === 'string' && body.message) message = body.message;
    } else if (typeof body === 'string' && body.trim()) {
      // Cloudflare or proxy HTML: keep a short, useful excerpt.
      const snippet = body.replace(/\s+/g, ' ').trim().slice(0, 200);
      if (snippet) message = `${response.status} ${response.statusText || ''} — ${url} — ${snippet}`;
    }

    return new FanLineWireError(message, {
      status: response.status,
      code,
      body,
      headers: response.headers || null,
      url: String(url),
      retryAfterMs: this._retryAfterMs(response, body),
    });
  }

  /** @internal Both Retry-After encodings, plus the API's own `retry_after_ms`. */
  _retryAfterMs(response, body) {
    if (body && typeof body === 'object' && Number.isFinite(body.retry_after_ms)) {
      return Math.max(0, Math.round(body.retry_after_ms));
    }
    const header = response && response.headers ? response.headers.get('retry-after') : null;
    if (!header) return null;
    const seconds = Number(header);
    if (Number.isFinite(seconds)) return Math.max(0, Math.round(seconds * 1000));
    const date = Date.parse(header);
    if (Number.isFinite(date)) return Math.max(0, date - Date.now());
    return null;
  }

  /** @internal One GET, decoded as JSON, with `lastFetch` metadata recorded. */
  async _request({ base, path, params = {}, signal, timeoutMs }) {
    const url = this._buildUrl(base, path, params);
    const limit = timeoutMs ?? this.timeoutMs;

    const controller = new AbortController();
    const outerSignal = signal;
    let timedOut = false;

    const onOuterAbort = () => {
      try {
        controller.abort(outerSignal.reason);
      } catch {
        /* ignore */
      }
    };
    if (outerSignal) {
      if (outerSignal.aborted) onOuterAbort();
      else outerSignal.addEventListener('abort', onOuterAbort, { once: true });
    }

    let timer = null;
    if (Number.isFinite(limit) && limit > 0) {
      timer = setTimeout(() => {
        timedOut = true;
        try {
          controller.abort(new Error('timeout'));
        } catch {
          /* ignore */
        }
      }, limit);
    }

    let response;
    try {
      response = await this.fetchImpl(url, {
        method: 'GET',
        headers: this._headers(),
        signal: controller.signal,
      });
    } catch (err) {
      if (timedOut) {
        throw new FanLineWireError(`Request timed out after ${limit}ms — ${url}`, {
          status: 0,
          code: 'timeout',
          url: String(url),
          cause: err,
        });
      }
      if (err && err.name === 'AbortError') {
        throw new FanLineWireError('The request was aborted.', {
          status: 0,
          code: 'aborted',
          url: String(url),
          cause: err,
        });
      }
      throw new FanLineWireError(err && err.message ? err.message : String(err), {
        status: 0,
        code: 'network_error',
        url: String(url),
        cause: err,
      });
    } finally {
      if (timer) clearTimeout(timer);
      if (outerSignal) outerSignal.removeEventListener('abort', onOuterAbort);
    }

    if (!response.ok) throw await this._errorFromResponse(response, url);

    this.lastFetch = {
      url: String(url),
      status: response.status,
      fetchedAt: new Date().toISOString(),
      serverMs: this._serverMs(response),
    };

    const text = await response.text();
    if (!text) {
      throw new FanLineWireError(`Expected JSON from ${url} but the body was empty.`, {
        status: response.status,
        code: 'invalid_json',
        url: String(url),
      });
    }
    try {
      return JSON.parse(text);
    } catch {
      throw new FanLineWireError(`Expected JSON from ${url} but the body did not parse.`, {
        status: response.status,
        code: 'invalid_json',
        body: text,
        headers: response.headers || null,
        url: String(url),
      });
    }
  }

  /** @internal `X-Server-Ms`, when the server sent it. */
  _serverMs(response) {
    const header = response && response.headers ? response.headers.get('x-server-ms') : null;
    if (!header) return null;
    const value = Number(header);
    return Number.isFinite(value) ? value : null;
  }

  /* ---------------- public snapshot ---------------- */

  /**
   * `GET /odds.json` — the keyless public snapshot. No API key, not metered,
   * but shared: **fetched no faster than once every 10 seconds**.
   *
   * The floor is tracked per client instance — that is all one process can
   * know. Several instances (or several processes) each get their own window
   * while the endpoint's limit applies to their total, so pace those together
   * yourself.
   *
   * The document is one object:
   *
   * - `generated_at` — ISO 8601 UTC timestamp. Check it before calling the data current.
   * - `sequence` — monotonic counter; unchanged means nothing new happened.
   * - `fixtures[]` — the recent-tick tape, newest first, capped at 20 rows.
   * - `live` / `prematch` — `{ total, by_sport }` across every subscribed market.
   * - `drops[]` — price moves in implied-probability terms, newest first, capped at 12.
   *
   * @param {object} [options]
   * @param {AbortSignal} [options.signal]
   * @param {number} [options.minIntervalMs] Override the floor for this call. `0` disables the check.
   * @param {number} [options.timeoutMs]
   * @returns {Promise<import('./index.js').Snapshot>}
   * @throws {FanLineWireError} `code: 'politeness_floor'` when called inside the floor; honor `retryAfterMs`.
   */
  async snapshot(options = {}) {
    const floor = options.minIntervalMs ?? this.minSnapshotIntervalMs;
    if (this.politeness && Number(floor) > 0) {
      const elapsed = Date.now() - this._lastSnapshotAt;
      if (this._lastSnapshotAt !== 0 && elapsed < Number(floor)) {
        const wait = Math.ceil(Number(floor) - elapsed);
        throw new FanLineWireError(
          `The public snapshot is shared and must not be polled faster than once every ${Number(floor)}ms ` +
            `(politeness floor). Wait ${wait}ms, or use watch({ intervalMs }) which paces itself.`,
          { status: 0, code: 'politeness_floor', retryAfterMs: wait, url: `${this.baseUrl}${ODDS_PATH}` },
        );
      }
    }

    const body = await this._request({
      base: this.baseUrl,
      path: ODDS_PATH,
      signal: options.signal,
      timeoutMs: options.timeoutMs,
    });
    this._lastSnapshotAt = Date.now();
    return body;
  }

  /* ---------------- hosted REST (keyed) ---------------- */

  /**
   * `GET /v1/board.json` — every market the feed holds a price for, with the
   * decimal form of each price alongside the American one. Metered per plan.
   *
   * This is the fuller board: the public snapshot's tape is capped at 20 rows,
   * this is not.
   *
   * @param {{signal?: AbortSignal, timeoutMs?: number}} [options]
   * @returns {Promise<import('./index.js').BoardResponse>}
   * @throws {FanLineWireError} `code: 'missing_api_key'` when the client has no key.
   */
  async board(options = {}) {
    this._requireKey('board()');
    return this._request({
      base: this.apiBaseUrl,
      path: '/v1/board.json',
      signal: options.signal,
      timeoutMs: options.timeoutMs,
    });
  }

  /**
   * `GET /v1/markets` — the discovery catalog: every market the collector
   * knows, `market_id` included, without prices. Metered per plan.
   *
   * Discovery is the documented first step: read the IDs here, then subscribe
   * to the ones you want on the push WebSocket (Full plan).
   *
   * @param {{region?: string, signal?: AbortSignal, timeoutMs?: number}} [options]
   * @param {string} [options.region] State slug (`nj`, `ny`, `pa`). Passed through.
   * @returns {Promise<import('./index.js').MarketsResponse>}
   */
  async markets(options = {}) {
    this._requireKey('markets()');
    return this._request({
      base: this.apiBaseUrl,
      path: '/v1/markets',
      params: { region: options.region },
      signal: options.signal,
      timeoutMs: options.timeoutMs,
    });
  }

  /**
   * `GET /v1/health` — whether the odds feed is serving, and its counters.
   * **Unmetered**, deliberately: an outage must never look like a rate limit.
   *
   * @param {{signal?: AbortSignal, timeoutMs?: number}} [options]
   * @returns {Promise<import('./index.js').HealthResponse>}
   */
  async health(options = {}) {
    this._requireKey('health()');
    return this._request({
      base: this.apiBaseUrl,
      path: '/v1/health',
      signal: options.signal,
      timeoutMs: options.timeoutMs,
    });
  }

  /**
   * `GET /v1/me` — this key's plan, ceilings and stream entitlement.
   * **Unmetered**, so polling your own status never costs quota.
   *
   * @param {{signal?: AbortSignal, timeoutMs?: number}} [options]
   * @returns {Promise<import('./index.js').MeResponse>}
   */
  async me(options = {}) {
    this._requireKey('me()');
    return this._request({
      base: this.apiBaseUrl,
      path: '/v1/me',
      signal: options.signal,
      timeoutMs: options.timeoutMs,
    });
  }

  /* ---------------- polite polling ---------------- */

  /**
   * Poll the public snapshot politely and indefinitely.
   *
   * This is **not** a WebSocket and does not pretend to be one. FanLine Wire's
   * push transport is an AWS AppSync GraphQL WebSocket included on the Full plan
   * ($149/month); this method re-fetches `/odds.json` at or above the documented
   * 10-second floor, which is the transport the public endpoint is offered under.
   *
   * @param {object} [options]
   * @param {number} [options.intervalMs=POLITENESS_FLOOR_MS] Gap between polls. Clamped up to the floor.
   * @param {(snapshot: any) => void} [options.onSnapshot] Supply to disable buffering (no `for await`).
   * @param {(err: unknown) => void} [options.onError] Without it, the first error ends the watcher.
   * @param {AbortSignal} [options.signal]
   * @param {number} [options.baseMs=1000] First backoff step after an error.
   * @param {number} [options.maxMs=30000] Backoff ceiling.
   * @returns {SnapshotWatcher}
   *
   * @example
   * const watcher = client.watch({ signal: AbortSignal.timeout(60_000) });
   * for await (const snap of watcher) {
   *   console.log(snap.sequence, snap.live.total, snap.drops.length);
   * }
   */
  watch(options = {}) {
    return new SnapshotWatcher(this, options);
  }
}




/* ------------------------------------------------------------------ *
 * CommonJS surface
 *
 *   const { FanLineWire } = require('fanlinewire');
 *
 * Same implementation as src/index.js, emitted as CommonJS.
 * ------------------------------------------------------------------ */

module.exports = {
  VERSION,
  DEFAULT_BASE_URL,
  DEFAULT_API_BASE_URL,
  ODDS_PATH,
  POLITENESS_FLOOR_MS,
  TAPE_LIMIT,
  DROPS_LIMIT,
  FanLineWireError,
  americanToDecimal,
  decimalToAmerican,
  americanToImpliedProbability,
  impliedProbabilityToAmerican,
  formatAmerican,
  snapshotAgeMs,
  isFresh,
  openTape,
  SnapshotWatcher,
  FanLineWire,
};

// Interop: keeps a default import working for ESM consumers that resolve the
// "require" condition of the exports map.
module.exports.default = FanLineWire;
