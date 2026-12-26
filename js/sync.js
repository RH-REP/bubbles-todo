/* サーバーと記録を合わせる（2026-10-23。利用者の指示：複数の端末から同じ記録を使う）。

   ■ 繋がないとき
   設定でサーバーの住所を入れていなければ、何もしない。今までどおり
   localStorage だけで動く（GitHub Pages のお試し版はこれ）。

   ■ 繋いだとき
     1. GET  <住所>/api/data           … サーバーの記録と版（version）を取る
                                         （前に取った答えと同じなら、短い返事だけが返る。下の getData。2026-12-09 Issue #104）
     2. 手元の記録と合わせる（merge.js。記録ごとに新しいほうが残る。
        ただし手元とサーバーの両方が変えた todo は、最後に一致していたとき（base）と比べて欄ごとに合わせる。mergeState3）
        手元が変わるなら store に入れる（画面が描き直る）
     3. サーバーが変わるなら PUT <住所>/api/data { base: 版, data }
        その間に別の端末が書いていたら 409 が返るので、1. からやり直す
   合図: 起動したとき、保存したとき（少し待ってまとめる）、画面に戻ったとき、
   網が戻ったとき、それと開いている間は一定の間隔で（ほかの端末の書き換えを拾う）。

   サーバーに届かない間も、記録はふだんどおり localStorage に入る。
   届くようになったら、上の手順で合わせる（控えを別に持つ必要が無い）。

   ■ 住所と合言葉
   localStorage の 'bubble_todo_sync' に入れる。記録（bubble_todo_v1）とは別の箱で、
   サーバーへは送らない（端末ごとの設定なので）。合言葉は Authorization ヘッダで送る。

   ■ 個人と共有（2026-10-23）
   合言葉は2つ持てる。token は個人の記録、shareToken は共有の記録を開く鍵。
   いま開いている持ち主（store.space()）の合言葉だけを使う。
   サーバーは、その合言葉がどちらの置き場かを返す（space）。開いている持ち主と違えば送らない
   ——共有の合言葉を個人の欄に入れたとき、個人の記録を共有へ送らないため。
   共有は、合わせられた間だけ書ける。届かない・合言葉が無い間は store を読むだけにする。

   ■ 名前を付けた海（2026-11-02 Issue #4）
   「共有」は、名前を付けて複数作れる海の1つになった（js/spacelist.js）。
   どの海の記録かは X-Bubbles-Space で言う（合言葉でも）。鍵は次のとおり。
     持ち主の鍵 … 自分の合言葉（token）か、個人（me）に入れるパスキー。どの海にも入れる
     招かれた鍵 … 「共有」の合言葉（shareToken。前の版のまま）か、その海だけに入れるパスキー
   招かれた鍵で開いている海だけ、合わせられた間だけ書ける（前の版の共有と同じ）。
   作った海は、初めはこの端末だけのもの。繋いでいれば、持ち主の鍵でサーバーとも合わせる。
   海の一覧（名前・色）も POST /api/spaces でサーバーと合わせる（ほかの端末・招いた人に名前が届く）。

   ■ 個人は人ごと（2026-11-03 利用者の指示）
   パスキーの形では、個人（me）は「その鍵の人の個人」。人はサーバーに登録した順の番号（person）で、
   持ち主（どの海にも入れる鍵）は 1 番の人だけ。サーバーは GET /api/data で person と owner を返す。
   この端末が前に合わせた個人と番号が変わったら（サーバーでパスキーを移したとき）、
   手元の個人の箱をサーバーのものに入れ替える。前の中身は 'bubble_todo_v1_before_person_<時刻>' に残す。
   番号を覚える前の版で個人を合わせていた端末は、1 番（持ち主）の個人を合わせていたとみなす。

   ■ 記録の形の版（2026-11-10。共有の記録 v1.1 §6。利用者の指示「非互換性 update を通知するための機能」）
   記録は gantt_todo・diary も読み書きする。古い版の端末が新しい欄を知らずに落とすと、印が変わらないまま
   中身だけ消え、ほかの端末にも広がる。そこで、この版が分かる記録の形の版を SCHEMA で持ち、
   すべての要求に X-Bubbles-Schema で付ける。サーバーは受け付ける最も古い版（minSchema）を持ち、
     ・GET の応答の minSchema が SCHEMA より大きい → 合わせずに止める（サーバーの記録を古い読み方で読まない）
     ・PUT が 426 {"error":"upgrade","minSchema":n}  → 書かずに止める
   止めている間（状態 'outdated'）も、手元の記録はふだんどおり印つきで保存され、
   新しい版に入れ替わったあとの同期で入る。帯と [今すぐ更新] は js/schemaguard.js。
   互換性の無い変更を入れる手順は DEV_NOTES.md「記録の形の版」。

   ■ data の頂上の知らない欄
   サーバーの data（{doc, stamps}）の横に、この版の知らない欄があれば、そのまま残して PUT する。

   ■ 海域（2026-11-12 利用者の指示「複数の場所からつなげるように」。js/regions.js）
   繋ぐ先は、いま開いている海の海域の住所と鍵（海域ごとの箱。前の版からの海域は 'bubble_todo_sync' のまま）。
   「この端末だけ」の海域の海は送らない。サーバーへ言う海の ID は、個人ならどの海域でも 'me'。
   海の一覧は、その海域の海だけを送り、届いた海をその海域の海にする（海域の ID はサーバーへ送らない）。 */

