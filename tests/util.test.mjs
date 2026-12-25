import test from 'node:test';
import assert from 'node:assert/strict';
import {
  p2, dayId, weekStartId, dayLabel, dayShort, money, cairoToMs, isSameDay
} from '../util.js';

test('p2 pads single digits', () => {
  assert.equal(p2(0), '00');
  assert.equal(p2(7), '07');
  assert.equal(p2(12), '12');
});

test('money formats EGP amounts', () => {
  assert.equal(money(0), '0 ج.م');
  assert.equal(money(1500), '1,500 ج.م');
});

test('dayLabel and dayShort format Arabic dates', () => {
  assert.equal(dayShort('2026-12-24'), '24 ديسمبر');
  assert.equal(dayLabel('2026-12-24'), 'الخميس 24 ديسمبر');
});

test('weekStartId returns Thursday of the current pay week', () => {
  // 2026-12-24 is Thursday in Cairo
  const thuMs = cairoToMs('2026-12-24', '14:00');
  assert.equal(weekStartId(new Date(thuMs)), '2026-12-24');

  // 2026-12-25 is Friday -> week started 2026-12-24
  const friMs = cairoToMs('2026-12-25', '10:00');
  assert.equal(weekStartId(new Date(friMs)), '2026-12-24');
});

test('isSameDay and dayId match Cairo date', () => {
  const ms = cairoToMs('2026-12-24', '23:30');
  assert.equal(dayId(new Date(ms)), '2026-12-24');
  assert.equal(isSameDay(ms, '2026-12-24'), true);
  assert.equal(isSameDay(ms, '2026-12-25'), false);
});
