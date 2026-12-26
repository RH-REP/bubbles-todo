/* ログインの仕上げとログアウト（js/loginflow.js）が、画面を離れるときの保存で打ち消されないこと（2026-12-26 Issue #111）。
   素の Node と assert だけ。サーバーには繋がない（fetch はいつも失敗する）。データはすべて架空。

     node tests/loginflow.test.mjs

   海の画面は、離れるときに必ず store.flush()（メモリの記録を丸ごと箱へ書く）を呼ぶ。ここでは flush を直に呼んで真似る。 */

import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = {
  getItem(k) { const s = String(k); return mem.has(s) ? mem.get(s) : null; },
  setItem(k, v) { mem.set(String(k), String(v)); },
  removeItem(k) { mem.delete(String(k)); },
  clear() { mem.clear(); },
  key(i) { const ks = Array.from(mem.keys()); return i < ks.length ? ks[i] : null; },
  get length() { return mem.size; },
};
globalThis.fetch = async () => { throw new TypeError('offline'); };

/* 確かめの札（choose）の代わり。札が出たら、press の字のボタンを押す */
let press = '';
function node() {
  const n = {
    children: [], dataset: {}, style: {}, on: {}, textContent: '',
    appendChild(c) { n.children.push(c); return c; },
    addEventListener(k, f) { n.on[k] = f; },
    setAttribute() {}, remove() {}, focus() {}, querySelector: () => null,
  };
  return n;
}
function find(n, text) {
  if (n.on.click && n.textContent === text) return n;
  for (const c of n.children) { const hit = find(c, text); if (hit) return hit; }
  return null;
}
const body = node();
body.appendChild = (c) => { setTimeout(() => find(c, press).on.click({}), 0); return c; };
globalThis.document = { hidden: false, body, createElement: node, addEventListener() {}, removeEventListener() {} };

const todo = (id, text) => ({ id, text, createdAt: 1 });
const BOX = 'bubble_todo_v1';
mem.set('bubble_todo_regions', JSON.stringify([{ id: 'local' }, { id: 'r0', name: 'サーバー', legacyMe: true, legacyConf: true }]));
mem.set('bubble_todo_sync', JSON.stringify({ url: 'https://a.example' }));
mem.set('bubble_todo_space', 'me');
mem.set(BOX, JSON.stringify({ todos: [todo('s1', 'サーバーの泡')], stamps: { 'todo:s1': [10, 1] } }));
mem.set('bubble_todo_me_local_v1', JSON.stringify({ todos: [todo('l1', '端末の泡')], stamps: { 'todo:l1': [20, 1] } }));

const { store } = await import(new URL('../js/store.js', import.meta.url).href);
const { finishLogin, logoutFlow } = await import(new URL('../js/loginflow.js', import.meta.url).href);

let pass = 0;
const failed = [];
async function test(name, fn) {
  try { await fn(); pass++; console.log('ok   - ' + name); } catch (e) {
    failed.push(name);
    console.log('FAIL - ' + name);
    console.log(String((e && e.stack) || e).split('\n').slice(0, 6).map(l => '       ' + l).join('\n'));
  }
}
const texts = () => JSON.parse(mem.get(BOX)).todos.map(t => t.text).sort();

await test('ログインで合わせた「この端末だけ」の泡が、離れるときの保存のあとも残る', async () => {
  const r = await finishLogin('https://a.example', { session: 'S', expires: 9e9, spaces: ['me'], name: '端末', user: { id: 'u_aaaaaaaa', name: 'ゆき' } });
  assert.equal(r.reload, true);
  store.flush();
  assert.deepEqual(texts(), ['サーバーの泡', '端末の泡']);
  assert.equal(JSON.parse(mem.get('bubble_todo_sync')).sessionUserName, 'ゆき');
});

await test('ログアウトで「写しを残す」なら、箱はそのまま', async () => {
  /* 残す道だけを見る。通行証は次の試しのために戻す */
  const conf = mem.get('bubble_todo_sync');
  press = '写しを残す';
  assert.equal(await logoutFlow(true), true);
  store.flush();
  assert.deepEqual(texts(), ['サーバーの泡', '端末の泡']);
  mem.set('bubble_todo_sync', conf);
});

await test('ログアウトで「写しを消す」なら、離れるときの保存が書き戻さず、一致していた todo の写しも消える', async () => {
  mem.set('bubble_todo_sync_base_me', JSON.stringify({ v: 1, todos: [todo('s1', 'サーバーの泡')] }));
  press = '写しを消す';
  assert.equal(await logoutFlow(true), true);
  store.flush();
  assert.equal(mem.get(BOX), undefined);
  assert.equal(mem.get('bubble_todo_sync_base_me'), undefined);
});

console.log(`\n${pass} passed, ${failed.length} failed`);
process.exit(failed.length ? 1 : 0);
