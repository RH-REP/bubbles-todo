# 機能表

**最終更新**: 2026-10-22（右上の ! 改善のコメントを足した）

このファイルは2部でできている。

1. **現行機能** — いま動いているもの。提案を省いたときに何が残るかを読むための土台
2. **提案機能** — まだ作っていないもの。**1件ずつ独立に採否を決められる**ように書いてある

提案は互いに依存しない（依存があるものは表に書いた）。省く場合は「採否」に × を書くだけでよく、
ほかの提案の仕様は変わらない。採る場合は「仕様」の節の手順どおりに作れる粒度にしてある。

決まったものは `README.md`（仕様）と `HANDOFF.md`（申し送り）へ移し、ここからは消す。
未決の論点は `DEV_NOTES.md` に置く（A-66・A-67 が該当）。

---

## 0. 触らない決めごと

どの提案もこれに触れない。触れる案は「衝突するので入れない」に分けてある（末尾）。

| 決めごと | 出どころ |
|---|---|
| 達成率・パーセント・分母のある数字を出さない | README「作らないと決めてある」 |
| 連続日数（ストリーク）を出さない | 同上 |
| 完了したときのご褒美演出をしない | 同上 |
| 命令形の文言を使わない | 同上 |
| 「はじめた」を立てるのは押したボタン。時計は判定しない | `js/focus.js` 冒頭、HANDOFF「はじめた」の記録 |
| 集中中のタイマーは止まらない。停止ボタンは作らない | `js/focus.js` 決めごと |
| 住所・キーを入れない既定状態では通信は一切しない（例外は右上の ! の GitHub Issue 画面と、設定の「AI を使う設定をする」で API キーを入れたときだけの AI 呼び出し） | README 「作り」「改善のコメント」「AI に訊く」 |
| `focus.js` / `bubble.js` は store を触らない（app.js が差し込む） | `js/app.js` 配線の節 |

---

## 1. 現行機能（実装済み）

