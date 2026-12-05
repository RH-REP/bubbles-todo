#!/usr/bin/env python3
"""デザイン確認用の静的サーバ。開発補助であり、アプリ本体には含まれない。

ES module はブラウザに強くキャッシュされるので no-store を返す。
    python3 serve.py [port]     # 既定 8931
"""
import functools, http.server, socketserver, sys, os

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8931
ROOT = os.path.dirname(os.path.abspath(__file__))


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def log_message(self, fmt, *args):
        pass  # アクセスログは出さない

    def translate_path(self, path):
        # このフォルダを丸ごと配るので、記録と鍵の置き場（data/）と、点で始まるもの（.env・.git など）は出さない
        # （2026-12-05 Issue #102。無い道を返すと 404 になる）
        full = super().translate_path(path)
        top = os.path.relpath(full, ROOT).split(os.sep, 1)[0]
        if top == 'data' or (top.startswith('.') and top != '.'):
            return os.path.join(ROOT, '.not-served')
        return full


socketserver.TCPServer.allow_reuse_address = True
with socketserver.TCPServer(('127.0.0.1', PORT),
                            functools.partial(Handler, directory=ROOT)) as httpd:
    # start.command と同じ 127.0.0.1 で言う（localhost と 127.0.0.1 はブラウザの保存場所が別。2026-12-05 Issue #102）
    print(f'serving {ROOT} on http://127.0.0.1:{PORT}/')
    httpd.serve_forever()
