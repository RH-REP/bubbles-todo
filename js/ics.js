/* カレンダーのファイル（.ics。iCalendar / RFC 5545）を組む（2026-12-10 Issue #105「Googleカレンダーへのエクスポート」）。
   Google カレンダー・Apple のカレンダー・Outlook が「インポート」で読める形。app はファイルを作るだけで、どこへも送らない
   （取り込むのは利用者が自分の手で）。DOM も store も触らない（設定の画面 settings.js が泡を渡す。テストは tests/ics.test.mjs）。

   ■ 泡のどの欄を、予定のどこに入れるか
     名前（text）            → 予定の題（SUMMARY）。完了した泡は頭に「✓ 」
     やる日（days）          → その日の終日の予定を 1 日に 1 つ
     期間（start・due）      → start から due までの、日をまたぐ終日の予定 1 つ（片方だけなら、その日の 1 日）
     くりかえし（ext.bubble.repeat）→ くりかえす予定（RRULE）。毎週・2 週ごと・毎月（日にち・第 n 曜日・期間）・終わりの日
   ■ 予定の形に合わない欄（カレンダーに置き場が無い）→ 予定の「説明」（DESCRIPTION）に字で入れる
     作業記録（detail。1 行目が次にやること）・最初の一手・リンク … 説明の本文（入れるかは選べる）
     タグ・見当・急ぐ（外の約束／自分の目安）・大事・くりかえしの言葉・完了 … 説明の最後の 1 行
     タグは CATEGORIES、リンクは URL にも書く（Google カレンダーは読まないが、読む app もある）
   ■ 入れないもの
     日付の無い泡（やる日も期間もくりかえしも無い）… カレンダーの予定は日付が要るので出せない（数だけ返す）
     時刻 … 泡は時刻を持たないので、どれも終日の予定
     消した泡・漂う位置・きっかけ・すきま・今日大事なこと・先に済ませる・作業記録の履歴・着手の記録

   ■ くりかえしの食い違い（exact:false。説明に 1 行書く）
     毎月 29・30 日 … app は無い月を月の終わりの日につぶすが、カレンダーはその月を飛ばす（31 日は「月の終わりの日」として書くので合う）
     毎月の期間が月をまたぐ・終わりが 29 日以降 … カレンダーは日数を同じにしてずらすので、終わる日が 1〜3 日ずれる月がある

   行は CRLF で終え、75 オクテットで折る（UTF-8 の 1 文字の途中で切らない）。UID は泡の id と日付から決める
   （同じ泡を書き出し直しても同じ UID。取り込み直したときに同じ予定として扱われる） */

import { isKey, addDays, occursOn, nextDay, spanAt, repeatLabel, normalizeRepeat } from './repeat.js';

export const DESC_MAX = 1500;   /* 説明に入れる作業記録の字数の上限 */
const BYDAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const SIZE = { s: 'さっと', m: '半日まで', l: '何回も' };
const z = x => String(x).padStart(2, '0');
const d8 = key => String(key).replace(/-/g, '');

/* TEXT の値のエスケープ（RFC 5545 3.3.11）。改行は \n、制御文字は空白に */
export function icsEscape(v) {
  return String(v == null ? '' : v)
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ')
    .replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

/* 1 行を 75 オクテットで折る（続きの行は空白 1 つで始める） */
export function icsFold(line) {
  const out = [];
  let cur = '', n = 0;
  for (const ch of String(line)) {
    const cp = ch.codePointAt(0);
    const b = cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
    if (n + b > 75) { out.push(cur); cur = ' '; n = 1; }
    cur += ch;
    n += b;
  }
  out.push(cur);
  return out.join('\r\n');
}

function stampUtc(ms) {
  const d = new Date(ms);
  return d.getUTCFullYear() + z(d.getUTCMonth() + 1) + z(d.getUTCDate()) + 'T'
    + z(d.getUTCHours()) + z(d.getUTCMinutes()) + z(d.getUTCSeconds()) + 'Z';
}
function localKey(ms) {
  const d = new Date(ms);
  return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate());
}

