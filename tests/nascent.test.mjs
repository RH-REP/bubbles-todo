/* 泡の生まれる海（2026-12-10。app_spec の minutes/261210_泡の生まれる海.md）のテスト。
   素の Node と assert だけで走る。データはすべて架空。

     node tests/nascent.test.mjs

   見るもの:
     ・泡になりかけ（hold:true・holdUntil なし・nascent:true）が、中央・入り江・長期保留の海・今日・数に出ず、
       泡の生まれる海（store.nascentItems）にだけ出ること
     ・盤の 3 つのボタンのあとの記録（泡にする／長期保留で泡にする／見送る）と、取り消し
     ・読み込み・保存・合わせ（mergeState・mergeState3）・引っ越しのファイル・バックアップで nascent が残ること
     ・面の並び（js/seafaces.js）: 泡になりかけが無ければ、中央の左へ行けないこと
   海の画面そのもの（札・盤・書く欄。js/screens/sea.js・js/bubble.js）は画面が要るので、ブラウザで確かめる。 */

import assert from 'node:assert/strict';
import { mergeState, mergeState3 } from '../js/merge.js';
import { BORN, liveFacesOf, colOfFace, faceAtOf, budMarkOf } from '../js/seafaces.js';
import { buildPayload, boxToState, stateToBox, encryptMove, decryptMove } from '../js/movefile.js';
import { buildIcs } from '../js/ics.js';
import { eligible } from '../js/suggest.js';

const KEY = 'bubble_todo_v1';
const STORE_URL = new URL('../js/store.js', import.meta.url).href;

const mem = new Map();
globalThis.localStorage = {
  getItem(k) { const s = String(k); return mem.has(s) ? mem.get(s) : null; },
  setItem(k, v) { mem.set(String(k), String(v)); },
  removeItem(k) { mem.delete(String(k)); },
  clear() { mem.clear(); },
  key(i) { const ks = Array.from(mem.keys()); return i < ks.length ? ks[i] : null; },
  get length() { return mem.size; },
};

const REAL_NOW = Date.now;
let fakeNow = null;
Date.now = () => (fakeNow === null ? REAL_NOW.call(Date) : fakeNow);
function ms(y, m, d, h = 0, mi = 0) { return new Date(y, m - 1, d, h, mi, 0, 0).getTime(); }
const NOW = ms(2026, 12, 10, 10, 0);          /* 今日 = 2026-12-10 */
const TODAY = '2026-12-10';

let seq = 0;
async function open(raw, now = NOW) {
  mem.clear();
  if (raw) mem.set(KEY, JSON.stringify(raw));
  fakeNow = now;
  return (await import(`${STORE_URL}?nascent=${++seq}`)).store;
}
/* いまの保存のまま、開き直す（読み込みを通す） */
async function reopen(now = NOW) {
  fakeNow = now;
  return (await import(`${STORE_URL}?nascent=${++seq}`)).store;
}
function saved() { return JSON.parse(mem.get(KEY)); }
const savedTodo = id => saved().todos.find(t => t.id === id);

let pass = 0;
const failed = [];
async function test(name, fn) {
  try { await fn(); pass++; console.log('ok   - ' + name); } catch (e) {
    failed.push(name);
    console.log('FAIL - ' + name);
    console.log(String((e && e.stack) || e).split('\n').slice(0, 8).map(l => '       ' + l).join('\n'));
  }
}

/* 架空の記録。q＝泡になりかけ（秘書が足した形）、h＝長期保留の泡（戻す日あり）、h0＝長期保留の泡（戻す日なし）、
   c＝中央の泡、w＝仕事の入り江の泡 */
const todo = (id, extra) => Object.assign({ id, text: id + ' の泡', createdAt: ms(2026, 12, 1) + id.length, fx: .5, fy: .5 }, extra);
const DOC = () => ({
  v: 2,
  todos: [
    todo('q', { text: 'なぜ空は青いのか', hold: true, holdUntil: null, nascent: true, firstStep: '本を 1 冊さがす', detail: 'きっかけ: 会話' }),
    todo('h', { hold: true, holdUntil: '2026-12-20' }),
    todo('h0', { hold: true, holdUntil: null }),
    todo('c', {}),
    todo('w', { tags: ['work'] }),
  ],
});
const ids = list => list.map(t => t.id).sort();

