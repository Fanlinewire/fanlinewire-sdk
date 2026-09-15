#!/usr/bin/env node
/**
 * FanLine Wire quickstart — runs against the live public endpoint, no key.
 *
 *   node examples/quickstart.mjs
 *
 * No signup, no environment variable, no dependencies. It makes exactly ONE
 * request to https://fanlinewire.com/odds.json: the public snapshot is a shared,
 * continuously-refreshed document with a documented politeness floor of one
 * fetch per 10 seconds. This script fetches once and prints everything from that
 * one document.
 *
 * In your own project the import would be:
 *   import { FanLineWire } from 'fanlinewire';
 */

import {
  FanLineWire,
  FanLineWireError,
  americanToDecimal,
  formatAmerican,
  isFresh,
  openTape,
  snapshotAgeMs,
} from '../src/index.js';

const client = new FanLineWire();

const pad = (value, width) => String(value ?? '').padEnd(width).slice(0, width);

function printTable(rows, headers) {
  if (rows.length === 0) {
    console.log('  (no rows)');
    return;
  }
  const widths = headers.map((h, i) =>
    Math.max(h.length, ...rows.map((r) => String(r[i] ?? '').length)),
  );
  const line = (cells) => cells.map((c, i) => pad(c, widths[i])).join('  ');
  console.log(line(headers));
  console.log(widths.map((w) => '-'.repeat(w)).join('  '));
  for (const row of rows) console.log(line(row));
}

/** 'Cricket 2, Tennis 4' — nonzero sports only, biggest first. */
function bySport(row, top = 4) {
  const entries = Object.entries(row?.by_sport ?? {}).filter(([, count]) => count > 0);
  entries.sort((a, b) => b[1] - a[1]);
  const shown = entries.slice(0, top).map(([sport, count]) => `${sport} ${count}`);
  const extra = entries.length - shown.length;
  return shown.join(', ') + (extra > 0 ? ` (+${extra} more)` : '');
}

async function main() {
  console.log('FanLine Wire quickstart — keyless public snapshot\n');

  // One fetch. Everything below reads from this document.
  const snapshot = await client.snapshot();

  const age = snapshotAgeMs(snapshot);
  console.log(`GET ${client.baseUrl}/odds.json`);
  console.log(`  generated_at : ${snapshot.generated_at}  (age ${age}ms)`);
  console.log(`  sequence     : ${snapshot.sequence}`);
  console.log(`  X-Server-Ms  : ${client.lastFetch?.serverMs}`);
  console.log(`  fresh        : ${isFresh(snapshot)}  (fresh = younger than 2 minutes)`);
  console.log('');

  // Coverage across every subscribed market — the tape is capped, these are not.
  console.log('Board coverage (every subscribed market, not just the tape)');
  console.log(`  live      ${snapshot.live.total} markets — ${bySport(snapshot.live)}`);
  console.log(`  prematch  ${snapshot.prematch.total} markets — ${bySport(snapshot.prematch)}`);
  console.log('');

  // The tape: max 20 rows, newest first. Only OPEN rows carry a tradeable price.
  console.log(`Recent-tick tape (${snapshot.fixtures.length} of max 20 rows, newest first)`);
  const tapeRows = snapshot.fixtures.map((row) => [
    row.sport,
    row.inplay ? 'live' : 'prematch',
    row.status,
    row.market,
    row.fixture,
    row.prices.map((p) => formatAmerican(p.american)).join(' / '),
  ]);
  printTable(tapeRows, ['Sport', 'Board', 'Status', 'Market', 'Game', 'American odds']);
  console.log('');

  // Tradeable rows only: OPEN with at least two priced selections.
  const tradeable = openTape(snapshot);
  console.log(`Tradeable rows (OPEN + 2 priced selections): ${tradeable.length}`);
  for (const row of tradeable.slice(0, 3)) {
    const [a, b] = row.prices;
    console.log(
      `  ${row.fixture} — ${row.market}: ${formatAmerican(a.american)} ` +
        `(decimal ${americanToDecimal(a.american)}) vs ${formatAmerican(b.american)} ` +
        `(decimal ${americanToDecimal(b.american)})`,
    );
  }
  console.log('');

  // Drops: recent price moves against the bettor, in implied-probability terms.
  console.log(`Price moves against the bettor (${snapshot.drops.length} of max 12, newest first)`);
  const dropRows = snapshot.drops.map((drop) => [
    drop.fixture,
    drop.market,
    drop.outcome,
    `${drop.pct > 0 ? '+' : ''}${drop.pct}% implied`,
    formatAmerican(drop.from),
    formatAmerican(drop.to),
  ]);
  printTable(dropRows, ['Game', 'Market', 'Selection', 'Move', 'From', 'To']);
  console.log('');
  console.log('  pct is the change in implied probability, not a subtraction of American odds.');
  console.log('  from/to are the American odds before and after the move.');
  console.log('');
  console.log('Done. ONE fetch, no key, no dependencies. Docs: https://fanlinewire.com/docs');
}

main().catch((err) => {
  if (err instanceof FanLineWireError) {
    console.error(`\nRequest failed: ${err.status} ${err.code}`);
    console.error(`  ${err.message}`);
    if (err.isPolitenessError) {
      console.error(`  Wait ${err.retryAfterSeconds}s — the floor is one fetch per 10 seconds.`);
    }
    process.exitCode = 1;
    return;
  }
  throw err;
});