/* くりかえし（normalizeRepeat を通した形）→ { rule: RRULE の値, exact: app の回とぴったり合うか } */
export function rruleOf(r) {
  const parts = [];
  let exact = true;
  if (r.every === 'week') {
    parts.push('FREQ=WEEKLY');
    /* app は日曜から始まる週で 1 週おきを数える（repeat.js の occursOn）ので、週の始まりを日曜にそろえる */
    if (r.step === 2) parts.push('INTERVAL=2', 'WKST=SU');
    if (r.of === 'day') parts.push('BYDAY=' + r.dows.map(d => BYDAY[d]).join(','));
  } else {
    parts.push('FREQ=MONTHLY');
    if (r.of === 'span') {
      exact = r.from.slice(0, 7) === r.to.slice(0, 7) && Number(r.to.slice(8, 10)) <= 28;
    } else if (r.mdays) {
      parts.push('BYMONTHDAY=' + [...new Set(r.mdays.map(m => (m === 31 ? -1 : m)))].join(','));
      exact = !r.mdays.some(m => m === 29 || m === 30);
    } else {
      parts.push('BYDAY=' + (r.nth === 5 ? '-1' : String(r.nth)) + BYDAY[r.dow]);
    }
  }
  if (r.until) parts.push('UNTIL=' + d8(r.until));
  return { rule: parts.join(';'), exact };
}

function repeatOf(t) {
  const b = t.ext && typeof t.ext === 'object' ? t.ext.bubble : null;
  return normalizeRepeat(b && typeof b === 'object' ? b.repeat : null);
}

/* 泡 1 つ → 予定の並び [{ key, start, end, rrule?, exact?, only? }]（start・end は 'YYYY-MM-DD'。end はその日を含む）。
   dated … 日付の欄（やる日・期間・くりかえし）が 1 つでもあるか */
export function eventsOf(t, o) {
  const out = [];
  const r = repeatOf(t);
  let days = [...new Set((Array.isArray(t.days) ? t.days : []).filter(isKey))].sort();
  const start = isKey(t.start) ? t.start : null;
  const due = isKey(t.due) ? t.due : null;
  const dated = !!(days.length || start || due || r);
  let spanDone = false;
  if (r && r.of === 'day') {
    /* いまの回の日から始める。回の日に当たるやる日は、くりかえす予定が出すので 1 日の予定にしない */
    const first = (r.at && occursOn(r, r.at)) ? r.at : nextDay(r, addDays(o.today, -1));
    if (first) {
      const rr = rruleOf(r);
      out.push({ key: 'r', start: first, end: first, rrule: rr.rule, exact: rr.exact });
      days = days.filter(d => !(d >= first && occursOn(r, d)));
    }
  } else if (r && r.of === 'span') {
    const sp = (start && due && due >= start) ? { start, due } : spanAt(r, r.n);
    if (sp.start && sp.due && !(r.until && sp.start > r.until)) {
      const rr = rruleOf(r);
      out.push({ key: 'r', start: sp.start, end: sp.due, rrule: rr.rule, exact: rr.exact });
      spanDone = true;
    }
  }
  if (!spanDone && (start || due)) {
    const s = start || due;
    let e = due || start;
    if (e < s) e = s;
    if (o.past || e >= o.today) out.push({ key: 'span', start: s, end: e, only: (start && due) ? '' : (due ? 'due' : 'start') });
  }
  days.forEach(d => { if (o.past || d >= o.today) out.push({ key: d8(d), start: d, end: d }); });
  return { evs: out, dated };
}

