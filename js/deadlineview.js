/* 日付で見る（終了日の近い順。2026-11-07 Issue #24）。海のリスト表示のもう1つの形。

   縦に泡（終了日の近い順）、横に日付（今日から）。左の列に名前と「あと N 日」。
   表の印: ● 終了日 ／ ・ 置いた日（いつの日） ／ 帯 先の予定の期間。
   決まり（README「このアプリが引き受けないこと」）:
     ・過ぎた日は出さない（期限切れ・◯日過ぎの札を作らない）。赤は使わない。数・割合を出さない
     ・名前は命令形にしない
   列の見出しには、選んだ地域の天気（印と 最高/最低）を出す（2026-11-08 Issue #30。js/weather.js）。
   計算は js/deadline.js。名前を押すと、ふだんと同じ盤（menu）が開く（opts.open）。
   泡の名前は textContent で入れる（ui.js の el の第3引数は innerHTML なので、決まった文字だけに使う）。 */

import { el } from './ui.js';
import { deadlineRows, doneRows, agoLabel, columnCount, columns, cellMark, inSpan, leftLabel, keyOf, addDays } from './deadline.js';
import { POINTS, pointId, CREDIT_URL, DAYS, loadData, loadArea, saveArea, fetchForecast, forecastFor, sizeLabel, detailText } from './weather.js';

/* opts.open(id, node)   名前を押したとき
   opts.className        箱に足すクラス
   返り値 = { el, render(items), clear() } */
