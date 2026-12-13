// 保存データの読み込み・引き継ぎ・バックアップ（画面に依存しない）
import { FIRST_MONTH } from './calc.js?v=2';

export const STORAGE_KEY = 'kakeibo';
export const LEGACY_KEY = 'kakeibo-2026-12'; // 12月版の保存先。残しておき、書き換えない

export function emptyState() {
  return { version: 2, entries: [], savings: {}, initialAsset: null };
}

const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);

function parseStored(raw) {
  const data = JSON.parse(raw);
  if (!isObject(data) || !Array.isArray(data.entries)) throw new Error('保存データの形が違います');
  return data;
}

export function saveState(storage, state) {
  storage.setItem(STORAGE_KEY, JSON.stringify(state));
}

/**
 * 保存データを読む。新しい保存先がなければ12月版からコピーする。
 * 読めないデータがあるときは例外にして、何も書き込まない。
 */
export function loadState(storage) {
  const raw = storage.getItem(STORAGE_KEY);
  if (raw !== null) {
    const data = parseStored(raw);
    return {
      migrated: 0,
      state: {
        version: 2,
        entries: data.entries,
        savings: isObject(data.savings) ? data.savings : {},
        initialAsset: Number.isFinite(data.initialAsset) ? data.initialAsset : null,
      },
    };
  }
  const old = storage.getItem(LEGACY_KEY);
  if (old === null) return { migrated: 0, state: emptyState() };
  const state = { ...emptyState(), entries: parseStored(old).entries };
  try {
    saveState(storage, state);
  } catch {
    // 書けなくても元のデータは残っているので、次の起動でやり直せる
  }
  return { migrated: state.entries.length, state };
}

/** 貯金の累計を足した資産合計。最初の資産額が未入力なら null */
export function totalAssets(state) {
  if (state.initialAsset === null) return null;
  return Object.values(state.savings).reduce((a, v) => a + v, state.initialAsset);
}

export function allSpent(entries) {
  return entries.filter(e => e.date.slice(0, 7) >= FIRST_MONTH).reduce((a, e) => a + e.amount, 0);
}

/** バックアップの中身から次の状態を作る。古い形式は支出だけを置き換える */
export function parseBackup(data, current, newId = () => String(Math.random()).slice(2)) {
  const list = Array.isArray(data) ? data : data?.entries;
  if (!Array.isArray(list)) throw new Error('バックアップではありません');
  const entries = list
    .filter(x => x && /^\d{4}-\d{2}-\d{2}$/.test(x.date) && Number.isFinite(x.amount) && x.amount > 0 && typeof x.category === 'string')
    .map(x => ({ id: x.id || newId(), date: x.date, amount: Math.round(x.amount), category: x.category, memo: String(x.memo || ''), createdAt: x.createdAt || '' }));
  const next = { ...current, entries };
  if (isObject(data) && isObject(data.savings)) {
    next.savings = Object.fromEntries(
      Object.entries(data.savings)
        .filter(([k, v]) => /^\d{4}-\d{2}$/.test(k) && Number.isFinite(v))
        .map(([k, v]) => [k, Math.round(v)]),
    );
    next.initialAsset = Number.isFinite(data.initialAsset) ? Math.round(data.initialAsset) : null;
  }
  return next;
}
