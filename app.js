import {
  CATEGORIES, FIRST_MONTH, settingsFor, monthKey, addMonths, daysInMonth, dateStr, dayIndex, pad,
  spentOn, dayBalance, availableOn, remainingCash, remainingDays, perDay,
  totalSpent, categoryTotals,
} from './calc.js?v=2';
import { emptyState, loadState, saveState, parseBackup, totalAssets, allSpent } from './store.js?v=2';

const WEEK = ['日', '月', '火', '水', '木', '金', '土'];
const $ = id => document.getElementById(id);
const yen = n => (n < 0 ? '−¥' : '¥') + Math.abs(n).toLocaleString('ja-JP');
const signed = n => (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n).toLocaleString('ja-JP');

// ---------- データ ----------
let state = emptyState();
let broken = false; // 保存データが読めないときは、上書きしないように書き込みを止める
let migrated = 0;

function load() {
  try {
    const r = loadState(localStorage);
    state = r.state;
    migrated = r.migrated;
    broken = false;
  } catch {
    state = emptyState();
    broken = true;
  }
}

function save() {
  try {
    saveState(localStorage, state);
    return true;
  } catch {
    toast('保存できませんでした');
    return false;
  }
}

function blocked() {
  if (broken) toast('保存データを読めないため、変更できません');
  return broken;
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

function settingsOf(key) {
  const [y, m] = key.split('-').map(Number);
  return settingsFor(y, m);
}

// 今月（12月より前に開いたときは12月）
function currentMonth() {
  const key = todayIso().slice(0, 7);
  return key < FIRST_MONTH ? FIRST_MONTH : key;
}

// 進める一番先の月: 翌月。それより先の支出があればその月
function lastMonth() {
  return state.entries.reduce((max, e) => (e.date.slice(0, 7) > max ? e.date.slice(0, 7) : max), addMonths(currentMonth(), 1));
}

let pickedMonth = null; // null = 今月を表示
const viewMonth = () => pickedMonth || currentMonth();

function weekdayOf(day, s) {
  return WEEK[new Date(s.year, s.month - 1, day).getDay()];
}

// ---------- 描画 ----------
function render() {
  renderHero();
  const s = settingsOf(viewMonth());
  const cur = currentMonth();
  const days = daysInMonth(s);
  const todayDay = dayIndex(todayIso(), s); // 0=表示中の月より前, days+1=後
  renderMonthNav(s);
  renderCalendar(s, todayDay);
  renderSummary(s, todayDay, viewMonth() === cur ? Math.min(Math.max(todayDay, 1), days) : null);
  renderAssets();
}

// 一番上は、どの月を見ていても「今日」
function renderHero() {
  const s = settingsOf(currentMonth());
  const idx = dayIndex(todayIso(), s);
  const day = Math.max(idx, 1);
  if (idx === 0) {
    $('today-label').textContent = '12月1日からスタート';
    $('available-caption').textContent = '12月1日に使える額';
  } else {
    $('today-label').textContent = `${s.month}月${day}日（${weekdayOf(day, s)}）`;
    $('available-caption').textContent = '今日使える額';
  }
  const value = availableOn(state.entries, day, s);
  $('available').textContent = broken ? '—' : yen(value);
  $('available').classList.toggle('minus', !broken && value < 0);
  const assets = totalAssets(state);
  $('hero-assets').textContent = assets === null ? '未入力' : yen(assets);
  $('broken-note').hidden = !broken;
}

function renderMonthNav(s) {
  $('month-title').textContent = `${s.year}年${s.month}月`;
  $('month-prev').disabled = viewMonth() <= FIRST_MONTH;
  $('month-next').disabled = viewMonth() >= lastMonth();
  $('month-back').hidden = viewMonth() === currentMonth();
}

function renderCalendar(s, today) {
  const cal = $('calendar');
  cal.innerHTML = '';
  const offset = new Date(s.year, s.month - 1, 1).getDay();
  for (let i = 0; i < offset; i++) {
    const blank = document.createElement('div');
    blank.className = 'day empty';
    cal.appendChild(blank);
  }
  for (let d = 1; d <= daysInMonth(s); d++) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'day';
    const spent = spentOn(state.entries, d, s);
    const past = d <= today;
    if (d === today) btn.classList.add('today');
    if (d > today) btn.classList.add('future');

    let html = `<span class="num">${d}</span>`;
    if (past || spent > 0) html += `<span class="spent">${spent > 0 ? spent.toLocaleString('ja-JP') : '0'}</span>`;
    if (past) {
      const bal = dayBalance(state.entries, d, s);
      html += `<span class="bal ${bal >= 0 ? 'plus' : 'minus'}">${signed(bal)}</span>`;
    }
    btn.innerHTML = html;
    btn.setAttribute('aria-label', `${d}日 支出${spent}円`);
    btn.addEventListener('click', () => openDay(d));
    cal.appendChild(btn);
  }
}

