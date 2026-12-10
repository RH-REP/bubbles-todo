"""プロセスをまたぐ錠（2026-11-17）。同じ記録の置き場を、2つの server.py（例: 前の住所と新しい住所）と
VM のコマンド（oauth-revoke・machine-add など）が同時に書いても、読んでから書くまでの間に割り込まれないようにする。

    lock = DirLock(<置き場>/.lock-state)
    with lock:          # 同じスレッドの中では入れ子にしてよい（深さを数える）
        ...読む・確かめる・書く...

中身はスレッドの錠（RLock）と、錠のファイルへの flock（排他）。flock はプロセスが落ちると OS が外すので、残った錠で止まらない。
錠のファイルは置き場ごと・種類ごとに分ける（同じファイルを同じプロセスの別の錠で取ると、互いに待ってしまうため）。
Windows（fcntl が無い）では、錠のファイルの頭の 1 バイトを msvcrt.locking で錠にする（取れるまで待つ。2026-12-10）。
どちらも無い OS ではスレッドの錠だけになる。
"""
import os
import threading
import time
from pathlib import Path

try:
    import fcntl
except ImportError:      # pragma: no cover  Windows
    fcntl = None
try:
    import msvcrt
except ImportError:      # Linux・macOS
    msvcrt = None

WIN_RETRY = 0.05         # Windows で錠が取れないときに待つ秒


def _lock(fd):
    if fcntl is not None:
        fcntl.flock(fd, fcntl.LOCK_EX)
        return
    # Windows: LK_NBLCK は取れなければすぐ OSError。取れるまで待つ（LK_LOCK は 10 秒で諦めるため使わない）
    while True:
        os.lseek(fd, 0, os.SEEK_SET)
        try:
            msvcrt.locking(fd, msvcrt.LK_NBLCK, 1)
            return
        except OSError:
            time.sleep(WIN_RETRY)


def _unlock(fd):
    if fcntl is not None:
        fcntl.flock(fd, fcntl.LOCK_UN)
        return
    os.lseek(fd, 0, os.SEEK_SET)
    msvcrt.locking(fd, msvcrt.LK_UNLCK, 1)


class DirLock:
    def __init__(self, path):
        self.path = Path(path)
        self._t = threading.RLock()
        self._depth = 0
        self._fd = None

    def __enter__(self):
        self._t.acquire()
        if self._depth == 0 and (fcntl is not None or msvcrt is not None):
            try:
                self.path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
                fd = os.open(self.path, os.O_RDWR | os.O_CREAT, 0o600)
                try:
                    _lock(fd)
                except BaseException:
                    os.close(fd)
                    raise
                self._fd = fd
            except BaseException:
                self._t.release()
                raise
        self._depth += 1
        return self

    def __exit__(self, *exc):
        self._depth -= 1
        if self._depth == 0 and self._fd is not None:
            fd, self._fd = self._fd, None
            try:
                _unlock(fd)
            finally:
                os.close(fd)
        self._t.release()
        return False
