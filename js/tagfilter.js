/* タグのフィルター（スキン「海の生き物」ではクラゲ）の、海と今日で共通の決まり（2026-12-30 Issue #112）。

   > 海の今日のくらげのタグ選択UIの統一。全部、未完了を1番上、未完了がデフォルト。
   > デフォルトは設定から選択できるようにして。海のを今日のと同じUIにして、タグなしをその他にして

   前は海（js/screens/sea.js）と今日（js/screens/today.js）が別々に一覧を組んでいて、先頭の行・既定・「タグ無し」の置き場が違っていた。
     ・並び：未完了 → ぜんぶ → 自分のタグ → 最初からあるタグ →（海だけ）日付 → その他（タグ無し）
     ・未完了・ぜんぶは「眺め」。どちらか 1 つだけで、タグとは重ねない
       （「または」で重ねると、未完了を選んだままタグを足しても何も狭まらないため）
     ・タグ・日付・タグ無しは重ねて選べる（「または」）。全部外すと、設定で選んだ既定に戻る
     ・既定は設定の「タグのフィルターの、はじめの選び方」（js/prefs.js の tagView）
   どの泡が当てはまるかは画面ごとに違う（海は完了を出さない）ので、それぞれの画面が持つ。
   前半は DOM を触らない計算（tests/tagfilter.test.mjs が見る） */

export const VIEW_OPEN = '\u0000open';
export const VIEW_ALL = '\u0000all';
export const NO_TAG = '\u0000none';
export const VIEW_NAME = { [VIEW_OPEN]: '未完了', [VIEW_ALL]: 'ぜんぶ', [NO_TAG]: 'タグ無し' };
export const GROUP_NAME = { mine: '自分のタグ', fixed: '最初からあるタグ', date: '日付', other: 'その他' };

const VIEWS = [VIEW_OPEN, VIEW_ALL];
export function isView(id) { return VIEWS.indexOf(id) >= 0; }

/* 設定の値（tagView）→ 選ぶもの。読めない値は未完了 */
export function defaultKey(v) {
  return v === 'all' ? VIEW_ALL : v === 'none' ? NO_TAG : VIEW_OPEN;
}

/* 一覧に出す行。tags は store.tags() の並びのまま。
   skip … 出さないタグの id。set … いま選んでいるもの（隠したタグも、選んでいる間は外せるように残す）。
   dates … 日付の行（海だけ）。colorOf … タグの色の読み方 */
export function filterChoices({ tags, skip, set, dates, colorOf } = {}) {
  const mine = [], fixed = [];
  (Array.isArray(tags) ? tags : []).forEach(t => {
    if (!t || typeof t.id !== 'string' || (skip || []).indexOf(t.id) >= 0) return;
    if (t.hidden && !(set && set.has(t.id))) return;
    const row = { id: t.id, name: t.name || 'タグ', color: colorOf ? colorOf(t) : t.color, group: t.special ? 'fixed' : 'mine' };
    (t.special ? fixed : mine).push(row);
  });
  return [
    { id: VIEW_OPEN, name: VIEW_NAME[VIEW_OPEN], group: 'view' },
    { id: VIEW_ALL, name: VIEW_NAME[VIEW_ALL], group: 'view' },
  ].concat(mine, fixed, (dates || []).map(d => ({ id: d.id, name: d.name, group: 'date' })),
    [{ id: NO_TAG, name: VIEW_NAME[NO_TAG], group: 'other' }]);
}

/* 押したあとの選び方（新しい Set を返す）。眺めは 1 つだけ、ほかは入れ／外し。空になったら既定 */
export function toggleKey(set, id, def) {
  if (isView(id)) return new Set([id]);
  const next = new Set([...set].filter(k => !isView(k)));
  if (next.has(id)) next.delete(id); else next.add(id);
  return next.size ? next : new Set([def]);
}

/* 一覧から消えたもの（設定で消したタグなど）を外す。変わらなければ同じ Set を返す */
export function pruneKeys(set, choices, def) {
  const ok = new Set(choices.map(c => c.id));
  const keep = [...set].filter(k => ok.has(k));
  if (keep.length && keep.length === set.size) return set;
  return new Set(keep.length ? keep : [def]);
}

/* いまの眺めの名前。2つ以上は「◯◯ と 2つ」（全部並べると札からはみ出す） */
export function filterName(set, choices) {
  const names = [...set].map(k => (choices.find(c => c.id === k) || {}).name)
    .filter(n => typeof n === 'string' && n);
  if (!names.length) return '';
  return names.length === 1 ? names[0] : names[0] + ' と ' + (names.length - 1) + 'つ';
}

/* 既定のままか（ボタンの縁を立てない） */
export function isDefault(set, def) { return set.size === 1 && set.has(def); }

/* ---- 選び札（DOM）。見た目は css/base.css の .tagpop、置き場は各画面の className ----
   opts: { className, choices, has(id), onPick(id), onClose(restoreFocus) }。-> 札のノード */
export function buildFilterPop(opts) {
  const mk = (tag, cls) => { const n = document.createElement(tag); if (cls) n.className = cls; return n; };
  const pop = mk('div', 'tagpop ' + (opts.className || ''));
  pop.setAttribute('role', 'menu');
  pop.setAttribute('aria-label', 'タグでフィルター');
  const rows = [];
  const sync = () => rows.forEach(r => r.btn.setAttribute('aria-checked', opts.has(r.id) ? 'true' : 'false'));
  let last = 'view';
  opts.choices.forEach(c => {
    /* まとまりが変わるところに小見出し。押せない文字なので矢印キーの移動には入らない */
    if (c.group !== last && GROUP_NAME[c.group]) {
      const h = mk('div', 'tf-head');
      h.setAttribute('role', 'presentation');
      h.textContent = GROUP_NAME[c.group];
      pop.appendChild(h);
    }
    last = c.group;
    const b = mk('button', 'tf-row');
    b.type = 'button';
    b.setAttribute('role', isView(c.id) ? 'menuitemradio' : 'menuitemcheckbox');
    if (c.id === VIEW_ALL) b.classList.add('is-last-view');
    const dot = mk('span', 'dot');
    dot.setAttribute('aria-hidden', 'true');
    if (c.color) dot.style.setProperty('--tcd', c.color);
    else dot.classList.add('is-none');
    const nm = mk('span', 'nm');
    nm.textContent = c.name;                 /* ユーザーの文字。innerHTML には入れない */
    b.appendChild(dot);
    b.appendChild(nm);
    b.addEventListener('click', ev => {
      ev.preventDefault();
      opts.onPick(c.id);
      /* タグは重ねられるので、選んでも閉じない。眺め（未完了・ぜんぶ）は 1 つだけなので閉じる */
      if (isView(c.id)) { opts.onClose(true); return; }
      sync();
    });
    rows.push({ id: c.id, btn: b });
    pop.appendChild(b);
  });
  sync();
  pop.addEventListener('keydown', ev => {
    const bs = rows.map(r => r.btn);
    const i = bs.indexOf(document.activeElement);
    if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); opts.onClose(true); return; }
    if (ev.key === 'ArrowDown') { ev.preventDefault(); bs[(i + 1 + bs.length) % bs.length].focus(); return; }
    if (ev.key === 'ArrowUp') { ev.preventDefault(); bs[(i - 1 + bs.length) % bs.length].focus(); return; }
    if (ev.key === 'Tab') opts.onClose(false);
  });
  return pop;
}
