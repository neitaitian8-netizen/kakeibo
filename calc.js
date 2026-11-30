// 家計簿の計算ロジック（画面に依存しない純粋な関数だけ）

export const SETTINGS = {
  startCash: 75000,
  daily: 2500,
  year: 2026,
  month: 12, // 1始まり
};

export const CATEGORIES = [
  { name: '食費', color: '#E8833A' },
  { name: '交際費', color: '#D9577B' },
  { name: '生活費', color: '#3B8EA5' },
  { name: '交通費', color: '#6C7BD8' },
  { name: '趣味・娯楽', color: '#4CA86B' },
  { name: 'その他', color: '#9A9A9A' },
];

export function daysInMonth(s = SETTINGS) {
  return new Date(s.year, s.month, 0).getDate();
}

export function pad(n) {
  return String(n).padStart(2, '0');
}

export function dateStr(day, s = SETTINGS) {
  return `${s.year}-${pad(s.month)}-${pad(day)}`;
}

/** 'YYYY-MM-DD' → その月の何日目か。月より前なら0、月より後なら daysInMonth+1 */
export function dayIndex(iso, s = SETTINGS) {
  const [y, m, d] = iso.split('-').map(Number);
  const key = y * 100 + m;
  const target = s.year * 100 + s.month;
  if (key < target) return 0;
  if (key > target) return daysInMonth(s) + 1;
  return d;
}

/** その日の支出合計 */
export function spentOn(entries, day, s = SETTINGS) {
  const ds = dateStr(day, s);
  return entries.filter(e => e.date === ds).reduce((a, e) => a + e.amount, 0);
}

/** 1日〜day日の支出合計 */
export function spentUpTo(entries, day, s = SETTINGS) {
  return entries
    .filter(e => {
      const i = dayIndex(e.date, s);
      return i >= 1 && i <= day;
    })
    .reduce((a, e) => a + e.amount, 0);
}

export function totalSpent(entries, s = SETTINGS) {
  return spentUpTo(entries, daysInMonth(s), s);
}

/** day日の終わり時点の収支（+余り / −超過） */
export function dayBalance(entries, day, s = SETTINGS) {
  return s.daily * day - spentUpTo(entries, day, s);
}

export function remainingCash(entries, s = SETTINGS) {
  return s.startCash - totalSpent(entries, s);
}

/** 今日使える額 = min(2500×d − 1〜d日の支出, 残金) */
export function availableOn(entries, day, s = SETTINGS) {
  return Math.min(dayBalance(entries, day, s), remainingCash(entries, s));
}

/** 今日を含む残り日数 */
export function remainingDays(day, s = SETTINGS) {
  return Math.max(daysInMonth(s) - day + 1, 0);
}

/** 1日あたりの目安 = 残金 ÷ 残り日数（切り捨て） */
export function perDay(entries, day, s = SETTINGS) {
  const r = remainingDays(day, s);
  return r > 0 ? Math.floor(remainingCash(entries, s) / r) : 0;
}

/** 項目別合計（金額の多い順、0円の項目は除く） */
export function categoryTotals(entries, s = SETTINGS) {
  const map = new Map(CATEGORIES.map(c => [c.name, 0]));
  for (const e of entries) {
    const i = dayIndex(e.date, s);
    if (i < 1 || i > daysInMonth(s)) continue;
    map.set(e.category, (map.get(e.category) || 0) + e.amount);
  }
  return [...map.entries()]
    .filter(([, v]) => v > 0)
    .map(([name, amount]) => ({
      name,
      amount,
      color: (CATEGORIES.find(c => c.name === name) || { color: '#9A9A9A' }).color,
    }))
    .sort((a, b) => b.amount - a.amount);
}
