import {
  SETTINGS, CATEGORIES, daysInMonth, dateStr, dayIndex, pad,
  spentOn, dayBalance, availableOn, remainingCash, remainingDays, perDay,
  totalSpent, categoryTotals,
} from './calc.js';

const STORAGE_KEY = `kakeibo-${SETTINGS.year}-${pad(SETTINGS.month)}`;
const DAYS = daysInMonth();
const WEEK = ['日', '月', '火', '水', '木', '金', '土'];
const $ = id => document.getElementById(id);
const yen = n => (n < 0 ? '−¥' : '¥') + Math.abs(n).toLocaleString('ja-JP');
const signed = n => (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n).toLocaleString('ja-JP');

// ---------- データ ----------
let entries = load();

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const data = JSON.parse(raw);
    return Array.isArray(data.entries) ? data.entries : [];
  } catch {
    return [];
  }
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, settings: SETTINGS, entries }));
  } catch {
    toast('保存できませんでした');
  }
}

function newId() {
  return (crypto.randomUUID && crypto.randomUUID()) || String(Date.now()) + Math.random().toString(16).slice(2);
}

// ---------- 今日 ----------
// 動作確認用に ?date=2026-12-05 で日付を上書きできる
function todayIso() {
  const q = new URLSearchParams(location.search).get('date');
  if (q && /^\d{4}-\d{2}-\d{2}$/.test(q)) return q;
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function weekdayOf(day) {
  return WEEK[new Date(SETTINGS.year, SETTINGS.month - 1, day).getDay()];
}

// ---------- 描画 ----------
function render() {
  const idx = dayIndex(todayIso()); // 0=12月前, 1..31, 32=12月後
  const before = idx === 0;
  const after = idx > DAYS;
  const day = before ? 1 : after ? DAYS : idx;

  // 上部
  const label = $('today-label');
  const avail = $('available');
  if (before) {
    label.textContent = '12月1日からスタート';
    $('available-caption').textContent = '12月1日に使える額';
  } else if (after) {
    label.textContent = '12月は終了しました';
    $('available-caption').textContent = '最終的に残ったお金';
  } else {
    label.textContent = `${SETTINGS.month}月${day}日（${weekdayOf(day)}）`;
    $('available-caption').textContent = '今日使える額';
  }
  const value = after ? remainingCash(entries) : availableOn(entries, day);
  avail.textContent = yen(value);
  avail.classList.toggle('minus', value < 0);

  renderCalendar(before ? 0 : after ? DAYS + 1 : day);
  renderSummary(day, before, after);
}

function renderCalendar(today) {
  const cal = $('calendar');
  cal.innerHTML = '';
  const offset = new Date(SETTINGS.year, SETTINGS.month - 1, 1).getDay();
  for (let i = 0; i < offset; i++) {
    const blank = document.createElement('div');
    blank.className = 'day empty';
    cal.appendChild(blank);
  }
  for (let d = 1; d <= DAYS; d++) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'day';
    const spent = spentOn(entries, d);
    const past = d <= today;
    if (d === today) btn.classList.add('today');
    if (d > today) btn.classList.add('future');

    let html = `<span class="num">${d}</span>`;
    if (past || spent > 0) html += `<span class="spent">${spent > 0 ? spent.toLocaleString('ja-JP') : '0'}</span>`;
    if (past) {
      const bal = dayBalance(entries, d);
      html += `<span class="bal ${bal >= 0 ? 'plus' : 'minus'}">${signed(bal)}</span>`;
    }
    btn.innerHTML = html;
    btn.setAttribute('aria-label', `${d}日 支出${spent}円`);
    btn.addEventListener('click', () => openDay(d));
    cal.appendChild(btn);
  }
}