| 機能 | どこ | 備考 |
|---|---|---|
| 海（タグ無し・タグ付き最大10・上＝長期保留・下＝完了） | `js/screens/sea.js` | 出すのは新しいほう20件まで（画面が狭いと縮めて、それでも入らないぶんは減らす。Issue #2）。残りは「リスト表示」か、底の右の**気孔**（タップで隠れている泡を1つ呼び、いちばん上の泡を押し出す。2026-10-25） |
| 今日（日付ごとの水面。左右で前後の日） | `js/screens/today.js` | 過去の日も今日・先の日と同じ操作（書き足す・おすすめ・さいころ・大事／先に・左右の帯。2026-11-25。前は読み取り専用） |
| きっかけ／すきま（同じ実装を2つの設定で） | `js/screens/cardlist.js` | 1件が複数の枠に入れる |
| ふりかえり（着手の記録。件数のみ、帯グラフ無し） | `js/screens/review.js` | 設定の中から開く |
| 設定（タグ・音・プロトタイプ操作） | `js/screens/settings.js` | 右上の歯車 |
| 5分の集中画面（**残り時間の時計つき**、過ぎたらカウントアップ） | `js/focus.js` | 2026-09-11 に時計を戻した |
| 「はじめた」の記録（早く終わった／今日は終わり） | `js/store.js` `start` / `logs` | 判定はボタン |
| 作業メモ → 次の一手（git のように積む）／履歴／直す | `js/store.js` `commitStep` ほか | 集中画面と盤の両方から |
| 最初の一手・リンク | `js/store.js` `firstStep` / `url` | http/https のみ |
| 長期保留と「もどってくる日」 | `js/store.js` `setHold` / `holdUntil` | 過ぎたら開いた時点で静かに戻す |
| **完了しても置いた日の水面に残る**（✓ が付く） | `js/screens/today.js` `dayItems`、`css/bubble.css` `.is-done` | 2026-09-18 |
| 完了したものを今日の水面で戻す（盤・長押しの「未完了にもどす」。完了の海では「海にもどす」） | `js/screens/today.js` `toggleComplete`・`uncompleteWithUndo`、`js/bubble.js` の `reopenLabel` | 2026-11-07（Issue #29）。音は鳴らさない。トーストから取り消せる |
| いつ何を完了したか（完了の海のリスト表示は、完了した日の見出しつき・新しい順。行の右に時刻。ふりかえりの「いつ何を完了したか（日ごと）」からも開く） | `js/screens/sea.js` `listItems`・`renderGrid`（`isDoneFace`・`dayLabelOf`）、`openFace(face, {list})`、`js/screens/review.js` | 2026-11-13（Issue #57）。行を押すと盤でそのときの本文が読める。同日の返事で、完了の海の「日付」は今日から過去へ向かう表（● 完了した日・今日/昨日/N日前。`js/deadline.js` `doneRows`・`columns(today, n, -1)`）、「4つ」も完了したものを並べる |
| さいころ（無作為に1つ。完了は引かない） | `js/screens/today.js` `pickList` | 候補0なら押せない |
| リスト表示・さがす・フィルター | `js/screens/sea.js` | |
| タブへドラッグ＝状態を足す（移動ではない） | `js/bubble.js`、`js/app.js` | |
| 集中1回ぶんの控え（**内部のみ。表示しない**） | `js/store.js` `focusLog` / `logFocus` / `focusCount` / `focusMs` | 2026-09-11。出しどころは A-67 |
| 完了音（WebAudio 合成。既定オン、設定で切れる） | `js/sound.js` | 設定は store とは別の localStorage キー |
| 効果音（泡を足す「ぽこっ」・はじめた「とん」・タブ／今日に置く「すとん」。完了音とは別のスイッチ、既定オン） | `js/sound.js` `playSfx`・`isSfxOn`、呼ぶのは `sea.js` `today.js` `cardlist.js` `app.js` `bubble.js`、設定は `settings.js` | 2026-11-07（利用者の指示 Issue #18）。消す・戻す・取り消すでは鳴らさない（契約 §6）。完了音より小さく短い1音。キーは `bubble_todo_sfx_v1`。`prefers-reduced-motion` なら鳴らさない（完了音と同じ）。`tests/sound.test.mjs` |
| ホーム画面に追加・オフライン | `manifest.json`、`sw.js` | |
| **最新の版を確認する**（設定の中のボタン。押すと service worker に新しい版を取りに行かせ、見つかれば入れ替えて読み直す） | `js/update.js`、`js/screens/settings.js` updateBox、`sw.js` の `message` 口 | 2026-11-02（利用者の指示）。iOS のホーム画面アプリは「閉じて開き直す」だけでは新しい版に気づかないことがある（WebKit の既知の挙動）。ふだんは呼ばない `skipWaiting()` を、このボタンを押したときだけ呼ぶ。前面に戻ったときの自動の取りに行き（入れ替えなし、10分に1回まで）は `js/sw-register.js`（Issue #6） |
| **取り消しの積み重ね**（⌘Z／Ctrl+Z で、取り消し付きトーストを出した操作を新しいほうから1つずつ戻す） | `js/undo.js`、`js/ui.js` `toast`・`undoLast`、`js/app.js` keydown | 2026-11-07（Issue #22）。20 個まで・10分以内。字を打つ欄の中では見送る。トーストのボタンで戻したものは外す。取り消しでないボタンは `undo: false`。`tests/undo.test.mjs` |
| **前の版に戻す**（設定の中のボタン。この端末だけ1つ前の版で開き、上の帯の「最新に戻る」で戻る） | `js/rollback.js`、`js/screens/settings.js` rollbackBox、`sw.js`（1つ前の箱を残す・印があればその箱から出す・帯の差し込み・書き込みの停止） | 2026-11-07（Issue #21）。戻している間はサーバーへ書き込まない。戻す前に端末の記録の写しを取り、最新に戻ったとき前の版が落とした欄だけを埋め戻す。次の新しい版が届いても最新に戻る |
| **改善のコメント（右上の !）**（GitHub の新しい Issue 画面を、画面 ID とコメントを書き込んで開く） | `js/feedback.js`（issue_hub の正本の写し）、`js/app.js` 末尾、各板の `data-screen` | 2026-10-22。バブルの本文が写るので写真は初めは付けない（`screenshot: 'off'`。チェックを入れれば付く、2026-10-23）。記録の欄は出さない（`log: false`）。右上の隅に歯車と同じ 44px で置き、歯車・海のカレンダーを左へずらした（2026-10-23）。バブルの本文は送らない（画面と件数だけ）。iPhone の GitHub アプリが Issue の画面を空欄で開くことがある件（iOS の Universal Links。Issue #5）への備えとして、押した時点で題名とコメント（題名・空行・コメントだけ。題名はコメントの最初の1文）をクリップボードにも置き、iOS では長押しで Safari へ開けると案内する（2026-11-02） |
| **AI に訊く（ヘルプ）**（設定の「ヘルプを開く」の行。キーとモデルは「AI を使う設定をする」。キーが無くても目次は読める。API キーの欄、ブラウザから Anthropic へ直接質問、会話は端末のメモリにだけ） | `js/ai.js`、`js/help.js`、`css/help.css`、`js/screens/settings.js` helpAiBox | 2026-11-04（利用者の指示 Issue #9）。送るのは質問の文・app の説明・版/画面/件数だけ。バブルの本文は送らない。キーは `bubble_todo_ai_key`（CSV・サーバー同期・改善のコメントには混ざらない。`tests/ai.test.mjs`・`tests/key-leak.test.mjs`）。2026-11-07（Issue #28 案A）: 返事のたびに AI が不具合・仕様の見直しを判断し、当たれば返事の下に「Issue にする候補」と [下書きを開く]（GitHub の新しい Issue 画面を下書き入りで開く。Create は人。追加の呼び出し・送る中身・鍵は増えない。`splitIssue`・`issueDraft`）。2026-11-12（Issue #46 の A 案）: 「AI の会社」で Anthropic・OpenAI・Google Gemini から選ぶ。キーとモデルは会社ごと（`bubble_todo_ai_key_openai` など）、一覧に無いモデルは手で入れる。2026-12-24: 選ぶのは系統（Opus など）で、版は送る前に会社の一覧か公式の別名で最新にする（`tests/aimodel.test.mjs`）。CSP に 2 社の窓口を決め打ちで足した。Web で調べるものは Anthropic のときだけ |
| **先の予定（AI）**（設定の「先の予定を開く」。見るものを選んで「調べる」→ 見つかった予定の一覧 → 選んだものを長期保留に入れ、その何日か前に今日へ出す） | `js/events.js`、`js/upcoming.js`、`js/ai.js` `askWithSearch`、`css/help.css` `.up-*`、`js/screens/settings.js` upcomingBox | 2026-11-04（利用者の指示 Issue #13）。予測はしない（日付・出来事・確定/予定/噂・出典だけ）。押したときだけ Anthropic の Web 検索で調べる（1 回 5 検索まで。起動時・定期には調べない）。噂は初めはチェックを外す。同じ予定は本文の印で二度入れない。送るのは見るものと銘柄の欄だけ。設定は `bubble_todo_upcoming`（同期・CSV に乗らない）。`tests/events.test.mjs`。同日、**お得（支払いのキャンペーン・ポイント増量）**を追加: 期間もの（始まり〜終わり・エントリー要否・条件）として受け、開催中も出す。既定は終わる3日前、エントリーが要るものは始まる日（開催中ならすぐ）に今日へ |
| Android（Capacitor 6） | `android/`、`tools/build-www.mjs` | ビルドは開発側（この repo）で |
| 保存は localStorage。サーバーの住所を入れたときだけ、自分のサーバーと記録を合わせる | `js/store.js` `KEY = 'bubble_todo_v1'`・`stamps`、`js/merge.js`、`js/sync.js`、`server.py`、設定の「サーバー」 | 2026-10-23。記録ごとに新しく書き換えたほうが残る。消したものは消した時刻で比べる。ファイルへの書き出し・読み込みは CSV（下の行） |
| ~~引っ越し（CSV の書き出し・読み込み。読み込むときに「足す」か「同じものは上書き」を選ぶ）~~ **2026-11-13 Issue #50 の返事「B」で外した**（ファイルは「すべての海」の引っ越しのファイルだけ。端末の呼び名は `js/device.js`） | （外した: `js/csvio.js`、`js/screens/settings.js` csvBox・askMode） | 2026-10-24。記録をまるごと1つの CSV（1行1件。data が JSON の正本）。共有では読むだけの間は読み込まない。スマホの書き出しは共有シート、ファイル名に時刻、読み込みの窓に書き出した時刻・端末・件数（Issue #7） |
| 引っ越し（暗号化したファイル。すべての海の記録・海の一覧・サーバーに入る鍵を、app が作った合言葉で暗号化。新しい端末で開くと記録が戻り、引っ越しの鍵でパスキーを登録して招かれた海にも入れる） | `js/movefile.js`、`js/screens/settings.js` moveBox、`js/passkey.js` makeMoveKey、`server.py` `/api/passkey/move`・`move-remove`、`passkey_store.py` add_move_key・full_for・retire_for | 2026-11-07（Issue #19）。PBKDF2-SHA256 60 万回＋AES-256-GCM。引っ越しの鍵は使い切り・1パスキーに1つ・sha256 だけ置く。いっぱいなら引っ越す前の端末のパスキーを外す。テスト `tests/movefile.test.mjs`・`tests/test_server_public.py` |
| 個人と共有の海（いちばん上の薄い帯か引き出しの頭で切り替え。共有はマグマの赤の水。共有は共有の合言葉を知る人どうし、合わせられた間だけ書ける） | `js/space.js`、`css/space.css`、`js/store.js` `SPACE`・`readOnly`・`WRITE_METHODS`、`js/sync.js`、`server.py` `SPACES` | 2026-10-23。繋がっていない共有は最後に見たものを読むだけ。件数・人数は出さない。個人から共有へ移す道は無い |
| **優先度（急ぐ・大事）**（盤の「◷ 急ぐ」「◆ 大事」／海と今日の「⊞」で四つに分けて見て、ドラッグして分ける／分けた泡の右上に区分の色の点） | `js/priority.js`、`js/store.js` `urgent`・`important`・`setPriority`・`setQuadrant`・`quadrantOf`、`js/bubble.js` 盤の bc-prio と `.qdot`、`js/quadview.js`・`css/quad.css`（海の `renderQuad`＝リスト表示のもう1つの形、今日の `setQuad`） | 2026-10-25（Eisenhower。デザイン案 A と B）。区分は いま／育てる／さっと／漂わせる。数・割合は出さない、赤は使わない、名前は命令形にしない。分けるのは任意で、印の無い泡は今までどおり。急ぐを日付から自動で付けない。印は true / false / まだ の3つで、記録ごとに合わさり CSV にも入る |
| **見当・急ぐの分け方・印の 3 つの段**（盤の名前のすぐ下に 大事（◆ 大事・大事でない・まだ）・見当（さっと・半日まで・何回も・まだ）・急ぐ（外の約束・自分の目安・急がない・まだ）。何回もなら 1 回分の案内。今日の水面では大事な泡の縁を太く、見当と「外の約束」を泡の中に小さく） | `js/priority.js` `SIZES`・`DUE_KINDS`・`effectiveSize`、`js/store.js` `size`・`dueKind`・`setPriority`（dueKind・size も書く）・`choiceOf`、`js/bubble.js` 盤の bc-prio（bc-seg）と `.knote`・`is-heavy`、`js/screens/today.js` `itemFor` | 2026-11-24 ユーザーの決定（app_spec の minutes/261124_選ぶときの基準.md、mock/choose-1124.html）。4 つの区分は今までどおり urgent と important から出す。urgent:true で dueKind の無いものは自分の目安。値の無い欄は置かない（記録の形の版は上げない）。海では今までどおり区分の色の点だけ |
| **今日大事なこと**（その日の大きく重要な泡 1 つ。盤の［★ 今日大事なことにする］・おすすめの［★ 大事なことに］で決める。今日の水面では形はそのまま紫みの色と上の小さな「★ 大事」で見分ける。小さい画面では泡を掴んでいる間だけ出る左下のエリアで、大きい画面（画面の幅 720px 以上）では上の枠で離しても決まる。今日の一覧でも行に色と「★ 大事」を付けて先頭に並べる。Issue #96 の返事で、上の枠 → 掴んでいる間だけの角 → いつも見える滝 → 灯台 → 魚 → 小さい画面は掴んでいる間だけの角のエリア（9 回目の返事で戻した）・大きい画面は最初の枠に替えた） | `js/store.js` `key`・`setKey`・`keyItem`・`isKey`、`js/screens/today.js` `plateState`・`pinsOf`・`renderCorners`・`dropToPlate`、`js/bubble.js` `item.pin`、`css/bubble.css` `.is-pin-key`、`css/screens/today.css` `.tp-corner` | 2026-11-24 ユーザーの決定（同上）。1 日に 1 つ（付けるとほかの泡から外す）。付けるとその日に置く。Issue #96 の返事（2026-11-24）で、面の上の枠（横いっぱいを取り、その上下で泡の動きを妨げていた）をやめ、色と下の角にした。入れた泡を同じ角で離すと外し（［元に戻す］あり）、右下の角で離すと先に済ませるへ移す。その日から外すと印も外す。過ぎた日は読むだけで点線は出さない。責めない・命令形にしない |
| **先に済ませる**（今日大事なことの前に片付ける、さっとの泡に付ける印。数の上限と区切りの時間は 2026-11-25 にやめた。今日の水面では形はそのまま青みの色と上の小さな「↑ 先に」で見分ける。盤の［↑ 先に済ませるに入れる］・おすすめの［↑ 先に］・小さい画面では泡を掴んでいる間だけ出る右下のエリアで、大きい画面では上の枠の段で離す。今日の一覧でも行に色と「↑ 先に」） | `js/store.js` `first`・`setFirst`・`firstItems`、`js/priority.js` `firstState`・`showFirstRow`、`js/app.js` `firstInfo`・`setFirst`、`js/screens/today.js` `renderCorners`・`dropToPlate`、`css/bubble.css` `.is-pin-first` | 2026-11-24 ユーザーの決定（同上）。さっとの泡だけ（store が断る）。2026-11-25 利用者の指示「区切り時間の機能はいらない」「ただ先にのプロパティが着くだけでよい（数にも制限はない）」で、3 つまでと区切りの時間（設定 firstMin）をやめた。それより前は：区切りの時間＝その日に初めて入れた時刻（端末に覚える）＋設定の分（既定 30 分）。過ぎるか全部済むと畳み、色が戻って今日の水面のふつうの泡になる（次の日へは移さない）。Issue #96 の返事（2026-11-24）で面の上の段をやめ、色と右下の角にした（角には区切りの時間を出す。角は区切りの時間の前だけ出る）。見当がまだの泡は角で離すとさっとにして入れ（取り消すと戻す）、半日まで・何回もの泡は「さっとの泡だけ」と断る。入れた泡を同じ角で離すと外す。Issue #98（2026-11-24）で、今日だけでなく先の日にも入れられるようにした（前の日に明日の先に済ませるを入れる。区切りの時間はその日に初めて開いた時刻から数える）。過ぎた日はその日の記録として色と字・大きい画面の段だけ出し、入れる・外すはしない。盤の札は今までどおりこの端末の今日 |
| **スキン「海の生き物」**（設定の「スキン」で選ぶ。既定は「ふつうのボタン」。`js/prefs.js` `skin`・`js/app.js` の body.skin-sea。今日の画面と海の画面。タグのフィルター＝クラゲ（帯の左半分）、一覧・リスト表示の切り替え＝カメ（右半分）。面の上のほうを泡より前でゆっくり左右に泳ぐ。指を乗せている間・焦点がある間・一覧の間・タグの板を開いている間は止まる。動きを減らす設定では左右の端で止まる。小さい画面（画面の幅 720px 未満）だけで、大きい画面と海のリスト表示の間は前のボタン。今日の画面の日付と ‹ › はいつも 1段目の真ん中で、‹ › も出す） | `js/swim.js` `dressJelly`・`dressTurtle`、`js/screens/today.js` `applySwimLayout`・`isWideScreen`・`placeDayRow`・`openFilterPop`（板をクラゲの真下に）、`js/screens/sea.js` `openNarrowPop`・`isWideScreen`、`css/screens/today.css` `.today-swim`・`.today-top.is-center`、`css/screens/sea.css` `.sea-stage > .sw` | 2026-11-25 Issue #96 の 7・8 回目の返事。中身・読み上げ・押したときの働きは前のボタン（`syncFilterBtn`・`syncListBtn`・海の `narrowBtn`・`gatherBtn`）のまま。大きい画面かどうかは画面（窓）の幅で見る（アプリの枠は最大 430px なので、面の幅では大きい画面にならない。今日大事なこと・先に済ませるの上の枠と魚の切り替えも同じ境目）。前（Issue #97）は狭い画面で日付を 2段目へ下ろしていた |
| **漂い方**（海の設定の ⚙ で海ごとに選ぶ：沈んで、また浮かぶ（既定。底で 20〜60 秒休むと 6 px/秒で浮かび直し、海の上から 15〜70 % まで上がってまた沈む）・浮きも沈みもしない（泡ごとの好きな深さ。20〜40 秒ごとに替える）・ゆるい潮の流れ（1 つの大きな渦）。どれでも、泡の無い水をなぞると近くの泡が流れ（かき混ぜ。速くなぞると波紋）、面の上のほうに水面の光が揺れる） | `js/driftmode.js`（漂い方の値・海ごとの覚え・潮の流れ・浮かび直す先・かき混ぜ）、`js/drift.js`（tick の漂い方の枝・markRest・onStir・`.drift-light`）、`js/screens/seapanel.js` `driftBox`、`css/bubble.css` `.drift-light`・`.drift-ripple` | 2026-11-27 利用者の指示「A~Cは海の設定で選べる様に、デフォルトはC」「DEは実装」（app_spec の mock/drift-1127.html・minutes/261127_漂いを楽しむ海.md）。前は底に溜まり続けた（30 分で 93 % が底の 2 割）。今日の画面の先に・大事の比重はどの漂い方でも効く。選んだ漂い方はこの端末に海ごと（`bubble_todo_drift_v1`。サーバーへは送らない）。何も記録しない・数えない。動きを減らす設定では動かさない。`tests/driftmode.test.mjs` |
| **輝く泡**（日の切り替えのたびに、海の泡のうち最後に触れた時刻がいちばん古い 1 つに金色の光の輪と光の粒。泡の数の上限で隠れていても 1 席を譲って海に出す。タグの海にいれば、そこへ行く端の札に小さな光の点。開くと輪が少し広がり粒が 4 つ近くに散り、小さな効果音 lit、盤のいちばん上に小さな字で「思い出してくれて、ありがとう」が 2.4 秒だけ。**非常に弱い報酬**（報酬駆動にしない）） | `js/glow.js`（選び方・輝きの席・開いたかの覚え・光がほどける）、`js/store.js` `litAt`・`glowItem`・`lightGlow`（rollover の中）、`js/screens/sea.js` `capForSea`・`glowExtras`・`renderSigns`、`js/bubble.js` `.glow`・`.bc-thanks`・`onOpened`、`js/sound.js` `lit`、`css/bubble.css`・`css/screens/sea.css` | 2026-11-24 ユーザーの決定「OK,推奨で実施」（app_spec の minutes/261124_輝く泡.md）。触れた＝最近つかったと同じ数え方＋輝いたこと（輝いた時点で触れたとみなすので毎日ちがう泡に回る）。候補から終えた・消した・長期保留・期間の外・先の日・きっかけ・すきまを外す。今日には入れない（days を変えない）。今日の litAt がある泡があればそれ（ほかの端末とそろう）。開いたかはこの端末だけ（`bubble_todo_glow_opened_v1`）。候補が無ければ何もしない。`tests/glow.test.mjs` |
| 名前（本文）を盤で書き直せる | `js/store.js` `setText`、`js/bubble.js` 「名前」欄 | 2026-10-12。空にはできない。記録のスナップショットは当時のまま |
| 本文（名前とは別の説明）を盤で書ける | `js/store.js` `setDetail`・`detailOf`（todo の `detail`）、`js/bubble.js` 「本文」の入口と面（作業メモの面と同じ `.bc-memo`・`.bm-*`） | 2026-11-03（Issue #8「便利なら足す」）。名前は泡で18字に切れ、作業メモは履歴に積む記録なので、変わらない説明の置き場が無かった。任意で、海の入力欄には足さない。改行を残し、空にできる。履歴には積まない。閉じる（面の [閉じる]・Escape・盤を閉じる・[OK]）と書き替える。古い詳細パネル（DEV_NOTES B-2）には足していない。2026-11-05（Issue #16）: 本文があるときは読む面（`.is-reading`・`.bm-view`。画面の上から下タブの手前まで広げ、入力欄に焦点を入れない＝スマホでキーボードが出ない）で開き、[編集] で書く面へ。空のときは書く面で開く。2026-11-10（Issue #35）: 書く面の見出しを [キャンセル] [保存] にした（`cancelDetail`・`detailBase`）。[キャンセル] は書く面に入ったときの本文へ戻して閉じる。外を触る・Escape・盤を閉じるはいままでどおり残す。2026-11-13（Issue #55）: 書く面と作業メモの面が開いている間（`isWriting`）は、覆い・下タブを触っても盤を閉じず（タブの click も捨てる）、キーボードの出入りの resize・scroll でも閉じない（前は本文の入力欄が `.bm-in` で `isTyping` に入っていなかった） |
| 本文の面の AI（「AI で調べる」で Web を調べて末尾に足す・「AI で整理」で見出しと箇条書きに整える・「AI で名前」で 18 字以内の名前の案を作る（Issue #11。本文が空なら長い名前を本文へ移す）） | `js/research.js`、`js/bubble.js` `buildAi`、`js/ai.js` `askFull`・`askWithSearchFull`、`css/bubble.css` `.bm-ai*` | 2026-11-05（利用者の指示 Issue #17）。案を見せてから [本文に足す]／[置き換える]、入れたあと [元に戻す]。キーが無ければ押したときに入れ場所を出す。送るのは押したときのその泡の名前と本文だけ（4000 字まで）。調べるは検索 3 回まで。整理で消えた URL は知らせる。`tests/research.test.mjs` |
| 今日のおすすめ（さいころの下の「おすすめ」。端末の規則で 3〜5 件を理由つきで出し、[置く] で選んだものだけ置く。[AI で選び直す] で候補 30 件までの名前と印だけを送って選び直す） | `js/suggest.js`、`js/screens/today.js` `toggleSuggest`・`askSuggest`、`css/screens/today.css` `.today-suggest*` | 2026-11-07（利用者の指示 Issue #12。案 a）。自動では移さない・取り消せる。本文・作業メモ・ひとこと・リンクは送らない。`tests/suggest.test.mjs`。2026-11-24 から点は 大事さ ÷ 見当（大事 3・ほか 1、外の約束の急ぐ ＋1 ÷ さっと 1・半日まで 2・何回も 4（1 回分なら 2）・まだ 2）。最近はじめた・お気に入り・次にやることありは同点の並べ替えだけ。点は出さない。理由に見当の言葉。今日大事なことがまだなら、さっとでない一番上に［★ 大事なことに］、外の約束のさっとに［↑ 先に］。送る印に見当・外の約束 |
| **引き出し**（左上の ≡。最近つかった／お気に入り／長期保留／タグごと → 今日に置く。名前で盤が開く） | `js/app.js` `openDrawer` / `revealItem`、`js/store.js` `recentItems` / `favItems` / `setFav`、`js/bubble.js` `centerBubble` | 2026-09-24（元 F7）。9/25 にタグ区分・折り畳み・名前タップを追加。お気に入りは盤の ☆ |

