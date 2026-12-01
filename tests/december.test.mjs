// Season windows, closed days, holidays, and the data-safety rules from the 2026-12-01 audit.
import { test, eq, ok } from './harness.mjs';
import { readFileSync } from 'node:fs';
import * as plan from '../js/logic/plan.js';
import * as share from '../js/logic/share.js';
import { suggest } from '../js/logic/suggest.js';
import { listsLoaded } from '../js/backend.js';
import settings from '../js/screens/settings.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const { stops } = JSON.parse(read('data/plan-stops.json'));
const stop = (id) => stops.find((s) => s.id === id);
const open = (id, ymd) => {
  const d = new Date(ymd + 'T12:00:00Z');
  return plan.stopOpen(stop(id), d.getUTCDay(), d.getUTCMonth() + 1, ymd);
};

test('december: Luminaria runs Nov 12-Jan 9, not Christmas Eve or Day, across the new year', () => {
  eq(['2026-11-11', '2026-11-12', '2026-12-23', '2026-12-24', '2026-12-25', '2027-01-09', '2027-01-11'].map((d) => open('luminaria-thanksgiving-point', d)),
    [false, true, true, false, false, true, false]);
});
test('december: Spanish Fork lights run Nov 26-Jan 1, Sundays too', () => {
  eq(['2026-11-25', '2026-11-26', '2026-12-06', '2027-01-01', '2027-01-02'].map((d) => open('spanish-fork-festival-of-lights', d)), [false, true, true, true, false]);
});
test('december: the Christmas cruise is off Dec 24, 25 and Dec 31', () => {
  eq(['2026-12-23', '2026-12-24', '2026-12-25', '2026-12-30', '2026-12-31'].map((d) => open('clas-christmas-cruise', d)), [true, false, false, true, false]);
});
test('december: every auto plan for Dec 24 and 25 skips stops closed that day', () => {
  const times = plan.driveTable(JSON.parse(read('data/drive-times.json')));
  for (const [ymd, day] of [['2026-12-24', 4], ['2026-12-25', 5]]) for (let seed = 1; seed <= 40; seed++) {
    const p = plan.makePlan(stops, { ymd, day, month: 12, start: '18:00', budget: null, vibe: 'any', origin: plan.OREM, seed, sscUses: [], times });
    for (const x of (p && p.items) || []) ok(!(x.stop.closedOn || []).includes(ymd.slice(5)), ymd + ' ' + x.stop.id);
  }
});
test('december: a Sunday opening time that is later than the weekday one is respected', () => {
  const s = stop('cinnabon-up');
  const at = (day, firstAt) => { const p = plan.planFromStops([s], { day, month: 12, firstAt, origin: plan.OREM, sscUses: [] }); return p && p.items[0].start; };
  const sun = at(0, '11:50');
  ok(sun === null || sun >= 720, 'Sunday start ' + sun);
});
test('december: holidays that need an hours check', () => {
  eq(['2026-11-26', '2026-11-19', '2026-12-24', '2026-12-25', '2026-12-31', '2027-01-01', '2026-12-26'].map(plan.isHoliday), [true, false, true, true, true, true, false]);
});
test('december: "We did this" on a later day is logged as today', () => {
  eq([plan.loggedDay('2026-12-04', '2026-12-01'), plan.loggedDay('2026-11-30', '2026-12-01')], ['2026-12-01', '2026-11-30']);
});

const saved = { id: 'p1', title: 'JCW\'s + The Rift', date: '2026-11-30', at: '18:00', total: 22, driveMins: 12,
  stops: [{ id: 'jcws-provo', name: 'JCW\'s', at: '18:00', deal: 'Free fries', dealId: 'free-012' }, { id: 'the-rift-provo', name: 'The Rift', at: '19:00' }] };
test('how was it: asks for 1-3 days after a saved plan, until a date is logged that day', () => {
  const ask = (y, m, d, log) => { const r = share.planToRate([saved], log, { y, m, d }); return r && r.id; };
  eq([ask(2026, 11, 30), ask(2026, 12, 1), ask(2026, 12, 3), ask(2026, 12, 4), ask(2026, 12, 1, [{ date: '2026-11-30' }])], [null, 'p1', 'p1', null, null]);
  eq(suggest({ today: { y: 2026, m: 12, d: 1 }, dates: [], savedPlans: [saved] }).rate, 'p1');
});
test('how was it: the draft keeps the stops and cost', () => {
  eq(share.loggedDraft(saved), { title: saved.title, date: '2026-11-30', cost: 22, stops: ['JCW\'s', 'The Rift'], stopIds: ['jcws-provo', 'the-rift-provo'] });
});
test('how was it: a saved plan remembers which card deal it uses', () => {
  const p = { ymd: '2026-12-01', total: 5, drive: 3, items: [{ stop: { id: 'a', name: 'A', city: 'Orem' }, start: 1080, end: 1100, deal: { id: 'free-001', text: 'Free!' } }] };
  eq(share.savedRow(p).stops[0].dealId, 'free-001');
});

test('backup: nothing counts as loaded before it arrives', () => eq(listsLoaded(), false));
test('backup: an unloaded list stops the download', () => {
  const src = settings.bind.toString();
  ok(src.includes('download'), 'bind has download');
  ok(/backend\.listsLoaded\(\)/.test(read('js/screens/settings.js')), 'download checks listsLoaded');
});
