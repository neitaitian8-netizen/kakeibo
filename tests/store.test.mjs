import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  STORAGE_KEY, LEGACY_KEY, loadState, parseBackup, totalAssets, allSpent,
} from '../store.js';

const memory = (init = {}) => {
  const data = { ...init };
  return {
    data,
    getItem: k => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
  };
};
const entry = { id: 'a', date: '2026-12-03', amount: 800, category: '食費', memo: 'ランチ', createdAt: '2026-12-03T03:00:00Z' };
const legacy = JSON.stringify({ version: 1, settings: {}, entries: [entry] });

test('12月のデータを引き継ぎ、元のデータは書き換えない', () => {
  const s = memory({ [LEGACY_KEY]: legacy });
  const r = loadState(s);
  assert.equal(r.migrated, 1);
  assert.deepEqual(r.state.entries, [entry]);
  assert.deepEqual(JSON.parse(s.data[STORAGE_KEY]).entries, [entry]);
  assert.equal(s.data[LEGACY_KEY], legacy);
});

test('引き継ぎは一度だけ（新しい保存先を優先する）', () => {
  const s = memory({ [LEGACY_KEY]: legacy, [STORAGE_KEY]: JSON.stringify({ version: 2, entries: [], savings: {}, initialAsset: null }) });
  const r = loadState(s);
  assert.equal(r.migrated, 0);
  assert.deepEqual(r.state.entries, []);
});

test('初めて使うときは空', () => {
  assert.deepEqual(loadState(memory()).state, { version: 2, entries: [], savings: {}, initialAsset: null });
});

test('読めないデータは上書きせずエラーにする', () => {
  for (const init of [{ [LEGACY_KEY]: '{壊れた' }, { [STORAGE_KEY]: '{壊れた' }, { [STORAGE_KEY]: '{"version":2}', [LEGACY_KEY]: legacy }]) {
    const s = memory(init);
    assert.throws(() => loadState(s));
    assert.deepEqual(s.data, init);
  }
});

test('資産 = 最初の資産額 + 貯金の累計（取り崩しは引く）', () => {
  const state = { entries: [], savings: { '2026-12': 20000, '2027-01': -5000 }, initialAsset: 100000 };
  assert.equal(totalAssets(state), 115000);
  assert.equal(totalAssets({ ...state, initialAsset: null }), null);
});

test('支出の累計は全部の月を足す', () => {
  assert.equal(allSpent([entry, { ...entry, date: '2027-01-02', amount: 1200 }]), 2000);
});

test('今までのバックアップは支出だけを置き換える', () => {
  const current = { version: 2, entries: [], savings: { '2026-12': 1 }, initialAsset: 5 };
  const next = parseBackup({ version: 1, entries: [entry] }, current);
  assert.deepEqual(next, { ...current, entries: [entry] });
});

test('新しいバックアップは貯金と資産も戻し、おかしな値は捨てる', () => {
  const current = { version: 2, entries: [entry], savings: {}, initialAsset: null };
  const next = parseBackup({
    version: 2, initialAsset: 3000,
    entries: [entry, { date: 'x', amount: 1, category: '食費' }, { ...entry, amount: -1 }],
    savings: { '2027-01': 500, 'bad': 1, '2027-02': 'x' },
  }, current);
  assert.deepEqual(next, { version: 2, entries: [entry], savings: { '2027-01': 500 }, initialAsset: 3000 });
});

test('バックアップでないファイルはエラー', () => {
  assert.throws(() => parseBackup({ foo: 1 }, {}));
  assert.throws(() => parseBackup(null, {}));
});
