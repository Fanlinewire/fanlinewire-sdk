#!/usr/bin/env node
/**
 * Polite polling: watch the public snapshot without breaking the 10-second floor.
 *
 *   node examples/watch.mjs            # 3 snapshots, ~20 seconds
 *   node examples/watch.mjs 5 15000    # 5 snapshots, one every 15 seconds
 *
 * This is NOT the push WebSocket. FanLine Wire's push transport is an AWS AppSync
 * GraphQL WebSocket included on the Full plan ($149/month); this client does not
 * implement it. `watch()` re-fetches the public `/odds.json` document, at or above
 * the documented floor of one fetch per 10 seconds, which is the transport the
 * keyless endpoint is offered under.
 *
 * The watch is bounded here so the example terminates. In a service you would
 * leave it running under an AbortSignal.
 */

import { FanLineWire, FanLineWireError, americanToImpliedProbability, formatAmerican } from '../src/index.js';

const wanted = Number(process.argv[2] ?? 3);
const intervalMs = Number(process.argv[3] ?? 10_000);

const client = new FanLineWire();

const pad = (value, width) => String(value ?? '').padEnd(width).slice(0, width);

function mainline(snapshot) {
  // The first OPEN, fully-priced row of the tape — a stable thing to watch.
  const row = (snapshot.fixtures ?? []).find(
    (r) => r.status === 'OPEN' && (r.prices ?? []).every((p) => p.american !== null),
  );
  if (!row) return 'no fully-priced OPEN row in this snapshot';
  const prices = row.prices
    .map((p) => `${formatAmerican(p.american)} (${americanToImpliedProbability(p.american)})`)
    .join(' / ');
  return `${row.fixture} — ${row.market} ${prices}`;
}

async function run() {
  console.log(`FanLine Wire polite polling — ${wanted} snapshots, ${intervalMs}ms apart\n`);

  let previousSequence = null;
  let seen = 0;

  const watcher = client.watch({
    intervalMs,
    // Bounded only so this example exits. A watcher left running is stopped with
    // close() or an AbortSignal.
    signal: AbortSignal.timeout(Math.max(30_000, wanted * (intervalMs + 5_000))),
    onError: (err) => {
      console.error(`  poll error: ${err && err.code ? err.code : err}`);
    },
  });

  for await (const snapshot of watcher) {
    seen += 1;
    const moved = previousSequence !== null && snapshot.sequence !== previousSequence;
    console.log(
      `#${seen}  generated_at ${snapshot.generated_at}  sequence ${snapshot.sequence}` +
        (previousSequence === null ? '' : moved ? '  (moved)' : '  (unchanged)'),
    );
    console.log(`    live ${snapshot.live.total} / prematch ${snapshot.prematch.total} markets`);
    console.log(`    ${mainline(snapshot)}`);
    console.log(`    server spent ${client.lastFetch?.serverMs ?? '?'}ms building the document`);
    previousSequence = snapshot.sequence;

    if (seen >= wanted) break;
  }

  watcher.close();
  await watcher.done;

  console.log(
    `\nDone. ${watcher.snapshots} snapshots, ${watcher.errors} errors, ` +
      `${FanLineWire.POLITENESS_FLOOR_MS / 1000}s floor respected.`,
  );

  // What the floor looks like when you ignore it: a typed, non-HTTP error that
  // tells you exactly how long to wait.
  try {
    await client.snapshot();
    console.log('(the floor had already elapsed — nothing to report)');
  } catch (err) {
    if (err instanceof FanLineWireError && err.isPolitenessError) {
      console.log(
        `And a second fetch right away is refused locally: code '${err.code}', ` +
          `wait ${err.retryAfterMs}ms. No request was sent.`,
      );
    } else {
      throw err;
    }
  }
}

run().catch((err) => {
  if (err instanceof FanLineWireError) {
    console.error(`\nWatch failed: ${err.status} ${err.code} — ${err.message}`);
    process.exitCode = 1;
    return;
  }
  throw err;
});
