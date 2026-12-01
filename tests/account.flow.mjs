// Guest "Sign in": with data, ask first (backup / continue / cancel); without data, straight through.
// Run by account.test.mjs in its own process: it swaps the global document, which other tests share.
import { test, eq, ok, results } from './harness.mjs';
import account from '../js/screens/account.js';
import * as backup from '../js/logic/backup.js';

const LISTS = ['gifts', 'dateLog', 'giftReminders', 'cycles', 'arguments', 'sscUses', 'followUps', 'savedPlans'];

// Just enough DOM: every selector gives one stable element per parent.
function el() {
  const kids = {};
  return {
    kids, dataset: {}, style: {}, value: '', textContent: '', classList: { add() {}, remove() {}, toggle() {} },
    querySelector(s) { return (kids[s] = kids[s] || el()); }, querySelectorAll: () => [], addEventListener() {}, appendChild() {}, remove() {}, click() {},
  };
}
function setup(over = {}, signInAs = 'in') {
  const S = { info: { uid: 'g', anonymous: true }, dates: [], profile: [], settings: {}, datesLoaded: true, profileLoaded: true,
    ...Object.fromEntries(LISTS.map((n) => [n, []])), ...over };
  const calls = [];
  const backend = { LISTS, listsLoaded: () => over.listsLoaded !== false, signIn: async (...a) => { calls.push(['in', ...a]); }, signUp: async () => { calls.push(['up']); }, friendlyError: String };
  let sheet = null, files = 0;
  const root = el(), form = root.querySelector('#acct-form');
  const buttons = [{ dataset: { mode: 'up' } }, { dataset: { mode: 'in' } }];
  root.querySelector = (s) => (s === '#acct-signout' ? null : s === '#acct-form' ? form : el());
  form.querySelectorAll = () => buttons;
  form.querySelector('#acct-email').value = ' a@example.com ';
  form.querySelector('#acct-pass').value = 'secret1';
  const submit = async () => {
    const was = [globalThis.document, globalThis.URL];
    globalThis.document = { getElementById: () => el(), body: { appendChild(x) { if (x.className === 'editor-backdrop') sheet = x; } },
      createElement: () => Object.assign(el(), { click() { files++; } }) };
    globalThis.URL = Object.assign(Object.create(was[1]), { createObjectURL: () => 'blob:x', revokeObjectURL() {} });
    try { return await (async () => {
      account.bind(root, { S, backend });
      buttons.find((b) => b.dataset.mode === signInAs).onclick();
      await form.onsubmit({ preventDefault() {} });
    })(); } finally { undo = () => { [globalThis.document, globalThis.URL] = was; }; }
  };
  let undo = () => {};
  return { calls, submit, sheet: () => sheet, files: () => files, undo: () => undo() };
}
// One test, steps in order: they share the global document.
test('account: a guest with data is asked before Sign in, others are not', async () => {
  const run = async (over, how) => { const c = setup(over, how); await c.submit(); return c; };
  const data = { gifts: [{ id: 'x', title: 'Scarf' }] };
  let c = await run({});
  eq([c.calls.length, !!c.sheet()], [1, false], 'guest, no data'); c.undo();
  c = await run(data, 'up');
  eq([c.calls, !!c.sheet()], [[['up']], false], 'sign up keeps data, no question'); c.undo();
  c = await run({ ...data, info: { uid: null, anonymous: false } });
  eq([c.calls.length, !!c.sheet()], [1, false], 'not connected'); c.undo();

  for (const over of [data, { dates: [{ id: 'd' }] }, { profile: [{ id: 'p' }] }, { savedPlans: [{ id: 's' }] }, { settings: { monthlyBudget: 50 } }]) {
    c = await run(over);
    eq([c.calls.length, !!c.sheet()], [0, true], JSON.stringify(over)); c.undo();
  }
  c = await run({ datesLoaded: false, listsLoaded: false });
  eq([c.calls.length, !!c.sheet()], [0, true], 'never loaded is not the same as empty'); c.undo();

  c = await run(data);
  c.sheet().querySelector('[data-ask-save]').onclick();
  eq(c.files(), 1, 'one file'); eq(c.sheet().querySelector('[data-ask-msg]').textContent, 'Saved 1 item.');
  eq(c.calls.length, 0, 'saving does not sign in');
  c.sheet().querySelector('[data-cancel]').onclick();
  eq(c.calls.length, 0, 'cancel stays a guest'); c.undo();
  c = await run(data);
  c.sheet().querySelector('[data-ask-go]').onclick();
  await Promise.resolve();
  eq(c.calls, [['in', 'a@example.com', 'secret1']], 'continue'); c.undo();
  ok(!backup.hasData({ settings: {} }, LISTS), 'empty');
});
await results.done();
for (const r of results.list) console.log(r.ok ? 'ok' : `FAIL ${r.error}`);
process.exit(results.list.every((r) => r.ok) ? 0 : 1);