---

## 2. 提案機能（未着手）

**採否** は空欄。○ なら §3 の手順で作る。× なら何もしない（他の行に影響しない）。

| ID | 機能 | 由来（他アプリ） | 採否 | 依存 | 触るファイル | 規模 | 省くとどうなるか |
|---|---|---|---|---|---|---|---|
| F1 | 記録の書き出し・読み込み | Things / Todoist / TickTick | | なし | `settings.js` | 小 | localStorage が消えると記録は戻らない（現状のまま） |
| F2 | 集中の長さを選ぶ（5／15／25分） | Focus To-Do / Forest / Session | | なし | `store.js` `settings.js` `sea.js` `today.js` `todo.js` | 小 | 5分固定のまま（現状） |
| F3 | 約束の時刻に1回だけ音 | Tide / Be Focused | | なし（F2 があれば長さに追従） | `sound.js` `focus.js` `settings.js` | 小 | 画面を見ていないと区切りが分からない（現状） |
| F4 | 完了したバブルを水面の底に寄せる | Things Logbook / TickTick 折りたたみ | | なし | `drift.js` `today.js` `css/bubble.css` | **中** | ✓ 付きが未完了と混ざって漂う（現状） |
| F5 | 集中中に席を離れた回を控える（内部のみ） | Forest（記録側だけ） | | なし | `focus.js` `store.js` `tests/` | 小 | 控えに離席が残らない（現状） |
| F6 | どこからでも `/` で海の入力欄へ | Todoist `q` / Things クイック入力 | | なし | `app.js` `sea.js` | 小 | 書くには海タブへ戻る（現状） |
| F7 | 左のメニュー（最近つかった／お気に入り／長期保留 から今日へ置く） | 利用者の要望（2026-09-24） | **○ 実装済 9/24** | なし | `app.js` `store.js` `bubble.js` `css/base.css` `sea.css` `today.css` `tests/` | **中** | 長期保留は上の海から、最近のものは海を探して、今日へ運ぶ（現状） |