/* 予定の説明。形の合わない欄を字で入れる */
function descOf(t, ev, o, tagNames) {
  const lines = [];
  if (o.detail) {
    let body = typeof t.detail === 'string' ? t.detail.trim() : '';
    if (body.length > DESC_MAX) body = body.slice(0, DESC_MAX) + '…（続きは app で）';
    if (body) lines.push(body);
    const fs = typeof t.firstStep === 'string' ? t.firstStep.trim() : '';
    if (fs && body.indexOf(fs) < 0) lines.push('最初の一手: ' + fs);
    if (o.url) lines.push(o.url);
  }
  const meta = [];
  if (t.done) meta.push('完了');
  if (ev.only === 'due') meta.push('期限の日');
  if (ev.only === 'start') meta.push('始める日');
  if (ev.rrule) {
    const r = repeatOf(t);
    meta.push('くりかえし: ' + repeatLabel(r) + (r && r.until ? '（' + r.until + ' まで）' : ''));
  }
  if (tagNames.length) meta.push('タグ: ' + tagNames.join('・'));
  if (SIZE[t.size]) meta.push('見当: ' + SIZE[t.size]);
  if (t.urgent === true) meta.push('急ぐ（' + (t.dueKind === 'ext' ? '外の約束' : '自分の目安') + '）');
  if (t.important === true) meta.push('大事');
  if (meta.length) lines.push(meta.join(' ／ '));
  if (ev.rrule && ev.exact === false) lines.push('※ 月の長さの違いで、app の回と日がずれる月がある（正しい日は app で）');
  return lines.join('\n');
}

/* 泡の並び → .ics の文字列と数。
   opts: now（ms）, today（'YYYY-MM-DD'。省けば now のこの端末の日）, done（完了した泡も入れる）, past（過ぎた日・期間も入れる）,
         detail（説明に作業記録・リンクを入れる。既定 true）, name（カレンダーの名前）, tagName（タグの id → 名前）
   -> { ics, events（予定の数）, used（予定になった泡の数）, noDate（日付が無くて出せなかった泡）, pastOnly（過ぎた日だけの泡） } */
export function buildIcs(todos, opts = {}) {
  const now = Number.isFinite(opts.now) ? opts.now : Date.now();
  const today = isKey(opts.today) ? opts.today : localKey(now);
  const tagName = typeof opts.tagName === 'function' ? opts.tagName : () => '';
  const stamp = stampUtc(now);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//bubbles-todo//calendar export//JA',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:' + icsEscape(opts.name || 'bubbles'),
  ];
  let events = 0, used = 0, noDate = 0, pastOnly = 0;
  (Array.isArray(todos) ? todos : []).forEach(t => {
    if (!t || typeof t !== 'object' || t.trashed || !t.id) return;
    if (t.done && !opts.done) return;
    const text = String(t.text || '').trim();
    if (!text) return;
    const url = (typeof t.url === 'string' && /^https?:\/\/\S+$/.test(t.url)) ? t.url : '';
    const o = { today, past: !!opts.past, detail: opts.detail !== false, url };
    const { evs, dated } = eventsOf(t, o);
    if (!evs.length) { if (dated) pastOnly++; else noDate++; return; }
    used++;
    const tagNames = (Array.isArray(t.tags) ? t.tags : []).map(id => String(tagName(id) || '').trim()).filter(Boolean);
    const uidBase = String(t.id).replace(/[^A-Za-z0-9_-]/g, '_');
    evs.forEach(ev => {
      events++;
      lines.push('BEGIN:VEVENT');
      lines.push('UID:' + uidBase + '-' + ev.key + '@bubbles-todo');
      lines.push('DTSTAMP:' + stamp);
      lines.push('DTSTART;VALUE=DATE:' + d8(ev.start));
      lines.push('DTEND;VALUE=DATE:' + d8(addDays(ev.end, 1)));   /* 終わりはその日を含まない */
      if (ev.rrule) lines.push('RRULE:' + ev.rrule);
      lines.push('SUMMARY:' + icsEscape((t.done ? '✓ ' : '') + text));
      const desc = descOf(t, ev, o, tagNames);
      if (desc) lines.push('DESCRIPTION:' + icsEscape(desc));
      if (o.detail && url) lines.push('URL:' + url);
      if (tagNames.length) lines.push('CATEGORIES:' + tagNames.map(icsEscape).join(','));
      lines.push('TRANSP:TRANSPARENT');   /* 終日の todo で「予定あり」にしない */
      lines.push('END:VEVENT');
    });
  });
  lines.push('END:VCALENDAR');
  return { ics: lines.map(icsFold).join('\r\n') + '\r\n', events, used, noDate, pastOnly };
}

export function icsFileName(now = Date.now()) {
  const d = new Date(now);
  return `bubbles-calendar-${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}.ics`;
}
