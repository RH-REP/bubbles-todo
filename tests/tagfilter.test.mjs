/* タグのフィルター（海と今日で共通。Issue #112）。node --test tests/tagfilter.test.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import { VIEW_OPEN, VIEW_ALL, NO_TAG, defaultKey, filterChoices, toggleKey, pruneKeys, filterName, isDefault } from '../js/tagfilter.js';
import { defaults, checkValue } from '../js/prefs.js';

const TAGS = [
  { id: 'today', name: '今日', special: true },
  { id: 'hold', name: '長期保留', special: true },
  { id: 'work', name: '仕事', color: '#abc' },
  { id: 'old', name: '使わない', hidden: true },
  { id: 'done', name: '完了', special: true },
];

test('並び: 未完了 → ぜんぶ → 自分のタグ → 最初からあるタグ → 日付 → その他（タグ無し）', () => {
  const sea = filterChoices({ tags: TAGS, skip: ['done'], set: new Set(), dates: [{ id: 'past', name: '今日より前' }] });
  assert.deepEqual(sea.map(c => c.name), ['未完了', 'ぜんぶ', '仕事', '今日', '長期保留', '今日より前', 'タグ無し']);
  assert.equal(sea.at(-1).group, 'other');
  const today = filterChoices({ tags: TAGS, skip: ['today', 'done'], set: new Set(['old']) });
  assert.deepEqual(today.map(c => c.name), ['未完了', 'ぜんぶ', '仕事', '使わない', '長期保留', 'タグ無し'], '隠したタグも選んでいる間は残す');
});

test('既定は未完了。設定で選べる', () => {
  assert.equal(defaults().tagView, 'open');
  assert.equal(defaultKey(defaults().tagView), VIEW_OPEN);
  assert.equal(defaultKey('all'), VIEW_ALL);
  assert.equal(defaultKey('none'), NO_TAG);
  assert.equal(defaultKey(undefined), VIEW_OPEN);
  assert.equal(checkValue('tagView', 'x'), undefined);
});

test('未完了・ぜんぶは 1 つだけ。タグは重ねられ、全部外すと既定に戻る', () => {
  let s = new Set([VIEW_OPEN]);
  s = toggleKey(s, 'work', VIEW_OPEN);
  assert.deepEqual([...s], ['work'], 'タグを押すと未完了は外れる（重ねると何も狭まらない）');
  s = toggleKey(s, NO_TAG, VIEW_OPEN);
  assert.deepEqual([...s], ['work', NO_TAG]);
  assert.deepEqual([...toggleKey(s, VIEW_ALL, VIEW_OPEN)], [VIEW_ALL]);
  s = toggleKey(toggleKey(s, 'work', VIEW_OPEN), NO_TAG, VIEW_OPEN);
  assert.ok(isDefault(s, VIEW_OPEN));
  assert.deepEqual([...toggleKey(new Set([NO_TAG]), NO_TAG, NO_TAG)], [NO_TAG], '既定のタグ無しは押しても残る');
});

test('消えたタグは外し、空になれば既定。名前は 2 つ以上で「と Nつ」', () => {
  const ch = filterChoices({ tags: TAGS, skip: ['done'], set: new Set() });
  const same = new Set(['work']);
  assert.equal(pruneKeys(same, ch, VIEW_OPEN), same);
  assert.deepEqual([...pruneKeys(new Set(['gone']), ch, VIEW_ALL)], [VIEW_ALL]);
  assert.equal(filterName(new Set([VIEW_OPEN]), ch), '未完了');
  assert.equal(filterName(new Set(['work', NO_TAG]), ch), '仕事 と 1つ');
});