規模の目安：小＝1〜2時間・テスト数件、中＝半日・物理に手が入る。

---

## 3. 仕様

書き方はどれも同じ：目的 → 決めごと → データ → 画面 → 手順 → テスト → 未決。
手順のファイル名・関数名は 2026-09-19 時点のコードに合わせてある。

### F1. 記録の書き出し・読み込み

**目的** 唯一の正本が localStorage にしか無いので、消えたときに戻す手段を持つ。
端末間の同期ではない（通信しない決めごとはそのまま）。

**決めごと**
- 書き出すのは `localStorage['bubble_todo_v1']` の**生の文字列そのまま**。整形も抜粋もしない
  （store の形が変わっても、書き出し側を直す必要が無い）
- 読み込みは**置き換え**。混ぜない（混ぜると id の衝突と「消したはずのもの」の復活が起きる）
- 読み込む前に、いまの記録を自動で書き出す（取り違えたときの戻り道）
- 音の設定（`sound.js` の別キー）は対象外。記録ではなく端末の好みなので

**データ** 変更なし。

**画面** 設定 → 「プロトタイプ操作」の**上**に「記録」の節を1つ。
- 「書き出す」ボタン → `bubbles-YYYY-MM-DD.json` をブラウザが手元に落とす
- 「読み込む」ボタン → `<input type="file" accept=".json">` を開く。
  選ぶと「いまの記録を置き換える。置き換える前のぶんは先に書き出す」と**画面の中で**聞く（`confirm()` は使わない。既存の作法）

