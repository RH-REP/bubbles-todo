/* 同じ海を 2 つのタブで開いたときの取り込み（js/store.js の absorbBox。2026-12-05 Issue #103）のテスト。
   素の Node と assert だけで走る。データはすべて架空。

     node tests/tabs.test.mjs

   store.js を ?case=N で 2 回読むと、同じ箱（localStorage のスタブ）を見る別々の store になる（＝ 2 つのタブ）。
   ブラウザの storage の知らせは、箱の中身を absorbBox に渡すことで真似る。 */

import assert from 'node:assert/strict';

const KEY = 'bubble_todo_v1';
const STORE_URL = new URL('../js/store.js', import.meta.url).href;

const mem = new Map();
let writes = 0;
globalThis.localStorage = {
  getItem(k) { const s = String(k); return mem.has(s) ? mem.get(s) : null; },
  setItem(k, v) { writes++; mem.set(String(k), String(v)); },
  removeItem(k) { mem.delete(String(k)); },
  clear() { mem.clear(); },
  key(i) { const ks = Array.from(mem.keys()); return i < ks.length ? ks[i] : null; },
  get length() { return mem.size; },
};

const REAL_NOW = Date.now;
let fakeNow = null;
Date.now = () => (fakeNow === null ? REAL_NOW.call(Date) : fakeNow);
const NOW = new Date(2026, 11, 5, 10, 0, 0, 0).getTime();

let seq = 0;
async function openTab() {
  const mod = await import(`${STORE_URL}?tab=${++seq}`);
  return mod.store;
}
/* 空の箱から始める */
function reset() { mem.clear(); fakeNow = NOW; }
const box = () => localStorage.getItem(KEY);

let pass = 0;
const failed = [];
async function test(name, fn) {
  try { await fn(); pass++; console.log('ok   - ' + name); }
  catch (e) {
    failed.push(name);
    console.log('FAIL - ' + name);
    console.log(String((e && e.stack) || e).split('\n').slice(0, 6).map(l => '       ' + l).join('\n'));
  }
}

await test('取り込まなければ、もう片方の保存で足した泡が消える（直す前の不具合の再現）', async () => {
  reset();
  const A = await openTab(), B = await openTab();
  fakeNow = NOW + 1000;
  const t = A.add('架空の泡');
  fakeNow = NOW + 2000;
  B.flush();                                   /* タブ 2 を閉じるときの保存 */
  const C = await openTab();
  assert.equal(C.get(t.id), null);
});

await test('片方で足した泡がもう片方に出て、もう片方が保存しても消えない', async () => {
  reset();
  const A = await openTab(), B = await openTab();
  fakeNow = NOW + 1000;
  const t = A.add('架空の泡');
  let told = 0;
  B.on(() => { told++; });
  assert.equal(B.absorbBox(box()), true);
  assert.ok(told > 0);                          /* 画面に知らせる */
  assert.equal(B.get(t.id).text, '架空の泡');
  fakeNow = NOW + 2000;
  B.flush();
  const C = await openTab();
  assert.equal(C.get(t.id).text, '架空の泡');
});

await test('同じ印なら何もしない（書かない・知らせない）', async () => {
  reset();
  const A = await openTab(), B = await openTab();
  fakeNow = NOW + 1000;
  A.add('架空の泡');
  assert.equal(B.absorbBox(box()), true);
  const before = writes;
  let told = 0;
  B.on(() => { told++; });
  assert.equal(B.absorbBox(box()), false);
  assert.equal(A.absorbBox(box()), false);      /* 足したタブは、戻ってきた同じ中身では動かない */
  assert.equal(writes, before);
  assert.equal(told, 0);
});

await test('直した中身・消した印も、新しいほうが両方のタブに残る', async () => {
  reset();
  const A = await openTab();
  fakeNow = NOW + 1000;
  const x = A.add('架空の泡 x'), y = A.add('架空の泡 y'), z = A.add('架空の泡 z');
  const B = await openTab();                    /* 3 つとも持って始まる */
  fakeNow = NOW + 2000;
  A.setText(x.id, 'x を直した');
  A.remove(z.id);
  const fromA = box();
  fakeNow = NOW + 3000;
  B.setText(y.id, 'y を直した');                /* 箱はタブ 2 の古い写し（x は前のまま・z は残る）になる */
  assert.equal(B.absorbBox(fromA), true);
  assert.equal(B.get(x.id).text, 'x を直した');
  assert.equal(B.get(y.id).text, 'y を直した');
  assert.equal(B.get(z.id), null);
  assert.equal(A.absorbBox(box()), true);       /* タブ 2 が重ねて書いた箱を、タブ 1 が取り込む */
  assert.equal(A.get(x.id).text, 'x を直した');
  assert.equal(A.get(y.id).text, 'y を直した');
  assert.equal(A.get(z.id), null);
  assert.equal(B.absorbBox(box()), false);      /* 行ったり来たりしない */
  const C = await openTab();
  assert.equal(C.get(x.id).text, 'x を直した');
  assert.equal(C.get(y.id).text, 'y を直した');
  assert.equal(C.get(z.id), null);
});

await test('読めない中身・印の無い中身・消された箱は重ねない', async () => {
  reset();
  const A = await openTab();
  fakeNow = NOW + 1000;
  const t = A.add('架空の泡');
  const before = writes;
  for (const raw of [null, undefined, '', '{こわれた', '[]', '"文字"', 'null', '{"v":2,"todos":[]}', '{"v":2,"todos":[],"stamps":[]}']) {
    assert.equal(A.absorbBox(raw), false);
  }
  assert.equal(writes, before);
  assert.equal(A.get(t.id).text, '架空の泡');
});

console.log(`\n${pass} passed, ${failed.length} failed`);
if (failed.length) process.exit(1);
process.exit(0);
