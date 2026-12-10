/* カレンダーのファイル（js/ics.js。2026-12-10 Issue #105）のテスト。

     node --test tests/ics.test.mjs

   2026-12-10 は木曜。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { icsEscape, icsFold, rruleOf, buildIcs, icsFileName, DESC_MAX } from '../js/ics.js';
import { normalizeRepeat } from '../js/repeat.js';

const TODAY = '2026-12-10';
const NOW = Date.UTC(2026, 11, 10, 3, 0, 0);
const opts = (o = {}) => Object.assign({ now: NOW, today: TODAY }, o);
const unfold = s => s.replace(/\r\n /g, '');
const count = (s, part) => s.split(part).length - 1;

test('字のエスケープと、75 オクテットの折り返し', () => {
  assert.equal(icsEscape('a,b;c\\d\ne\r\nf'), 'a\\,b\\;c\\\\d\\ne\\nf');
  const line = 'SUMMARY:' + 'あ'.repeat(40);
  const folded = icsFold(line);
  folded.split('\r\n').forEach(l => assert.ok(Buffer.byteLength(l, 'utf8') <= 75, '1 行は 75 オクテットまで'));
  assert.ok(folded.split('\r\n').length > 1);
  assert.equal(unfold(folded), line, '戻すと元の行');
  assert.equal(icsFold('SUMMARY:short'), 'SUMMARY:short');
});

test('やる日は 1 日の予定、期間は日をまたぐ予定。合わない欄は説明に入る', () => {
  const t = { id: 't1', text: '歯医者', days: ['2026-12-12', '2026-12-01'], start: '2026-12-14', due: '2026-12-16',
    tags: ['g1'], size: 's', urgent: true, dueKind: 'ext', important: true, detail: '予約の電話\n診察券', url: 'https://example.com/a' };
  const r = buildIcs([t], opts({ tagName: id => (id === 'g1' ? '健康' : '') }));
  assert.equal(r.events, 2, '過ぎたやる日は入れない');
  assert.equal(r.used, 1);
  const s = unfold(r.ics);
  assert.ok(s.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n'));
  assert.ok(s.endsWith('END:VCALENDAR\r\n'));
  assert.ok(!/[^\r]\n/.test(r.ics), '行は CRLF で終える');
  assert.ok(s.includes('UID:t1-span@bubbles-todo\r\nDTSTAMP:20261210T030000Z\r\nDTSTART;VALUE=DATE:20261214\r\nDTEND;VALUE=DATE:20261217\r\n'));
  assert.ok(s.includes('UID:t1-20261212@bubbles-todo\r\nDTSTAMP:20261210T030000Z\r\nDTSTART;VALUE=DATE:20261212\r\nDTEND;VALUE=DATE:20261213\r\n'));
  assert.equal(count(s, 'SUMMARY:歯医者\r\n'), 2);
  assert.ok(s.includes('DESCRIPTION:予約の電話\\n診察券\\nhttps://example.com/a\\nタグ: 健康 ／ 見当: さっと ／ 急ぐ（外の約束） ／ 大事\r\n'));
  assert.ok(s.includes('URL:https://example.com/a\r\n'));
  assert.ok(s.includes('CATEGORIES:健康\r\n'));
  assert.ok(!s.includes('RRULE'));

  assert.equal(buildIcs([t], opts({ past: true })).events, 3, '過ぎた日も入れる');
  const plain = unfold(buildIcs([t], opts({ detail: false })).ics);
  assert.ok(!plain.includes('予約の電話') && !plain.includes('example.com'), '説明に作業記録とリンクを入れない');
  assert.ok(plain.includes('DESCRIPTION:見当: さっと ／ 急ぐ（外の約束） ／ 大事\r\n'), '印は残る');
});

test('日付の無い泡・過ぎた日だけの泡・完了・消した泡', () => {
  const todos = [
    { id: 'a', text: 'いつか' },
    { id: 'b', text: '済み', done: true, days: ['2026-12-11'] },
    { id: 'c', text: '消した', trashed: true, days: ['2026-12-11'] },
    { id: 'd', text: '昔', days: ['2026-11-01'] },
    { id: 'e', text: '提出', due: '2026-12-20' },
  ];
  const r = buildIcs(todos, opts());
  assert.deepEqual([r.events, r.used, r.noDate, r.pastOnly], [1, 1, 1, 1]);
  const s = unfold(r.ics);
  assert.ok(s.includes('DTSTART;VALUE=DATE:20261220\r\nDTEND;VALUE=DATE:20261221\r\nSUMMARY:提出\r\nDESCRIPTION:期限の日\r\n'));
  const withDone = buildIcs(todos, opts({ done: true }));
  assert.equal(withDone.events, 2);
  assert.ok(unfold(withDone.ics).includes('SUMMARY:✓ 済み\r\nDESCRIPTION:完了\r\n'));
  assert.ok(!withDone.ics.includes('消した'));
  assert.equal(buildIcs([], opts()).events, 0);
});

test('毎週のくりかえしは RRULE。回の日に当たるやる日は二重に出さない', () => {
  const t = { id: 'w', text: 'ごみ出し', days: ['2026-12-10', '2026-12-12'],
    ext: { bubble: { repeat: { every: 'week', of: 'day', from: '2026-11-19', dows: [1, 4], at: '2026-12-10' } } } };
  const r = buildIcs([t], opts());
  assert.equal(r.events, 2, 'くりかえす予定 1 つと、回でないやる日（12/12）');
  const s = unfold(r.ics);
  assert.ok(s.includes('UID:w-r@bubbles-todo\r\nDTSTAMP:20261210T030000Z\r\nDTSTART;VALUE=DATE:20261210\r\nDTEND;VALUE=DATE:20261211\r\nRRULE:FREQ=WEEKLY;BYDAY=MO,TH\r\n'));
  assert.ok(s.includes('DESCRIPTION:くりかえし: 毎週 月・木\r\n'));
  assert.ok(!s.includes('UID:w-20261210@'));
  assert.ok(s.includes('UID:w-20261212@bubbles-todo'));
});

test('2 週ごとは日曜始まりの週で数え、終わりの日は UNTIL', () => {
  const t = { id: 'x', text: '資源ごみ',
    ext: { bubble: { repeat: { every: 'week', step: 2, of: 'day', from: '2026-11-19', dows: [1, 4], until: '2027-03-31' } } } };
  const s = unfold(buildIcs([t], opts()).ics);
  assert.ok(s.includes('DTSTART;VALUE=DATE:20261214\r\n'), '今日（12/10）は休みの週。次の回は 12/14');
  assert.ok(s.includes('RRULE:FREQ=WEEKLY;INTERVAL=2;WKST=SU;BYDAY=MO,TH;UNTIL=20270331\r\n'));
});

test('毎月のくりかえし: 31 日は月の終わりの日、29・30 日は合わない月がある', () => {
  const day = o => normalizeRepeat(Object.assign({ every: 'month', of: 'day', from: '2026-01-01' }, o));
  assert.deepEqual(rruleOf(day({ mdays: [15, 31] })), { rule: 'FREQ=MONTHLY;BYMONTHDAY=15,-1', exact: true });
  assert.deepEqual(rruleOf(day({ mdays: [30] })), { rule: 'FREQ=MONTHLY;BYMONTHDAY=30', exact: false });
  assert.deepEqual(rruleOf(day({ nth: 5, dow: 5 })), { rule: 'FREQ=MONTHLY;BYDAY=-1FR', exact: true });
  assert.deepEqual(rruleOf(day({ nth: 3, dow: 4 })), { rule: 'FREQ=MONTHLY;BYDAY=3TH', exact: true });
  assert.deepEqual(rruleOf(normalizeRepeat({ every: 'month', from: '2026-08-25', to: '2026-09-03', n: 0 })),
    { rule: 'FREQ=MONTHLY', exact: false });
  assert.deepEqual(rruleOf(normalizeRepeat({ every: 'week', of: 'span', from: '2026-12-01', to: '2026-12-05', n: 0 })),
    { rule: 'FREQ=WEEKLY', exact: true });

  const t = { id: 'm', text: '家賃', ext: { bubble: { repeat: { every: 'month', of: 'day', from: '2026-01-01', mdays: [30] } } } };
  const s = unfold(buildIcs([t], opts()).ics);
  assert.ok(s.includes('DTSTART;VALUE=DATE:20261230\r\n'));
  assert.ok(s.includes('※ 月の長さの違いで'), '合わない月があることを説明に書く');
});

test('期間のくりかえしは、いまの期間から始めるくりかえす予定 1 つ', () => {
  const t = { id: 'p', text: '月初の締め', start: '2026-12-01', due: '2026-12-05',
    ext: { bubble: { repeat: { every: 'month', from: '2026-11-01', to: '2026-11-05', n: 1 } } } };
  const r = buildIcs([t], opts());
  assert.equal(r.events, 1);
  const s = unfold(r.ics);
  assert.ok(s.includes('UID:p-r@bubbles-todo\r\nDTSTAMP:20261210T030000Z\r\nDTSTART;VALUE=DATE:20261201\r\nDTEND;VALUE=DATE:20261206\r\nRRULE:FREQ=MONTHLY\r\n'));
  assert.ok(!s.includes('-span@') && !s.includes('※'));
});

test('長い作業記録は切る。ファイルの名前', () => {
  const t = { id: 'l', text: '長い', days: [TODAY], detail: 'あ'.repeat(DESC_MAX + 50) };
  const s = unfold(buildIcs([t], opts()).ics);
  assert.ok(s.includes('あ'.repeat(DESC_MAX) + '…（続きは app で）'));
  assert.ok(!s.includes('あ'.repeat(DESC_MAX + 1)));
  assert.equal(icsFileName(new Date(2026, 11, 10, 9, 0, 0).getTime()), 'bubbles-calendar-20261210.ics');
});
