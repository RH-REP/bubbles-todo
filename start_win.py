#!/usr/bin/env python3
"""Windows 用の起動口（start.bat から呼ぶ）。標準ライブラリだけで、どの OS でも動く。

start.command と同じことをする：8931 番（環境変数 BUBBLE_TODO_PORT で変えられる）から空いているポートを探し、
この clone の server.py を、記録の置き場 data/（state.json・合言葉 token.txt）を付けて起こす。
待ち受けが始まったらブラウザを開く。止めるときはこのウインドウで Ctrl+C。

  python start_win.py                     # 起動してブラウザを開く
  python start_win.py --no-browser        # ブラウザを開かない（試験用）
  python start_win.py --data-dir <場所>   # 記録の置き場を変える（既定はこのフォルダの data/）
"""
from __future__ import annotations

import argparse
import os
import socket
import subprocess
import sys
import time
import webbrowser
from pathlib import Path

HERE = Path(__file__).resolve().parent
HOST = "127.0.0.1"


def port_busy(port: int, host: str = HOST) -> bool:
    """そのポートで誰かが待っていれば True。つないで確かめる（Windows では bind の試しが当てにならないため）。"""
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(0.3)
        return s.connect_ex((host, port)) == 0


def free_port(start: int, tries: int = 100) -> int:
    for port in range(start, start + tries):
        if not port_busy(port):
            return port
    raise RuntimeError(f"{start} から {start + tries - 1} までのポートがすべて使われています。")


def wait_listening(port: int, proc: subprocess.Popen, timeout: float = 15.0) -> bool:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if proc.poll() is not None:
            return False
        if port_busy(port):
            return True
        time.sleep(0.2)
    return False


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Bubbles（bubble_todo）を起動する")
    ap.add_argument("--port", type=int, default=int(os.environ.get("BUBBLE_TODO_PORT", "8931")),
                    help="探し始めるポート（既定 8931）")
    ap.add_argument("--data-dir", default=str(HERE / "data"), help="記録の置き場（既定はこのフォルダの data/）")
    ap.add_argument("--no-browser", action="store_true", help="ブラウザを開かない")
    args = ap.parse_args(argv)

    server = HERE / "server.py"
    if not server.is_file():
        print(f"コードが見つかりません: {server}（update.bat で取り込んでください）")
        return 1
    data_dir = Path(args.data_dir).expanduser().resolve()
    port = free_port(args.port)
    url = f"http://{HOST}:{port}/"
    print("Bubbles (bubble_todo)")
    print(f"  コード: {HERE}")
    print(f"  データ: {data_dir / 'state.json'}（合言葉: {data_dir / 'token.txt'}）")
    print(f"  URL:    {url}")
    print("止める: このウインドウで Ctrl+C")
    print(flush=True)

    proc = subprocess.Popen([sys.executable, str(server), "--host", HOST, "--port", str(port),
                             "--data-dir", str(data_dir)], cwd=str(HERE))
    try:
        if wait_listening(port, proc):
            if not args.no_browser:
                webbrowser.open(url)
        elif proc.poll() is None:
            print("サーバーの待ち受けが始まりません。上の表示を確かめてください。")
        return proc.wait()
    except KeyboardInterrupt:
        return 0
    finally:
        if proc.poll() is None:
            proc.terminate()
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.kill()


if __name__ == "__main__":
    sys.exit(main())
