// Runs the real js/backend.js against a stand-in Firebase, to pin how it treats what an offline cache reports.
import { test, eq } from './harness.mjs';
import { readFileSync } from 'node:fs';

async function load() {
  const src = readFileSync(process.env.PB_BACKEND || new URL('../js/backend.js', import.meta.url), 'utf8')
    .replace(/import \{ FIREBASE_CONFIG \}.*/, 'const FIREBASE_CONFIG = {};')
    .replace(/import\(SDK \+ '([\w-]+)\.js'\)/g, "globalThis.__pbSdk('$1')") + `\n// ${Math.random()}`;
  const watches = {};
  let online = null, fail = false, anon = 0, auth;
  globalThis.window = { addEventListener: (t, f) => { if (t === 'online') online = f; } };
  globalThis.location = { hostname: 'x', search: '' };
  const fs = {
    initializeFirestore: () => ({}), persistentLocalCache: () => ({}), persistentMultipleTabManager: () => ({}),
    collection: (_, ...p) => p.join('/'), doc: (_, ...p) => p.join('/'),
    onSnapshot: (ref, a, b) => { watches[ref] = typeof a === 'function' ? a : b; return () => {}; },
  };
  globalThis.__pbSdk = async (n) => {
    if (fail) throw new Error('offline');
    if (n === 'firebase-app') return { getApps: () => [], initializeApp: () => ({}) };
    if (n === 'firebase-auth') return { getAuth: () => ({}), onAuthStateChanged: (_, f) => { auth = f; }, signInAnonymously: async () => { anon++; } };
    return fs;
  };
  const b = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
  return { b, watches, setFail: (v) => { fail = v; }, online: () => online && online(), signIn: () => auth({ uid: 'u', isAnonymous: true }), auth: () => auth, anon: () => anon };
}
const doc = (items, fromCache) => ({ exists: () => items != null, data: () => ({ items }), metadata: { fromCache } });
const col = (ids, fromCache) => ({ empty: !ids.length, docs: ids.map((id) => ({ id, data: () => ({}) })), docChanges: () => ids, metadata: { fromCache } });

// One test, one case after the other: they share fake globals.
test('backend: what an offline cache reports', async () => {
  const warn = console.warn;
  console.warn = () => {};
  try {
    const h = await load();
    await h.b.start();
    h.signIn();

    const got = [];
    h.b.watchProfile((x) => got.push(x.length));
    const snap = h.watches['users/u/profile/main'];
    snap(doc(null, true));
    eq(got, [], 'an unread profile is not an empty profile');
    snap(doc([{ id: 'a' }], false));
    snap(doc([{ id: 'a' }], false));
    eq(got, [1], 'server copy shown once');

    for (const n of h.b.LISTS) h.b.watchList(n, () => {});
    h.b.watchDates(() => {});
    for (const n of ['dates', ...h.b.LISTS]) h.watches['users/u/' + n](col([], n === 'gifts'));
    eq(h.b.listsLoaded(), false, 'gifts never arrived');
    h.watches['users/u/gifts'](col([], false));
    eq(h.b.listsLoaded(), true, 'all arrived');

    const o = await load();
    o.setFail(true);
    await o.b.start();
    eq(o.b.current().status, 'error');
    o.setFail(false);
    o.online();
    await new Promise((r) => setTimeout(r, 50));
    eq([o.b.current().status, typeof o.auth()], ['connecting', 'function'], 'retries when back online');
  } finally {
    console.warn = warn;
    delete globalThis.window; delete globalThis.location; delete globalThis.__pbSdk;
  }
});