export function createDeadlineView(host, opts = {}) {
  const root = el('div', 'dl-view' + (opts.className ? ' ' + opts.className : ''));
  root.hidden = true;
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', '日付で見る（終了日の近い順）');
  const cap = el('p', 'dl-cap', '終了日の近い順');
  const empty = el('p', 'dl-empty', '先の日付のあるものは、まだ無い。詳細の「いつの日」で日を置くか、「期間」で開始日と終了日を選ぶと、ここに並ぶ。先の予定（設定）で前に調べた予定は、この海でも調べ直さずに選んで入れられる。');
  empty.hidden = true;
  const scroller = el('div', 'dl-scroll');
  const table = el('div', 'dl-table');
  scroller.appendChild(table);
  const legend = el('p', 'dl-legend');
  legend.setAttribute('aria-hidden', 'true');
  [['end', '終了日'], ['day', '置いた日'], ['span', '期間']].forEach(([k, lb]) => {
    const it = el('span', 'dl-lg lg-' + k);
    it.appendChild(el('span', 'dl-mk is-' + k));
    it.appendChild(document.createTextNode(lb));
    legend.appendChild(it);
  });
  /* 休みの色（2026-11-07 Issue #24 の返事）。日曜・祝日は杏、土曜は空。赤は使わない */
  [['off', '日曜・祝日'], ['sat', '土曜']].forEach(([k, lb]) => {
    const it = el('span', 'dl-lg');
    it.appendChild(el('span', 'dl-sw is-' + k));
    it.appendChild(document.createTextNode(lb));
    legend.appendChild(it);
  });
  /* 表に映る祝日の名前（見出しの「祝」だけでは何の日か分からないため） */
  const hols = el('p', 'dl-hols');
  /* 天気（2026-11-08 Issue #30）。全国の約140地点をまとめて取り、地域はここで選ぶ（js/weather.js）。
     押したときだけ取る。地域を選んでいないうちは、列に何も出さない */
  let wx = loadData();
  let area = loadArea();
  let lastItems = [];
  let lastOpt = {};
  let endShown = false;   /* 完了の海で、右端（今日）へ寄せ終えたか。clear() と、完了でない面を描いたときに戻す */
  const wxBar = el('div', 'dl-wxbar');
  const pick = el('select', 'dl-wxarea');
  pick.setAttribute('aria-label', '天気を見る地域');
  const none = document.createElement('option');
  none.value = '';
  none.textContent = '天気の地域を選ぶ';
  pick.appendChild(none);
  let group = null;
  POINTS.forEach((p, i) => {
    if (!group || group.label !== p[0]) {
      group = document.createElement('optgroup');
      group.label = p[0];
      pick.appendChild(group);
    }
    const op = document.createElement('option');
    op.value = String(i);
    op.textContent = p[1] + '（' + p[2] + '）';
    op.dataset.id = pointId(p);
    group.appendChild(op);
  });
  pick.value = area >= 0 ? String(area) : '';
  pick.addEventListener('change', () => {
    area = pick.value === '' ? -1 : Number(pick.value);
    saveArea(area);
    syncWx();
    render(lastItems, lastOpt);
  });
  const getBtn = el('button', 'dl-wxget');
  getBtn.type = 'button';
  getBtn.textContent = '↻ 天気';
  getBtn.setAttribute('aria-label', '天気を取得');
  /* 取っている間と、届かなかったときだけ出す（ふだんは何も出さない。Issue #30 の返事「シンプルに」） */
  const wxMsg = el('span', 'dl-wxmsg');
  wxMsg.setAttribute('role', 'status');
  /* ⓘ … 印の見方・休みの色・祝日の名前・取った時刻と大きさ・出典を畳んでおく（既定は畳む） */
  const infoBtn = el('button', 'dl-infobtn');
  infoBtn.type = 'button';
  infoBtn.textContent = 'ⓘ';
  infoBtn.setAttribute('aria-label', '見方と天気の出典');
  infoBtn.setAttribute('aria-expanded', 'false');
  const info = el('div', 'dl-info');
  info.hidden = true;
  const fetched = el('p', 'dl-fetched');
  const credit = el('a', 'dl-wxcredit');
  credit.href = CREDIT_URL;
  credit.target = '_blank';
  credit.rel = 'noopener noreferrer';
  credit.textContent = '天気: Open-Meteo.com（CC BY 4.0）';
  info.appendChild(legend);
  info.appendChild(hols);
  info.appendChild(fetched);
  info.appendChild(credit);
  infoBtn.addEventListener('click', ev => {
    ev.preventDefault();
    info.hidden = !info.hidden;
    infoBtn.setAttribute('aria-expanded', info.hidden ? 'false' : 'true');
  });
  /* 日の見出しを押すと、その日の詳しい天気（降水確率・降水量・風）と祝日の名前を1行で出す。もう一度押すと閉じる */
  let selDay = '';
  const dayLine = el('p', 'dl-dayline');
  dayLine.hidden = true;
  wxBar.appendChild(cap);
  wxBar.appendChild(pick);
  wxBar.appendChild(getBtn);
  wxBar.appendChild(infoBtn);
  wxBar.appendChild(wxMsg);
  let busy = false;
  let wxErr = '';
  getBtn.addEventListener('click', async ev => {
    ev.preventDefault();
    if (busy) return;
    busy = true; wxErr = '';
    getBtn.disabled = true;
    wxMsg.hidden = false;
    wxMsg.textContent = '取得しています…';
    try { wx = await fetchForecast(); } catch (e) { wxErr = (e && e.message) || '取れなかった'; }
    busy = false;
    getBtn.disabled = false;
    syncWx();
    render(lastItems, lastOpt);
  });
  function syncWx() {
    credit.hidden = !wx;
    let at = '';
    if (wx) {
      const d = new Date(wx.at);
      const z = x => String(x).padStart(2, '0');
      at = (d.getMonth() + 1) + '/' + d.getDate() + ' ' + z(d.getHours()) + ':' + z(d.getMinutes());
    }
    fetched.hidden = !wx;
    fetched.textContent = wx ? '天気: ' + at + ' に取得・' + sizeLabel(wx.bytes) + '（全国の' + POINTS.length + '地点・' + DAYS + '日分）' : '';
    getBtn.title = (wx ? at + ' に取得。' : '') + '押すと全国の' + POINTS.length + '地点の' + DAYS + '日分をまとめて取り直す（選んだ地域は送らない）';
    if (busy) return;
    wxMsg.hidden = !wxErr;
    wxMsg.textContent = wxErr ? wxErr + (wx ? '。前に取ったものを出している' : '') : '';
  }
  syncWx();

  root.appendChild(wxBar);
  root.appendChild(info);
  root.appendChild(dayLine);
  root.appendChild(scroller);
  root.appendChild(empty);                 /* 泡が無いときの説明は、日付の見出しの下に出す（Issue #54） */
  host.appendChild(root);

  function syncDayLine(cols) {
    const c = selDay ? cols.find(x => x.key === selDay) : null;
    if (!c) { selDay = ''; dayLine.hidden = true; dayLine.textContent = ''; return; }
    const f = area >= 0 ? forecastFor(wx, area, c.key) : null;
    const head = (+c.key.slice(5, 7)) + '/' + c.d + '（' + c.wd + (c.hol ? '・' + c.hol : '') + '）';
    const where = f ? '　' + POINTS[area][1] + '（' + POINTS[area][2] + '）' : '';
    dayLine.textContent = head + where + (f ? '　' + detailText(f) : '');
    dayLine.hidden = false;
  }

  /* ro.done … 完了の海（2026-11-13 Issue #57）。列は**左が過去・右端が今日**
     （2026-11-14 の返事「ふだん右が未来なので、左を過去に」。開いたときは右端＝今日まで寄せる）、
     行は完了した日の新しい順、● は完了した日、左の札は「今日・昨日・N日前」 */
  const EMPTY_TODO = empty.textContent;
  const EMPTY_DONE = '完了した日の分かるものは、まだ無い。詳細の [完了にする] を押すと、その日の列に ● が付いて並ぶ。';
  function render(items, ro) {
    lastItems = items || [];
    lastOpt = ro || {};
    const done = !!lastOpt.done;
    const today = keyOf(new Date());
    const rows = done ? doneRows(items, today) : deadlineRows(items, today);
    cap.textContent = done ? '完了した日の新しい順（右端が今日、左へ行くほど前の日）' : '終了日の近い順';
    root.setAttribute('aria-label', done ? '日付で見る（完了した日の新しい順）' : '日付で見る（終了日の近い順）');
    empty.textContent = done ? EMPTY_DONE : EMPTY_TODO;
    const lgEnd = legend.querySelector('.lg-end');
    if (lgEnd) lgEnd.lastChild.textContent = done ? '完了した日' : '終了日';
    legend.querySelectorAll('.lg-day, .lg-span').forEach(x => { x.style.display = done ? 'none' : ''; });
    /* 完了の海で、もう右端へ寄せたあとに横へ動かしていたら、その位置を覚えておく（表を空にする前に読む。下で戻す） */
    const keepLeft = (done && endShown && scroller.scrollLeft > 0) ? scroller.scrollLeft : null;
    table.replaceChildren();
    /* 日付の泡が無い海でも、日付の見出し（天気・祝日）は出す（2026-11-13 Issue #54）。
       前は泡が無いと表ごと隠していたので、個人で取った天気が、まだ日付の泡の無い共有の海では見えなかった。
       天気と地域は端末に1つだけ置いてあり（js/weather.js）、どの海でも同じものを読む。取り直しは要らない */
    empty.hidden = rows.length > 0;
    scroller.hidden = false;
    const n = columnCount(rows);
    /* 完了の海は、n-1 日前から今日まで（左が過去） */
    const cols = done ? columns(addDays(today, -(n - 1)), n) : columns(today, n);
    const first = cols[0].key;
    const last = cols[cols.length - 1].key;
    table.style.setProperty('--dl-cols', String(n));
    const hl = cols.filter(c => c.hol);
    hols.hidden = hl.length === 0;
    hols.textContent = hl.length ? '祝日: ' + hl.map(c => (+c.key.slice(5, 7)) + '/' + c.d + ' ' + c.hol).join('・') : '';

    const head = el('div', 'dl-row dl-head');
    head.appendChild(el('div', 'dl-name dl-corner', ''));
    cols.forEach((c, i) => {
      const h = el('div', 'dl-col' + dayClass(c, i));
      h.appendChild(el('span', 'dl-m', c.m));
      h.appendChild(el('b', 'dl-d', String(c.d)));
      const wd = el('span', 'dl-wd');
      wd.textContent = c.key === today ? '今日' : (c.hol ? '祝' : c.wd);
      h.appendChild(wd);
      if (c.hol) h.title = c.hol + '（' + c.wd + '）';
      const f = area >= 0 ? forecastFor(wx, area, c.key) : null;
      if (f) {
        const ic = el('span', 'dl-wx');
        ic.textContent = f.icon;
        h.appendChild(ic);
        const tp = el('span', 'dl-tp');
        tp.textContent = (f.hi === null ? '-' : f.hi) + '/' + (f.lo === null ? '-' : f.lo);
        h.appendChild(tp);
        /* 降水確率（順番を入れ替える決め手になりやすいので見出しにも出す。無い版のデータなら出さない） */
        if (f.pp !== null && f.pp !== undefined) {
          const pp = el('span', 'dl-pp');
          pp.textContent = f.pp + '%';
          h.appendChild(pp);
        }
        /* 風（Issue #36）。いつも置き、出すかは CSS（body.pref-wind と画面の幅）が決める */
        if (f.wd !== null && f.wd !== undefined) {
          const wn = el('span', 'dl-wind');
          wn.textContent = f.wd + 'm';
          wn.setAttribute('aria-hidden', 'true');      /* 読み上げは h の aria-label（detailText）に入っている */
          h.appendChild(wn);
        }
        h.title = (h.title ? h.title + '　' : '') + detailText(f);
        h.classList.add('has-wx');
      }
      /* 押すと、その日の詳しいこと（天気・祝日の名前）を表の上の1行に出す */
      if (f || c.hol) {
        h.classList.add('is-tap');
        h.tabIndex = 0;
        h.setAttribute('role', 'button');
        h.setAttribute('aria-pressed', selDay === c.key ? 'true' : 'false');
        h.setAttribute('aria-label', (+c.key.slice(5, 7)) + '月' + c.d + '日（' + c.wd + '）'
          + (c.hol ? '　' + c.hol : '') + (f ? '　' + detailText(f) : '') + '。押すと詳しく');
        const toggle = () => { selDay = selDay === c.key ? '' : c.key; render(lastItems, lastOpt); };
        h.addEventListener('click', ev => { ev.preventDefault(); toggle(); });
        h.addEventListener('keydown', ev => {
          if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); toggle(); }
        });
      }
      if (selDay === c.key) h.classList.add('is-sel');
      head.appendChild(h);
    });
    table.appendChild(head);
    syncDayLine(cols);

    rows.forEach(r => {
      const row = el('div', 'dl-row');
      row.dataset.id = r.id;
      const nm = el('button', 'dl-name');
      nm.type = 'button';
      const tx = el('span', 'dl-tx');
      tx.textContent = r.text;                          /* ユーザーの文字。el の第3引数は innerHTML なので使わない */
      nm.appendChild(tx);
      const lb = done ? agoLabel(r.left) : leftLabel(r.left);
      nm.appendChild(el('span', 'dl-left' + (r.left === 0 ? ' is-today' : ''), lb));
      nm.setAttribute('aria-label', r.text + '、' + lb + (done ? 'に完了' : '') + '（' + r.end + '）');
      nm.addEventListener('click', ev => { ev.preventDefault(); if (opts.open) opts.open(r.id, nm); });
      row.appendChild(nm);
      cols.forEach((c, i) => {
        const mk = cellMark(r, c.key);
        const cell = el('div', 'dl-cell' + dayClass(c, i));
        cell.setAttribute('aria-hidden', 'true');
        if (inSpan(r, c.key)) cell.appendChild(el('span', 'dl-bar'));
        if (mk && mk !== 'span') cell.appendChild(el('span', 'dl-mk is-' + mk));
        /* 表の右端より先にあるもの。完了の海では、左端より前の日に完了したもの */
        if (!done && i === cols.length - 1 && r.end > last) cell.appendChild(el('span', 'dl-more', '→'));
        if (done && i === 0 && r.end < first) cell.appendChild(el('span', 'dl-more', '←'));
        row.appendChild(cell);
      });
      table.appendChild(row);
    });
    /* 完了の海は右端が今日。開いたときに今日の側を見せる（描いたあとの幅で寄せる） */
    /* 寄せるのは開いたときだけ（2026-12-05 Issue #102）。前は描き直すたび（祝日の見出しを押す・記録が変わる・
       サーバーと合わせる）に右端へ戻り、前の日を見ている途中で今日へ飛ばされていた。
       描き直しでは、見ていた位置（keepLeft）へ戻す。位置が 0 に戻っている（面を出し直した）ときは右端へ寄せる */
    if (done) {
      requestAnimationFrame(() => { scroller.scrollLeft = keepLeft != null ? keepLeft : scroller.scrollWidth; });
      endShown = true;
    } else endShown = false;
  }

  function clear() { table.replaceChildren(); endShown = false; }

  /* 列の印。休み（日曜・祝日）と土曜で地の色を変える */
  function dayClass(c, i) {
    return (c.key === keyOf(new Date()) ? ' is-today' : '') + (c.off ? ' is-off' : '') + (c.hol ? ' is-hol' : '')
      + (c.sat && !c.off ? ' is-sat' : '') + (c.m && i ? ' is-month' : '');
  }

  return { el: root, render, clear };
}

/* 切り替えのボタン（四つに分けるのボタンと同じ形。見た目は css の .quad-btn を使う） */
export function deadlineButton(onClick) {
  const b = el('button', 'quad-btn dl-btn');
  b.type = 'button';
  const ic = el('span', 'ic', '▤');
  ic.setAttribute('aria-hidden', 'true');
  b.appendChild(ic);
  b.addEventListener('click', ev => { ev.preventDefault(); onClick(); });
  syncDeadlineButton(b, false);
  return b;
}
export function syncDeadlineButton(b, on) {
  if (!b) return;
  b.setAttribute('aria-pressed', on ? 'true' : 'false');
  b.setAttribute('aria-label', on ? '日付で見るのをやめる' : '日付で見る（終了日の近い順）');
  b.title = on ? '押すと元の眺めにもどる' : '日付で見る（終了日の近い順）';
  b.classList.toggle('is-on', on);
}
