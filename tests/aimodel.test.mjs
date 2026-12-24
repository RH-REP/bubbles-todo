/* AI のモデルの版を固定しない（js/ai.js の pickModel。2026-12-24）。素の Node だけ。返事は全部偽物で、外へは送らない。

     node tests/aimodel.test.mjs */

import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = {
  getItem: k => (mem.has(String(k)) ? mem.get(String(k)) : null),
  setItem(k, v) { mem.set(String(k), String(v)); },
  removeItem(k) { mem.delete(String(k)); },
  key: i => Array.from(mem.keys())[i] ?? null,
  get length() { return mem.size; },
};
const AI_URL = new URL('../js/ai.js', import.meta.url).href;
const realNow = Date.now;
let clock = realNow();
Date.now = () => clock;

let pass = 0;
const failed = [];
async function test(name, fn) {
  try { mem.clear(); clock = realNow(); await fn(); pass++; console.log('ok   - ' + name); } catch (e) {
    failed.push(name);
    console.log('FAIL - ' + name + '\n' + String((e && e.stack) || e).split('\n').slice(0, 6).join('\n'));
  }
}

/* 偽の会社。list = 一覧の答え（配列）か、投げる・断る関数。送った中身を sent に、一覧の要求を lists に積む */
let n = 0;
async function setup(provider, list, answer = {}) {
  const ai = await import(AI_URL + '?m=' + (++n));
  const net = { list, answer, sent: [], lists: [] };
  globalThis.fetch = async (url, init) => {
    if (init.method === 'GET') {
      net.lists.push({ url: String(url), headers: init.headers });
      if (typeof net.list === 'function') return net.list();
      return { ok: true, json: async () => ({ data: net.list }) };
    }
    const body = JSON.parse(init.body);
    net.sent.push(body.model || String(url));
    return { ok: true, json: async () => Object.assign({ model: body.model, content: [{ type: 'text', text: 'x' }],
      stop_reason: 'end_turn', choices: [{ message: { content: 'x' } }] }, net.answer) };
  };
  ai.setProvider(provider);
  ai.setKey('KEY-SECRET');
  return { ai, net };
}
const claude = (id, line, more) => Object.assign({ type: 'model', id, line, lifecycle: 'active' }, more);
const CLAUDE = [
  claude('claude-opus-5-6', 'opus'), claude('claude-sonnet-5-6', 'sonnet'), claude('claude-haiku-5-5', 'haiku'),
  claude('claude-fable-5-2', 'fable'), claude('claude-opus-5-5', 'opus'), claude('claude-haiku-4-5-20251001', 'haiku'),
];
const gpt = (id, more) => Object.assign({ object: 'model', id, created: 1686935002 }, more);

await test('Claude: 新しい版が一覧に増えたら、次に一覧を取ったときからそれで送る', async () => {
  const { ai, net } = await setup('anthropic', CLAUDE);
  await ai.ask('s', [{ role: 'user', content: 'q' }]);
  net.list = [claude('claude-opus-5-10', 'opus')].concat(CLAUDE);
  await ai.ask('s', [{ role: 'user', content: 'q' }]);
  assert.deepEqual(net.sent, ['claude-opus-5-6', 'claude-opus-5-6']);
  assert.equal(net.lists.length, 1, '一覧は毎回取らない');
  clock += 25 * 60 * 60 * 1000;
  await ai.askWithSearchFull('s', 'u');
  assert.equal(net.sent[2], 'claude-opus-5-10', '5.10 は 5.6 より新しい（字の順で比べない）');
  assert.equal(net.lists.length, 2);
});

await test('Claude: 系統の違うもの・試作・やめる予定のものを選ばない。line の欄が無くても選べる', async () => {
  const { ai } = await setup('anthropic', []);
  const list = [claude('claude-opus-7-preview', 'opus'), claude('claude-opus-6-fast', 'opus'), claude('claude-opus-6', 'mythos'),
    claude('claude-opus-5-9', 'opus', { lifecycle: 'deprecated' }), claude('claude-fable-9', 'fable')].concat(CLAUDE);
  assert.equal(ai.newestIn('anthropic', 'opus', list), 'claude-opus-5-6');
  assert.equal(ai.newestIn('anthropic', 'haiku', list), 'claude-haiku-5-5');
  assert.equal(ai.newestIn('anthropic', 'opus', CLAUDE.map(m => ({ id: m.id }))), 'claude-opus-5-6');
  assert.equal(ai.newestIn('anthropic', 'haiku', [claude('claude-haiku-4-5-20251001', 'haiku')]), 'claude-haiku-4-5-20251001');
  assert.equal(ai.newestIn('anthropic', 'opus', [claude('claude-opus-4-20250514', 'opus'), claude('claude-opus-4-5-20251101', 'opus')]),
    'claude-opus-4-5-20251101', '日付を版の番号と読まない');
  assert.equal(ai.newestIn('anthropic', 'opus', [null, {}, { id: 3 }]), '');
});