import { store } from './store.js';
import { mergeState3, sameStamps } from './merge.js';
import { mergeSeas, seaName } from './spacelist.js';
import { regionOfSpace, defaultRegionId, findRegion, confKeyOf, isPersonal, serverSpace, entriesOf, regionConf } from './regions.js';
import { applyServerSeas } from './oneserver.js';
import { myRole } from './me.js';

const PUSH_DELAY = 1500;      /* 保存してから送るまで。続けて打っている間はまとめる */
const POLL_MS = 20000;        /* 開いている間、ほかの端末の書き換えを見に行く間隔 */
const RETRY_MAX = 60000;      /* 届かないとき、見に行く間隔をここまで延ばす */
/* 1 回の要求を待つ上限（2026-12-26 Issue #111）。返事の来ないまま止まった要求が 1 つあると、syncNow の running が立ったままになり、
   読み直すまで同期が止まっていた。遅い回線で 4MB を送る分を見て長めにする。打ち切った書き込みがサーバーに届いていても、次の回で合わさる */
const CALL_MS = 120000;
/* この版が分かる記録の形の版。互換性の無い変更を入れたら1つ上げる（DEV_NOTES.md「記録の形の版」）。
   版 2（2026-11-24）: doc.projects（プロジェクトの記録。印 project:<id>・order:project）と、todo の project にプロジェクトの id（p_）。
   版 1 の端末はプロジェクトの記録を記録ごとに合わせず、todo の project の p_ を読み込みで落とす */
export const SCHEMA = 2;
/* 古い版だと断られている間、見に行く間隔（新しい版が配られる・サーバーが戻すのを待つ） */
const OUTDATED_POLL = 5 * 60000;

/* 自分の機械の中の住所。http でも通す（checkUrl）。**readConf() より前に置く**——
   保存してある住所を読み込みの時点で確かめるので、後ろに置くと const の手前で読んで落ち、
   設定ごと捨てていた（2026-10-23。http://127.0.0.1 の住所が、読み直すたびに消えた） */
const LOOPBACK = ['localhost', '127.0.0.1', '[::1]'];
const SPACE = store.space();
/* 海域（js/regions.js）。開いている海の海域の住所と鍵を使う */
const REGION = regionOfSpace(SPACE) || defaultRegionId();
const REGION_INFO = findRegion(REGION);
const CONF_KEY = confKeyOf(REGION);                   /* 「この端末だけ」なら ''（繋がない） */
const PERSONAL = isPersonal(SPACE);                   /* 個人の海か（どの海域の個人でも） */
const SRV = serverSpace(SPACE);                       /* サーバーに言う海の ID（個人は 'me'） */
const SEEN_KEY = 'bubble_todo_sync_seen_' + SPACE;   /* 最後に合わせた時刻（「15:30 に見たもの」） */
/* 最後にサーバーと一致していたときの todo（3 方向の合わせの base。js/merge.js の mergeState3。2026-11-26）。
   海ごとの箱で、端末の中だけに置く（記録の中には入れない・サーバーへは送らない）。
   形は { v: 1, todos: [...] }。無い・読めないときは、今までどおり記録ごとに新しいほうを残す */
const BASE_KEY = 'bubble_todo_sync_base_' + SPACE;
/* 個人を最後に合わせた人の番号（パスキーの形）。前の版からの海域は前の箱のまま */
const PERSON_KEY = (!REGION_INFO || REGION_INFO.legacyConf) ? 'bubble_todo_sync_person' : 'bubble_todo_sync_person_' + REGION;
const OWNER_PERSON = 1;
let conf = readConf();
let status = { state: ready() ? 'idle' : 'off', at: null, message: '' };
const listeners = new Set();
let running = false;
let again = false;
let timer = null;
let failures = 0;
/* 古い版だと断られて同期を止めている間は { minSchema }。それ以外は null（js/schemaguard.js が帯を出す） */
let outdated = null;