await test('読み込み: nascent は残り、ほかの泡には欄ごと無い', async () => {
  const store = await open(DOC());
  assert.equal(store.get('q').nascent, true);
  assert.equal(store.get('q').hold, true);
  assert.equal(store.get('q').holdUntil, null);
  ['h', 'h0', 'c', 'w'].forEach(id => assert.equal('nascent' in store.get(id), false, id));
  assert.equal(store.isNascent('q'), true);
  assert.equal(store.isNascent('h0'), false, '戻す日の無い長期保留の泡は、泡になりかけではない');
  assert.equal(store.isNascent('none'), false);
});

await test('泡の生まれる海にだけ出る（中央・入り江・長期保留の海・今日・数に出ない）', async () => {
  const store = await open(DOC());
  assert.deepEqual(ids(store.nascentItems()), ['q']);
  assert.equal(store.hasNascent(), true);
  assert.deepEqual(ids(store.all()), ['c', 'h', 'h0', 'w'], '中央の海・一覧・書き出しの元（all）');
  assert.deepEqual(ids(store.floating()), ['c', 'h', 'h0', 'w']);
  assert.deepEqual(ids(store.inTag('work')), ['w'], '入り江');
  assert.deepEqual(ids(store.inTag('hold')), ['h', 'h0'], '長期保留の海');
  assert.deepEqual(ids(store.holds()), ['h', 'h0'], '左のメニューの長期保留・その数');
  assert.deepEqual(store.tagsOf('q'), [], '長期保留の札は付いていない（泡の色にも出ない）');
  assert.deepEqual(store.tagsOf('h0'), ['hold']);
  assert.equal(store.count(), 4, '数');
  assert.equal(store.writtenCount(30), 4, '書いた数');
  assert.deepEqual(ids(store.recentItems(20)), ['c', 'w'], '最近つかった');
  assert.equal(store.glowItem ? (store.glowItem() || {}).id !== 'q' : true, true, '輝く泡にならない');
  assert.equal(eligible(store.get('q'), TODAY), false, 'おすすめの候補にならない');
  assert.equal(store.spanHeldItems().length, 0);
});

await test('泡になりかけに日が付いていても、今日・その日の海・カレンダーの書き出しに出ない', async () => {
  const doc = DOC();
  doc.todos[0].days = [TODAY];
  doc.todos[0].start = TODAY; doc.todos[0].due = '2026-12-12';
  const store = await open(doc);
  assert.equal(store.isNascent('q'), true);
  assert.deepEqual(ids(store.todays()), []);
  assert.deepEqual(ids(store.itemsOnDay(TODAY)), []);
  assert.deepEqual(ids(store.unslotted()), []);
  const ics = buildIcs(store.all(), { now: NOW });
  assert.equal(String(ics.text || ics).indexOf('なぜ空は青いのか'), -1, '.ics に出ない');
});