await test('OpenAI: Sol と Terra の新しい版を選び、ほかの系統・画像・音声・日付つき・試作・止まったものを選ばない', async () => {
  const list = [gpt('gpt-9-astra'), gpt('gpt-6.10-sol'), gpt('gpt-6.2-sol'), gpt('gpt-7-sol-preview'), gpt('gpt-7-sol-2027-01-01'),
    gpt('gpt-8-sol', { shutdown_date: '2020-01-01' }), gpt('gpt-audio-9'), gpt('gpt-image-9'), gpt('gpt-realtime-9'), gpt('chat-latest'),
    gpt('gpt-6.1-terra', { shutdown_date: null }), gpt('gpt-5.6-terra'), gpt('gpt-5.4-mini')];
  const { ai, net } = await setup('openai', list);
  await ai.askFull('s', 'u');
  ai.setModel('terra');
  await ai.askFull('s', 'u');
  assert.deepEqual(net.sent, ['gpt-6.10-sol', 'gpt-6.1-terra']);
  assert.equal(net.lists.length, 1, '1 回の一覧で全部の系統を覚える');
});

await test('一覧が取れなくても送る（つながらない・断られる・壊れた答え）。控えで送り、すぐには取り直さない', async () => {
  const bad = [() => { throw new TypeError('Failed to fetch'); }, () => ({ ok: false, status: 403 }),
    () => ({ ok: true, json: async () => ({}) }), () => ({ ok: true, json: async () => { throw new Error('x'); } })];
  for (const b of bad) {
    for (const [p, spare] of [['anthropic', 'claude-opus-5-6'], ['openai', 'gpt-6.2-sol']]) {
      mem.clear();
      const { ai, net } = await setup(p, b);
      assert.equal((await ai.ask('s', [{ role: 'user', content: 'q' }])).text, 'x');
      await ai.ask('s', [{ role: 'user', content: 'q' }]);
      assert.deepEqual(net.sent, [spare, spare]);
      assert.equal(net.lists.length, 1);
    }
  }
});

await test('一覧が取れないときは、控えより前に覚えた名前を使う', async () => {
  const { ai, net } = await setup('anthropic', [claude('claude-opus-6', 'opus')]);
  await ai.askFull('s', 'u');
  clock += 25 * 60 * 60 * 1000;
  net.list = () => { throw new TypeError('offline'); };
  await ai.askFull('s', 'u');
  assert.deepEqual(net.sent, ['claude-opus-6', 'claude-opus-6']);
  assert.equal(net.lists.length, 2);
});

await test('前に保存した版つきの名前は、同じ系統として読む。手で入れた名前はそのまま送る', async () => {
  const cases = [['anthropic', '', { 'claude-haiku-5-5': 'haiku', 'claude-sonnet-5-5': 'sonnet', 'claude-opus-5-5': 'opus' }],
    ['openai', '_openai', { 'gpt-5': 'sol', 'gpt-5-mini': 'terra' }],
    ['gemini', '_gemini', { 'gemini-2.5-pro': 'pro', 'gemini-2.5-flash': 'flash' }]];
  const { ai } = await setup('anthropic', CLAUDE);
  cases.forEach(([p, suffix, names]) => Object.entries(names).forEach(([old, line]) => {
    localStorage.setItem('bubble_todo_ai_model' + suffix, old);
    assert.deepEqual(ai.getModelChoice(p), { id: line, custom: false }, old);
  }));
  const b = await setup('anthropic', CLAUDE);
  localStorage.setItem('bubble_todo_ai_model', 'claude-sonnet-5-5');
  await b.ai.askFull('s', 'u');
  b.ai.setCustomModel('claude-opus-5-5');
  await b.ai.askFull('s', 'u');
  assert.deepEqual(b.net.sent, ['claude-sonnet-5-6', 'claude-opus-5-5']);
});

await test('Gemini: 公式の別名で送り、一覧は取らない。前に答えたモデルは返事の modelVersion', async () => {
  const { ai, net } = await setup('gemini', [], { modelVersion: 'gemini-9-x', candidates: [{ content: { parts: [{ text: 'x' }] } }] });
  assert.equal(ai.lastUsedModel(), '');
  await ai.askFull('s', 'u');
  assert.match(net.sent[0], /\/models\/gemini-pro-latest:generateContent$/);
  assert.equal(net.lists.length, 0);
  assert.equal(ai.lastUsedModel(), 'gemini-9-x');
  ai.setModel('flash');
  assert.equal(ai.lastUsedModel(), '', '系統ごとに覚える');
});

await test('一覧の要求: 会社の住所だけへ、キーはヘッダーだけ。覚えるものにキーを入れない。キーを替えたら取り直す', async () => {
  for (const [p, url] of [['anthropic', 'https://api.anthropic.com/v1/models?limit=1000'], ['openai', 'https://api.openai.com/v1/models']]) {
    mem.clear();
    const { ai, net } = await setup(p, CLAUDE);
    await ai.askFull('s', 'u');
    assert.equal(net.lists[0].url, url);
    assert.ok(JSON.stringify(net.lists[0].headers).includes('KEY-SECRET'));
    if (p === 'anthropic') assert.equal(net.lists[0].headers['anthropic-dangerous-direct-browser-access'], 'true');
    assert.ok(!localStorage.getItem('bubble_todo_ai_models').includes('KEY-SECRET'));
    ai.setKey('KEY-SECRET-2');
    await ai.askFull('s', 'u');
    assert.equal(net.lists.length, 2);
  }
});

await test('画面の字に版の番号を書かない。既定は変えない', async () => {
  const { ai } = await setup('anthropic', []);
  Object.values(ai.PROVIDERS).forEach(P => P.models.forEach(m => assert.ok(!/\d/.test(m.label), m.label)));
  assert.deepEqual(Object.values(ai.PROVIDERS).map(P => P.defaultModel), ['opus', 'sol', 'pro']);
});

console.log('');
console.log(`${pass} passed, ${failed.length} failed`);
if (failed.length) process.exit(1);
