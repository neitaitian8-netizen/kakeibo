import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  availableOn, dayBalance, remainingCash, remainingDays, perDay,
  categoryTotals, dayIndex, daysInMonth,
} from '../calc.js';

const e = (day, amount, category = '食費') =>
  ({ id: String(Math.random()), date: `2026-12-${String(day).padStart(2, '0')}`, amount, category, memo: '' });

test('ユーザーの例: 1日1000円, 2日2000円', () => {
  const entries = [e(1, 1000), e(2, 2000)];
  assert.equal(dayBalance(entries, 1), 1500);
  assert.equal(availableOn(entries.filter(x => x.date === '2026-12-01'), 2), 4000); // 2日の朝
  assert.equal(dayBalance(entries, 2), 2000);
  assert.equal(availableOn(entries, 3), 4500);
});

test('その日に使うと今日使える額が減る', () => {
  assert.equal(availableOn([e(1, 600)], 1), 1900);
});

test('使いすぎはマイナスになる', () => {
  assert.equal(dayBalance([e(1, 4000)], 1), -1500);
  assert.equal(availableOn([e(1, 4000)], 2), 1000);
});

test('31日は残金が上限', () => {
  assert.equal(daysInMonth(), 31);
  assert.equal(availableOn([], 31), 75000); // 計算値77,500 → 残金75,000
});

test('残金・残り日数・1日あたり', () => {
  const entries = [e(1, 1000), e(2, 2000)];
  assert.equal(remainingCash(entries), 72000);
  assert.equal(remainingDays(3), 29);
  assert.equal(perDay(entries, 3), Math.floor(72000 / 29));
  assert.equal(remainingDays(1), 31);
});

test('12月以外の日付は計算に入れない', () => {
  assert.equal(dayIndex('2026-11-30'), 0);
  assert.equal(dayIndex('2027-01-01'), 32);
  const entries = [{ ...e(1, 500), date: '2026-11-30' }];
  assert.equal(remainingCash(entries), 75000);
});

test('項目別集計は多い順・0円は除く', () => {
  const t = categoryTotals([e(1, 500, '食費'), e(2, 1200, '交際費'), e(3, 300, '食費')]);
  assert.deepEqual(t.map(x => [x.name, x.amount]), [['交際費', 1200], ['食費', 800]]);
});