function readConf() {
  if (!CONF_KEY) return blankConf();   /* この端末だけの海域 */
  try {
    const o = JSON.parse(localStorage.getItem(CONF_KEY) || 'null');
    if (o && typeof o.url === 'string') {
      /* 前の版で保存した外への http の住所は、読み込みで捨てる（送らない） */
      const url = normalizeUrl(o.url) || '';
      return Object.assign(blankConf(), {
        url, token: String(o.token || ''), shareToken: String(o.shareToken || ''),
        session: String(o.session || ''), sessionSpaces: Array.isArray(o.sessionSpaces) ? o.sessionSpaces : [],
        sessionExpires: Number(o.sessionExpires) || 0, sessionName: String(o.sessionName || ''),
        sessionOwner: typeof o.sessionOwner === 'boolean' ? o.sessionOwner : null,
        /* 利用者の番号と名前（userOf）。読まずに saveConf すると、保存からも落ちる（2026-12-26 Issue #111） */
        sessionUser: String(o.sessionUser || ''), sessionUserName: String(o.sessionUserName || ''),
      });
    }
  } catch (e) { /* 読めなければ繋がない */ }
  return blankConf();
}
function blankConf() {
  return { url: '', token: '', shareToken: '', session: '', sessionSpaces: [], sessionExpires: 0, sessionName: '',
    sessionOwner: null, sessionUser: '', sessionUserName: '' };
}
function saveConf() {
  if (!CONF_KEY) return;
  try {
    if (conf.url) localStorage.setItem(CONF_KEY, JSON.stringify(conf));
    else localStorage.removeItem(CONF_KEY);
  } catch (e) { /* 保存できなくても、開いている間は繋がる */ }
}

/* パスキーの通行証（2026-10-24。公開の形）。持っていて、期限内か */
function sessionLive() { return !!(conf.session && conf.sessionExpires * 1000 > Date.now()); }
/* 持ち主の鍵。どの海にも入れる（2026-11-02 Issue #4）。合言葉の形（手元の Mac）の自分の合言葉だけ。
   パスキーの形には持ち主はいない（2026-11-16 利用者の指示「全ての海に入れる人は直接的にはいない」。海の管理は VM で） */
function ownerKey() {
  if (!conf.session) return !!conf.token;
  return false;
}
/* いま開いている海の鍵。パスキーの通行証があればそれ、無ければ合言葉 */
function key() {
  if (conf.session) {
    if (!sessionLive()) return '';
    if (PERSONAL) return conf.sessionSpaces.indexOf('me') >= 0 ? conf.session : '';
    return (conf.sessionSpaces.indexOf(SPACE) >= 0 || ownerKey()) ? conf.session : '';
  }
  if (SPACE === 'share') return conf.token || conf.shareToken;
  return conf.token;
}
/* 繋ぐ先と鍵がそろっているか */
function ready() { return !!(conf.url && key()); }
/* 招かれた鍵で開いている海か（合わせられた間だけ書ける） */
function guest() { return !PERSONAL && ready() && !ownerKey(); }

/* 個人の番号が、この端末で前に合わせたものから変わったか。
   番号を覚える前の版で個人を合わせていた端末（SEEN はあるが PERSON が無い）は、1 番を合わせていた */
function personMoved(person) {
  let prev = null;
  try { prev = localStorage.getItem(PERSON_KEY); } catch (e) { /* 読めなければ覚えていない */ }
  if (prev !== null && prev !== '') return Number(prev) !== person;
  return person !== OWNER_PERSON && readSeen() !== null;
}
function rememberPerson(person) {
  try { localStorage.setItem(PERSON_KEY, String(person)); } catch (e) { /* 覚えられなくても動く */ }
}

function readBase() {
  try {
    const o = JSON.parse(localStorage.getItem(BASE_KEY) || 'null');
    return (o && o.v === 1 && Array.isArray(o.todos)) ? { todos: o.todos } : null;
  } catch (e) { return null; }
}
/* サーバーが持っている（PUT が通った・GET で同じだった）状態の todo を覚える。
   書けなければ消す（古い base で合わせるより、今までどおりのほうを取る） */
function writeBase(doc) {
  try {
    localStorage.setItem(BASE_KEY, JSON.stringify({ v: 1, todos: Array.isArray(doc && doc.todos) ? doc.todos : [] }));
  } catch (e) { dropBase(); }
}
function dropBase() {
  try { localStorage.removeItem(BASE_KEY); } catch (e) { /* 読めなければ使わない */ }
}
function readSeen() {
  try { const n = Number(localStorage.getItem(SEEN_KEY)); return Number.isFinite(n) && n > 0 ? n : null; } catch (e) { return null; }
}
function writeSeen(ms) {
  try { localStorage.setItem(SEEN_KEY, String(ms)); } catch (e) { /* 覚えられなくても動く */ }
}