await test('泡の生まれる海そのものは、タグにも入り江にもならない', async () => {
  const store = await open(DOC());
  const b = store.bornSea();
  assert.equal(b.id, 'born');
  assert.equal(b.name, '泡の生まれる海');
  assert.match(b.color, /^#[0-9a-f]{6}$/);
  assert.equal(store.tags().some(t => t.id === 'born'), false, 'タグの一覧に出ない');
  assert.equal(store.seas().some(t => t.id === 'born'), false, '入り江の列に出ない');
  assert.equal(store.tag('born'), null);
  assert.equal(store.canAddSea ? store.canAddSea('born') : false, false);
  assert.equal(store.inTag('born').length, 0);
  assert.equal((saved().tags || []).some(t => t.id === 'born'), false, '記録のタグにも書かない');
  assert.equal((saved().seas || []).indexOf('born'), -1);
});

await test('［泡にする］: nascent と hold が外れ、中央の海に出る。取り消すと泡になりかけに戻る', async () => {
  const store = await open(DOC());
  assert.equal(store.setHold('q', false), true);
  assert.equal(store.isNascent('q'), false);
  assert.equal(store.get('q').hold, false);
  assert.equal('nascent' in savedTodo('q'), false, '保存にも欄が無い');
  assert.equal(savedTodo('q').hold, false);
  assert.ok(ids(store.all()).includes('q'));
  assert.deepEqual(store.tagsOf('q'), []);
  assert.equal(store.hasNascent(), false);
  assert.equal(store.get('q').firstStep, '本を 1 冊さがす', 'ほかの欄はそのまま');
  /* 取り消し */
  assert.equal(store.setNascent('q', true), true);
  assert.equal(store.isNascent('q'), true);
  assert.deepEqual(savedTodo('q').nascent, true);
  assert.equal(savedTodo('q').hold, true);
  assert.equal(savedTodo('q').holdUntil, null);
  assert.equal(ids(store.all()).includes('q'), false);
});

await test('［長期保留で泡にする］: nascent が外れ、hold のまま、海に戻す日が今日＋3 日。長期保留の海に出る', async () => {
  const store = await open(DOC());
  const until = store.dayAfter(3);
  assert.equal(until, '2026-12-13');
  assert.equal(store.setHold('q', true, until), true);
  assert.equal(store.isNascent('q'), false);
  const t = savedTodo('q');
  assert.equal(t.hold, true);
  assert.equal(t.holdUntil, '2026-12-13');
  assert.equal('nascent' in t, false);
  assert.ok(ids(store.inTag('hold')).includes('q'), '長期保留の海に出る');
  assert.deepEqual(ids(store.nascentItems()), []);
  /* その日が来たら、ほかの長期保留と同じに海へ戻る */
  const later = await reopen(ms(2026, 12, 13, 9, 0));
  later.sweepHolds();
  assert.equal(later.get('q').hold, false);
  assert.equal(later.isNascent('q'), false);
  /* 取り消し（別の泡で） */
  const s2 = await open(DOC());
  s2.setHold('q', true, s2.dayAfter(3));
  assert.equal(s2.setNascent('q', true), true);
  assert.equal(s2.get('q').holdUntil, null);
  assert.equal(s2.isNascent('q'), true);
});

await test('泡になりかけは、日が来ても勝手に海へ戻らない（戻す日が無い）', async () => {
  await open(DOC());
  const later = await reopen(ms(2027, 3, 1, 9, 0));
  later.sweepHolds();          /* 戻す日（12/20）のある h は戻る。q は戻らない */
  assert.equal(later.get('h').hold, false);
  assert.equal(later.isNascent('q'), true);
  assert.equal(later.get('q').hold, true);
});

await test('［見送る］: ごみ箱へ。どの一覧にも出ず、元に戻すと泡になりかけに戻る', async () => {
  const store = await open(DOC());
  const snap = store.remove('q');
  assert.ok(snap && snap.item.id === 'q');
  assert.equal(store.get('q'), null);
  assert.deepEqual(ids(store.nascentItems()), []);
  assert.equal(store.hasNascent(), false);
  assert.ok(store.trashedItems().some(t => t.id === 'q'), '消したものの中にある');
  assert.equal(savedTodo('q').nascent, true, '記録の印は残る（戻せるように）');
  store.restore(snap);
  assert.equal(store.isNascent('q'), true);
  assert.deepEqual(ids(store.nascentItems()), ['q']);
  /* 開き直しても、消したままの間は出ない */
  store.remove('q');
  const again = await reopen();
  assert.equal(again.hasNascent(), false);
  assert.equal(again.untrash ? again.untrash('q') !== false : true, true);
  assert.equal(again.isNascent('q'), true);
});

await test('書く欄: nascent:true で足すと泡になりかけとして入る。ふつうに足すと欄は無い', async () => {
  const store = await open(DOC());
  const t = store.add('新しい問い', { nascent: true });
  assert.equal(store.isNascent(t.id), true);
  const s = savedTodo(t.id);
  assert.equal(s.hold, true); assert.equal(s.holdUntil, null); assert.equal(s.nascent, true);
  assert.equal(ids(store.all()).includes(t.id), false);
  const u = store.add('ふつうの泡');
  assert.equal('nascent' in savedTodo(u.id), false);
  assert.equal(savedTodo(u.id).hold, false);
  assert.ok(ids(store.all()).includes(u.id));
});

await test('保存して開き直しても nascent は残る。名前・次にやること・詳細を直しても残る', async () => {
  const store = await open(DOC());
  store.setText('q', '空はなぜ青いのか');
  store.setFirstStep('q', '図書館で探す');
  store.setDetail('q', '詳しい説明');
  assert.equal(savedTodo('q').nascent, true);
  const again = await reopen();
  assert.equal(again.isNascent('q'), true);
  assert.equal(again.get('q').text, '空はなぜ青いのか');
  assert.equal(again.firstStepOf('q'), '図書館で探す');
  assert.equal(savedTodo('q').nascent, true);
  assert.equal(saved().todos.filter(t => 'nascent' in t).length, 1, 'ほかの泡に欄を足さない');
});

await test('前の版が長期保留を外した・戻す日を付けた記録は、泡になりかけではなくなる（欄を落とす）', async () => {
  const doc = DOC();
  doc.todos.push(todo('x1', { hold: false, holdUntil: null, nascent: true }));          /* 前の版で長期保留を外した */
  doc.todos.push(todo('x2', { hold: true, holdUntil: '2026-12-25', nascent: true }));   /* 前の版で戻す日を付けた */
  doc.todos.push(todo('x3', { hold: true, holdUntil: null, nascent: 'yes' }));          /* 形の違う値 */
  const store = await open(doc);
  ['x1', 'x2', 'x3'].forEach(id => {
    assert.equal(store.isNascent(id), false, id);
    assert.equal('nascent' in store.get(id), false, id);
  });
  assert.ok(ids(store.all()).includes('x1'), '中央の海に出る');
  assert.ok(ids(store.inTag('hold')).includes('x2'), '長期保留の海に出る');
  assert.deepEqual(ids(store.nascentItems()), ['q']);
});

await test('長期保留の札・海に戻す日の操作をすると、泡になりかけではなくなる', async () => {
  const store = await open(DOC());
  assert.equal(store.setTag('q', 'hold', true), true, '長期保留の札を付ける＝戻す日の無い長期保留の泡');
  assert.equal(store.isNascent('q'), false);
  assert.equal(store.get('q').hold, true);
  assert.deepEqual(store.tagsOf('q'), ['hold']);
  const s2 = await open(DOC());
  assert.equal(s2.setHoldUntil('q', '2026-12-30'), true);
  assert.equal(s2.isNascent('q'), false);
  assert.equal('nascent' in savedTodo('q'), false);
  const s3 = await open(DOC());
  assert.equal(s3.setNascent('q', false), true, '印だけ外す');
  assert.equal(s3.get('q').hold, true);
  assert.equal(s3.setNascent('q', false), false);
  assert.equal(s3.setNascent('none', true), false);
});

await test('完了した泡になりかけは完了の海にだけ出る。完了した泡は泡になりかけにできない', async () => {
  const store = await open(DOC());
  store.complete('q');
  assert.equal(store.isNascent('q'), false);
  assert.deepEqual(ids(store.nascentItems()), []);
  assert.ok(store.doneItems().some(t => t.id === 'q'));
  store.complete('c');
  assert.equal(store.setNascent('c', true), false);
});

await test('読むだけの海では、泡になりかけの書き込みも断る（書き込み口の一覧に入っている）', async () => {
  const mod = await import(`${STORE_URL}?nascent=${++seq}`);
  assert.ok(mod.WRITE_METHODS.includes('setNascent'));
  assert.ok(mod.WRITE_METHODS.includes('setHold'));
});

await test('exportState → applyState（サーバーと合わせたあとの入れ直し）で nascent が残る', async () => {
  const store = await open(DOC());
  const st = store.exportState();
  assert.equal(st.doc.todos.find(t => t.id === 'q').nascent, true);
  const fresh = await open(null);
  assert.equal(fresh.hasNascent(), false);
  fresh.applyState(st);
  assert.equal(fresh.isNascent('q'), true);
  assert.equal(savedTodo('q').nascent, true);
});

/* ---- 合わせ（js/merge.js）---- */
const T0 = 1000, T1 = 2000, T2 = 3000;
const rec = extra => Object.assign({ id: 'q', text: '問い', hold: true, holdUntil: null, nascent: true, detail: 'A', days: [], createdAt: 1 }, extra);
const state = (t, at) => ({ doc: { todos: [t] }, stamps: { 'todo:q': [at, 1], 'order:todo': [T0, 1] } });

await test('mergeState: 泡になりかけを知らない空の端末と合わせても nascent が残る', async () => {
  const m = mergeState({ doc: { todos: [] }, stamps: {} }, state(rec({}), T1));
  assert.equal(m.doc.todos[0].nascent, true);
  assert.equal(m.doc.todos[0].hold, true);
});

await test('mergeState3: 片方がほかの欄だけ直したとき、nascent は残る（どちら向きでも）', async () => {
  const base = { todos: [rec({})] };
  const local = state(rec({ detail: 'B' }), T2);
  const remote = state(rec({ firstStep: '一歩' }), T1);
  [mergeState3(base, local, remote), mergeState3(base, remote, local)].forEach(m => {
    const t = m.doc.todos[0];
    assert.equal(t.nascent, true);
    assert.equal(t.detail, 'B');
    assert.equal(t.firstStep, '一歩');
  });
});

await test('mergeState3: 片方が泡にした（nascent を外した）とき、もう片方のほかの欄の直しと両方残る', async () => {
  const base = { todos: [rec({})] };
  const hatched = rec({ hold: false }); delete hatched.nascent;
  const local = state(hatched, T1);                        /* 先に泡にした */
  const remote = state(rec({ detail: '秘書が足した説明' }), T2);   /* あとから、古い写しで説明を直した */
  [mergeState3(base, local, remote), mergeState3(base, remote, local)].forEach(m => {
    const t = m.doc.todos[0];
    assert.equal('nascent' in t, false, '泡にしたことは戻らない');
    assert.equal(t.hold, false);
    assert.equal(t.detail, '秘書が足した説明');
  });
});

await test('mergeState3 の結果を store に入れると、そのとおりに見える', async () => {
  const base = { todos: [rec({})] };
  const m = mergeState3(base, state(rec({ detail: 'B' }), T2), state(rec({ firstStep: '一歩' }), T1));
  const store = await open(null);
  store.applyState(m);
  assert.equal(store.isNascent('q'), true);
  assert.equal(store.all().length, 0);
});

/* ---- 引っ越しのファイル・バックアップ ---- */
await test('引っ越しのファイル（暗号化 → 復号 → 箱に戻す）で nascent が残る', async () => {
  const store = await open(DOC());
  /* 箱（localStorage）に入っている形 → { doc, stamps } → 箱の形、の往復 */
  const st0 = boxToState(JSON.parse(mem.get(KEY)));
  assert.equal(st0.doc.todos.find(t => t.id === 'q').nascent, true);
  assert.equal(stateToBox(st0).todos.find(t => t.id === 'q').nascent, true);
  const payload = buildPayload({ boxes: { me: store.exportState() }, seas: [], at: NOW, device: 'test' });
  const text = await encryptMove(payload, 'aaaa-bbbb-cccc-dddd-eeee-ffff', 100000);   /* 試験なので回数は下限 */
  const back = await decryptMove(text, 'aaaa-bbbb-cccc-dddd-eeee-ffff');
  const st = back.boxes.me;
  assert.equal(st.doc.todos.find(t => t.id === 'q').nascent, true);
  /* 別の端末で読み込む */
  const fresh = await open(null);
  fresh.applyState(st);
  assert.equal(fresh.isNascent('q'), true);
  assert.deepEqual(ids(fresh.nascentItems()), ['q']);
});

await test('バックアップ（箱の写し）で nascent が残る', async () => {
  const store = await open(DOC());
  globalThis.__BUBBLES_NO_AUTO_MOUNT__ = true;
  const fb = await import('../js/folderbackup.js');
  const boxes = fb.collectBoxes(store, globalThis.localStorage);
  const p = fb.buildBackup({ boxes, seas: [], at: NOW, device: 'test' });
  const back = fb.readBackup(JSON.stringify(p));
  const one = Object.values(back.boxes)[0];
  assert.equal(one.doc.todos.find(t => t.id === 'q').nascent, true);
  const fresh = await open(null);
  fresh.applyState(one);
  assert.equal(fresh.isNascent('q'), true);
});

/* ---- 面の並び（js/seafaces.js）---- */
await test('泡になりかけが無ければ、中央の左へ行けない（今の列の端と同じ）', async () => {
  const o = { seas: ['sea:a', 'sea:b'], up: true, down: true, born: false, bornKept: false };
  assert.equal(faceAtOf('left', 'center', o), null);
  assert.equal(liveFacesOf(o).includes(BORN), false, '面も無い（引きにも札にも出ない）');
  /* ほかの行き来は今までどおり */
  assert.equal(faceAtOf('right', 'center', o), 'sea:a');
  assert.equal(faceAtOf('left', 'sea:a', o), 'center');
  assert.equal(faceAtOf('right', 'sea:b', o), null);
  assert.equal(faceAtOf('up', 'center', o), 'up');
  assert.equal(faceAtOf('down', 'center', o), 'down');
  assert.equal(faceAtOf('up', 'sea:a', o), null);
  assert.equal(faceAtOf('down', 'up', o), 'center');
  assert.equal(faceAtOf('up', 'down', o), 'center');
});

await test('泡になりかけがあれば、中央の左が泡の生まれる海。そこからは右の中央へ戻るだけ', async () => {
  const o = { seas: ['sea:a'], up: true, down: true, born: true, bornKept: false };
  assert.equal(faceAtOf('left', 'center', o), BORN);
  assert.ok(liveFacesOf(o).includes(BORN));
  assert.equal(faceAtOf('right', BORN, o), 'center');
  ['left', 'up', 'down'].forEach(d => assert.equal(faceAtOf(d, BORN, o), null, d));
  assert.equal(faceAtOf('left', 'sea:a', o), 'center', '入り江の左は中央のまま');
  assert.equal(colOfFace(BORN, o), -1, '中央（0）の左');
  assert.equal(colOfFace('center', o), 0);
  assert.equal(colOfFace('sea:a', o), 1);
  assert.equal(colOfFace('up', o), 0);
});

await test('いる間に最後の 1 つが無くなっても留まれる。中央からは入れなくなる', async () => {
  const o = { seas: [], up: true, down: true, born: false, bornKept: true };
  assert.ok(liveFacesOf(o).includes(BORN), '面は残る');
  assert.equal(faceAtOf('right', BORN, o), 'center');
  assert.equal(faceAtOf('left', 'center', o), null);
});

await test('store の様子から並びを作る: 泡にすると左へ行けなくなる', async () => {
  const store = await open(DOC());
  const order = () => ({ seas: store.seas().map(t => 'sea:' + t.id), up: !!store.tagDir('up'), down: !!store.tagDir('down'), born: store.hasNascent(), bornKept: false });
  assert.equal(faceAtOf('left', 'center', order()), BORN);
  store.setHold('q', false);
  assert.equal(faceAtOf('left', 'center', order()), null);
});

/* ---- 泡になりかけの見た目（2026-12-10 追記。閉じていない泡）---- */
await test('見た目の印: 泡の生まれる海の泡になりかけにだけ付く', async () => {
  assert.equal(budMarkOf(BORN, true), true);
  assert.equal(budMarkOf('center', true), false, '泡の生まれる海の外では付けない');
  assert.equal(budMarkOf('sea:work', true), false);
  assert.equal(budMarkOf('up', true), false);
  assert.equal(budMarkOf(BORN, false), false, 'ふつうの泡には付けない');
  assert.equal(budMarkOf(BORN, 1), false, '真偽以外は付けない');
  assert.equal(budMarkOf(undefined, undefined), false);
});

await test('見た目の印: 泡にしたら外れ、取り消すとまた付く。長期保留で泡にしても外れる', async () => {
  const store = await open(DOC());
  /* sea.js の setFaceItems と同じ決め方: 泡の生まれる海に出る物（nascentItems）に、isNascent を見て付ける */
  const marks = () => Object.fromEntries(store.nascentItems().map(t => [t.id, budMarkOf(BORN, store.isNascent(t.id))]));
  const markOf = id => budMarkOf(BORN, store.isNascent(id));
  assert.deepEqual(marks(), { q: true });
  ['h', 'h0', 'c', 'w'].forEach(id => assert.equal(markOf(id), false, id + ' はふつうの泡'));
  store.setHold('q', false);                      /* ［泡にする］ */
  assert.equal(markOf('q'), false);
  assert.deepEqual(marks(), {});
  store.setNascent('q', true);                    /* 取り消す */
  assert.equal(markOf('q'), true);
  store.setHold('q', true, store.dayAfter(3));    /* ［長期保留で泡にする］ */
  assert.equal(markOf('q'), false);
});

await test('見た目の印: bubble.js が item.nascent を見て .is-nascent と輪を出し、sea.js が泡の生まれる海で印を渡す', async () => {
  const { readFileSync } = await import('node:fs');
  const bub = readFileSync(new URL('../js/bubble.js', import.meta.url), 'utf8');
  const sea = readFileSync(new URL('../js/screens/sea.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../css/bubble.css', import.meta.url), 'utf8');
  assert.match(bub, /const bud = !!\(item && item\.nascent\)/);
  assert.match(bub, /classList\.toggle\('is-nascent', bud\)/);
  assert.match(bub, /if \(!bud\) node\.classList\.remove\('is-hatching'\)/, '泡にしたら変わり方の印も外す');
  assert.match(bub, /M58\.9 5\.75 A40 40 0 1 1 25\.1 5\.75/, '見本と同じ欠けた円弧');
  assert.match(sea, /it\.nascent = budMarkOf\(face,/, '海に渡す一件ぶんに印');
  assert.match(css, /\.bub\.is-nascent \.skin \{/);
  assert.match(css, /prefers-reduced-motion: reduce\)[^}]*\.bub\.is-hatching \.bud-arc/, '動きを減らす設定で変わる動きを止める');
});

console.log('\n' + pass + ' passed, ' + failed.length + ' failed');
if (failed.length) { console.log('  failed: ' + failed.join(' / ')); process.exit(1); }
