import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

// Keep a single source of truth for pairing, publication checks and recovery.
// The shared AbortController already enforces the full origin deadline.
const source = new URL('../edgeone/edge-functions/[[path]].js', import.meta.url);
const core = readFileSync(source, 'utf8').replace(
  /,\s*\/\/[^\r\n]*\r?\n\s*\.\.\.\(old \? \{\} : \{eo: \{timeoutSetting: \{readTimeout: \d+\}\}\}\)/, '');
if (/\beo\s*:|\btimeoutSetting\b/.test(core)) throw Error('Unexpected EdgeOne fetch options');
mkdirSync(new URL('./dist/', import.meta.url), { recursive: true });
writeFileSync(new URL('./dist/live.js', import.meta.url), core);