**手順**
1. `js/screens/settings.js` `mount()`：`/* --- 音 --- */` と `/* --- プロトタイプ操作 --- */` の間に `/* --- 記録 --- */` を足す
2. 書き出し：
   ```js
   const raw = localStorage.getItem('bubble_todo_v1') || '{}';
   const blob = new Blob([raw], { type: 'application/json' });
   const a = document.createElement('a');
   a.href = URL.createObjectURL(blob);
   a.download = 'bubbles-' + store.todayKey() + '.json';
   a.click(); URL.revokeObjectURL(a.href);
   ```
3. 読み込み：`file.text()` → `JSON.parse` で壊れていないことだけ確かめる（`v` が数で `todos` が配列）
   → 手順2で退避 → `localStorage.setItem('bubble_todo_v1', raw)` → `location.reload()`
   （store は読み込み時に `load()` → `normalize*` を通すので、古い形でも直る）
4. Capacitor（Android）では `a.click()` のダウンロードが効かないことがある。
   `www/` へ写す前に実機で確かめ、駄目なら `@capacitor/filesystem` を足す（これは通信ではない）

**テスト** store には触らないので `tests/store.test.mjs` に足すものは無い。
確認は手動：書き出す → 「この海だけ初期化」（旧「記録ごと初期化」） → 読み込む → 元の件数に戻る。

