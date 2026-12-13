import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  availableOn, dayBalance, remainingCash, remainingDays, perDay,
  categoryTotals, dayIndex, daysInMonth, settingsFor, addMonths,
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

const jan = settingsFor(2027, 1);
const j = (day, amount) => ({ ...e(day, amount), date: `2027-01-${String(day).padStart(2, '0')}` });

test('日額と予算: 12月は2500円・75000円、1月からは3000円×日数', () => {
  assert.deepEqual([settingsFor(2026, 12).daily, settingsFor(2026, 12).budget], [2500, 75000]);
  assert.deepEqual([jan.daily, jan.budget], [3000, 93000]);
  assert.equal(settingsFor(2027, 2).budget, 84000);
  assert.equal(settingsFor(2028, 2).budget, 87000);
});

test('1月は1月の支出だけで計算し、12月から繰り越さない', () => {
  const entries = [e(1, 70000), j(1, 1000)];
  assert.equal(availableOn(entries, 1, jan), 2000);
  assert.equal(remainingCash(entries, jan), 92000);
  assert.equal(availableOn(entries, 31, jan), 92000);
  assert.equal(remainingCash(entries), 5000);
});

test('先の日付の支出があっても残金を超えて使えるとは出さない', () => {
  assert.equal(availableOn([j(31, 92000)], 1, jan), 1000);
});

test('月の足し引きは年をまたぐ', () => {
  assert.equal(addMonths('2026-12', 1), '2027-01');
  assert.equal(addMonths('2027-01', -1), '2026-12');
  assert.equal(addMonths('2027-12', 1), '2028-01');
});