function renderSummary(day, before, after) {
  const cash = remainingCash(entries);
  const cashEl = $('stat-cash');
  cashEl.textContent = yen(cash);
  cashEl.classList.toggle('minus', cash < 0);
  $('stat-days').textContent = after ? '0日' : `${remainingDays(day)}日`;
  const pd = after ? 0 : perDay(entries, day);
  const pdEl = $('stat-perday');
  pdEl.textContent = after ? '—' : yen(pd);
  pdEl.classList.toggle('minus', pd < 0);
  const total = totalSpent(entries);
  $('stat-total').textContent = yen(total);

  const totals = categoryTotals(entries);
  const donut = $('donut');
  if (total === 0) {
    donut.style.background = 'var(--line)';
    $('donut-center').textContent = 'まだ支出なし';
  } else {
    let acc = 0;
    const stops = totals.map(t => {
      const from = (acc / total) * 360;
      acc += t.amount;
      const to = (acc / total) * 360;
      return `${t.color} ${from}deg ${to}deg`;
    });
    donut.style.background = `conic-gradient(${stops.join(',')})`;
    $('donut-center').innerHTML = `支出合計<br><b style="color:var(--text);font-size:17px">${yen(total)}</b>`;
  }

  const list = $('breakdown');
  list.innerHTML = '';
  if (totals.length === 0) {
    list.innerHTML = '<li class="none">＋ボタンから支出を登録しましょう</li>';
    return;
  }
  for (const t of totals) {
    const li = document.createElement('li');
    const pct = Math.round((t.amount / total) * 100);
    li.innerHTML = `<span class="dot" style="background:${t.color}"></span><span></span><span class="amt">${yen(t.amount)}</span><span class="pct">${pct}%</span>`;
    li.children[1].textContent = t.name;
    list.appendChild(li);
  }
}

// ---------- パネル ----------
let openSheet = null;

function showSheet(id) {
  if (openSheet) $(openSheet).hidden = true;
  openSheet = id;
  $(id).hidden = false;
  $('backdrop').hidden = false;
}

function closeSheet() {
  if (openSheet) $(openSheet).hidden = true;
  openSheet = null;
  $('backdrop').hidden = true;
}

$('backdrop').addEventListener('click', closeSheet);
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });

// 登録・編集
let editingId = null;
let selectedCategory = CATEGORIES[0].name;

function renderChips() {
  const box = $('f-categories');
  box.innerHTML = '';
  for (const c of CATEGORIES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.setAttribute('aria-pressed', String(c.name === selectedCategory));
    b.innerHTML = `<i style="background:${c.color}"></i>`;
    b.append(c.name);
    b.addEventListener('click', () => { selectedCategory = c.name; renderChips(); });
    box.appendChild(b);
  }
}

function defaultDay() {
  const idx = dayIndex(todayIso());
  return idx < 1 ? 1 : idx > DAYS ? DAYS : idx;
}

function openEntry(entry = null, day = null) {
  editingId = entry ? entry.id : null;
  $('entry-title').textContent = entry ? '支出を編集' : '支出を登録';
  $('f-submit').textContent = entry ? '保存' : '登録';
  $('f-delete').hidden = !entry;
  $('f-error').hidden = true;
  const dateInput = $('f-date');
  dateInput.min = dateStr(1);
  dateInput.max = dateStr(DAYS);
  dateInput.value = entry ? entry.date : dateStr(day || defaultDay());
  $('f-amount').value = entry ? entry.amount.toLocaleString('ja-JP') : '';
  $('f-memo').value = entry ? entry.memo || '' : '';
  selectedCategory = entry ? entry.category : CATEGORIES[0].name;
  renderChips();
  showSheet('sheet-entry');
  if (!entry) setTimeout(() => $('f-amount').focus(), 50);
}

$('f-amount').addEventListener('input', e => {
  const digits = e.target.value.replace(/[^\d]/g, '').replace(/^0+/, '').slice(0, 7);
  e.target.value = digits ? Number(digits).toLocaleString('ja-JP') : '';
});

