/* 画面モジュールが共通で使う小物。 */

export function el(tag, className, html) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (html != null) node.innerHTML = html;
  return node;
}

/* 画面の !（改善のコメント。js/feedback.js）を触っている／打っているか。
   ! とその欄は body の直下に、どの板よりも上に出る。板が window／document の捕捉段で
   「外を触った」「Escape」「焦点の囲い込み」を見ていると、! を押しただけで板が閉じたり、
   欄に文字が打てなかったりする。その捕捉の入口で、これが真なら見送る。

   記録を直す板（.bh-edit-back。js/bubble.js の openStepEdit と、設定の同じ形の板）も同じ扱いにする（2026-12-05 Issue #102）。
   これも body の直下に、詳細・集中画面より上に出る板で、前は板の中を触ると後ろの詳細が「外を触った」として閉じ、
   集中画面から開くと焦点が引き戻されて打てず、Escape は板ではなく後ろの面を閉じていた。 */
export function fromFeedback(ev) {
  const t = ev && ev.target;
  return !!(t && t.closest && t.closest('#fbBtn, #fbDlg, .bh-edit-back'));
}

import { createUndoStack } from './undo.js';

let toastNode = null;
let toastTimer = 0;

/* 取り消しの積み重ね（Issue #22。js/undo.js）。取り消し付きのトーストを出すたびに控え、
   トーストが消えたあとも ⌘Z／Ctrl+Z（js/app.js）で新しいほうから戻せる */
const undoStack = createUndoStack();

/* トースト。action を渡すと取り消しボタンが付く。
   action = { label:string, on:Function, undo?:false }
   取り消しでないボタン（「ぜんぶ見る」など）は undo:false を付けて、積み重ねに入れない */
export function toast(message, action, ms = 4200) {
  clearTimeout(toastTimer);
  if (toastNode) toastNode.remove();

  toastNode = el('div', 'toast');
  toastNode.setAttribute('role', 'status');
  toastNode.appendChild(el('span', null, escapeHtml(message)));

  if (action && typeof action.on === 'function') {
    const entry = action.undo === false ? null : undoStack.push(message, action.on);
    const btn = el('button', null, escapeHtml(action.label || '元に戻す'));
    btn.type = 'button';
    btn.addEventListener('click', () => {
      if (entry) undoStack.remove(entry);
      hideToast();
      action.on();
    });
    toastNode.appendChild(btn);
  }

  document.body.appendChild(toastNode);
  toastTimer = setTimeout(hideToast, ms);
}

/* いちばん新しい取り消しを1つ戻す（⌘Z／Ctrl+Z）。戻したら true。
   戻したことはトーストで言う（そのトーストには取り消しを付けない。やり直しは作らない） */
export function undoLast() {
  const e = undoStack.pop();
  if (!e) { toast('戻せる操作が無い'); return false; }
  try { e.on(); } catch (err) { console.error(err); toast('戻せなかった'); return false; }
  const left = undoStack.size();
  toast('戻した：' + e.message + (left ? '（あと ' + left + ' つ戻せる）' : ''));
  return true;
}

export function hideToast() {
  clearTimeout(toastTimer);
  if (toastNode) { toastNode.remove(); toastNode = null; }
}

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/* ---------------- 長押しの手応え（利用者の指示） ----------------

   > 長押しは円形のゲージがチャージされるエフェクトをつけて

   長押しは「触って初めて存在が分かる」操作で、しかも押している間ずっと
   何も起きないので、**効いているのか、無視されているのか**が分からない。
   指の下に輪を出して、貯まりきると開く——貯まる途中で指を離せば、何も起きない
   ことも同時に分かる。

   place は指の座標（画面）。ドラッグ層に置くので、指は透ける。
   返り値の cancel() を呼ぶまで残る（呼び忘れても、貯まりきったら自分で消える）。

   「演出を減らす」設定のときは、貯まる動きは出さない。代わりに輪郭だけ出す
   ——動かないが、「いま押しっぱなしを受け取っている」ことは伝わる。 */
const RMQ = typeof window.matchMedia === 'function'
  ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

export function holdRing(x, y, ms) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return { cancel() {} };
  const layer = document.getElementById('drag-layer') || document.body;
  const ring = el('div', 'holdring');
  ring.setAttribute('aria-hidden', 'true');
  ring.style.left = Math.round(x) + 'px';
  ring.style.top = Math.round(y) + 'px';
  if (RMQ.matches) ring.classList.add('is-still');
  else ring.style.setProperty('--hold-ms', (Number(ms) || 480) + 'ms');
  layer.appendChild(ring);
  let gone = false;
  return {
    cancel() {
      if (gone) return;
      gone = true;
      ring.remove();
    },
  };
}
