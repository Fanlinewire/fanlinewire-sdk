#!/usr/bin/env node
/**
 * Build src/index.cjs from src/index.js.
 *
 * The package ships one implementation and two module systems. Rather than
 * hand-maintaining a second 800-line copy that silently drifts, the CommonJS
 * entry is generated from the ESM source by a mechanical transform:
 *
 *   export const NAME = …   ->  const NAME = …
 *   export class NAME       ->  class NAME
 *   export function NAME()  ->  function NAME()
 *   export default X;       ->  (removed; re-added to module.exports as `default`)
 *
 * Anything the transform does not recognise is a hard error, so a new export
 * style cannot slip through unhandled — it fails the build instead.
 *
 *   node scripts/build-cjs.mjs
 */

import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const srcPath = join(here, '..', 'src', 'index.js');
const outPath = join(here, '..', 'src', 'index.cjs');

const EXPORT_RE = /^export\s+(const|function|class)\s+([A-Za-z_$][\w$]*)/;
const DEFAULT_RE = /^export\s+default\s+([A-Za-z_$][\w$]*)\s*;?\s*$/;

const source = await readFile(srcPath, 'utf8');
const lines = source.split('\n');

const named = [];
let defaultExport = null;
let remaining = 0;

const out = lines.map((line) => {
  const def = line.match(DEFAULT_RE);
  if (def) {
    defaultExport = def[1];
    return '';
  }

  const named_ = line.match(EXPORT_RE);
  if (named_) {
    const [, kind, name] = named_;
    named.push(name);
    return line.replace(/^export\s+/, '');
  }

  if (/^export\b/.test(line)) {
    remaining += 1;
    return line;
  }
  return line;
});

if (remaining > 0) {
  throw new Error(
    `build-cjs: ${remaining} \`export\` statement(s) in src/index.js were not recognised by the transform. ` +
      'Extend scripts/build-cjs.mjs rather than editing src/index.cjs by hand.',
  );
}
if (!defaultExport) throw new Error('build-cjs: src/index.js has no `export default`.');
if (named.length === 0) throw new Error('build-cjs: src/index.js has no named exports.');

const banner = `'use strict';

/*
 * GENERATED FILE — do not edit.
 *
 * CommonJS build of src/index.js, emitted by scripts/build-cjs.mjs.
 * Edit src/index.js and run \`npm run build:cjs\`.
 */
`;

const footer = `
/* ------------------------------------------------------------------ *
 * CommonJS surface
 *
 *   const { FanLineWire } = require('fanlinewire');
 *
 * Same implementation as src/index.js, emitted as CommonJS.
 * ------------------------------------------------------------------ */

module.exports = {
${named.map((name) => `  ${name},`).join('\n')}
};

// Interop: keeps a default import working for ESM consumers that resolve the
// "require" condition of the exports map.
module.exports.default = ${defaultExport};
`;

const body = out.join('\n').replace(/^\s*\n/, '');
await writeFile(outPath, `${banner}\n${body}\n${footer}`, 'utf8');

console.log(`build-cjs: wrote ${outPath}`);
console.log(`build-cjs: ${named.length} named exports + default ${defaultExport}`);
