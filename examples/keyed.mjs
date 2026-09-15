#!/usr/bin/env node
/**
 * The keyed hosted REST API: plan, ceilings, feed health and the full board.
 *
 *   FANLINEWIRE_API_KEY=your-key node examples/keyed.mjs
 *
 * Without a key this example still runs: it shows the typed, local error the
 * client raises for a keyed route (no HTTP request is sent, and nothing in the
 * public snapshot flow is affected), then prints what the keyless snapshot in
 * examples/quickstart.mjs already covers.
 *
 * Keys:  https://fanlinewire.com/#getkey     Free 100 req/day · Basic $29/mo
 *        1,000 req/day · Full $149/mo 30 req/sec + the push WebSocket
 *
 * Metering, in this script: `me()` and `health()` are unmetered, so calling
 * them never spends quota; `board()` is metered. That is why the plan is read
 * before the board is.
 */

import { FanLineWire, FanLineWireError, formatAmerican } from '../src/index.js';

const apiKey = process.env.FANLINEWIRE_API_KEY?.trim();
const client = new FanLineWire({ apiKey });

const pad = (value, width) => String(value ?? '').padEnd(width).slice(0, width);

function printTable(rows, headers, indent = '  ') {
  if (rows.length === 0) {
    console.log(`${indent}(no rows)`);
    return;
  }
  const widths = headers.map((h, i) =>
    Math.max(h.length, ...rows.map((r) => String(r[i] ?? '').length)),
  );
  const line = (cells) => indent + cells.map((c, i) => pad(c, widths[i])).join('  ');
  console.log(line(headers));
  console.log(indent + widths.map((w) => '-'.repeat(w)).join('  '));
  for (const row of rows) console.log(line(row));
}

async function main() {
  console.log('FanLine Wire keyed REST — api.fanlinewire.com/v1/*\n');

  if (!client.apiKey) {
    console.log('No FANLINEWIRE_API_KEY in the environment, so this runs the keyless path.\n');

    // The client refuses before it sends anything: a keyed route without a key is
    // a local error with status 0, not a 401 from the network.
    try {
      await client.board();
    } catch (err) {
      if (!(err instanceof FanLineWireError)) throw err;
      console.log('new FanLineWire({}).board() raises:');
      console.log(`  status        ${err.status}   (0 — no HTTP request was made)`);
      console.log(`  code          ${err.code}`);
      console.log(`  isMissingKey  ${err.isMissingKey}`);
      console.log(`  message       ${err.message.slice(0, 96)}…`);
      console.log('');
    }

    console.log('What a key adds, and what it costs:');
    printTable(
      [
        ['Free', '$0', '100 req/day', 'REST discovery only'],
        ['Basic', '$29/month', '1,000 req/day', 'REST discovery only'],
        ['Full', '$149/month', '30 req/sec, no daily cap', 'REST + push WebSocket'],
      ],
      ['Plan', 'Price', 'REST ceiling', 'Transport'],
    );
    console.log('');
    console.log('The keyless public snapshot (examples/quickstart.mjs) needs no key and is');
    console.log('not metered — it is capped at 20 tape rows and carries American odds only.');
    console.log('Keys: https://fanlinewire.com/#getkey');
    return;
  }

  // 1. Which plan is this key on, and what does it allow? Unmetered.
  const me = await client.me();
  console.log('GET /v1/me          (unmetered)');
  console.log(`  plan       ${me.plan}`);
  console.log(`  stream     ${me.stream}`);
  console.log(`  paid_until ${me.paid_until ?? '—'}`);
  console.log(`  limits     ${JSON.stringify(me.limits)}`);
  console.log('');

  // 2. Is the odds feed serving? Unmetered, deliberately: an outage must never
  //    look like a rate limit.
  const health = await client.health();
  console.log('GET /v1/health      (unmetered)');
  console.log(`  service        ${health.service}`);
  console.log(`  feed ok        ${health.feed.ok}`);
  console.log(`  generated_at   ${health.feed.generated_at}`);
  console.log(`  tape rows      ${health.feed.fixtures}`);
  console.log(`  markets        ${health.feed.markets}`);
  console.log('');

  // 3. The full board: every market holding a price, with decimals. Metered.
  const board = await client.board();
  console.log(`GET /v1/board.json  (metered) — ${board.markets.length} markets`);
  const rows = board.markets.slice(0, 12).map((market) => [
    market.sport,
    market.inplay ? 'live' : 'prematch',
    market.market,
    market.fixture,
    market.prices
      .map((p) => `${formatAmerican(p.american)} / ${p.decimal ?? '—'}`)
      .join('   '),
  ]);
  printTable(rows, ['Sport', 'Board', 'Market', 'Game', 'American / decimal'], '  ');
  console.log('');
  console.log('  The hosted board is not capped at 20 rows like the public tape, and each');
  console.log('  price carries its decimal form. `market_id` comes from /v1/markets — the');
  console.log('  discovery step before subscribing to the push WebSocket on the Full plan.');
  console.log('');
  console.log('Done. Docs: https://fanlinewire.com/docs');
}

main().catch((err) => {
  if (err instanceof FanLineWireError) {
    console.error(`\nRequest failed: ${err.status} ${err.code}`);
    console.error(`  ${err.message}`);
    if (err.isRateLimited) {
      console.error(`  Rate limited. Honor Retry-After: wait ${err.retryAfterSeconds}s.`);
      console.error('  A rejected request is not counted against your other windows.');
    }
    process.exitCode = 1;
    return;
  }
  throw err;
});
