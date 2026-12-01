// Guards a 2026-12-01 slip: the draft landed in the New date editor (a ReferenceError there).
import { test, eq, ok } from './harness.mjs';
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../js/screens/dates.js', import.meta.url), 'utf8');
const at = src.indexOf('export function openPastEditor');
test('dates: only the past editor takes a draft, and it fills the form', () => {
  ok(!/\bdraft\b/.test(src.slice(0, at).split('// draft =')[0]), 'the New date editor must not mention draft');
  eq(src.slice(at).includes('existing || (draft && { id: newId, ...draft }) ||'), true, 'past editor uses it');
});
