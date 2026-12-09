/* 変わっていない記録を丸ごと取り直さないこと（js/sync.js の getData。2026-12-09 Issue #104）を確かめるテスト。

     node tests/sync-have.test.mjs

   サーバーは答えに札（X-Bubbles-Tag）を付け、端末が ?have=<札> で言った札が今の答えと同じなら {"same": true} だけを返す。
   端末は覚えた答えを使い、丸ごと受け取ったときと同じに合わせる・送る。
   サーバーは架空（fetch を差し替える）。どこにも繋がない。データはすべて架空。 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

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
let fakeNow = new Date(2026, 11, 9, 9, 0, 0, 0).getTime();
Date.now = () => fakeNow;
const tick = (ms = 60000) => { fakeNow += ms; };

let pass = 0;
const failed = [];
async function test(name, fn) {
  try { await fn(); pass++; console.log('ok   - ' + name); } catch (e) {
    failed.push(name);
    console.log('FAIL - ' + name);
    console.log(String((e && e.stack) || e).split('\n').slice(0, 6).map(l => '       ' + l).join('\n'));
  }
}

mem.set('bubble_todo_space', 'me');
mem.set('bubble_todo_sync', JSON.stringify({ url: 'https://bubbles.example.org', token: 'TOKEN', shareToken: '' }));

let server = { version: 0, data: null };
let puts = 0;
let tagged = true;          /* false にすると、札を付けない前の版のサーバーになる */
const gets = [];            /* GET ごとに { have: 言った札か null, same: 短い返事だったか } */
let open;
const gate = new Promise(r => { open = r; });
globalThis.fetch = async (url, init) => {
  await gate;
  const reply = (status, obj, tag) => ({
    status, json: async () => JSON.parse(JSON.stringify(obj)),
    headers: { get: (k) => (tag && k === 'X-Bubbles-Tag') ? tag : null },
  });
  if (url.endsWith('/api/spaces')) return reply(200, { spaces: [] });
  if (init.method === 'GET') {
    const m = /\?have=([0-9a-f]*)$/.exec(url);
    const body = { space: 'me', version: server.version, data: server.data, minSchema: 1 };
    if (!tagged) { gets.push({ have: m ? m[1] : null, same: false }); return reply(200, body); }
    const tag = createHash('sha256').update(JSON.stringify(body)).digest('hex').slice(0, 32);
    const same = !!(m && m[1] === tag);
    gets.push({ have: m ? m[1] : null, same });
    return reply(200, same ? { same: true } : body, tag);
  }
  const body = JSON.parse(init.body);
  if (body.base !== server.version) return reply(409, {});
  puts++;
  server = { version: server.version + 1, data: body.data };
  return reply(200, { version: server.version });
};

const { store } = await import(new URL('../js/store.js', import.meta.url).href);
const { sync } = await import(new URL('../js/sync.js', import.meta.url).href);

/* ほかの端末: todo を 1 つ直し、その todo の印を今にして置く */
function otherEdits(id, fn) {
  const data = JSON.parse(JSON.stringify(server.data));
  fn(data.doc.todos.find(x => x.id === id));
  data.stamps['todo:' + id] = [Date.now(), 1];
  server = { version: server.version + 1, data };
}
const texts = () => server.data.doc.todos.map(t => t.text).sort();

let id;
await test('変わっていなければ、2 回目からは札を言い、短い返事で済む（送り直しも PUT も無い）', async () => {
  id = store.add('架空の泡').id;
  open();
  for (let i = 0; i < 200 && sync.status().state !== 'ok'; i++) await new Promise(r => setTimeout(r, 5));
  assert.equal(await sync.syncNow(), true);   /* 自分の PUT のあとの答えを覚える */
  assert.equal(gets[0].have, null, '最初は札を言わない');
  const g = gets.length, p = puts;
  assert.equal(await sync.syncNow(), true);
  assert.equal(await sync.syncNow(), true);
  assert.deepEqual(gets.slice(g).map(x => x.same), [true, true]);
  assert.equal(puts, p);
  assert.equal(sync.status().state, 'ok');
  assert.deepEqual(store.all().map(t => t.text), ['架空の泡'], '手元は変わらない');
});

await test('ほかの端末が書いたら札が合わず、丸ごと届いて手元に入る', async () => {
  tick();
  otherEdits(id, t => { t.text = 'ほかの端末が直した'; });
  const g = gets.length;
  assert.equal(await sync.syncNow(), true);
  assert.ok(gets[g].have, '札は言う');
  assert.equal(gets[g].same, false, '変わっているので丸ごと');
  assert.equal(store.get(id).text, 'ほかの端末が直した');
});

await test('短い返事のあとに手元で書いた分は、覚えた答えと合わせてサーバーへ届く', async () => {
  assert.equal(await sync.syncNow(), true);
  tick();
  const id2 = store.add('手元で足した').id;
  const g = gets.length, p = puts;
  assert.equal(await sync.syncNow(), true);
  assert.equal(gets[g].same, true, 'サーバーは変わっていないので短い返事');
  assert.equal(puts, p + 1, '覚えた版を base にして 1 回で書ける');
  assert.deepEqual(texts(), ['ほかの端末が直した', '手元で足した']);
  assert.ok(store.get(id2));
});

await test('短い返事のあとの PUT が 409 でも、取り直して両方が残る', async () => {
  assert.equal(await sync.syncNow(), true);
  assert.equal(await sync.syncNow(), true);
  tick();
  const id3 = store.add('手元の 3 つ目').id;
  /* 端末が GET（短い返事）を受け取ったあと、PUT の前にほかの端末が書く */
  const realFetch = globalThis.fetch;
  let raced = false;
  globalThis.fetch = async (url, init) => {
    if (init.method === 'PUT' && !raced) { raced = true; tick(1); otherEdits(id, t => { t.text = '間に書いた'; }); }
    return realFetch(url, init);
  };
  try { assert.equal(await sync.syncNow(), true); } finally { globalThis.fetch = realFetch; }
  assert.ok(raced);
  assert.deepEqual(texts(), ['手元で足した', '手元の 3 つ目', '間に書いた']);
  assert.equal(store.get(id).text, '間に書いた');
  assert.ok(store.get(id3));
});

await test('札を付けないサーバー（前の版）には札を言わず、今までどおり丸ごと取る', async () => {
  tagged = false;
  assert.equal(await sync.syncNow(), true);   /* 覚えた札を言うが、丸ごと返る。札が無いので覚えを捨てる */
  const g = gets.length;
  assert.equal(await sync.syncNow(), true);
  assert.equal(await sync.syncNow(), true);
  assert.deepEqual(gets.slice(g).map(x => x.have), [null, null]);
  tagged = true;
});

Date.now = REAL_NOW;
console.log(`\n${pass} passed, ${failed.length} failed`);
if (failed.length) process.exit(1);
process.exit(0);