**未決** なし。

---

### F2. 集中の長さを選ぶ

**目的** ポモドーロとして使える長さにできるようにする。既定は5分のまま（A-66 の決定）。

**決めごと**
- 選べるのは **5 / 15 / 25 分**の3つだけ。自由入力にしない（分母のある数字の入口になる）
- 休憩フェーズは作らない（「5分が過ぎても『あと5分？』と聞かない」と同じ理由で、
  「休憩に入りますか」も聞かない）
- 変えても、開いている集中画面には効かない。次に開くときから

**データ** `store.js` の保存に `prefs: { focusMinutes: 5 }` を足す。
`load()` で無ければ既定、`[5,15,25]` に無い値は 5 に倒す。`wipe()` で既定に戻す。

**画面** 設定 → 「音」の上に「集中の長さ」を1行。3つの丸ボタン（`aria-pressed`）。
文言は「5分」「15分」「25分」だけ。「おすすめ」「標準」は書かない。

**手順**
1. `js/store.js`
   - `let prefs = { focusMinutes: 5 };` を `focusLogs` の隣に
   - `persist()` の `{ ... focusLog: focusLogs, lastDay }` に `prefs` を足す
   - `load()` に `prefs: normalizePrefs(parsed.prefs)` を足す（無ければ既定）
   - `blank()` / 旧形式の分岐 / `wipe()` にも `prefs` の既定を
   - 公開 API：`focusMinutes()` → 数、`setFocusMinutes(m)` → 変わったか（`[5,15,25]` 以外は false）
2. 呼び出し元3か所を `minutes: store.focusMinutes(),` に
   - `js/screens/sea.js:786`、`js/screens/today.js:720`、`js/screens/todo.js:411`
   - `store.focusMinutes` が無い版への後ろ盾は不要（同じ repo で一緒に入る）
3. `js/screens/settings.js` に行を足す。`onShow()` で読み直す（音と同じ作法）
4. `js/focus.js` は触らない（`opts.minutes` を既に受け、`durationLabel()` が文言を作る）

**テスト** `tests/store.test.mjs` に4件：
- 既定は 5／`setFocusMinutes(25)` → 25 で保存に残る／開き直しても 25
- `[5,15,25]` 以外（0, 7, '25', null）は false で変わらない
- この版より前の保存データ（`prefs` 無し）でも 5 で立ち上がる
- `wipe()` で 5 に戻る

**未決** なし。

---

### F3. 約束の時刻に1回だけ音

**目的** 画面を伏せて作業していても、区切りが来たことが分かるようにする。

**決めごと**
- 鳴るのは**1回だけ**。繰り返さない。過ぎたあとの経過時間では鳴らない
- **既定オフ**。完了音とは別のスイッチ（完了音は既定オン）
- `prefers-reduced-motion: reduce` なら鳴らさない（完了音と同じ）
- 音の中身は完了音より短く低い1音。「終わった」ではなく「来た」の音
- 通知（`Notification` API）は使わない。裏に回っているときに鳴らないのは受け入れる

**データ** `sound.js` の localStorage に `bubble_todo_chime` を足す（`'1'`/`'0'`）。
完了音と同じ持ち方。store には入れない（端末の好み）。

**画面** 設定 → 「音」の節に2行目「約束の時刻に音を鳴らす」。

**手順**
1. `js/sound.js`
   - `isChimeOn()` / `setChimeOn(on)` を `isOn` / `setOn` と同じ形で
   - `playPromise()`：`playComplete()` を写し、`VOICES` の代わりに
     `PROMISE_VOICES = [[660, 0, 0.01, 0.35, 0.12]]` の1音。`isOn() && isChimeOn()` で門番
2. `js/focus.js` `tick()`：`state.over = true;` の直後に `try { playPromise(); } catch (_) {}`
   （`over` は1回しか立たないので、1回しか鳴らない）
3. `js/screens/settings.js`：音の節に行を足し、`onShow()` で読み直す
4. `js/focus.js` 冒頭の「決めごと」に1行足す：「約束の時刻に音は鳴る（設定で切れる）。それ以外の音は無い」

**テスト** 音は自動テストにしない（既存の完了音も同じ）。手動：25分は待てないので
`openFocus({ minutes: 0.05 })` で3秒に縮めて確認する（`js/focus.js` は分が整数でなければ秒で言い換える）。

**未決** 音の高さと長さ。上の数値は仮。

---

### F4. 完了したバブルを水面の底に寄せる

**目的** 完了が増えた日に、未完了が探しにくくならないようにする。達成は見えたまま。

**決めごと**
- 沈めるのは**今日の水面だけ**。海・きっかけ・すきまは触らない
- 沈んだバブルもタップできる（取り消し・履歴を読むため）。掴んで上に運べるが、離すとまた沈む
- 沈む動きは「演出」にならない速さで（0.5秒以内に落ち着く）。跳ねない・光らない
- 底の帯は線を引かない。完了が1つも無い日は帯そのものが無い

**データ** 変更なし（`item.done` は既に渡っている）。

**画面** 今日の水面の下端 96px を「底」にする。✓ 付きはそこに横一列（多ければ重なってよい）。

**手順**
1. `js/drift.js`：いまの `setWells()` は**升目1つに1件**で、近い順に**どのバブルでも**取る
   （`snapToWells` 参照。画面からは未使用）。これは使えない。代わりに
   - `item.sink === true` のバブルには、毎 tick で下向きの力を足す（`tick()` の中、壁の判定の前）
   - 底の帯の高さは `opts.sinkBand`（既定 0 ＝ 何もしない）で受ける
   - 沈んだものどうしは横にだけ押し合う（縦は帯の中で止める）
2. `js/screens/today.js` `itemsForField()`：`sink: isDoneItem(t)` を足す。
   `createField(host, { ..., sinkBand: 96 })`
3. `css/screens/today.css`：底の帯の分だけ入力欄との間を空ける（重ならないように）
4. `prefers-reduced-motion: reduce` では、沈める代わりに**最初から底に置く**（`settle()` の作法）

**テスト** drift は自動テストが無い。手動：完了3件・未完了2件で、完了だけが底に並び、
未完了は上を漂う／完了を掴んで上に置いても離すと戻る／取り消すと浮き上がる。

**未決**
- 沈んだものを掴めるようにするか、底では掴めなくするか（誤操作と取り消しのしやすさの天秤）
- 「明日」の水面でも沈めるか（過去の日は読み取り専用なので沈めなくてよい）