// day: 今月を見ているときは今日の日、それ以外の月は null
function renderSummary(s, todayDay, day) {
  const past = todayDay > daysInMonth(s);
  $('summary-title').textContent = `${s.month}月の集計`;
  const cash = remainingCash(state.entries, s);
  const cashEl = $('stat-cash');
  cashEl.textContent = yen(cash);
  cashEl.classList.toggle('minus', cash < 0);
  const from = day ?? 1;
  $('stat-days').textContent = past ? '0日' : `${remainingDays(from, s)}日`;
  const pd = past ? 0 : perDay(state.entries, from, s);
  const pdEl = $('stat-perday');
  pdEl.textContent = past ? '—' : yen(pd);
  pdEl.classList.toggle('minus', pd < 0);
  const total = totalSpent(state.entries, s);
  $('stat-total').textContent = yen(total);

  const totals = categoryTotals(state.entries, s);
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

function renderAssets() {
  const assets = totalAssets(state);
  $('asset-total').textContent = assets === null ? '—' : yen(assets);
  $('asset-total').classList.toggle('minus', assets < 0);
  $('asset-initial').textContent = state.initialAsset === null ? '未入力' : yen(state.initialAsset);
  $('asset-initial-edit').textContent = state.initialAsset === null ? '入力する' : '変更';
  $('asset-spent').textContent = yen(allSpent(state.entries));

  const last = [currentMonth(), ...Object.keys(state.savings)].sort().at(-1);
  const list = $('asset-months');
  list.innerHTML = '';
  for (let key = last; key >= FIRST_MONTH; key = addMonths(key, -1)) {
    const s = settingsOf(key);
    const saved = state.savings[key];
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = `<span class="month">${s.year}年${s.month}月</span><span class="spent">支出 ${yen(totalSpent(state.entries, s))}</span><span class="saved${saved === undefined ? ' unset' : ''}">${saved === undefined ? '貯金を入力' : `貯金 ${yen(saved)}`}</span>`;
    b.addEventListener('click', () => openAmount(key));
    li.appendChild(b);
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

function firstDate() {
  return `${FIRST_MONTH}-01`;
}

function lastDate() {
  const s = settingsOf(lastMonth());
  return dateStr(daysInMonth(s), s);
}

// ＋ボタンの初期値はいつも今日（過去の月を見ていても）
function defaultDate() {
  const iso = todayIso();
  return iso < firstDate() ? firstDate() : iso;
}

function openEntry(entry = null, date = null) {
  if (blocked()) return;
  editingId = entry ? entry.id : null;
  $('entry-title').textContent = entry ? '支出を編集' : '支出を登録';
  $('f-submit').textContent = entry ? '保存' : '登録';
  $('f-delete').hidden = !entry;
  $('f-error').hidden = true;
  const dateInput = $('f-date');
  dateInput.min = firstDate();
  dateInput.max = lastDate();
  dateInput.value = entry ? entry.date : date || defaultDate();
  $('f-amount').value = entry ? entry.amount.toLocaleString('ja-JP') : '';
  $('f-memo').value = entry ? entry.memo || '' : '';
  selectedCategory = entry ? entry.category : CATEGORIES[0].name;
  renderChips();
  showSheet('sheet-entry');
  if (!entry) setTimeout(() => $('f-amount').focus(), 50);
}

function formatAmount(input, maxDigits) {
  const digits = input.value.replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '').slice(0, maxDigits);
  input.value = digits ? Number(digits).toLocaleString('ja-JP') : '';
}

$('f-amount').addEventListener('input', e => formatAmount(e.target, 7));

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
  if (!date || date < firstDate() || date > lastDate()) {
    const s = settingsOf(lastMonth());
    err.textContent = `日付は2026年12月1日〜${s.year}年${s.month}月${daysInMonth(s)}日で選んでください`;
    err.hidden = false;
    return;
  }
  const memo = $('f-memo').value.trim();
  if (editingId) {
    const target = state.entries.find(x => x.id === editingId);
    if (target) Object.assign(target, { date, amount, category: selectedCategory, memo });
  } else {
    state.entries.push({ id: newId(), date, amount, category: selectedCategory, memo, createdAt: new Date().toISOString() });
  }
  if (save()) toast(editingId ? '保存しました' : `${yen(amount)} を登録しました`);
  closeSheet();
  render();
});

$('f-delete').addEventListener('click', () => {
  if (!editingId) return;
  if (!confirm('この支出を削除しますか？')) return;
  state.entries = state.entries.filter(x => x.id !== editingId);
  const ok = save();
  closeSheet();
  render();
  if (ok) toast('削除しました');
});

