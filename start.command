#!/bin/zsh -f
# Bubbles（bubble_todo）をダブルクリックで起動する。
# コードはこのフォルダ（開発側 repo の clone。update.command で pull して取り込む）。
# server.py を起動する。記録はこのフォルダの data/（state.json。合言葉は data/token.txt）に置き、
# ほかの端末は設定の「サーバー」から繋ぐ。ブラウザの localStorage にも同じ記録が入る。
# 止めるときはこのウィンドウで Ctrl+C。
# 起動の前に最新を取り込む（update.command --auto。取り込めなくても今の版で続ける）。取り込んだ新しい start.command で開き直す
if [[ -z "${APP_START_UPDATED:-}" && -x "${0:A:h}/update.command" ]]; then
  "${0:A:h}/update.command" --auto
  [[ -x "${0:A}" ]] && APP_START_UPDATED=1 exec "${0:A}" "$@"
fi
set -u
USE_DIR="${0:A:h}"                                   # 利用側の clone
APP_DIR="$USE_DIR"                                   # コード（clone）
HOST="127.0.0.1"
PORT="${BUBBLE_TODO_PORT:-8931}"
if [[ ! -f "$APP_DIR/server.py" ]]; then echo "コードが見つかりません: $APP_DIR/server.py（update.command で取り込んでください）"; read; exit 1; fi
PYTHON=""
for cand in "$HOME/.pyenv/versions/3.11.8/bin/python3" "$(command -v python3 2>/dev/null)"; do
  if [[ -n "$cand" && -x "$cand" ]]; then PYTHON="$cand"; break; fi
done
if [[ -z "$PYTHON" ]]; then echo "python3 が見つかりませんでした。"; read; exit 1; fi
WANT_PORT="$PORT"
while command -v lsof >/dev/null 2>&1 && lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; do PORT=$((PORT + 1)); done
# ポートが変わると URL が変わり、ブラウザの保存場所（localStorage）が別になる＝前の記録が見えない。黙って移らずに知らせる（2026-12-05 Issue #102。README「既知の不具合」）
if [[ "$PORT" != "$WANT_PORT" ]]; then
  echo "注意: ポート $WANT_PORT は使用中なので、$PORT で起動します。"
  echo "      URL が変わると、ブラウザの中の記録（localStorage）は別の置き場になり、前の記録が見えないことがあります。"
  echo "      先に動いている Bubbles（http://${HOST}:${WANT_PORT}/）を使うか、そちらを止めてから開き直してください。"
  echo
fi
URL="http://${HOST}:${PORT}/"
echo "Bubbles (bubble_todo)"; echo "  コード: $APP_DIR"; echo "  データ: $USE_DIR/data/state.json（合言葉: $USE_DIR/data/token.txt）"; echo "  URL:    $URL"
echo "止める: このウィンドウで Ctrl+C"; echo
(sleep 1.2; open "$URL") &
cd "$APP_DIR" || exit 1
exec "$PYTHON" server.py --host "$HOST" --port "$PORT" --data-dir "$USE_DIR/data"
