/* 海の画面の面の並び（計算だけ。DOM も store も触らない。2026-12-10）。
   js/screens/sea.js が使う。テストは tests/nascent.test.mjs。

     上：長期保留（'up'）
     泡の生まれる海（'born'） ↔ 中央（'center'） ↔ 入り江1（'sea:<タグid>'） ↔ … ↔ 入り江10
     下：完了（'down'）

   ・上下は中央にだけ付く（固有枠）
   ・泡の生まれる海は中央の左（列 -1）の固有枠。**泡になりかけが 1 つ以上あるとき（o.born）だけ、中央から入れる。**
     無いときは、中央の左は今までどおり列の端（行けない）。いる間（cur === 'born'）は、無くなっても面は在る

   o = { seas: ['sea:a', 'sea:b', …]（左から順の入り江の面）, up: 上の固有枠があるか, down: 下の固有枠があるか,
         born: 泡の生まれる海へ入れるか, bornKept: いま泡の生まれる海にいるので面を残すか } */

export const BORN = 'born';

function seasOf(o) { return (o && Array.isArray(o.seas)) ? o.seas : []; }

/* いま在る面の一覧（中央・上下・入り江の列・泡の生まれる海） */
export function liveFacesOf(o) {
  const out = ['center'];
  if (o && o.up) out.push('up');
  if (o && o.down) out.push('down');
  seasOf(o).forEach(f => out.push(f));
  if (o && (o.born || o.bornKept)) out.push(BORN);
  return out;
}

/* 面の列番号。中央と上下は 0、入り江は 1 から、泡の生まれる海は -1 */
export function colOfFace(face, o) {
  if (face === BORN) return -1;
  const i = seasOf(o).indexOf(face);
  return i < 0 ? 0 : i + 1;
}

/* cur の面から見て、その向き（'up'｜'down'｜'left'｜'right'）にある面。無ければ null */
export function faceAtOf(dir, cur, o) {
  if (cur === 'up') return dir === 'down' ? 'center' : null;
  if (cur === 'down') return dir === 'up' ? 'center' : null;
  /* 泡の生まれる海からは、右の中央へ戻るだけ */
  if (cur === BORN) return dir === 'right' ? 'center' : null;
  const order = ['center'].concat(seasOf(o));
  const i = order.indexOf(cur);
  if (i < 0) return null;
  /* 中央の左は、泡になりかけがあるときだけ泡の生まれる海。無ければ列の端 */
  if (dir === 'left') return i > 0 ? order[i - 1] : ((o && o.born) ? BORN : null);
  if (dir === 'right') return i + 1 < order.length ? order[i + 1] : null;
  /* 上下は中央にだけ付く */
  if (cur !== 'center') return null;
  if (dir === 'up') return (o && o.up) ? 'up' : null;
  if (dir === 'down') return (o && o.down) ? 'down' : null;
  return null;
}

/* 泡になりかけの見た目（「閉じていない泡」）の印を付けるか（2026-12-10 追記）。
   泡の生まれる海で出す泡になりかけ（store.isNascent が真）だけ。ほかの海・泡にしたあとは付けない。
   印は js/bubble.js の makeBubble・updateBubble が item.nascent として見る */
export function budMarkOf(face, nascent) {
  return face === BORN && nascent === true;
}