---

### F5. 集中中に席を離れた回を控える（内部のみ）

**目的** 控え（`focusLog`）に「離れたか」が残るようにする。**表示はしない**（A-67 と同じ扱い）。

**決めごと**
- 記録するのは回数と合計ミリ秒だけ。「離れた」と画面に出さない。集中画面の見た目も変えない
- 裏に回った理由は問わない（電話も、割り込みも、同じ1回）
- 5秒未満の離席は数えない（通知を見て戻る程度は「離れた」ではない）

**データ** `focusLog` の1件に `awayCount`（数）と `awayMs`（数）を足す。
無い保存データは 0 として読む。

**手順**
1. `js/focus.js`
   - `state` に `away: { n: 0, ms: 0 }, awayAt: null` を足す
   - `state.onVisibility`（287行あたり）を次の形に：
     ```js
     if (document.visibilityState === 'hidden') { flushDrafts(); state.awayAt = Date.now(); }
     else if (state.awayAt) {
       const d = Date.now() - state.awayAt;
       if (d >= 5000) { state.away.n++; state.away.ms += d; }
       state.awayAt = null;
     }
     tick();
     ```
   - `reportSession()` に `awayCount: s.away.n, awayMs: s.away.ms` を足す。
     閉じる時点で裏にいるなら（`awayAt` が立っている）その分も足す
2. `js/store.js`：**`logFocus()` と `normalizeFocusLog()` は既知のフィールドしか写さない。**
   両方に `awayCount` / `awayMs` を足す（数でなければ 0）。ここを忘れると黙って落ちる
3. `js/app.js` は触らない（`setSessionHandler` はオブジェクトをそのまま渡す）

**テスト** `tests/store.test.mjs` に2件：
- `logFocus({ ..., awayCount: 2, awayMs: 12000 })` が保存に残り、開き直しても読める
- 無い保存データ（この版より前の `focusLog`）は `awayCount: 0, awayMs: 0` で読める

**未決** 5秒の閾値。

---

### F6. どこからでも `/` で海の入力欄へ

**目的** 「思いついたことを書き出す」を、どの画面にいても1打でできるようにする。

**決めごと**
- キーは `/` 1つ。修飾キーは要らない。入力欄にいる間は効かない（`/` を打ちたいことがある）
- 集中画面が開いている間は効かない（集中画面は閉じ込めないが、外へ飛ばさない）
- 海のタブに移ってから入力欄へフォーカスする。既に海なら入力欄へだけ
- タッチ端末には何も出さない（キーボードが無い）。ボタンは足さない

**データ** 変更なし。

**手順**
1. `js/screens/sea.js`：入力欄に `id="sea-compose"` を付ける（いまは placeholder でしか指せない）
2. `js/app.js`：既にある `bubbles:goto` の受け口（設定 → ふりかえりで使っている）を使う
   ```js
   document.addEventListener('keydown', (ev) => {
     if (ev.key !== '/' || ev.metaKey || ev.ctrlKey || ev.altKey) return;
     const a = document.activeElement;
     if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable)) return;
     if (isFocusOpen()) return;                       // focus.js から import
     ev.preventDefault();
     window.dispatchEvent(new CustomEvent('bubbles:goto', { detail: { screen: 'sea' } }));
     requestAnimationFrame(() => document.getElementById('sea-compose')?.focus());
   });
   ```
3. `README.md` 「触り方」に1行：「`/` … どの画面からでも海の入力欄へ」

**テスト** 自動テスト無し。手動：きっかけの画面で `/` → 海に移って入力欄にカーソル／
入力欄の中で `/` → 文字として入る／集中画面の中で `/` → 何も起きない。

**未決** なし。

---

### F7. 左のメニュー（取り出す場所）

> **実装済み（2026-09-24）。**仕様は README「触り方」と HANDOFF「左のメニュー」へ移した。
> 以下は決めた当時の記録として残す。「未決」のうち、お気に入りは印（`fav` 真偽）で作った。

**目的** 海・今日・きっかけのどの画面にいても、「最近つかった」「お気に入り」「長期保留」を
一覧で見て、**1タップで今日の水面に置ける**場所を持つ。置き場ではなく**入口**。
長期保留は上の海に、お気に入りはこれから付ける印に、最近つかったは記録に、それぞれ本体がある。

**利用者の決定（2026-09-24）**
- 開くのは**左上のボタンだけ**。左端スワイプは作らない
- 「よく使う」は「**最近つかった**」に読み替える（最後に触った順。回数ではない）
- 取り出す＝**今日の水面に置く**。それ以外（盤を開く・5分を始める・ドラッグ）はしない
- お気に入りは**新しい印（星）**。海にはしない

**決めごと**
- 3つの区分は固定。増やせない・並べ替えない（増やせるとタグと二重になる）
- 「最近つかった」は**順番だけ**。回数も日数も「◯日前」も出さない
- メニューの中でできるのは「今日に置く」と、その取り消しだけ。完了・消す・タグの付け替えは盤の仕事
- 置いても**閉じない**（続けて数件置ける）。置いた行は「今日にある」に変わり、もう一度押すと外す
- **長期保留を今日に置くと、保留は解ける**（`setHold(id, false)`）。行は長期保留から消え、最近つかったに現れる。
  トーストの「取り消す」で保留に戻す（`holdUntil` も戻す）
- 完了したもの・消したものは、3区分のどこにも出さない
- 映している日が明日でも、置く先は**今日**（`todayKey()`）。メニューは日付を知らない
- 集中画面が開いている間はボタンを隠す。集中は閉じ込めないが、外へ出る入口は増やさない
- 命令形を使わない。空の区分は「まだ無い」の一言だけ。「追加しましょう」とは言わない

**なぜ左端スワイプを作らないか（根拠）**
`js/screens/sea.js:1434` `if (bubbleDrag || rowDrag || swipe || panning || pinch) return;` と
`js/screens/today.js:126` 「左右になぞる／見出しの日付から選ぶ、の2つで日を移る」——
海は背景の横なぞりで隣の海へ、今日は前後の日へ移る。左端から始まるなぞりを
メニューに取ると、左へ移るつもりの指が毎回メニューを引く。

**データ**
- 項目に `fav: boolean`（既定 false）を足す。**タグ一覧には入れない。**
  理由：タグにすると (1) バブルを1色染める（色は最大3つ。星が1枠を食う）、
  (2) 海にできる（`canBeSea`）、(3) フィルターに並ぶ。印は「取り出す場所に出る」ことだけが役目なので、
  `hold` と同じ**真偽の場**として持ち、`hasTag` の分岐にも足さない