$('fab').addEventListener('click', () => openEntry());

// 月の切り替え
function showMonth(key) {
  pickedMonth = key === currentMonth() ? null : key;
  render();
}
$('month-prev').addEventListener('click', () => showMonth(addMonths(viewMonth(), -1)));
$('month-next').addEventListener('click', () => showMonth(addMonths(viewMonth(), 1)));
$('month-back').addEventListener('click', () => showMonth(currentMonth()));

// 日の明細
let currentDay = null;

function openDay(d) {
  const m = settingsOf(viewMonth());
  currentDay = dateStr(d, m);
  $('day-title').textContent = `${m.month}月${d}日（${weekdayOf(d, m)}）`;
  const spent = spentOn(state.entries, d, m);
  const today = dayIndex(todayIso(), m);
  const summary = d <= today
    ? `支出 ${yen(spent)}　収支 ${signed(dayBalance(state.entries, d, m))}`
    : `支出 ${yen(spent)}`;
  $('day-summary').textContent = summary;
  const list = $('day-list');
  list.innerHTML = '';
  const items = state.entries.filter(x => x.date === currentDay).sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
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

// 貯金額・最初の資産額の入力
let amountTarget = null; // 'YYYY-MM' = その月の貯金、'initial' = 最初の資産額
let savingSign = 1;

function renderSign() {
  for (const b of $('a-sign').children) b.setAttribute('aria-pressed', String(Number(b.dataset.sign) === savingSign));
}

function openAmount(target) {
  if (blocked()) return;
  amountTarget = target;
  const initial = target === 'initial';
  const value = initial ? state.initialAsset ?? undefined : state.savings[target];
  if (initial) {
    $('amount-title').textContent = '最初の資産額';
    $('amount-note').textContent = '今持っている貯金などの合計を入れてください。このアプリに記録する貯金（2026年12月分を含む）は入れないでください。';
  } else {
    const s = settingsOf(target);
    $('amount-title').textContent = `${s.year}年${s.month}月の貯金`;
    $('amount-note').textContent = '貯金口座に移した額などを入れてください。';
  }
  savingSign = value < 0 ? -1 : 1;
  $('a-sign').hidden = initial;
  renderSign();
  $('a-amount').value = value === undefined ? '' : Math.abs(value).toLocaleString('ja-JP');
  $('a-clear').hidden = value === undefined;
  $('a-error').hidden = true;
  showSheet('sheet-amount');
  setTimeout(() => $('a-amount').focus(), 50);
}

function finishAmount(message) {
  const ok = save();
  closeSheet();
  render();
  if (ok) toast(message);
}

for (const b of $('a-sign').children) {
  b.addEventListener('click', () => { savingSign = Number(b.dataset.sign); renderSign(); });
}

$('a-amount').addEventListener('input', e => formatAmount(e.target, 10));

$('amount-form').addEventListener('submit', e => {
  e.preventDefault();
  const digits = $('a-amount').value.replace(/[^\d]/g, '');
  if (!digits) {
    $('a-error').textContent = '金額を入力してください（0も入力できます）';
    $('a-error').hidden = false;
    return;
  }
  const n = Number(digits);
  if (amountTarget === 'initial') state.initialAsset = n;
  else state.savings[amountTarget] = n === 0 ? 0 : savingSign * n;
  finishAmount('保存しました');
});

$('a-clear').addEventListener('click', () => {
  if (!confirm('この記録を消しますか？')) return;
  if (amountTarget === 'initial') state.initialAsset = null;
  else delete state.savings[amountTarget];
  finishAmount('消しました');
});

$('asset-initial-edit').addEventListener('click', () => openAmount('initial'));

// 設定
$('open-settings').addEventListener('click', () => showSheet('sheet-settings'));

$('s-export').addEventListener('click', () => {
  if (blocked()) return;
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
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
    const next = parseBackup(JSON.parse(await file.text()), state, newId);
    if (!confirm(`支出${next.entries.length}件のバックアップを読み込みます。今のデータは置き換わります。よろしいですか？`)) return;
    state = next;
    broken = false;
    const ok = save();
    closeSheet();
    render();
    if (ok) toast('読み込みました');
  } catch {
    toast('バックアップファイルを読み込めませんでした');
  }
});

$('s-reset').addEventListener('click', () => {
  if (!confirm('支出・貯金・資産のデータをすべて削除します。元に戻せません。よろしいですか？')) return;
  state = emptyState();
  broken = false;
  const ok = save();
  closeSheet();
  render();
  if (ok) toast('全データを削除しました');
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
// 別のタブで変更されたら読み直す
window.addEventListener('storage', () => { load(); render(); });

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

load();
render();
if (migrated > 0) toast(`12月のデータ ${migrated}件を引き継ぎました`);
