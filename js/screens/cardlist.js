/* きっかけ／すきま に共通の「カードの一覧」画面（利用者の指示）

   もとは画面3「きっかけ」だけの実装だった。利用者の指示で
   すきまも同じUIにすることになったので、**アンカーに直に触っていたところを
   設定（CFG）ごしに呼ぶ形へ剥がした**。中身は1つ、設定が2つ。
   別々に書くと、片方だけ直したときに「基本的に同じUI」が崩れていく。

   カード（きっかけ＝アンカー / すきま＝枠）は見出しであって、記録の対象ではない。
   押しても何も起きない。中のバブルは一定サイズ（契約 §4）。
   いちばん下が「未分類」——この画面に来たが、まだどのカードにも入っていないもの。
   面には重力があるので、どこにも掴まれていないものが下に溜まる（追補5 §2）。

   ・入れたものは日をまたいでも消えない（立てっぱなしの計画）
   ・同じカードの中に上下関係は作らない（「先頭が主役」は廃止）
   ・セルの幅はバブルの直径の整数倍。バブルはその格子に乗る（端数を出さない）

   設定（CFG）で変わるのは：名前と文言、store のどの軸を触るか、
   日にち（きっかけだけ）を持つかどうか。CSS の名前（.plan-*）は共通のまま——
   見た目が同じであることを、クラス名の共有そのもので担保する。

   操作:
     ・タップ → 中央へ寄る → 盤の [まずは開始] … 5分だけの集中（bubble.js が見る）
     ・長押し … 詳細 / 5分だけ集中 / はじめた / 完了 / 消す
     ・見出しの左の取っ手をドラッグ … カードの並べ替え（⋮ の「上へ／下へ」も残す）
     ・カードからカードへドラッグ … 付け替え。未分類へ戻すとカードから外れる
     ・どのカードでもないところで離す … 未分類へもどる（トースト＋取り消し）
     ・タブへドラッグ … 海=全解除 / 今日=today を足す / ほか=その軸を足す（契約 §2） */

import { store } from '../store.js';
import { el, escapeHtml, toast, fromFeedback } from '../ui.js';
import {
  makeBubble,
  attachGestures,
  openMenu as openBubbleMenu,
} from '../bubble.js';
import { playComplete, playSfx } from '../sound.js';
import { makeComposeOpts } from '../composeopts.js';   /* 書くときに選べる項目（Issue #99） */
import { dropDay } from './today.js';                  /* 今日のタブへ落としたときの日（今日の画面が映している日。海の画面と同じ） */

/* この画面が触る「軸」。きっかけならアンカー、すきまなら枠。
   ここを通さずに store のアンカー関数を直に呼ばないこと——呼んだ瞬間に
   すきまの画面だけ壊れる（片方でしか動かない道ができる）。 */