- 「最近つかった」は保存しない。**読むたびに記録から出す派生値**：
  `lastTouchedOf(t) = max(createdAt, started の各値, steps[].at, doneAt, todayLogs[id].at, focusLog[id].at)`
  （`anchorAt` / `gapAt` は通し番号で時刻ではないので使わない）

**画面**
- 左上に丸ボタン（`.menubtn`）。`.gearbtn`（`css/base.css:166`）の鏡：`left: 10px`、同じ大きさ・同じ影。印は「≡」
- **ぶつかる部品をずらす**：
  - 海の `.sea-face-name`（`css/screens/sea.css:169` `left: 10px`）→ `left: 62px`
  - 今日の `.today-dayrow`（`js/screens/today.js` `dayRow`）→ `padding-left: 52px`
  - きっかけ／すきま（`cardlist.js`）の左上に部品があれば同じだけ。無ければ触らない
- 開くと、左から幅 `min(78vw, 320px)` の板が出て、右側は覆い（`.drawer-back`）。覆いをタップで閉じる。
  板の右上に「✕」（44px）
- 板の中：3つの節。見出しは「最近つかった」「お気に入り」「長期保留」。各節は最大20件。
  1行＝本文（18字で切る。`trim()` と同じ）と、右端に「今日に」ボタン（44px）。
  今日にあるものは行を薄くし、ボタンの文言を「今日にある」に。押すと外す
- 長期保留の行だけ、本文の下に「◯/◯ にもどる」を小さく（`holdUntil` があるときだけ。無ければ何も出さない）
- 空の節：「まだ無い」の1行
- 出入りの動きは 0.2 秒以内。`prefers-reduced-motion: reduce` なら動かさない（`focus.js` の `is-still` と同じ判定）

**手順**
1. `js/store.js`
   - 項目の既定に `fav: false` を足す：`add()` の定義、`normalizeTodos()`（無ければ false）
   - `setFav(id, on)` → 変わったか／`isFav(id)`／`favItems()`（`isLive && !done && fav`、新しく付けた順は持たないので `createdAt` 降順）
   - `lastTouchedOf(t)`（内部）と `recentItems(n = 20)`：`isLive && !done && !hold` を `lastTouchedOf` 降順で n 件
   - `heldItems()`：上の海が使っている問い合わせがあればそれを公開する。無ければ `isLive && !done && hold` を `holdUntil` 昇順（null は最後）
   - `wipe()` は項目ごと消すので追加なし
2. `js/app.js`（歯車と同じ場所・同じ作法で）
   - `menubtn` を `appRoot` に足す。`body.is-dragging` で薄くする（歯車と同じ）
   - `openDrawer()` / `closeDrawer()`。開いている間 `store` の変更通知で中身を引き直す
   - `closeTopOverlay()` の**先頭**に `.drawer-back` を足す（戻るボタンで最初に畳む）
   - 「今日に」：`store.setDay(id, store.todayKey(), true)`。長期保留の行なら先に `holdUntil` を控えてから `setHold(id, false)`。
     トースト「『◯◯』を今日に置いた」＋「取り消す」（`setDay(false)`、保留なら `setHold(id, true, 控えた holdUntil)`）
   - 「今日にある」：`store.setDay(id, todayKey(), false)`
   - `isFocusOpen()` が true の間はボタンを `hidden`
3. `js/bubble.js` 中央の盤：「今日は終わり」の並びに星の入り切り（`bc-act-fav`。`aria-pressed`）。
   `setCenterHandler` に `isFav` / `setFav` を足す（`js/app.js:401` の並び）
4. `css/base.css`：`.menubtn`、`.drawer-back`、`.drawer`、`.drawer h3`、`.drawer-row`、`.drawer-row.is-today`
5. `css/screens/sea.css` / `css/screens/today.css`：上の「ぶつかる部品をずらす」
6. `README.md` 「触り方」に1行、「6つの画面」の表の下に「左のメニュー」を1段落

**テスト** `tests/store.test.mjs` に6件：
- `setFav` の往復。保存に残り、開き直しても残る。この版より前の保存データ（`fav` 無し）は false
- `favItems()` は完了・消したものを含まない
- `recentItems()` の順：着手 → 記録（commitStep）→ 今日に置く、の順で触ると、最後に触ったものが先頭
- `recentItems()` は `hold` と `done` を含まない。`createdAt` しか無い項目も末尾に出る
- `heldItems()` の順：`holdUntil` の近い順、null は最後
- 長期保留を今日に置く手順（`setHold(false)` → `setDay(true)`）と、その取り消しで `holdUntil` が戻る

**未決**
- お気に入りを**タグとして**持つ案（色で染まる・海にできる）に切り替えるか。上の「データ」の理由で印にしたが、覆せる
- 「最近つかった」の20件の上限
- きっかけ／すきまの画面でもボタンを出すか（出さないと「どの画面からでも」が嘘になるので、出す想定で書いた）

---

## 4. 衝突するので入れない

利点はあるが、§0 に触れるもの。**採否欄は無い**（入れない）。

| 他アプリの利点 | ぶつかる決めごと |
|---|---|
| タスクごとの見込みポモ数、今日の合計見込み時間（Pomofocus / Llama Life） | 分母のある数字 |
| 連続日数・レベル・バッジ（Streaks / Habitica） | ストリーク、ご褒美演出 |
| 期限の押し通知（Due / Reminders） | 「過ぎた日は、開いた時点で戻すだけ」 |
| 端末間同期（Todoist / TickTick） | 通信しない（最小限は F1 で代替） |
| 「昨日の残り」をおすすめ（Microsoft To Do「My Day」） | 未完了の山を突き返さない |
| 休憩フェーズと「休憩に入りますか」（標準ポモドーロ） | 「あと5分？」と聞かない、と同じ理由 |

「今日集中した時間」を出すかは `DEV_NOTES.md` A-67 に未決で置いてある。ここには入れない。

---

## 5. 採る順の目安

| 順 | ID | 理由 |
|---|---|---|
| 1 | F1 | 失うと戻らないものを守る。他と依存しない |
| — | F7 | 実装済み（2026-09-24） |
| 2 | F2 | 時計を戻したぶんを「ポモドーロとして使える」ところまで運ぶ |
| 3 | F3 | F2 の長さに追従する。F2 が無くても5分で成立する |
| 4 | F5 | 小さく、既存の控えの上に乗るだけ |
| 5 | F6 | 小さいが、キーボードのある端末でしか効かない |
| 6 | F4 | 物理に手が入るので最後 |