/* 住所を整える。末尾の / を落とす。頭を省いたら https:// を補う。
   **外への http:// は受け付けない**（2026-10-23。合言葉と記録が暗号化されずに流れるため）。
   通すのは自分の機械の中（localhost・127.0.0.1・[::1]）だけ——開発と、エミュレーターの adb reverse 用。
   受け付けないときは null、http だから断ったときは 'http' を返す（画面が言い分けるため） */
export function checkUrl(raw) {
  let s = String(raw || '').trim();
  if (!s) return '';
  if (!/^[a-z]+:\/\//i.test(s)) s = 'https://' + s;
  let u;
  try { u = new URL(s); } catch (e) { return null; }
  if (u.protocol === 'http:' && LOOPBACK.indexOf(u.hostname) < 0) return 'http';
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  return (u.origin + u.pathname).replace(/\/+$/, '');
}
export function normalizeUrl(raw) {
  const u = checkUrl(raw);
  return u === 'http' ? null : u;
}

/* 招かれた海で、サーバーに長く届かないときは書けるようにする（2026-11-12 Issue #25 の返事「おすすめで」）。
   サーバーが止まったままだと、招かれた人は何も書けなくなるため。
   最後に合わせた時刻（SEEN）から GUEST_OFFLINE_MS 過ぎたら書ける。1度も合わせていない端末は読むだけのまま
   （手元に海の記録が無いので、書いても重ねる元が無い）。書いたものは、サーバーが戻ったとき・
   直の通信・控えのファイルで、ほかの記録と同じく「記録ごとに新しいほう」で合わさる */
export const GUEST_OFFLINE_MS = 24 * 60 * 60 * 1000;
/* 見るだけ（viewer）の海（2026-11-18）。書いても仲間に届かない（サーバーが 403）ので、画面から書けなくする */
function viewerLock() {
  try { return myRole(store.space()) === 'viewer'; } catch (e) { return false; }
}

function guestLocked(state) {
  if (!guest() || state === 'ok') return false;
  const seen = readSeen();
  return !(seen && Date.now() - seen >= GUEST_OFFLINE_MS);
}

function setStatus(state, message) {
  status = { state, at: Date.now(), message: message || '' };
  /* 招かれて入った海は、合わせられた直後だけ書ける。合わせている最中は前のまま。
     長く届かないときは書ける（guestLocked） */
  if (state !== 'syncing') store.setReadOnly(guestLocked(state) || viewerLock());
  listeners.forEach(fn => { try { fn(status); } catch (e) { /* 通知で落とさない */ } });
}

async function call(method, body, path = '/api/data', auth = key()) {
  const res = await fetch(conf.url + path, {
    method,
    headers: Object.assign(
      { Authorization: 'Bearer ' + auth },
      /* 持ち主の鍵はどの海にも効くので、どの海の記録かを言う */
      { 'X-Bubbles-Space': SRV },
      /* 記録の形の版。サーバーはこれが minSchema より古い（か無い）書き込みを 426 で断る */
      { 'X-Bubbles-Schema': String(SCHEMA) },
      body ? { 'Content-Type': 'application/json' } : {}),
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
    signal: (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) ? AbortSignal.timeout(CALL_MS) : undefined,
  });
  let json = null;
  try { json = await res.json(); } catch (e) { /* 中身が無い応答 */ }
  /* 答えの札（GET /api/data だけ。前の版のサーバーは付けない） */
  let tag = null;
  try { tag = (res.headers && typeof res.headers.get === 'function') ? res.headers.get('X-Bubbles-Tag') : null; } catch (e) { /* 読めなければ無いものとする */ }
  return { status: res.status, json, tag };
}

/* サーバーの記録を取る。変わっていなければ、丸ごと送り直させない（2026-12-09 Issue #104）。
   サーバーは答えに札（X-Bubbles-Tag。答えの本文の sha256）を付ける。前の答えを札と一緒にこのタブの中だけに覚え
   （localStorage には入れない）、次は ?have=<札> で言う。今の答えが同じなら {"same": true} だけが返るので、
   覚えた答えをそのまま使う——丸ごと受け取ったときと、あとの手順（合わせる・PUT）は 1 つも変わらない。
   覚えるのは受け取った直後の文字（あとの手順が中身を書き換えても、覚えは変わらない）。
   札を付けないサーバー（前の版）には ?have を送らず、今までどおり丸ごと取る */
let held = null;   /* { who, tag, text } */
async function getData() {
  const who = conf.url + '\n' + key();
  const mine = (held && held.who === who) ? held : null;
  const got = await call('GET', null, '/api/data' + (mine ? '?have=' + encodeURIComponent(mine.tag) : ''));
  if (got.status !== 200 || !got.json) return got;
  if (got.json.same === true) {
    if (mine && got.tag === mine.tag) {
      try { return { status: 200, json: JSON.parse(mine.text), tag: mine.tag }; } catch (e) { /* 覚えが読めない。下で取り直す */ }
    }
    held = null;
    if (!mine) return { status: 200, json: null, tag: null };   /* ?have を言っていないのに same。読めない応答として扱う */
    return getData();   /* 覚えと合わない。?have 無しで丸ごと取り直す（held が無いので 1 回で終わる） */
  }
  held = null;
  if (typeof got.tag === 'string' && /^[0-9a-f]{16,64}$/.test(got.tag)) {
    try { held = { who, tag: got.tag, text: JSON.stringify(got.json) }; } catch (e) { held = null; }
  }
  return got;
}

/* 古い版だと断られた。syncNow が状態 'outdated' にする */
function outdatedError(min) {
  const e = new Error('この app のバージョンが古いので、サーバーとのやりとりを止めた。更新すると、続きから同じ記録になる');
  e.outdated = true;
  e.minSchema = Number.isFinite(Number(min)) ? Number(min) : null;
  return e;
}

/* data の頂上の、この版の知らない欄（doc・stamps 以外）。そのまま残して PUT する */
function topExtras(data) {
  const out = {};
  if (!data || typeof data !== 'object' || Array.isArray(data)) return out;
  Object.keys(data).forEach(k => { if (k !== 'doc' && k !== 'stamps' && k !== '__proto__') out[k] = data[k]; });
  return out;
}

/* ログインの答えの利用者（2026-11-18）→ {sessionUser, sessionUserName}。前の版のサーバーは返さない */
function userOf(out) {
  const u = out && out.user;
  return (u && typeof u.id === 'string') ? { sessionUser: u.id, sessionUserName: String(u.name || '') } : {};
}

/* 1回合わせる。食い違い（409）なら3回までやり直す */
async function syncOnce() {
  for (let tries = 0; tries < 3; tries++) {
    const got = await getData();
    if (got.status === 401) throw new Error(conf.session ? 'パスキーで入り直す（ログインの期限が切れたか、取り消された）' : 'パスワードが違う');
    /* 2026-11-18: 仲間でない海は 403（招かれていないか、外された） */
    if (got.status === 403) throw new Error('この海の仲間ではない（招かれていないか、外された）');
    if (got.status === 429) {
      throw new Error(got.json && got.json.error === 'devices'
        ? '使っている端末が多い（' + (got.json.max || 3) + '台まで）。ほかの端末が30分使わなければ入れる'
        : '失敗が続いたので、しばらく断られている');
    }
    if (got.status !== 200 || !got.json) throw new Error('サーバーの応答が読めない（' + got.status + '）');
    /* 取り違えの見張り。前の版のサーバーは space を返さないので、そのときは個人だけ通す */
    const space = got.json.space || 'me';
    if (space !== SRV) {
      if (PERSONAL) throw new Error('これは「' + seaName(space) + '」のパスワード（自分のパスワードの欄に入っている）');
      if (space === 'me') throw new Error('サーバーがこの海を知らない（サーバーを新しくする）');
      throw new Error('これは「' + seaName(SPACE) + '」のパスワードではない');
    }
    /* 記録の形の版。サーバーがこの版より新しい形を求めるなら、合わせない（読み込みで欄を落とさないため）。
       前の版のサーバーは minSchema を返さないので、そのときは通す */
    const min = Number(got.json.minSchema);
    if (Number.isFinite(min) && min > SCHEMA) throw outdatedError(min);
    const version = Number(got.json.version) || 0;
    const remote = got.json.data && got.json.data.doc ? got.json.data : null;
    const extras = topExtras(got.json.data);

    /* 持ち主か（サーバーが言う。パスキーを移すと変わる） */
    if (conf.session && typeof got.json.owner === 'boolean' && got.json.owner !== conf.sessionOwner) {
      conf.sessionOwner = got.json.owner;
      saveConf();
    }
    /* 個人の番号が変わった（サーバーでパスキーをほかの人の個人へ移した）。
       手元の個人は前の人のものなので、合わせずにサーバーのものへ入れ替える（前の中身は控えに残す） */
    if (PERSONAL && conf.session && Number.isInteger(got.json.person)) {
      if (personMoved(got.json.person)) {
        try {
          localStorage.setItem('bubble_todo_v1_before_person_' + Date.now(), JSON.stringify(store.exportState()));
        } catch (e) { /* 控えが入らなくても、前の人の記録をこの人の個人へ送らないほうを取る */ }
        store.applyState(remote || { doc: {}, stamps: {} });
        dropBase();   /* 前の人の個人と一致していた記録なので使わない */
      }
      rememberPerson(got.json.person);
    }

    /* ここから PUT まで、手元の状態は await を挟まずに読む
       （取りに行っている間に打った分も、合わせる相手に入る） */
    const local = store.exportState();
    /* 手元と相手の両方が変えた todo は、最後に一致していたとき（base）と比べて欄ごとに合わせる（2026-11-26） */
    const merged = remote ? mergeState3(readBase(), local, remote) : local;
    if (!sameStamps(merged.stamps, local.stamps)) store.applyState(merged);
    const mine = store.exportState();
    if (remote && sameStamps(mine.stamps, remote.stamps)) { writeBase(mine.doc); return; }   /* もう同じ */
    /* 見るだけ（viewer）の海は送らない（PUT は 403。2026-12-05 Issue #102）。画面からは書けないが、
       日の切り替え・長期保留の戻りは読むだけでも走るので、手元の印だけ新しくなるのはふつうに起きる。
       そのたびに 403 で「つながっていない」になり、やり直しを続けていた */
    if (viewerLock()) return;

    const put = await call('PUT', { base: version, data: Object.assign({}, extras, mine) });
    if (put.status === 200) { writeBase(mine.doc); return; }
    if (put.status === 409) continue;          /* 間に別の端末が書いた。取り直す */
    if (put.status === 426) throw outdatedError(put.json && put.json.minSchema);   /* この版は古い。書かない */
    if (put.status === 401) throw new Error('パスワードが違う');
    /* 2026-11-18: 見るだけ（viewer）の海には書けない。この端末の変更はこの端末にだけ残る */
    if (put.status === 403) throw new Error('見るだけの海なので、この端末の変更はサーバーに送らない');
    /* 記録が受け取る大きさの上限（server.py の MAX_BODY・前段の Caddy。4MB）を超えた（2026-12-16 Issue #107）。
       前は「サーバーに書けなかった（413）」で、理由が読めなかった。この端末の記録はそのまま残る */
    if (put.status === 413) throw new Error('記録が大きすぎて、サーバーに送れない（1つの海で 4MB まで）。この端末の記録は残っている');
    throw new Error('サーバーに書けなかった（' + put.status + '）');
  }
  throw new Error('ほかの端末と書き込みが重なり続けた');
}

/* 海の一覧（名前・色）をサーバーと合わせる（2026-11-02 Issue #4）。
   鍵は持ち主の鍵か、招かれた鍵のどちらか。持ち主の鍵なら手元の書き換えもサーバーへ届き、
   招かれた鍵ならサーバーは自分の入れる海だけを返す（書き換えは届かない）。
   前の版のサーバー（404）や届かないときは黙って見送る（記録を合わせるのは止めない） */
const seaListeners = new Set();
function anyKey() {
  if (conf.session) return sessionLive() ? conf.session : '';
  return conf.token || conf.shareToken;
}
export async function syncSeas() {
  const k = anyKey();
  if (!conf.url || !k) return false;
  try {
    /* この海域の海だけを送る。海域の ID はこの端末だけのものなので外す */
    const mine = entriesOf(REGION).map(e => { const o = Object.assign({}, e); delete o.region; return o; });
    const got = await call('POST', { spaces: mine }, '/api/spaces', k);
    if (got.status !== 200 || !got.json || !Array.isArray(got.json.spaces)) return false;
    let changed;
    if (conf.session) {
      /* パスキーの形: 入れる海と入れる置き場を受け取る（js/oneserver.js。VM で足した海・入れた海がここで届く） */
      changed = applyServerSeas(REGION, got.json);
      if (Array.isArray(got.json.access)) conf.sessionSpaces = got.json.access.slice();
    } else {
      changed = mergeSeas(got.json.spaces, REGION);
    }
    if (changed) seaListeners.forEach(fn => { try { fn(); } catch (e) { /* 通知で落とさない */ } });
    return true;
  } catch (e) { return false; }
}

/* 合わせる。走っている最中に呼ばれたら、終わってからもう1回だけ走る */
export async function syncNow() {
  if (!ready()) return false;
  if (running) { again = true; return false; }
  running = true;
  setStatus('syncing');
  let ok = false;
  try {
    await syncOnce();
    await syncSeas();
    failures = 0;
    ok = true;
    outdated = null;
    writeSeen(Date.now());
    setStatus('ok');
  } catch (e) {
    if (e && e.outdated) {
      outdated = { minSchema: e.minSchema };
      setStatus('outdated', e.message);
    } else {
      failures++;
      /* fetch が投げる TypeError は「網に出られなかった」、TimeoutError・AbortError は CALL_MS で打ち切った（文言はブラウザの英語）。字は揃える */
      setStatus('error', (e instanceof TypeError || !e || !e.message || e.name === 'TimeoutError' || e.name === 'AbortError') ? 'サーバーに届かない' : e.message);
    }
  } finally {
    running = false;
  }
  /* 古い版で止めている間は、保存のたびに見に行かない（書けないので） */
  if (again && !outdated) { again = false; return syncNow(); }
  again = false;
  schedule(ok ? POLL_MS : outdated ? OUTDATED_POLL : Math.min(RETRY_MAX, 3000 * 2 ** Math.min(failures, 5)));
  return ok;
}

function schedule(ms) {
  clearTimeout(timer);
  if (!ready()) return;
  timer = setTimeout(() => {
    /* 見えていない間は見に行かない（画面に戻ったときに走る） */
    if (typeof document !== 'undefined' && document.hidden) return;
    syncNow();
  }, ms);
}

export const sync = {
  config() {
    return { url: conf.url, token: conf.token, shareToken: conf.shareToken,
      passkey: conf.session ? { name: conf.sessionName, spaces: conf.sessionSpaces.slice(), expires: conf.sessionExpires,
        valid: conf.sessionExpires * 1000 > Date.now(), owner: ownerKey() } : null };
  },

  /* パスキーで入ったあと（passkey.js の結果 {session, expires, spaces, name}）。合言葉は捨てる */
  usePasskeySession(url, out) {
    const u = normalizeUrl(url);
    if (!u || !out || !out.session) return false;
    conf = Object.assign(blankConf(), { url: u, session: String(out.session), sessionSpaces: out.spaces || [],
      sessionExpires: Number(out.expires) || 0, sessionName: String(out.name || ''),
      sessionOwner: typeof out.owner === 'boolean' ? out.owner : null, ...userOf(out) });
    saveConf();
    clearTimeout(timer);
    failures = 0;
    outdated = null;   /* 繋ぎ直したら、もう一度確かめる */
    syncSeas();
    if (!ready()) { setStatus('off'); return true; }
    setStatus('idle');
    syncNow();
    return true;
  },

  /* パスキーの通行証を捨てる（住所は残す）。サーバーへの取り消しは passkey.js の logoutPasskey */
  dropPasskeySession() {
    const old = conf.session;
    conf = Object.assign(conf, { session: '', sessionSpaces: [], sessionExpires: 0, sessionName: '', sessionOwner: null,
      sessionUser: '', sessionUserName: '' });
    saveConf();
    clearTimeout(timer);
    setStatus('off');
    return old;
  },
  /* 引っ越しのファイルに入れる鍵（Issue #19）。パスキーの形は通行証（引っ越しの鍵を作るためだけに使い、
     ファイルには入れない）、合言葉の形は合言葉。繋いでいなければ null */
  moveSecrets() {
    if (!conf.url) return null;
    if (conf.session) return { url: conf.url, session: sessionLive() ? conf.session : '' };
    return { url: conf.url, token: conf.token, shareToken: conf.shareToken };
  },
  status() { return status; },
  /* 古い版だと断られて同期を止めているなら { minSchema }（分からなければ null）。止めていなければ null */
  outdated() { return outdated ? Object.assign({}, outdated) : null; },
  /* いま開いている海 */
  space() { return SPACE; },
  /* いま開いている海の海域 { id, name, kind }（js/regions.js） */
  region() { return REGION_INFO ? { id: REGION_INFO.id, name: REGION_INFO.name, kind: REGION_INFO.kind } : { id: REGION, name: '', kind: 'local' }; },
  /* ほかの海域の住所と合言葉を決める（設定の海域の歯車から）。開いている海の海域なら configure と同じ。
     パスキーの通行証は、その海域の海を開いてから入る（ここでは扱わない） */
  /* token を省くと、今の合言葉を残す（住所だけ直すとき） */
  configureRegion(rid, url, token, shareToken) {
    if (rid === REGION) return sync.configure(url, token === undefined ? conf.token : token, shareToken);
    const key = confKeyOf(rid);
    if (!key) return false;
    const u = normalizeUrl(url);
    if (u === null) return false;
    const prev = regionConf(rid) || {};
    try {
      if (!u) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify({ url: u, token: String((token === undefined ? prev.token : token) || '').trim(),
        shareToken: shareToken === undefined ? String(prev.shareToken || '') : String(shareToken || '').trim() }));
    } catch (e) { return false; }
    return true;
  },
  /* ほかの海域の引っ越しの鍵（段2。引っ越しのファイルに海域ごとの鍵を入れる）。moveSecrets と同じ形。
     開いている海の海域なら moveSecrets と同じ。住所が無ければ null */
  moveSecretsOf(rid) {
    if (rid === REGION) return sync.moveSecrets();
    const c = regionConf(rid);
    if (!c || !c.url) return null;
    if (c.session) return { url: String(c.url), session: Number(c.sessionExpires) * 1000 > Date.now() ? String(c.session) : '' };
    return { url: String(c.url), token: String(c.token || ''), shareToken: String(c.shareToken || '') };
  },
  /* ほかの海域でパスキーを登録したあと（引っ越しのファイルから戻したとき）。その海域の箱に通行証を書く */
  usePasskeySessionRegion(rid, url, out) {
    if (rid === REGION) return sync.usePasskeySession(url, out);
    const key = confKeyOf(rid);
    const u = normalizeUrl(url);
    if (!key || !u || !out || !out.session) return false;
    try {
      localStorage.setItem(key, JSON.stringify(Object.assign(blankConf(), { url: u, session: String(out.session),
        sessionSpaces: out.spaces || [], sessionExpires: Number(out.expires) || 0, sessionName: String(out.name || ''),
        sessionOwner: typeof out.owner === 'boolean' ? out.owner : null, ...userOf(out) })));
    } catch (e) { return false; }
    return true;
  },
  /* 海域の繋ぎ先の要約（歯車に出す）。鍵の値は出さない */
  regionSummary(rid) {
    const c = rid === REGION ? conf : (regionConf(rid) || {});
    return { url: String(c.url || ''), token: !!c.token, shareToken: !!c.shareToken,
      passkey: !!c.session, passkeyName: String(c.sessionName || ''),
      passkeyValid: !!(c.session && Number(c.sessionExpires) * 1000 > Date.now()) };
  },
  ready,
  /* まだ送っていない泡の数（2026-11-18「個人はオフラインでも使える」）。最後に合わせた時刻より新しい印の泡。
     合わせていない間（オフライン・ログインしていない）に書いた分。つながって合わせると 0 に戻る */
  pending() {
    /* 前は store.exportState()（記録を丸ごと写す）で数えていた。js/space.js の paint は画面の中が変わるたびに呼ぶので、
       つながっていない間だけ、起動と動きが重くなっていた（2026-12-24 Issue #109 の返事「ネット繋がってない時だけ、起動遅くなる」） */
    try { return store.newerTodoCount(readSeen() || 0); } catch (e) { return 0; }
  },
  /* 読むだけかを決め直す（2026-11-18。/api/me で役割が変わったとき。js/app.js・seapanel.js） */
  relock() { store.setReadOnly((status.state !== 'syncing' && guestLocked(status.state)) || viewerLock()); },
  /* 持ち主の鍵（どの海にも入れる）を持っているか */
  owner: ownerKey,
  /* 海の一覧をサーバーと合わせる。一覧が変わったら onSeas の相手に知らせる */
  syncSeas,
  onSeas(fn) { seaListeners.add(fn); return () => seaListeners.delete(fn); },
  /* 最後に合わせた時刻（epoch ms）。まだなら null。開き直しても残る */
  seenAt() { return readSeen(); },
  on(fn) { listeners.add(fn); return () => listeners.delete(fn); },

  /* 繋ぐ先を決める。url を空にすると繋がない（記録は手元に残る）。
     shareToken を省くと、今の共有の合言葉をそのまま残す */
  configure(url, token, shareToken) {
    if (!CONF_KEY) return false;   /* この端末だけの海域には繋がない（サーバーは海域を足して使う） */
    const u = normalizeUrl(url);
    if (u === null) return false;
    conf = Object.assign(blankConf(), {
      url: u, token: String(token || '').trim(),
      shareToken: shareToken === undefined ? conf.shareToken : String(shareToken || '').trim(),
    });
    saveConf();
    clearTimeout(timer);
    failures = 0;
    outdated = null;   /* 繋ぎ直したら、もう一度確かめる */
    if (!ready()) { syncSeas(); setStatus('off'); return true; }
    setStatus('idle');
    syncNow();
    return true;
  },

  syncNow,
};

/* 起動。保存のたびに少し待って送る。画面に戻ったとき・網が戻ったときにも合わせる */
store.onPersist(() => {
  if (outdated) return;   /* 古い版で止めている間は送らない（手元の印は残り、入れ替わったあとの同期で入る） */
  if (ready() && !running) schedule(PUSH_DELAY); else if (running) again = true;
});
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => syncNow());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) syncNow(); });
}
/* 招かれて入った海は、合わせるまでは読むだけ（最後に合わせてから長く経っていれば書ける） */
if (guest() || viewerLock()) store.setReadOnly(guestLocked('idle') || viewerLock());
if (ready()) syncNow();
else syncSeas();   /* この海の鍵が無くても、入れる海の一覧は取りに行く（招かれた人が海を知るため） */