$('entry-form').addEventListener('submit', e => {
  e.preventDefault();
  const amount = Number($('f-amount').value.replace(/[^\d]/g, ''));
  const date = $('f-date').value;
  const err = $('f-error');
  if (!amount || amount <= 0) {
    err.textContent = '金額を入力してください';
    err.hidden = false;
    return;
  }
  const i = dayIndex(date || '');
  if (!date || i < 1 || i > DAYS) {
    err.textContent = `日付は${SETTINGS.month}月1日〜${DAYS}日で選んでください`;
    err.hidden = false;
    return;
  }
  const memo = $('f-memo').value.trim();
  if (editingId) {
    const target = entries.find(x => x.id === editingId);
    if (target) Object.assign(target, { date, amount, category: selectedCategory, memo });
    toast('保存しました');
  } else {
    entries.push({ id: newId(), date, amount, category: selectedCategory, memo, createdAt: new Date().toISOString() });
    toast(`${yen(amount)} を登録しました`);
  }
  save();
  closeSheet();
  render();
});

$('f-delete').addEventListener('click', () => {
  if (!editingId) return;
  if (!confirm('この支出を削除しますか？')) return;
  entries = entries.filter(x => x.id !== editingId);
  save();
  closeSheet();
  render();
  toast('削除しました');
});

$('fab').addEventListener('click', () => openEntry());

// 日の明細
let currentDay = null;

function openDay(d) {
  currentDay = d;
  $('day-title').textContent = `${SETTINGS.month}月${d}日（${weekdayOf(d)}）`;
  const spent = spentOn(entries, d);
  const today = dayIndex(todayIso());
  const summary = d <= today
    ? `支出 ${yen(spent)}　収支 ${signed(dayBalance(entries, d))}`
    : `支出 ${yen(spent)}`;
  $('day-summary').textContent = summary;
  const list = $('day-list');
  list.innerHTML = '';
  const items = entries.filter(x => x.date === dateStr(d)).sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
  if (items.length === 0) {
    list.innerHTML = '<li class="none">この日の支出はまだありません</li>';
  }
  for (const it of items) {
    const color = (CATEGORIES.find(c => c.name === it.category) || {}).color || '#9A9A9A';
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = `<span class="dot" style="background:${color}"></span><span class="cat"></span><span class="memo"></span><span class="amt">${yen(it.amount)}</span>`;
    b.querySelector('.cat').textContent = it.category;
    b.querySelector('.memo').textContent = it.memo || '';
    b.addEventListener('click', () => openEntry(it));
    li.appendChild(b);
    list.appendChild(li);
  }
  showSheet('sheet-day');
}

$('day-add').addEventListener('click', () => openEntry(null, currentDay));

// 設定
$('open-settings').addEventListener('click', () => showSheet('sheet-settings'));

$('s-export').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify({ version: 1, settings: SETTINGS, entries }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  const d = new Date();
  a.download = `kakeibo-backup-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

$('s-import').addEventListener('change', async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    const list = Array.isArray(data) ? data : data.entries;
    if (!Array.isArray(list)) throw new Error();
    const valid = list.filter(x => x && typeof x.date === 'string' && Number.isFinite(x.amount) && x.amount > 0 && typeof x.category === 'string')
      .map(x => ({ id: x.id || newId(), date: x.date, amount: Math.round(x.amount), category: x.category, memo: String(x.memo || ''), createdAt: x.createdAt || '' }));
    if (!confirm(`${valid.length}件のデータを読み込みます。今のデータは置き換わります。よろしいですか？`)) return;
    entries = valid;
    save();
    closeSheet();
    render();
    toast('読み込みました');
  } catch {
    toast('バックアップファイルを読み込めませんでした');
  }
});

$('s-reset').addEventListener('click', () => {
  if (!confirm('全データを削除します。元に戻せません。よろしいですか？')) return;
  entries = [];
  save();
  closeSheet();
  render();
  toast('全データを削除しました');
});

// ---------- その他 ----------
let toastTimer;
function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2000);
}

// 日付が変わったら描き直す（開きっぱなし対策）
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

render();