export function makeCardScreen(CFG) {
const A = CFG.axis;
/* 「はじめた」をどのキーで記録するか。きっかけはカードごと、すきまはカード無し（null）。
   すきまの枠は「いつやるか」ではなく「どんな状況か」なので、
   枠ごとに着手を数え分ける意味が無い（数え分けると同じ着手が枠の数だけ増える）。 */
const startKey = (cardId) => (CFG.startPerCard ? (cardId || null) : null);

/* タグの名前。色と同じ並びで渡す。
   タグを色だけで表すと、色を見分けられない人に所属が伝わらない（WCAG 1.4.1）。
   バブルには文字を足さず、読み上げ文にだけ載せる。 */
function tagNames(id) {
  if (typeof store.tagsOf !== 'function' || typeof store.tags !== 'function') return [];
  let ids, all;
  try { ids = store.tagsOf(id) || []; all = store.tags() || []; }
  catch (e) { return []; }
  const by = new Map(all.map(t => [t.id, t.name]));
  return ids.map(t => by.get(t)).filter(n => typeof n === 'string' && n);
}

/* 付いているタグの色。バブルはこの色になる（タグが無ければ空＝いまの青）。
   点（marks）でタグを表すのはやめたので、色だけを渡す（追補4 §1）。 */
function tagColors(id) {
  if (typeof store.tagsOf !== 'function' || typeof store.tags !== 'function') return [];
  let ids, all;
  try { ids = store.tagsOf(id) || []; all = store.tags() || []; }
  catch (e) { return []; }
  const by = new Map(all.map(t => [t.id, t.color]));
  return ids.map(t => by.get(t)).filter(c => typeof c === 'string' && c);
}

/* 枠の中は一定サイズ（契約 §4）。文字量では変えない。
   カードの幅はかならずこの整数倍にする（利用者の指示）。端数を出さないための約束。 */
/* 着手（store.start）の印を、画面で何と呼ぶか（利用者の指示）。
   「はじめた」「開始した」と別々に呼んでいたが、同じ印を指している。
   実際にしていることは「今日ぶんはここまで」——押すとバブルが薄くなり、
   日が変わると戻る（契約 §5）。だから名前もそう呼ぶ。
   **記録している中身は変えていない。**ふりかえりの内訳は「はじめた」のまま
   （あちらは操作の名前ではなく、記録の名前。README の憲章がその言葉を使っている）。 */
const DONE_LB = '今日はここまで';

const BUB_SIZE = 96;
const MAX_COLS = 4;    /* 375px 幅ではカード幅 3×96=288px。広い画面でも横に散らしすぎない */

/* --- 升目の間合い ---

   井戸（引力のセル）は「バブル1個ぶんの升目」に置く。カード1枚を丸ごと1つの
   井戸にしてはいけない：
     ・250px 角より大きい井戸は、いちばん遠い角で加速度が重力と同じくらいまで
       落ちるので、隅のものが中心まで集まりきらない
     ・1つの井戸に複数のバブルが入ると、互いに押し合って中心に収まらない

   升目どうしの中心間距離は 100px 以上でなければならない。
   バブルがぶつかる間合いが (96+96)/2 + 4 = 100px なので、これより近い升目に
   隣り合って収まったバブルは押し合い、いつまでも微妙に動き続ける。 */
const HIT_PITCH = BUB_SIZE + 4;   /* = 100。収まったバブルどうしが触れ合う距離 */
/* 升目の中心間距離（縦横とも）。HIT_PITCH を下回らせない。
   112 は 100 に 12px の余裕を足した値——ちょうど 100 だと、収まったバブルの縁が
   接したまま数値誤差で押し合う可能性が残る。 */
const CELL_PITCH = Math.max(112, HIT_PITCH);
const SAVE_MS = 400;   /* 最初の一手の自動保存。打っている途中で毎回は書かない */

/* 並べ替えのドラッグを始めたと見なす距離。
   これ未満は「押した」として扱う（押しただけで並びが動くと事故になる） */
const REORDER_SLOP = 6;

/* 動きを減らす設定のときは、掴んだカードを指に追わせない（追補5「守ること」）。
   毎回聞くのは無駄なので、一度だけ作って使い回す */
const reduceMotion = (typeof matchMedia === 'function')
  ? matchMedia('(prefers-reduced-motion: reduce)')
  : { matches: false };

/* 未分類の枠を指す where の値。アンカーの id とは衝突しない形にしておく */
const UNSORTED = '\u0000unsorted';   /* 生の NUL を直接書くと、ファイルが grep 等にバイナリ扱いされる。値は同じままエスケープで書く */

/* 色はカード個体に付く（順位ではない）ので、並べ替えても変わらない。
   hue は 0〜4|null。null は色を持たない＝無彩色で扱う。
   **先頭5つだけ色が付き、6つ目以降が無彩色**になるのは store が hue を配るときの決まりで、
   この画面は配られた hue をそのまま読むだけ（並べ替えても色が動かないのはそのため）。
   3色から5色へ増やしたのは利用者の指示（すきまの既定だけで4つあり、足りなかった）。
   6色目を足すと色覚特性下の最小色差が落ちる——数値は css/base.css に書いてある。 */
const HUES = [
  'var(--slot-morning)', 'var(--slot-noon)', 'var(--slot-night)',
  'var(--slot-amber)', 'var(--slot-rose)',
];
const NO_HUE = 'var(--text-2)';
function colorOf(a) {
  if (!a || a.hue == null) return NO_HUE;
  return HUES[a.hue] || NO_HUE;
}
function nameOf(id) {
  const a = A.get(id);
  return a ? a.name : '';
}

/* --- plan 系の窓口（setPlan / isPlan / planUnsorted）---
   「この画面に属する」を持つのは store で、未分類の中身は store.planUnsorted()。
   （前は store に口が無いときの警告を持っていたが、return の後ろにあって走らない行だったので外した。2026-12-05 Issue #102） */
function planUnsorted() {
  return A.unsorted();
}
function setPlan(id, on) {
  return A.setHere(id, on);
}
function isPlan(id) {
  return !!A.isHere(id);
}

/* 着手は「どのきっかけで」まで含めて記録する。未分類ではアンカー無し（null）として付く */
function isStarted(id, anchorId) {
  return typeof store.isStarted === 'function' && !!store.isStarted(id, startKey(anchorId));
}

/* scrollEl … 縦にスクロールする入れ物
   surfaceEl … その中の「面」。幅はバブルの直径の整数倍で、ここが drift の面になる。
                セルもバブルもこの面の座標系に乗る（スクロールしても両者がずれない） */
let pane, scrollEl, surfaceEl, cellsEl, tabbarEl;
let addBox, addBtn, addInput, hintEl;
let noneEl;      /* 今日の日のきっかけが1つも無いときの1行 */
let composerBox = null;
let anchorRef = {};            /* where -> { box, grid, count } … 未分類も含む落とし先 */
let unsubscribe = null;
let cols = 3;                  /* カード幅を決める倍数。カード幅 = cols * BUB_SIZE */
let slotCols = 2;              /* 1行に並ぶ升目の数。cols とは別物（間合いが違う） */
let resizeObs = null;

let composerAnchor = null;     /* 入力欄が開いているか。開くのは未分類だけ（UNSORTED か null） */
let renaming = null;           /* いま名前を書き換えているアンカー */
let menuPop = null, menuOwner = null;
let wantFocus = null;          /* 次の描画でここへフォーカスを置く（fk） */

/* 開いている詳細。画面を離れたら閉じてよいので保存はしない。
   ただし store.on(render) の再描画で勝手に閉じてはいけないので、
   開いている行のキーと、作った DOM そのものを持ち回る。
   DOM を作り直さないのは、入力中の値とカーソル位置を落とさないため。 */
const openKeys = new Set();
const details = new Map();     /* key -> { node, flush, sync } */
let renderedKeys = new Set();
let detailSeq = 0;
let inRender = false;

/* 描画のたびにバブルの DOM は作り直す。ジェスチャ層が window に付けたものを
   置き去りにしないよう、前の描画ぶんの detach をまとめて呼んでから作り直す */
let detachers = [];

/* 同じ todo が複数のアンカーへ同時に出るので、
   詳細の同一性は id だけでなく「どの枠に出ているか」まで含めて決める */
const keyOf = (id, where) => id + '::' + (where || 'none');

/* key -> { todo, where, anchor }。
   面（drift）の側は key しか持たない。1つの todo が複数の枠に出るので、
   drift へ渡す id は todo の id ではなく key にする（id では区別が付かない）。 */
const entries = new Map();

/* ---------------- バブルの置き方 ----------------

   **カードの中へ DOM で流し込む。**物理は使わない（利用者の指示）。

   一度は drift の「引力の井戸」に載せていた（追補5 §1）。枠を井戸にして、
   バブルは面を漂い、セルに近づくと吸い込まれて止まる、という作りだった。
   利用者の報告「きっかけのバブル操作がおかしい」と
   「もしかしたらバブルが画面裏に隠れているだけかも」で外した。

   **外した理由は、直せないからではなく、確かめられないから。**
   引力・漂い・吸い込みは requestAnimationFrame の上で起きるが、
   検証に使っているブラウザペインは裏に回っていて rAF が発火しない（契約 §14）。
   つまり**この機構は一度も観測できたことがない**。observable でないものを
   画面の中心に置き続けるのは、直し方の当てが無いまま持ち続けることになる。

   隠れて見えなくなる筋道も、面に置くとありうる：セルから弾き出されたバブルは
   重力で面のいちばん下まで落ちる。そこは最後のカードより下＝スクロールの外側で、
   画面のどこにも出てこない。DOM で流し込めば、バブルは必ずカードの中の
   `.grid` の子になるので、落ちる先も隠れる先も無い。

   物理を使うのは「海」と「今日」だけ（あちらは漂うことそのものが画面の意味）。 */

function makeDetail(todo, anchorId, key) {
  const node = el('div', 'pdetail');
  node.id = 'pd-' + (++detailSeq);
  /* 詳細の中で押した pointerdown を、外のジェスチャに渡さない */
  node.addEventListener('pointerdown', ev => ev.stopPropagation());

  /* --- どれの詳細か --- */
  const head = el('div', 'pdhead');
  head.appendChild(el('span', 'ttl', escapeHtml(todo.text)));
  const close = el('button', 'pdclose');
  close.type = 'button';
  close.dataset.f = 'close';
  close.dataset.fk = 'close:' + key;
  close.appendChild(el('span', 'gl', '✕'));
  close.setAttribute('aria-label', todo.text + ' の詳細を閉じる');
  close.addEventListener('click', ev => {
    ev.stopPropagation();
    closeDetail(key);
    render();
  });
  head.appendChild(close);
  node.appendChild(head);

  /* --- 最初の一手。この詳細の主役なので上に、大きく --- */
  const fs = el('label', 'fs');
  fs.appendChild(el('span', 'lb', '最初の一手'));
  const fin = el('input', 'in');
  fin.type = 'text';
  fin.placeholder = 'まず何をする？';
  fin.autocomplete = 'off';
  fin.dataset.f = 'first';
  fin.dataset.fk = 'first:' + key;
  fin.value = store.firstStepOf(todo.id);
  fs.appendChild(fin);
  node.appendChild(fs);

  let ftimer = 0, pending = null;
  function saveFirst() {
    clearTimeout(ftimer); ftimer = 0;
    if (pending === null) return;
    const v = pending; pending = null;
    store.setFirstStep(todo.id, v);
  }
  fin.addEventListener('input', () => {
    pending = fin.value;
    clearTimeout(ftimer);
    ftimer = setTimeout(saveFirst, SAVE_MS);
  });
  fin.addEventListener('blur', saveFirst);
  fin.addEventListener('keydown', ev => {
    if (ev.key !== 'Enter') return;
    ev.preventDefault();
    saveFirst();
  });

  /* --- URL --- */
  const ur = el('div', 'ur');
  ur.appendChild(el('span', 'lb', 'URL'));
  const rw = el('div', 'rw');
  const uin = el('input', 'in');
  uin.type = 'url';
  uin.placeholder = 'https://…';
  uin.autocomplete = 'off';
  uin.dataset.f = 'url';
  uin.dataset.fk = 'url:' + key;
  uin.value = store.urlOf(todo.id);
  rw.appendChild(uin);
  const open = el('a', 'open', '開く');
  open.target = '_blank';
  open.rel = 'noopener noreferrer';
  open.hidden = true;
  rw.appendChild(open);
  ur.appendChild(rw);
  /* 弾かれたことは伝えるが、手を止めさせない。だからアラートは出さない */
  const err = el('p', 'err', '開けないリンク');
  err.hidden = true;
  err.setAttribute('aria-live', 'polite');
  ur.appendChild(err);
  node.appendChild(ur);

  /* 「開く」は store が受け取った URL だけを出す。入力中の生の文字列は出さない */
  function syncLink() {
    const u = store.urlOf(todo.id);
    const show = !!u && /^https?:\/\//i.test(u) && err.hidden;
    if (show) open.href = u;
    else open.removeAttribute('href');
    open.hidden = !show;
  }
  let utimer = 0;
  function saveUrl() {
    clearTimeout(utimer); utimer = 0;
    const raw = uin.value.trim();
    if (!raw) {
      /* 空はエラーではない。消したいだけ */
      store.setUrl(todo.id, '');
      err.hidden = true;
      syncLink();
      return;
    }
    const r = store.setUrl(todo.id, raw);
    err.hidden = !!(r && r.ok);
    syncLink();
  }
  uin.addEventListener('input', () => {
    clearTimeout(utimer);
    utimer = setTimeout(saveUrl, SAVE_MS);
  });
  uin.addEventListener('blur', saveUrl);
  uin.addEventListener('keydown', ev => {
    if (ev.key !== 'Enter') return;
    ev.preventDefault();
    saveUrl();
  });
  syncLink();

  /* --- あとから「はじめた」を記録する --- */
  /* 5分の集中を使わずに始めた場合の別ルート。記録先は5分経過と同じ。
     未分類の枠ではアンカー無し（null）として付く（画面2の「今日」と同じ扱い） */
  const doneBtn = el('button', 'pdone');
  doneBtn.type = 'button';
  doneBtn.dataset.f = 'done';
  doneBtn.dataset.fk = 'done:' + key;
  function syncDone() {
    const on = isStarted(todo.id, anchorId);
    doneBtn.classList.toggle('on', on);
    doneBtn.textContent = on ? DONE_LB + ' ✓' : DONE_LB;
    doneBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    doneBtn.setAttribute('aria-label',
      todo.text + (anchorId ? ' を「' + nameOf(anchorId) + '」で' : ' を')
      + '開始したと' + (on ? '記録しない' : '記録する'));
  }
  syncDone();
  doneBtn.addEventListener('click', ev => {
    ev.stopPropagation();
    if (isStarted(todo.id, anchorId)) store.unstart(todo.id, startKey(anchorId));
    else { store.start(todo.id, startKey(anchorId)); playSfx('start'); }
    syncDone();
  });
  node.appendChild(doneBtn);

  function flush() {
    saveFirst();
    if (utimer) saveUrl();
  }

  /* 詳細のノードは再描画をまたいで使い回す。
     5分にたどりついて自動で「はじめた」が立った場合など、外で状態が変わったときに
     呼び直さないと、ボタンの見た目が古いまま残る */
  function sync() {
    syncDone();
    syncLink();
  }

  return { node, flush, sync };
}

function detailFor(key, todo, anchorId) {
  let d = details.get(key);
  if (!d) { d = makeDetail(todo, anchorId, key); details.set(key, d); }
  return d;
}

/* 閉じるときは、書きかけを取りこぼさないよう先に保存してから捨てる */
function closeDetail(key) {
  openKeys.delete(key);
  const d = details.get(key);
  if (!d) return;
  details.delete(key);
  d.flush();
}

function toggleDetail(key) {
  if (openKeys.has(key)) closeDetail(key);
  else openKeys.add(key);
  render();
}

/* ---------------- バブル ---------------- */

/* 面（drift）へ渡す1件。作るのは drift の側なので、ここでは中身だけを揃える。
   ★ colors と tagNames を落とさないこと（タグの色と、読み上げ用のタグ名）。
     色を見分けられない人に所属が伝わらなくなる（WCAG 1.4.1） */

/* where … アンカーの id / UNSORTED */
function makeItemBubble(todo, where) {
  const anchorId = where === UNSORTED ? null : where;
  const anchor = anchorId ? A.get(anchorId) : null;
  const key = keyOf(todo.id, where);
  const isOpen = openKeys.has(key);
  renderedKeys.add(key);
  entries.set(key, { todo, where, anchor, anchorId, key });

  const node = makeBubble(
    { id: todo.id, text: todo.text, started: isStarted(todo.id, anchorId) },
    {
      /* 枠の中は一定サイズ（契約 §4）。文字量では変えない */
      size: BUB_SIZE,
      /* 行き先の点は「海」の整列で使う印（契約 §7）。
         枠の中では、その枠にいること自体が行き先なので付けない */
      marks: [],
      colors: tagColors(todo.id),
      tagNames: tagNames(todo.id),
      /* きっかけは習慣化の画面。済んだものは引っ込めるのではなく、
         むしろ目に入るようにする（利用者の指示）。海・今日は既定の 'dim' のまま */
      startedLook: 'mark',
      /* 色はアンカー個体に付く。並べ替えても動かない */
      anchorHue: anchor ? (anchor.hue == null ? null : anchor.hue) : null,
    },
  );
  node.dataset.key = key;
  node.dataset.id = todo.id;
  node.dataset.from = anchorId || '';
  node.dataset.fk = 'bub:' + key;
  if (anchor) node.style.setProperty('--c', colorOf(anchor));
  if (isOpen) node.classList.add('is-open');

  /* キーボードでも詳細とメニューへ行けるようにする。
     ジェスチャ層はポインタしか見ないので、ここは画面側の仕事。
     すでに role が付いていれば、そちらを壊さない */
  if (!node.hasAttribute('role')) node.setAttribute('role', 'button');
  if (!(node.tabIndex >= 0)) node.tabIndex = 0;
  node.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
  node.addEventListener('keydown', ev => {
    if (ev.target !== node) return;
    if (ev.key === 'Enter' || ev.key === ' ') {
      ev.preventDefault();
      toggleDetail(key);
      return;
    }
    /* 長押しの代わり。ContextMenu キーと Shift+F10 の両方を受ける */
    if (ev.key === 'ContextMenu' || (ev.shiftKey && ev.key === 'F10')) {
      ev.preventDefault();
      openItemMenu(todo, anchor, key, node);
    }
  });

  const detach = attachGestures(node, {
    onFocusRequest() { startFive(todo, anchor); },
    onMenu(id, target) { openItemMenu(todo, anchor, key, target || node); },
    onDropToTab(id, tabId) {
      /* タブで受けたことを控えておく。onDragEnd 側の枠判定と二重にしないため */
      tabDropped = true;
      dropToTab(todo, tabId);
    },
    /* 掴んだ場所は where で覚える（未分類も1つの枠として扱う）。
       null で持つと「未分類から未分類へ」が同じ枠だと判定できない */
    onDragStart() { beginDrag(todo.id, where); },
    onDragEnd() { endDrag(); },
    getHost() { return surfaceEl; },
  });
  if (typeof detach === 'function') detachers.push(detach);

  return node;
}

/* 長押しメニュー（契約 §6。全画面共通の5項目） */
function openItemMenu(todo, anchor, key, node) {
  closeAnchorMenu();
  openBubbleMenu(node, {
    onDetail() { toggleDetail(key); },
    onFocus()  { startFive(todo, anchor); },
    onStarted() { store.start(todo.id, startKey(anchor ? anchor.id : null)); playSfx('start'); },
    onComplete() { completeItem(todo); },
    onDelete()  { deleteItem(todo); },
  });
}

/* 完了 = その項目を消す。ログには何も積まない（契約 §6）。
   音は鳴らす。取り消せるようにトーストを添える */
function completeItem(todo) {
  const snap = store.complete(todo.id);
  if (!snap) return;
  playComplete();
  toast('「' + todo.text + '」を完了にした', {
    label: '元に戻す',
    on: () => { store.restore(snap); },
  });
}

/* 消す = 従来どおり。音は鳴らさない */
function deleteItem(todo) {
  const snap = store.remove(todo.id);
  if (!snap) return;
  toast('「' + todo.text + '」を消した', {
    label: '元に戻す',
    on: () => { store.restore(snap); },
  });
}

/* ---------------- タブへのドロップ ---------------- */

/* 所属は「追加」であって「移動」ではない（契約 §2）。
   海だけが例外で、全部の所属を外す。 */
function dropToTab(todo, tabId) {
  const id = todo.id;
  if (tabId === 'sea') {
    /* **軸を全部外す。**この画面の軸だけでなく、もう片方（きっかけ／すきま）も。
       「海へ戻す」は文字どおり、どこにも属していない状態へ戻すこと */
    const t = store.get(id) || {};
    const before = {
      today:   !!t.today,
      gap:     typeof store.isGap === 'function' ? !!store.isGap(id) : !!t.gap,
      plan:    typeof store.isPlan === 'function' ? !!store.isPlan(id) : !!t.plan,
      anchors: typeof store.anchorsOf === 'function' ? store.anchorsOf(id).slice() : [],
      slots:   typeof store.gapSlotsOf === 'function' ? store.gapSlotsOf(id).slice() : [],
    };
    store.setToday(id, false);
    store.setGap(id, false);
    if (typeof store.setPlan === 'function') store.setPlan(id, false);
    if (typeof store.clearAnchors === 'function') store.clearAnchors(id);
    if (typeof store.clearGapSlots === 'function') store.clearGapSlots(id);
    /* この画面から消える操作なので、消えた先を言って取り消せるようにする */
    toast('「' + todo.text + '」を海へ戻した', {
      label: '元に戻す',
      on: () => {
        if (before.today) store.setToday(id, true);
        if (before.gap) store.setGap(id, true);
        if (before.plan && typeof store.setPlan === 'function') store.setPlan(id, true);
        if (typeof store.setAnchor === 'function') {
          before.anchors.forEach(aid => store.setAnchor(id, aid, true));
        }
        if (typeof store.setGapSlot === 'function') {
          before.slots.forEach(sid => store.setGapSlot(id, sid, true));
        }
      },
    });
    return;
  }
  /* 下の 3 つは海の画面（sea.js の dropToTab）と同じ決まりにそろえた（2026-12-05 Issue #102）。
     ・今日のタブの落とし先は「今日の画面がいま映している日」（タブの字が 12/6 のときは 12/6。過ぎた日には足さない）
     ・もう入っているときは、そう言うだけ。前は「入れた」と出て、［元に戻す］が前からあった所属を外していた
       （すきまは枠ごと消えていた） */
  if (tabId === 'today') {
    const key = typeof store.setDay === 'function' ? dropDay() : store.todayKey();
    if (!key) { toast('過ぎた日には追加できない'); return; }
    const word = key === store.todayKey() ? '今日' : (Number(key.slice(5, 7)) + '/' + Number(key.slice(8, 10)));
    if (typeof store.setDay !== 'function') {
      if (!store.setToday(id, true)) { toast('「' + todo.text + '」はもう今日にある'); return; }
      toast('「' + todo.text + '」を今日にも入れた', {
        label: '元に戻す', on: () => { store.setToday(id, false); },
      });
      return;
    }
    if (!store.setDay(id, key, true)) { toast('「' + todo.text + '」はもう' + word + 'にある'); return; }
    toast('「' + todo.text + '」を' + word + 'にも入れた', {
      label: '元に戻す', on: () => { store.setDay(id, key, false); },
    });
    return;
  }
  /* いま居る画面のタブへ落としても、何も足さない（もう居るので） */
  if (tabId === CFG.id) return;
  if (tabId === 'gap' && typeof store.setGap === 'function') {
    if (!store.setGap(id, true)) { toast('「' + todo.text + '」はもうすきま時間にある'); return; }
    toast('「' + todo.text + '」をすきま時間にも入れた', {
      label: '元に戻す', on: () => { store.setGap(id, false); },
    });
    return;
  }
  if (tabId === 'plan' && typeof store.setPlan === 'function') {
    if (!store.setPlan(id, true)) { toast('「' + todo.text + '」はもうきっかけにある'); return; }
    toast('「' + todo.text + '」をきっかけにも入れた', {
      label: '元に戻す', on: () => { store.setPlan(id, false); },
    });
  }
}

/* ---------------- 枠から枠へのドラッグ ---------------- */

/* ジェスチャ層が渡してくれるのは onDragStart / onDragEnd / onDropToTab の3つで、
   「画面の中のどこで離したか」は渡ってこない。だから指先の座標は自分で見る。
   ドラッグの間だけ window を捕まえる（capture で拾うので、
   途中で stopPropagation されても取りこぼさない）。 */
let drag = null;                 /* { id, from } */
let lastPt = { x: -1, y: -1 };
/* このドラッグが onDropToTab で受け止められたか。
   drag を null にしたあとで onDropToTab が来ることもあるので、別に持つ */
let tabDropped = false;

function onWinPointer(ev) {
  lastPt = { x: ev.clientX, y: ev.clientY };
  if (!drag) return;
  const c = liveDragCenter();
  if (c) dragCenterPt = c;          /* 離したあとの判定のために覚えておく */
  markOver(lastPt);
  updateDragEdge(lastPt);
}

function beginDrag(id, from) {
  drag = { id, from };
  tabDropped = false;
  /* 前のドラッグの座標を持ち越さない。1度も動かなかったら判定しない */
  lastPt = { x: -1, y: -1 };
  dragCenterPt = null;
  window.addEventListener('pointermove', onWinPointer, true);
  window.addEventListener('pointerup', onWinPointer, true);
  closeAnchorMenu();
  surfaceEl.classList.add('is-dragging');
}

function endDrag() {
  const d = drag;
  drag = null;
  window.removeEventListener('pointermove', onWinPointer, true);
  window.removeEventListener('pointerup', onWinPointer, true);
  surfaceEl.classList.remove('is-dragging');
  stopDragEdge();
  clearOver();
  if (!d) return;
  const pt = lastPt;

  /* onDropToTab と onDragEnd のどちらが先に来るかは決まっていないので、
     マイクロタスク1つぶん待ってから見る。それでも取りこぼしうるので、
     指先がタブバーの上なら、そもそも枠の判定をしない（二重処理の保険） */
  Promise.resolve().then(() => {
    if (tabDropped) return;
    if (overTabbar(pt)) return;
    /* 一度も動かなかった（座標が入っていない）。掴んだだけなので判定しない */
    if (!(pt.x >= 0) || !(pt.y >= 0)) return;
    const t = hitTest(pt.x, pt.y);
    if (!t) { strayDrop(d.id, d.from); return; }     /* 枠の外で離した（下を参照） */
    if (t.where === d.from) return;                 /* 掴んだ枠へ戻した */
    if (t.where === UNSORTED) { toUnsorted(d.id, d.from); return; }
    if (d.from === UNSORTED) { A.setMember(d.id, t.where, true); return; }
    A.moveItem(d.id, d.from, t.where);
  }).then(() => { dragCenterPt = null; });
}

/* 枠の外（枠と枠のすきま、スクロールの余白、「きっかけを足す」のあたり）で離した。

   ■ 規定の場所の外に置いたら、未分類へもどす（利用者の指示）
   きっかけにぶら下がっていたものを、どの枠でもないところで離したら
   きっかけから外して、この画面の未分類へ落とす。

   以前ここは「何もしない」だった。理由は、バブルが行より大きく枠のあいだの余白も
   広いので、置き損ねが「消えた」に見える事故になりやすいこと。
   その心配は残るので、次の3つで受け止める:
     ・**行き先を必ず言う**（トースト）。黙って動かさない
     ・**取り消せる**。掴む前のきっかけへ戻せる
     ・**消えない。**行き先は同じ画面のいちばん下の「未分類」で、画面の中に見えている
   断り書き（「そこには置けません」）は出さない。断るのは罰の操作（契約 §0）。

   もともと未分類のものには何も起きない——戻す先が無い。 */
function strayDrop(id, from) {
  if (!from || from === UNSORTED) return;   /* もともと未分類。動かす先が無い */
  const t = store.get(id);
  if (!t) return;                           /* 離すまでのあいだに消えた */
  const before = A.membersOf(id).slice();
  if (!before.length) return;               /* すでにどのきっかけにも付いていない */

  /* 未分類はこの画面の中なので、plan は立てたままにする。
     落ちていると clearAnchors の瞬間に海へ帰ってしまう */
  setPlan(id, true);
  A.clearAll(id);

  toast('「' + t.text + '」を未分類へもどした', {
    label: '元に戻す',
    on: () => { before.forEach(aid => A.setMember(id, aid, true)); },
  });
}

function toUnsorted(id, from) {
  const before = A.membersOf(id).slice();
  /* 未分類の枠へ落としたのだから、この画面には残す。
     plan が落ちていると clearAnchors の瞬間に海へ帰ってしまう */
  setPlan(id, true);
  A.clearAll(id);
  const label = from ? nameOf(from) : '';
  toast(label ? '「' + label + '」から外した' : CFG.word + 'から外した', {
    label: '元に戻す',
    on: () => { before.forEach(aid => A.setMember(id, aid, true)); },
  });
}

function dropTargets() {
  return Object.keys(anchorRef).map(where => ({ where, box: anchorRef[where].box }));
}

function hitAt(x, y) {
  if (!(x >= 0) || !(y >= 0)) return null;
  return dropTargets().find(t => {
    const r = t.box.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  }) || null;
}

/* いま掴んでいるバブルの中心（画面座標）。ドラッグ中のノードはドラッグ層に居る。

   **測った値は覚えておく。**離したあとの判定はマイクロタスク1つぶん遅れて走り、
   そのときにはノードがドラッグ層から戻っているので、その場では測れない
   （測ると「戻った先」の位置が出てしまい、落とした場所とは別物になる）。 */
let dragCenterPt = null;

function liveDragCenter() {
  if (!drag) return null;
  const n = document.querySelector('.drag-layer .bub[data-id="' + cssEscape(drag.id) + '"]');
  if (!n) return null;
  const r = n.getBoundingClientRect();
  if (!r.width) return null;
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

/* 落とし先。**指先で見て、外れたらバブルの中心で見直す**（利用者の指摘）。

   契約 §14 の「ドロップ判定は指先の座標で」は**タブバー**のための決まりで、
   理由は「バブルの外形はタブ6本ぶんを覆う」から。カードは 288×245 あって
   バブル（96）よりずっと大きいので、その心配がここには無い。

   指先だけで見ていると、こうなる：カードは 375 幅の画面に 288 幅で置かれていて、
   左右に 44px ずつ余白がある。バブルの端のほうを掴むと指先は中心から 34px ずれるので、
   **バブルはカードの上に乗って見えているのに、指先は余白の外**という状態が作れる。
   そこで離すと、見た目に反して未分類へ落ちる。それが「挙動が不自然」の正体だった。

   指先を先に見るのは変えない（狙って置いたときはそちらが正しい）。
   外れたときだけ、バブルが乗っているカードを見る。 */
function hitTest(x, y) {
  const byFinger = hitAt(x, y);
  if (byFinger) return byFinger;
  const c = dragCenterPt;
  return c ? hitAt(c.x, c.y) : null;
}

/* ドロップ判定は指先の座標で（契約 §14）。バブルの外形はタブ6本ぶんを覆うため */
function overTabbar(pt) {
  if (!tabbarEl || !(pt.x >= 0)) return false;
  const r = tabbarEl.getBoundingClientRect();
  return pt.x >= r.left && pt.x <= r.right && pt.y >= r.top && pt.y <= r.bottom;
}

function markOver(pt) {
  clearOver();
  if (overTabbar(pt)) return;
  const t = hitTest(pt.x, pt.y);
  if (t) t.box.classList.add('is-over');
}

function clearOver() {
  dropTargets().forEach(t => t.box.classList.remove('is-over'));
}

function detachAll() {
  detachers.forEach(fn => { try { fn(); } catch (e) { /* 片付けで転ばない */ } });
  detachers = [];
}

/* ---------------- アンカーのメニュー ---------------- */

/* 再描画で消えると押した先が無くなるので、メニューは描画の産物にしない。
   開閉は DOM の付け外しだけで済ませる。 */
function closeAnchorMenu() {
  if (!menuPop) return;
  menuPop.remove();
  if (menuOwner && menuOwner.isConnected) menuOwner.setAttribute('aria-expanded', 'false');
  menuPop = null; menuOwner = null;
}

function openAnchorMenu(a, index, total, btn, host) {
  closeAnchorMenu();
  const pop = el('div', 'amenu-pop');
  pop.setAttribute('role', 'menu');
  pop.setAttribute('aria-label', a.name + ' のメニュー');

  const rows = [
    { label: '名前を変える', on: () => { renaming = a.id; wantFocus = 'aname:' + a.id; render(); }, off: false },
    /* 日にちはきっかけだけ。すきまには**行そのものを出さない**——
       押せない的を置くと、押せる的と見分けがつかない。
       上へ／下へ の disabled はこれと違って「いまは端に居る」という一時的な状態なので、
       そちらは出したまま */
    { label: '日にちを決める', on: () => openSchedule(a), off: false, hide: !CFG.schedule },
    /* 今日だけの枠は並べ替えの対象外。行ごと出さない（押せない的は置かない） */
    { label: '上へ',        on: () => { wantFocus = 'amenu:' + a.id; A.move(a.id, -1); render(); },
      off: index <= 0, hide: isSpecialToday(a) },
    { label: '下へ',        on: () => { wantFocus = 'amenu:' + a.id; A.move(a.id, +1); render(); },
      off: index >= total - 1, hide: isSpecialToday(a) },
    { label: '消す',        on: () => removeAnchor(a, index), off: false, danger: true },
  ];

  rows.filter(r => !r.hide).forEach(r => {
    const b = el('button', r.danger ? 'danger' : null, escapeHtml(r.label));
    b.type = 'button';
    b.setAttribute('role', 'menuitem');
    if (r.off) b.disabled = true;
    b.addEventListener('click', ev => {
      ev.stopPropagation();
      closeAnchorMenu();
      r.on();
    });
    pop.appendChild(b);
  });

  pop.addEventListener('keydown', ev => {
    const items = Array.from(pop.querySelectorAll('button:not([disabled])'));
    const i = items.indexOf(document.activeElement);
    if (ev.key === 'Escape') { ev.preventDefault(); closeAnchorMenu(); btn.focus(); return; }
    if (ev.key === 'ArrowDown') { ev.preventDefault(); items[(i + 1 + items.length) % items.length].focus(); return; }
    if (ev.key === 'ArrowUp')   { ev.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); return; }
    if (ev.key === 'Tab') { closeAnchorMenu(); }
  });

  host.appendChild(pop);
  /* 下のほうのアンカーでは、はみ出さないよう上に開く */
  const scroller = scrollEl.getBoundingClientRect();
  const r = btn.getBoundingClientRect();
  if (r.bottom + 150 > scroller.bottom) pop.classList.add('up');

  menuPop = pop; menuOwner = btn;
  btn.setAttribute('aria-expanded', 'true');
  const first = pop.querySelector('button:not([disabled])');
  if (first) first.focus();
}

/* ぶら下がっているものがあるときだけ件数を言う。
   専用のダイアログは作らず、消してからトーストで取り消せるようにする。 */
function removeAnchor(a, index) {
  const items = A.itemsIn(a.id);
  const ids = items.map(t => t.id);
  const name = a.name;
  const total = A.list().length;
  /* 元に戻すための控え（2026-12-05 Issue #102）。
     ・位置は store の並びで覚える。index は画面に出ている並びの番号なので、隠れているカード・今日だけのカードがあるとずれる
     ・日にち（第2火曜など）も覚える。足し直したカードは日にち無し＝毎日で作られるため */
  const at = A.list().findIndex(x => x.id === a.id);
  const sched = (CFG.schedule && typeof store.anchorSchedule === 'function') ? store.anchorSchedule(a.id) : null;
  if (!A.remove(a.id)) return;

  if (!ids.length) { toast('「' + name + '」を消した'); render(); return; }

  toast('「' + name + '」を消した（' + ids.length + '件が入っていた）', {
    label: '元に戻す',
    on: () => {
      const na = A.add(name);
      if (!na) { toast('戻せなかった'); return; }
      if (sched && typeof store.setAnchorSchedule === 'function') store.setAnchorSchedule(na.id, sched);
      ids.forEach(tid => A.setMember(tid, na.id, true));
      /* 追加は末尾に付くので、元の位置まで押し上げる */
      for (let i = total - 1; i > (at >= 0 ? at : index); i--) A.move(na.id, -1);
    },
  }, 6000);
  render();
}

/* ---------------- カードの並べ替え（ドラッグ） ----------------

   これまでは ⋮ の「上へ／下へ」だけだった。メニューは残す——
   キーボードだけで使う人の経路であり、遠くへ動かすときも押した回数ぶん確実に動く。

   掴む場所は見出しの左の取っ手だけにした。カード全体を掴めるようにすると、
   縦スクロールと、枠の中のバブルのドラッグと、3つが同じ指の動きを取り合う。
   取っ手は 44×44 で、そこだけ touch-action:none にしてある（他の場所は今までどおり
   縦スクロールできる）。取っ手には上下の矢印キーも効く。

   落とす場所の判定は「指より上にあるカードの数」。掴んでいるカードは数えない。
   その数がそのまま行き先の番号になる（＝ store.moveAnchor に渡す先の位置）。 */

let reorder = null;      /* { id, from, ids, startY, startScroll, y, moved, target } */
/* 並べ替えられるカードの id を、**表示の並び**で。今日だけの枠と、
   絞り込みで隠れているカードは入らない。beginReorder / targetIndexAt がこれを見る */
let reorderable = [];
let dropLine = null;

/* きっかけは最大12個まで作れる（store.MAX_ANCHORS）ので、画面に入りきらない。
   端まで運んだら送るようにしないと、見えている範囲の中でしか並べ替えられない。 */
const EDGE_ZONE = 48;    /* 上下この幅に入ったら送る */
const EDGE_STEP = 12;    /* 1回に送る量 */
let edgeTimer = 0, edgeDir = 0;

function boxOf(id) {
  const r = anchorRef[id];
  return r && r.box ? r.box.getBoundingClientRect() : null;
}

/* ---------------- きっかけの日にち（利用者の指示） ----------------

   きっかけ本体（カード）に「いつの日のものか」を持たせる。
   数え方は「その月の n 回目のその曜日」＝ 第2火曜。最終は4回目とは別物
   （その曜日が5回ある月だけ違う日を指す）。判定は store が持つ。

   ■ 予定の日でないきっかけは隠す（利用者の判断）
   きっかけの画面が「今日の段取り」になる。ぜんぶ見るための切り替えを置く。
   **未分類はいつでも出す**——あそこは受け皿なので、隠すと落とし先が消える。

   ■ 過ぎた日のことは何も出さない
   「予定の日だったのに着手しなかった」は、どこにも出さない。数えない。
   遡って印も付けない。出せば未処理の山になる（§0）。 */

const DAY_NAMES = ['日', '月', '火', '水', '木', '金', '土'];
const WEEK_NAMES = { 1: '第1', 2: '第2', 3: '第3', 4: '第4', 5: '最終' };

/* 予定外のきっかけを隠しているか。画面を開き直すと隠す側に戻る（既定＝今日の段取り） */
let showAllAnchors = false;
let allBtn = null;

/* いま画面に出すきっかけ。store 側の API が無い版では全部出す */
/* --- 今日だけの枠（利用者の指示）---

   > 限定イベントはきっかけの上部に、今日の特別枠としてでるように

   日にちを決めたきっかけのうち、**今日がその日のもの**を上へ分けて出す。
   毎日のもの（日にちを決めていない）は特別ではないので、下の並びのまま。

   ここに来たものは**並べ替えの対象から外す**。場所を決めているのは
   ユーザーではなく「今日」なので、掴んで動かせると嘘になる
   （取っ手も、⋮ の 上へ／下へ も出さない）。 */
function isSpecialToday(a) {
  if (!CFG.schedule || !a) return false;
  const days = Array.isArray(a.days) ? a.days : [];
  if (!days.length) return false;                 /* 毎日は特別ではない */
  if (typeof store.anchorDue !== 'function') return true;
  try { return !!store.anchorDue(a.id); } catch (e) { return true; }
}

function visibleAnchors() {
  if (showAllAnchors || !CFG.schedule || typeof store.dueAnchors !== 'function') return A.list();
  try { return store.dueAnchors(); } catch (e) { return A.list(); }
}

/* カードに出す札の文字。毎日なら空（札を出さない——
   「毎日」と書いた札が全部のカードに並ぶと、それ自体が濃さになる） */
function scheduleLabel(a) {
  const days = Array.isArray(a.days) ? a.days : [];
  const weeks = Array.isArray(a.weeks) ? a.weeks : [];
  if (!days.length) return '';
  const d = days.map(x => DAY_NAMES[x]).join('・');
  /* 曜日が1つなら詰めて「第2火曜」。2つ以上のときだけ空ける——
     「第2月・水曜」は "第2月" とも読めてしまうため */
  const sp = days.length > 1 ? ' ' : '';
  if (!weeks.length) return '毎週' + sp + d + '曜';
  return weeks.map(x => WEEK_NAMES[x] || '').join('・') + sp + d + '曜';
}

/* 日にちを決める盤。面の外（document.body）に置くので、
   store が動いて画面が組み直されても、この盤は消えない。

   押した内容はその場で書く（閉じるまで溜めない）。盤は覆いで塞がれていて
   後ろのカードは触れないので、途中の状態が中途半端に見える心配が無いため。 */
let schedPop = null;

function closeSchedule(restoreFocus) {
  if (!schedPop) return;
  const p = schedPop;
  schedPop = null;
  window.removeEventListener('keydown', p.onKey, true);
  p.back.remove();
  p.box.remove();
  if (restoreFocus && p.was && p.was.isConnected && typeof p.was.focus === 'function') {
    p.was.focus({ preventScroll: true });
  }
}

function openSchedule(a) {
  if (!CFG.schedule) return;
  closeSchedule();
  const was = document.activeElement;

  const back = el('div', 'psch-back');
  const box = el('div', 'psch');
  box.setAttribute('role', 'dialog');
  box.dataset.screen = CFG.id + '.schedule'; box.dataset.screenLayer = '7';
  box.setAttribute('aria-modal', 'true');

  const ttl = el('p', 'psch-title');
  ttl.textContent = '「' + a.name + '」の日にち';   /* ユーザーの文字。innerHTML には入れない */
  box.setAttribute('aria-label', ttl.textContent);
  box.appendChild(ttl);

  /* いまの内容を1行で言う。押すたびにここが変わる＝結果が先に見える */
  const now = el('p', 'psch-now');
  box.appendChild(now);

  const cur = () => store.anchorSchedule(a.id);
  const weekBtns = [];
  const paint = () => {
    const c = cur();
    now.textContent = scheduleLabel({ days: c.days, weeks: c.weeks }) || '毎日';
    /* 曜日を選んでいないと、週は意味を持たない（第n週＝n回目のその曜日のため） */
    weekBtns.forEach(b => { b.disabled = !c.days.length; });
    render();                                     /* 後ろのカードの札も合わせる */
  };

  const group = (label, note) => {
    const g = el('div', 'psch-g');
    const lb = el('span', 'psch-lb');
    lb.textContent = label;
    g.appendChild(lb);
    if (note) { const nt = el('span', 'psch-note'); nt.textContent = note; g.appendChild(nt); }
    const row = el('div', 'psch-row');
    g.appendChild(row);
    box.appendChild(g);
    return row;
  };

  /* --- 曜日 --- */
  const dayRow = group('曜日', '選ばなければ毎日');
  (typeof store.dayValues === 'function' ? store.dayValues() : [0, 1, 2, 3, 4, 5, 6]).forEach(d => {
    const b = el('button', 'psch-chip');
    b.type = 'button';
    b.textContent = DAY_NAMES[d];
    const sync = () => b.setAttribute('aria-pressed', cur().days.indexOf(d) >= 0 ? 'true' : 'false');
    sync();
    b.addEventListener('click', ev => {
      ev.preventDefault();
      const c = cur();
      const on = c.days.indexOf(d) < 0;
      const days = on ? c.days.concat(d) : c.days.filter(x => x !== d);
      store.setAnchorSchedule(a.id, { days, weeks: c.weeks });
      sync();
      /* 曜日を全部外すと週も落ちるので、週の押し具合も引き直す */
      weekBtns.forEach(w => w.sync());
      paint();
    });
    dayRow.appendChild(b);
  });

  /* --- 週 --- */
  const weekRow = group('週', '第2火曜 ＝ その月の2回目の火曜日');
  (typeof store.weekValues === 'function' ? store.weekValues() : [1, 2, 3, 4, 5]).forEach(w => {
    const b = el('button', 'psch-chip');
    b.type = 'button';
    b.textContent = WEEK_NAMES[w] || String(w);
    b.sync = () => b.setAttribute('aria-pressed', cur().weeks.indexOf(w) >= 0 ? 'true' : 'false');
    b.sync();
    b.addEventListener('click', ev => {
      ev.preventDefault();
      const c = cur();
      const on = c.weeks.indexOf(w) < 0;
      const weeks = on ? c.weeks.concat(w) : c.weeks.filter(x => x !== w);
      store.setAnchorSchedule(a.id, { days: c.days, weeks });
      b.sync();
      paint();
    });
    weekBtns.push(b);
    weekRow.appendChild(b);
  });

  const done = el('button', 'psch-done');
  done.type = 'button';
  done.textContent = '閉じる';
  done.addEventListener('click', ev => { ev.preventDefault(); finish(); });
  box.appendChild(done);

  /* 閉じたときに、そのきっかけが今日の分でなくなっていたら黙って消さずに伝える。
     何も言わずに消えると「無くなった」に見える */
  function finish() {
    closeSchedule(true);
    if (showAllAnchors) return;
    if (!CFG.schedule || typeof store.anchorDue !== 'function' || store.anchorDue(a.id)) return;
    const lb = scheduleLabel(A.get(a.id) || a) || '毎日';
    toast('「' + a.name + '」は ' + lb + '。今日は出ない', {
      label: 'ぜんぶ見る',
      undo: false,   /* 取り消しではない。⌘Z の積み重ねに入れない（js/undo.js） */
      on: () => setShowAll(true),
    });
  }

  const eat = ev => { ev.preventDefault(); ev.stopPropagation(); };
  back.addEventListener('pointerdown', eat);
  back.addEventListener('click', eat);
  back.addEventListener('pointerup', ev => { eat(ev); finish(); });

  const onKey = ev => {
    if (ev.key !== 'Escape' || fromFeedback(ev)) return;
    ev.preventDefault(); ev.stopPropagation();
    finish();
  };
  window.addEventListener('keydown', onKey, true);

  document.body.appendChild(back);
  document.body.appendChild(box);
  schedPop = { back, box, onKey, was };
  paint();
  const first = box.querySelector('.psch-chip');
  if (first) first.focus({ preventScroll: true });
}

/* 「ぜんぶ見る」の切り替え。戻し方が画面に見えていること（海の「フィルター」と同じ言い方） */
function setShowAll(on) {
  const next = !!on;
  if (showAllAnchors === next) return;
  showAllAnchors = next;
  syncAllBtn();
  render();
}

function syncAllBtn() {
  if (!allBtn) return;
  /* 日にちを決めたきっかけが1つも無ければ、切り替える意味が無いので出さない */
  let any = false;
  try { any = CFG.schedule && A.list().some(a => (a.days || []).length); } catch (e) { any = false; }
  allBtn.hidden = !any;
  allBtn.textContent = showAllAnchors ? '今日のぶんだけ' : 'ぜんぶ見る';
  allBtn.setAttribute('aria-pressed', showAllAnchors ? 'true' : 'false');
  allBtn.setAttribute('aria-label', showAllAnchors
    ? '今日の日のきっかけだけを出す' : '日にちに関わらず、ぜんぶのきっかけを出す');
}

function makeGrip(a, index, total) {
  /* きっかけが1つしかないときは、動かしようがない。
     押せないボタンを置くより、印（丸）だけを出す——できない操作を見せない */
  if (total < 2) return el('span', 'dot');

  const g = el('button', 'ghandle');
  g.type = 'button';
  g.dataset.fk = 'grip:' + a.id;
  /* 色はアンカー個体の印。文字ではなく丸が持つ（色つきの文字は 4.5:1 を割るため） */
  g.appendChild(el('span', 'dot'));
  const gr = el('span', 'gr', '⠿');
  gr.setAttribute('aria-hidden', 'true');
  g.appendChild(gr);
  g.setAttribute('aria-label',
    a.name + ' をドラッグして並べ替える（' + (index + 1) + ' / ' + total + '）。上下の矢印キーでも動かせる');

  g.addEventListener('pointerdown', ev => {
    ev.stopPropagation();          /* バブルのジェスチャ層へ渡さない */
    if (ev.button != null && ev.button !== 0) return;
    beginReorder(a, ev);
  });
  g.addEventListener('keydown', ev => {
    let d = 0;
    if (ev.key === 'ArrowUp') d = -1;
    else if (ev.key === 'ArrowDown') d = +1;
    else return;
    ev.preventDefault();
    wantFocus = 'grip:' + a.id;
    if (!A.move(a.id, d)) wantFocus = null;   /* 端では動かない */
  });
  /* 取っ手を押しただけでは何もしない（押した瞬間に並びが動くと事故になる） */
  g.addEventListener('click', ev => ev.preventDefault());
  return g;
}

/* そのきっかけにぶら下がっているバブルのノード。並べ替えのあいだ一緒に運ぶ。
   バブルはカードの .grid の中に居るので、カードごと引ける
   （面に絶対配置していた頃は entries と drift の nodeOf を突き合わせていた）。 */
function bubblesOfAnchor(anchorId) {
  const r = anchorRef[anchorId];
  if (!r || !r.grid) return [];
  return [...r.grid.querySelectorAll('.bub')];
}

/* 表示の並びでの行き先を、store の並びでのずらし量に直す。

   表示と store の並びは一致しない：今日だけの枠は上へ抜き出され、
   予定の日でないきっかけは表示に出ていない。
   だから「表示上で自分の直前に来るカード」を手がかりに、store 側の位置を出す。
   （前は表示の番号をそのまま delta にしていたので、隠れているカードがあると
     1つ多く／少なく動いていた。今日だけの枠を上へ出すとそれが常態になるので、ここで直した） */
function storeDeltaFor(id, target) {
  const order = A.list().map(x => x.id);
  const from = order.indexOf(id);
  if (from < 0) return 0;
  const others = reorderable.filter(x => x !== id);
  let to;
  if (target <= 0) {
    /* 表示のいちばん上へ。表示に出ている先頭のカードの位置に入る */
    const first = others.length ? order.indexOf(others[0]) : from;
    to = Math.min(from, first < 0 ? from : first);
  } else {
    const before = others[Math.min(target, others.length) - 1];
    const b = order.indexOf(before);
    if (b < 0) return 0;
    to = b >= from ? b : b + 1;
  }
  return to - from;
}

function beginReorder(a, ev) {
  endReorder();
  const ids = reorderable.slice();
  const from = ids.indexOf(a.id);
  if (from < 0 || ids.length < 2) return;
  closeAnchorMenu();
  reorder = {
    id: a.id, from, ids,
    /* 掴んだカードにぶら下がっているバブルのノード。
       カードだけを動かすと、中のバブルが元の位置に取り残される（利用者の指摘）。
       ここで控えておいて、followFinger で一緒に動かす */
    bubs: bubblesOfAnchor(a.id),
    startY: ev.clientY, y: ev.clientY,
    /* 送っている間もカードが指の下に留まるよう、掴んだときのスクロール位置を覚える */
    startScroll: scrollEl ? scrollEl.scrollTop : 0,
    moved: false, target: from,
  };
  window.addEventListener('pointermove', onReorderMove, true);
  window.addEventListener('pointerup', onReorderUp, true);
  window.addEventListener('pointercancel', onReorderCancel, true);
  window.addEventListener('keydown', onReorderKey, true);
}

function onReorderMove(ev) {
  if (!reorder) return;
  reorder.y = ev.clientY;
  if (!reorder.moved) {
    if (Math.abs(ev.clientY - reorder.startY) < REORDER_SLOP) return;
    reorder.moved = true;
    surfaceEl.classList.add('is-reordering');
    const r = anchorRef[reorder.id];
    if (r && r.box) r.box.classList.add('is-lifted');
  }
  if (ev.cancelable) ev.preventDefault();
  reorder.target = targetIndexAt(ev.clientY);
  paintDropLine();
  followFinger();
  updateEdgeScroll();
}

/* 掴んだカードを指の下に留める。スクロールした分も足す（送っている間もずれない）。
   動きを減らす設定のときは追わせない——行き先は落とし先の線だけで伝える */
function followFinger() {
  if (!reorder || !reorder.moved || reduceMotion.matches) return;
  const r = anchorRef[reorder.id];
  if (!r || !r.box) return;
  const scrolled = (scrollEl ? scrollEl.scrollTop : 0) - reorder.startScroll;
  const dy = (reorder.y - reorder.startY) + scrolled;
  r.box.style.transform = 'translateY(' + dy + 'px)';
  /* バブルも一緒に動かす。**transform は使えない**——drift が毎コマ
     自分の位置を transform に書き込むので、上書き合戦になる。
     CSS の translate プロパティは transform とは別枠で、掛け合わされる
     （translate → rotate → scale → transform の順）。ここだけを借りる。 */
  reorder.bubs.forEach(n => { n.style.translate = '0px ' + dy + 'px'; });
}

/* 上端／下端まで運んだら、一覧を送る */
function updateEdgeScroll() {
  if (!reorder || !reorder.moved || !scrollEl) { stopEdgeScroll(); return; }
  const r = scrollEl.getBoundingClientRect();
  let dir = 0;
  if (reorder.y < r.top + EDGE_ZONE) dir = -1;
  else if (reorder.y > r.bottom - EDGE_ZONE) dir = 1;
  if (!dir) { stopEdgeScroll(); return; }
  if (edgeTimer && edgeDir === dir) return;
  stopEdgeScroll();
  edgeDir = dir;
  edgeTimer = setInterval(() => {
    if (!reorder) { stopEdgeScroll(); return; }
    const was = scrollEl.scrollTop;
    scrollEl.scrollTop = was + edgeDir * EDGE_STEP;
    if (scrollEl.scrollTop === was) { stopEdgeScroll(); return; }   /* 端まで来た */
    reorder.target = targetIndexAt(reorder.y);
    paintDropLine();
    followFinger();
  }, 16);
}

/* --- バブルを掴んでいる間の、端での送り（利用者の指摘）---

   カードの並べ替えには前から入っていたが、**バブルのドラッグには入っていなかった**。
   カードは1枚 245px あって画面には3枚ぶんしか入らないので、
   いま見えていないカードへは**そもそも運べなかった**——
   途中で離すしかなく、離せば未分類へ落ちる。
   運べないのに運ぼうとする、が「挙動が不自然」のもう半分。

   送っている間もバブルは指の下に留まる（ドラッグ層は画面座標なので、
   面がスクロールしてもバブルは動かない）。動くのは下の景色のほう。 */
let dragEdgeTimer = 0, dragEdgeDir = 0;

function stopDragEdge() {
  if (dragEdgeTimer) clearInterval(dragEdgeTimer);
  dragEdgeTimer = 0; dragEdgeDir = 0;
}

function updateDragEdge(pt) {
  if (!drag || !scrollEl || !(pt.y >= 0)) { stopDragEdge(); return; }
  const r = scrollEl.getBoundingClientRect();
  let dir = 0;
  if (pt.y < r.top + EDGE_ZONE) dir = -1;
  else if (pt.y > r.bottom - EDGE_ZONE) dir = 1;
  if (!dir) { stopDragEdge(); return; }
  if (dragEdgeTimer && dragEdgeDir === dir) return;
  stopDragEdge();
  dragEdgeDir = dir;
  dragEdgeTimer = setInterval(() => {
    if (!drag) { stopDragEdge(); return; }
    const was = scrollEl.scrollTop;
    scrollEl.scrollTop = was + dragEdgeDir * EDGE_STEP;
    if (scrollEl.scrollTop === was) { stopDragEdge(); return; }     /* 端まで来た */
    markOver(lastPt);        /* 景色が動いたぶん、光る枠も選び直す */
  }, 16);
}

function stopEdgeScroll() {
  if (edgeTimer) clearInterval(edgeTimer);
  edgeTimer = 0; edgeDir = 0;
}

/* 指より上にあるカードの数。掴んでいるカードは数えない。
   これがそのまま「掴んでいるカードを抜いた並び」での行き先の番号になる */
function targetIndexAt(y) {
  let t = 0;
  reorder.ids.forEach(id => {
    if (id === reorder.id) return;
    const b = boxOf(id);
    if (b && y > b.top + b.height / 2) t++;
  });
  return t;
}

function paintDropLine() {
  const others = reorder.ids.filter(id => id !== reorder.id);
  if (!others.length) return;
  if (!dropLine) {
    dropLine = el('div', 'plan-dropline');
    dropLine.setAttribute('aria-hidden', 'true');
  }
  if (dropLine.parentNode !== surfaceEl) surfaceEl.appendChild(dropLine);
  const sr = surfaceEl.getBoundingClientRect();
  const t = Math.max(0, Math.min(others.length, reorder.target));
  const b = t <= 0 ? boxOf(others[0]) : boxOf(others[t - 1]);
  if (!b) return;
  const y = (t <= 0 ? b.top - 6 : b.bottom + 4) - sr.top;
  dropLine.style.transform = 'translateY(' + Math.round(y) + 'px)';
}

function onReorderUp() {
  const st = reorder;
  endReorder();
  if (!st || !st.moved) return;
  const delta = storeDeltaFor(st.id, st.target);
  if (!delta) { render(); return; }     /* 位置が変わらないなら、見た目だけ戻す */
  wantFocus = 'grip:' + st.id;
  /* store が動けば emit → render が走る。走らなかったときのために念のため戻す */
  if (!A.move(st.id, delta)) { wantFocus = null; render(); }
}

function onReorderCancel() { endReorder(); render(); }

function onReorderKey(ev) {
  if (ev.key !== 'Escape' || !reorder) return;
  ev.preventDefault();
  endReorder();
  render();
}

function endReorder() {
  stopEdgeScroll();
  window.removeEventListener('pointermove', onReorderMove, true);
  window.removeEventListener('pointerup', onReorderUp, true);
  window.removeEventListener('pointercancel', onReorderCancel, true);
  window.removeEventListener('keydown', onReorderKey, true);
  if (reorder) {
    const r = anchorRef[reorder.id];
    if (r && r.box) { r.box.classList.remove('is-lifted'); r.box.style.transform = ''; }
    /* 借りていた translate を返す。返さないと、次に drift が置いた位置から
       ずっとずれたままになる（transform とは別枠なので、drift 側では消えない） */
    (reorder.bubs || []).forEach(n => { if (n && n.style) n.style.translate = ''; });
  }
  if (surfaceEl) surfaceEl.classList.remove('is-reordering');
  if (dropLine && dropLine.parentNode) dropLine.remove();
  reorder = null;
}

/* ---------------- 面の寸法 ----------------

   ★2つの格子があり、間隔が違う。混ぜないこと。
     ・カードの幅 … バブルの直径の整数倍（cols * 96px）。利用者の指示。
     ・升目の格子 … 中心間 CELL_PITCH（112px）。井戸をここに置く。
       96px 刻みにすると隣どうしの中心が 96px しか離れず、収まったバブルが
       押し合って止まらない（ぶつかる間合いが 100px あるため）。

   カードの幅は変えずに、その中で升目の列数を減らす形で両立させている:
     288px（=3×96）の中に 112px の升目は 2 列。使う幅は 224px で、残り 64px は
     左右 32px ずつの余白になる（CSS 側の justify-content:center と揃えてある）。

   セルの横方向の padding は 0（padding を入れるとカード幅が直径の整数倍でなくなる）。
   枠線は border ではなく outline + outline-offset:-1px で描く——
   border は box-sizing:border-box のもとで中身の幅を 2px 削るため。 */
function layout() {
  if (!scrollEl || !surfaceEl) return false;
  const avail = scrollEl.clientWidth;
  if (!avail) return false;   /* mount の時点では 0（契約 §14）。onShow から呼び直す */
  const next = Math.max(1, Math.min(MAX_COLS, Math.floor(avail / BUB_SIZE)));
  const cardW = next * BUB_SIZE;
  /* 升目は必ず 1 列は取る。狭い画面ではカード幅より升目のほうが広くなるが、
     そのときも升目は1つだけなので、押し合う相手がいない */
  const nextSlots = Math.max(1, Math.floor(cardW / CELL_PITCH));
  const changed = next !== cols || nextSlots !== slotCols;
  cols = next;
  slotCols = nextSlots;
  surfaceEl.style.setProperty('--cols', String(cols));
  surfaceEl.style.setProperty('--bd', BUB_SIZE + 'px');
  surfaceEl.style.setProperty('--gcols', String(slotCols));
  surfaceEl.style.setProperty('--pitch', CELL_PITCH + 'px');
  surfaceEl.style.width = cardW + 'px';
  /* 列数が変われば行数も変わる。井戸を並べる範囲でもあるので取り直す */
  Object.keys(anchorRef).forEach(w => {
    const r = anchorRef[w];
    if (r.grid) r.grid.style.height = rowsFor(r.count) * CELL_PITCH + 'px';
  });
  return changed;
}

/* ---------------- 枠 ---------------- */

function commitRename(id, value) {
  const v = String(value == null ? '' : value).trim();
  renaming = null;
  wantFocus = 'amenu:' + id;
  if (v && v !== nameOf(id)) {
    if (!A.rename(id, v)) { toast('その名前にはできない'); }
  }
  render();
}

/* 枠の中身（バブルの並び）と、その下に開く詳細。
   詳細はバブルの真下には置けないので、枠のいちばん下にまとめる */
function fillFrame(box, items, where) {
  const anchorId = where === UNSORTED ? null : where;

  /* バブルの置き場。この中に升目（＝引力の井戸）が並ぶ。
     幅は必ず cols * BUB_SIZE（＝直径の整数倍）。横の余白はここには置かない——
     置くとカード幅が直径の整数倍でなくなる。
     升目の列は、この幅の中で中央に寄せる（CELL_PITCH ずつの格子） */
  const grid = el('div', 'grid');
  grid.style.height = rowsFor(items.length) * CELL_PITCH + 'px';

  items.forEach(t => grid.appendChild(makeItemBubble(t, where)));
  box.appendChild(grid);

  const opened = items.filter(t => openKeys.has(keyOf(t.id, where)));
  if (!opened.length) return grid;
  const dwrap = el('div', 'dwrap');
  opened.forEach(t => {
    const key = keyOf(t.id, where);
    const d = detailFor(key, t, anchorId);
    d.sync();
    const bub = grid.querySelector('[data-key="' + cssEscape(key) + '"]');
    if (bub) bub.setAttribute('aria-controls', d.node.id);
    dwrap.appendChild(d.node);
  });
  box.appendChild(dwrap);
  return grid;
}

/* 何行いるか。空でも1行ぶんは開けておく——落とし先として見えている必要がある。
   割るのは cols（カード幅の倍数）ではなく slotCols（升目の列数） */
/* 升目の行数。**空のカードは 0 行**（レビューの指摘）。
   前は空でも1行ぶん（112px）確保していたので、いちばん場所を食っているのが
   空のカード、という状態になっていた——A-6 の「空き枠を目立たせない」の逆。
   置き場所が消えるわけではない：カードの当たり判定はカード全体なので、
   升目が 0 行でも狙う的は小さくならない（見出しのぶんの高さが残る） */
function rowsFor(n) {
  if (!n) return 0;
  return Math.ceil(n / Math.max(1, slotCols));
}

/* querySelector に入れる前に、属性値の " と \ だけ逃がす。
   key は id とアンカー id からできているが、外から来た文字が混ざらないとは限らない */
function cssEscape(v) {
  return String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

/* 未分類 = この画面に来たが、まだどのきっかけにも入っていないもの（store.planUnsorted）。
   いちばん下に置く（追補5 §2）。面には重力があるので、どこにも掴まれていないものが
   下に溜まるのが自然に見える。ここは「まだ決めていない」を責めない場所なので、
   件数以外の数字（割合・残り）は出さない。 */
function makeUnsortedFrame() {
  const box = el('section', 'anchor is-unsorted');
  box.dataset.where = 'unsorted';
  box.setAttribute('aria-label', '未分類');

  const hd = el('div', 'hd');
  hd.appendChild(el('span', 'nm', '未分類'));
  const items = planUnsorted();
  const n = el('span', 'n');
  /* 件数は出さない（レビューの指摘）。ぶら下がるバブルはカードの中に見えているので、
     数字は情報を足していない。増えたときに「溜まった数の名指し」だけが残る。
     A-17 で今日の画面について決めた「件数も出さない」と同じ扱いにそろえる。
     「はじめた」の印だけは残す——あれは数ではなく状態 */
  n.textContent = '';
  hd.appendChild(n);
  box.appendChild(hd);

  const grid = fillFrame(box, items, UNSORTED);

  if (!items.length) {
    box.appendChild(el('p', 'empty',
      CFG.unsortedNote));
  }

  /* **この画面で書く口は、ここひとつ**（利用者の指示）。
     書いたものにはタグも一緒に付けられる——付け先を決めるのは、
     どのカードにぶら下げるかとは別の軸なので。
     枠へ載せるのは、書いたあとに上の枠へドラッグする。 */
  if (composerAnchor === UNSORTED) {
    if (composerBox._tags) renderComposerTags(composerBox._tags);
    box.appendChild(composerBox);
  } else {
    const hang = el('button', 'phang');
    hang.type = 'button';
    hang.dataset.fk = 'hang:' + UNSORTED;
    hang.appendChild(el('span', 'pl', '＋'));
    hang.appendChild(el('span', null, 'ここに書く'));
    hang.setAttribute('aria-label', '未分類に書く');
    hang.addEventListener('pointerdown', ev => ev.stopPropagation());
    hang.addEventListener('click', ev => {
      ev.preventDefault();
      composerAnchor = UNSORTED;
      wantFocus = 'compose';
      render();
    });
    box.appendChild(hang);
  }

  anchorRef[UNSORTED] = { box, grid, count: items.length };
  return box;
}

function makeAnchorFrame(a, index, total, special) {
  const box = el('section', 'anchor');
  if (special) box.classList.add('is-special');
  box.dataset.anchor = a.id;
  box.dataset.where = a.id;
  box.style.setProperty('--c', colorOf(a));
  if (a.hue == null) box.classList.add('no-hue');
  box.setAttribute('aria-label', a.name);

  /* 見出し。アンカーそのものは記録の対象ではないので、押せる面にはしない。
     ▶ も置かない（見出しは行動ではない） */
  const hd = el('div', 'hd');

  if (renaming === a.id) {
    const inp = el('input', 'nmin');
    inp.type = 'text';
    inp.value = a.name;                 /* value は属性ではないので HTML として解釈されない */
    inp.autocomplete = 'off';
    inp.dataset.fk = 'aname:' + a.id;
    inp.setAttribute('aria-label', CFG.word + 'の名前');
    inp.addEventListener('pointerdown', ev => ev.stopPropagation());
    inp.addEventListener('keydown', ev => {
      if (ev.key === 'Enter') {
        if (ev.isComposing || ev.keyCode === 229) return;   /* 変換の確定は拾わない */
        ev.preventDefault(); commitRename(a.id, inp.value);
      }
      else if (ev.key === 'Escape') { ev.preventDefault(); renaming = null; wantFocus = 'amenu:' + a.id; render(); }
    });
    inp.addEventListener('blur', () => {
      if (inRender || renaming !== a.id) return;
      commitRename(a.id, inp.value);
    });
    hd.appendChild(inp);
  } else {
    /* 今日だけの枠には取っ手を出さない（場所を決めているのは「今日」なので）。
       **色の印だけは残す。**取っ手の中に同居しているので、丸だけを出す
       ——色はカードを見分けるための印で、並べ替えとは別のこと */
    hd.appendChild(special ? el('span', 'dot') : makeGrip(a, index, total));
    hd.appendChild(el('span', 'nm', escapeHtml(a.name)));
  }

  /* 日にちの札。名前のすぐ後ろ。毎日なら出さない */
  const sl = scheduleLabel(a);
  if (sl) {
    const chip = el('span', 'asched');
    chip.textContent = sl;                       /* 組み立てた文字。innerHTML には入れない */
    hd.appendChild(chip);
  }

  const items = A.itemsIn(a.id);
  const n = el('span', 'n');
  const started = items.filter(t => isStarted(t.id, a.id)).length;
  n.textContent = items.length
    ? (started ? DONE_LB + ' ' + started : '')
    : '';
  hd.appendChild(n);

  const menuBtn = el('button', 'amenu');
  menuBtn.type = 'button';
  menuBtn.dataset.fk = 'amenu:' + a.id;
  menuBtn.appendChild(el('span', 'gl', '⋮'));
  menuBtn.setAttribute('aria-haspopup', 'menu');
  menuBtn.setAttribute('aria-expanded', 'false');
  menuBtn.setAttribute('aria-label', a.name + ' のメニュー');
  menuBtn.addEventListener('pointerdown', ev => ev.stopPropagation());
  menuBtn.addEventListener('click', ev => {
    ev.stopPropagation();
    if (menuOwner === menuBtn) { closeAnchorMenu(); return; }
    openAnchorMenu(a, index, total, menuBtn, hd);
  });
  hd.appendChild(menuBtn);
  box.appendChild(hd);

  const grid = fillFrame(box, items, a.id);

  /* **カードごとの入力欄は置かない**（利用者の指示）。
     書く場所はいちばん下の「未分類」ひとつだけで、そこから枠へ運ぶ。

     前は枠ごとに [＋ここにぶら下げる] があった。書く口が枠の数だけあると、
     画面の下ほど「書けるところ」が増えていき、**枠を選んでから書く**ことになる。
     この画面の枠は「きっかけ」＝すでに毎日起きている行動なので、
     思いついたことのほうが先にあって、繋ぎ先はあとから決まる。順番が逆だった。 */

  anchorRef[a.id] = { box, grid, count: items.length, index };
  return box;
}

/* ---------------- 入力（未分類に書く／枠の追加） ---------------- */

/* 入力欄は再描画のたびに作り直すと、打ちかけが消えてカーソルも飛ぶ。
   だからノードは1つだけ作って、開いているアンカーの下へ付け替える。 */
/* 書くときに選べる項目（タグ・期間）。海・今日と同じ部品（js/composeopts.js。2026-11-27 Issue #99）。
   選んだタグは送ったあとも残す（同じタグのものを続けて書くのが楽）。
   札に出さないタグ: **完了**（専用の道がある）と**この画面の軸**（ここで書いた時点で必ず付く） */
function renderComposerTags(opts) {
  if (opts) opts.render();
}

function makeComposer() {
  const boxEl = el('div', 'pcompose');
  const opts = makeComposeOpts({ store, skip: () => ['done', CFG.axisTag] });
  boxEl.appendChild(opts.node);
  boxEl._tags = opts;
  const inp = el('input', 'in');
  inp.addEventListener('focus', () => opts.open());
  boxEl.addEventListener('focusout', () => opts.closeSoon(boxEl, inp));
  inp.type = 'text';
  inp.placeholder = '思いついたことを書く';
  inp.autocomplete = 'off';
  inp.dataset.fk = 'compose';
  inp.setAttribute('aria-label', '未分類に書く');
  inp.addEventListener('pointerdown', ev => ev.stopPropagation());
  inp.addEventListener('keydown', ev => {
    if (ev.key === 'Escape') {
      ev.preventDefault();
      const back = composerAnchor;
      composerAnchor = null;
      wantFocus = back ? 'hang:' + back : null;
      render();
      return;
    }
    if (ev.key !== 'Enter') return;
    if (ev.isComposing || ev.keyCode === 229) return;   /* 変換の確定は拾わない（海の書く欄と同じ。2026-12-05 Issue #102） */
    ev.preventDefault();
    const text = inp.value.trim();
    const target = composerAnchor;
    if (!text || !target) {
      composerAnchor = null;
      wantFocus = target ? 'hang:' + target : null;
      render();
      return;
    }
    /* 習慣の計画は「今日の選択」ではないので today は立てない。
       この画面で生まれたものなので、この画面の軸は立てる（外したとき未分類に残る）。
       **カードにはぶら下げない。**書く口は未分類ひとつだけになったので、
       ここで生まれたものは必ず未分類に落ちる。枠へ載せるのは、そのあとのドラッグ。 */
    const t = store.add(text);
    if (t && t.id) {
      playSfx('add');
      setPlan(t.id, true);
      opts.apply(t.id);          /* 選んだタグ・期間（Issue #99） */
    }
    inp.value = '';
    wantFocus = 'compose';       /* 続けて書けるように開けたままにする */
    render();
  });
  boxEl.appendChild(inp);
  return boxEl;
}

function syncAddBox() {
  const open = addBox.classList.contains('is-open');
  addBtn.hidden = open;
  addInput.hidden = !open;
}

/* ---------------- フォーカスの持ち回り ---------------- */

/* 再描画でバブルやボタンは作り直される。キーボードで操作している人の居場所が
   毎回消えてしまわないよう、どこにいたかを覚えて戻す。 */
function snapshotFocus() {
  const a = document.activeElement;
  if (!a || !a.closest || !pane || !pane.contains(a)) return null;
  const s = { fk: (a.dataset && a.dataset.fk) || '', id: '' };
  const holder = a.closest('[data-id]');
  if (holder) s.id = holder.dataset.id || '';
  if (!s.fk && !s.id) return null;
  if (a.tagName === 'INPUT') { s.selStart = a.selectionStart; s.selEnd = a.selectionEnd; }
  return s;
}

function byFk(fk) {
  if (!fk) return null;
  return Array.from(pane.querySelectorAll('[data-fk]')).find(n => n.dataset.fk === fk) || null;
}

function place(node, s) {
  if (!node) return false;
  node.focus();
  if (s && s.selStart != null && node.setSelectionRange) {
    try { node.setSelectionRange(s.selStart, s.selEnd); } catch (e) { /* type によっては使えない */ }
  }
  return true;
}

function restoreFocus(s) {
  if (wantFocus) {
    const w = wantFocus; wantFocus = null;
    if (place(byFk(w), null)) return;
  }
  if (!s) return;
  if (place(byFk(s.fk), s)) return;
  /* 別の枠へ移ったなどでキーが変わったときは、同じ todo のバブルへ */
  if (!s.id) return;
  const bub = Array.from(pane.querySelectorAll('[data-key]')).find(n => n.dataset.id === s.id);
  if (bub && bub.tabIndex >= 0) bub.focus();
}

/* ---------------- 描画 ---------------- */

function render() {
  /* 描画中に store が動くことがある（閉じるときの保存など）。
     内側は捨ててよい。外側の描画がそのまま続きを引き受ける */
  if (inRender) return;
  inRender = true;
  try {
    closeAnchorMenu();
    const keep = snapshotFocus();
    renderedKeys = new Set();
    anchorRef = {};
    entries.clear();
    detachAll();

    const list = visibleAnchors();
    if (renaming && !A.get(renaming)) renaming = null;
    /* 消えたカードの下に入力欄を出したままにしない。
       未分類は「カード」ではないので、この検査から外す（A.get は必ず null を返す） */
    if (composerAnchor && composerAnchor !== UNSORTED) composerAnchor = null;

    /* ★消してよいのはセルだけ。面（surfaceEl）を replaceChildren すると、
       drift が面に置いたバブルのノードまで消える。drift は自分の側では
       「まだ在る」と思っているので、次の setItems でも作り直されず、
       バブルが1つも出なくなる（実際に踏んだ）。だから入れ物を分けてある */
    cellsEl.replaceChildren();
    /* 今日だけの枠を上へ。残りはユーザーの並びのまま下に続く（利用者の指示） */
    const special = list.filter(isSpecialToday);
    const rest = list.filter(a => !isSpecialToday(a));
    reorderable = rest.map(a => a.id);
    if (special.length) {
      const hd = el('p', 'plan-special-hd');
      hd.textContent = '今日だけ';
      cellsEl.appendChild(hd);
      special.forEach((a, i) => cellsEl.appendChild(makeAnchorFrame(a, i, special.length, true)));
    }
    rest.forEach((a, i) => cellsEl.appendChild(makeAnchorFrame(a, i, rest.length, false)));

    /* ヒントは「きっかけがまだ1つも無い」ときだけ。
       絞り込みで0件になっただけのときに出すと、作ったものが消えたように読める */
    const total = A.list().length;
    hintEl.hidden = total > 0;
    /* 今日の日のものが無いだけ、のときはそう言う。責めない書き方にする
       （「予定がありません」ではなく「今日の日のきっかけは無い」） */
    if (noneEl) {
      noneEl.hidden = !(total > 0 && list.length === 0 && !showAllAnchors);
      if (!noneEl.hidden) cellsEl.appendChild(noneEl);
    }
    syncAllBtn();
    cellsEl.appendChild(addBox);
    syncAddBox();

    /* 未分類はいちばん下（追補5 §2）。面には重力があるので、
       どこにも掴まれていないものが下に溜まって見えるのが自然。
       面のいちばん下＝未分類の底、になるよう、これより下には何も置かない */
    cellsEl.appendChild(makeUnsortedFrame());

    /* 画面から消えた詳細は、書きかけを保存してから捨てる */
    Array.from(details.keys()).forEach(k => {
      if (!renderedKeys.has(k)) closeDetail(k);
    });

    /* 升目の高さは中身の数で決まるので、組み終わってから測り直す */
    layout();

    restoreFocus(keep);
  } finally {
    inRender = false;
  }
}

/* ---------------- 画面モジュール ---------------- */

return {
  id: CFG.id,
  label: CFG.label,
  icon: CFG.icon,

  mount(node) {
    pane = node;
    tabbarEl = document.getElementById('tabbar');

    const wrap = el('div', 'plan');
    /* CSS の名前は共通（.plan-*）。画面ごとの差はこの1枚だけで付ける
       ——同じ見た目であることを、クラス名の共有そのもので担保する */
    wrap.classList.add('plan-' + CFG.id);

    /* 枠の一覧。数はユーザー次第なので、ここが縦にスクロールする。
       スクロールするのは外側（.plan-scroll）で、中の「面」（.plan-surface）は
       スクロールしない1枚の座標系。セルもバブルも同じ面に乗るので、
       スクロールしても両者がずれない */
    scrollEl = el('div', 'plan-scroll');
    surfaceEl = el('div', 'plan-surface');
    /* セルはこの中に組む。面そのものは drift のバブルの置き場なので、
       描画のたびに空にしてはいけない（消すとバブルが消える） */
    cellsEl = el('div', 'plan-cells');
    surfaceEl.appendChild(cellsEl);
    scrollEl.appendChild(surfaceEl);
    /* 「ぜんぶ見る」。日にちを決めたきっかけが1つも無ければ出さない
       （切り替える意味が無いものを画面に置かない）。
       戻し方が見えていること＝押すと文字が「今日のぶんだけ」に変わる
       （海の「フィルター」⇄「もどす」と同じ言い方） */
    allBtn = el('button', 'plan-all');
    allBtn.type = 'button';
    allBtn.hidden = true;
    allBtn.addEventListener('click', ev => { ev.preventDefault(); setShowAll(!showAllAnchors); });
    wrap.appendChild(allBtn);

    wrap.appendChild(scrollEl);

    /* きっかけが1つも無いときだけ出す案内。
       最初はここが画面のほぼ全部になる。何もできていない、とは言わない。
       「まだ空です」ではなく、次の一手だけを書く。 */
    hintEl = el('p', 'plan-hint', CFG.hint);
    hintEl.hidden = true;

    /* 今日の日のきっかけが無いときの1行。未達を名指ししない書き方（§0） */
    noneEl = el('p', 'plan-none',
      '今日の日のきっかけは無い。<br>「ぜんぶ見る」で、日にちに関わらず出せる。');
    noneEl.hidden = true;

    /* ＋ きっかけを足す */
    addBox = el('div', 'plan-addanchor');
    addBox.appendChild(hintEl);
    addBtn = el('button', 'addbtn');
    addBtn.type = 'button';
    addBtn.dataset.fk = 'addanchor';
    addBtn.appendChild(el('span', 'pl', '＋'));
    addBtn.appendChild(el('span', null, CFG.word + 'を追加'));
    addBtn.addEventListener('click', () => {
      addBox.classList.add('is-open');
      wantFocus = 'newanchor';
      addInput.value = '';
      render();
    });
    addBox.appendChild(addBtn);

    addInput = el('input', 'in');
    addInput.type = 'text';
    addInput.placeholder = CFG.namePlaceholder;
    addInput.autocomplete = 'off';
    addInput.dataset.fk = 'newanchor';
    addInput.hidden = true;
    addInput.setAttribute('aria-label', CFG.word + 'の名前');
    addInput.addEventListener('keydown', ev => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        addBox.classList.remove('is-open');
        wantFocus = 'addanchor';
        render();
        return;
      }
      if (ev.key !== 'Enter') return;
      if (ev.isComposing || ev.keyCode === 229) return;   /* 変換の確定は拾わない */
      ev.preventDefault();
      const v = addInput.value.trim();
      if (!v) {
        addBox.classList.remove('is-open');
        wantFocus = 'addanchor';
        render();
        return;
      }
      const a = A.add(v);
      if (!a) { toast(CFG.word + 'はこれ以上ふやせない'); return; }
      addInput.value = '';
      /* 枠を足しても、その下に入力欄は開かない（入力欄はもう未分類にしか無い）。
         続けて枠を足せるよう、足す口に居場所を残す */
      addBox.classList.remove('is-open');
      wantFocus = 'addanchor';
      render();
    });
    addBox.appendChild(addInput);

    composerBox = makeComposer();

    pane.appendChild(wrap);

    /* メニューの外を押したら閉じる。閉じるのは DOM の付け外しだけなので、
       押した先のボタンが作り直されて click を取りこぼす、ということが起きない */
    document.addEventListener('pointerdown', ev => {
      if (!menuPop) return;
      if (ev.target && ev.target.closest && ev.target.closest('.amenu-pop, .amenu')) return;
      closeAnchorMenu();
    }, true);
    document.addEventListener('keydown', ev => {
      if (ev.key === 'Escape' && menuPop) { closeAnchorMenu(); }
    });

    /* 幅が変われば列数が変わり、格子も井戸も変わる。
       mount の時点ではペインが display:none で幅 0 なので、ここでは寸法を決めない */
    if (typeof ResizeObserver === 'function') {
      resizeObs = new ResizeObserver(() => { layout(); });
      resizeObs.observe(scrollEl);
    } else {
      window.addEventListener('resize', () => { layout(); });
    }

    unsubscribe = store.on(render);
    render();
  },

  onShow() {
    store.rollover();   /* 日をまたいでいたら、今日する枠は残さない（きっかけの下は残る） */
    render();
    layout();           /* ここで初めてペインに幅が入る（契約 §14） */
  },

  /* 戻る（Android の戻るボタン・ブラウザの戻る。js/app.js の handleBack が呼ぶ）。2026-12-05 Issue #102。
     前はこの画面に受け口が無く、「日にちを決める」の板を開いたまま戻ると、板を残して後ろの画面だけが海へ切り替わっていた */
  onBack() {
    if (schedPop) { closeSchedule(true); return true; }
    if (menuPop) { closeAnchorMenu(); return true; }
    return false;
  },

  onHide() {
    closeSchedule(false);   /* 板は面の外（document.body）にあるので、画面を離れるときに畳む */
    closeAnchorMenu();
    endReorder();
    /* 書きかけを持ったまま画面を離れさせない */
    details.forEach(d => d.flush());
  },
};

}
