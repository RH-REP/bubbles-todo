"""tools/server-setup.sh の記録の形の版（min-schema・min-schema-set）のテスト（2027-01-02）。

    python3 -m unittest tests/test_server_setup_schema.py

uname・sudo・systemctl を偽物にし、応えるのは小さな偽のサーバー。install・update を通しで見るのは tests/server-setup.test.sh。
"""
import os
import re
import subprocess
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

SCRIPT = Path(__file__).resolve().parent.parent / 'tools' / 'server-setup.sh'
RELEASED = re.search(r'^RELEASED_MIN_SCHEMA=(\d+)$', SCRIPT.read_text(encoding='utf-8'), re.M).group(1)


class Health(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b'{"ok": true}')

    def log_message(self, *a):
        pass


class SetupSchemaTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        t = Path(self.tmp.name)
        for d in ('bin', 'unit', 'data'):
            (t / d).mkdir()
        for name, body in (('uname', 'echo Linux'), ('sudo', 'exec "$@"'), ('systemctl', 'exit 0'), ('journalctl', 'exit 0')):
            f = t / 'bin' / name
            f.write_text('#!/bin/sh\n' + body + '\n')
            f.chmod(0o755)
        httpd = HTTPServer(('127.0.0.1', 0), Health)
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        self.addCleanup(httpd.server_close)
        self.addCleanup(httpd.shutdown)
        self.unit = t / 'unit' / 'bubbles-todo.service'
        self.unit.write_text('ExecStart=python3 server.py --trust-proxy\n')   # 版を載せない前の形の unit
        self.memo = t / 'data' / '.setup.bubbles-todo'
        self.memo.write_text('MODE=public\nDOMAIN=bubbles.example.org\nCADDY=main\n')
        self.env = {k: v for k, v in os.environ.items() if not k.startswith('BUBBLES_')}
        self.env.update(PATH=f"{t / 'bin'}:{os.environ['PATH']}", HOME=str(t), BUBBLES_DATA=str(t / 'data'),
                        BUBBLES_UNIT_DIR=str(t / 'unit'), BUBBLES_PORT=str(httpd.server_address[1]))

    def setup_sh(self, *args):
        r = subprocess.run(['bash', str(SCRIPT), *args], env=self.env, stdin=subprocess.DEVNULL,
                           stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=60)
        return r.returncode, r.stdout.decode('utf-8')

    def unit_schema(self):
        return re.search(r'^ExecStart=.* --trust-proxy --min-schema (\d+)$', self.unit.read_text(encoding='utf-8'), re.M).group(1)

    def test_manual_value_wins_and_auto_returns_to_released(self):
        self.assertIn('控え auto・unit 1', self.setup_sh('min-schema')[1])
        for value, unit in (('1', '1'), ('auto', RELEASED), ('7', '7'), ('auto', RELEASED)):
            code, out = self.setup_sh('min-schema-set', value)
            self.assertEqual(code, 0, out)
            self.assertEqual(self.unit_schema(), unit, value)
            memo = self.memo.read_text(encoding='utf-8')
            self.assertIn('DOMAIN=bubbles.example.org\n', memo)
            if value == 'auto':
                self.assertNotIn('MIN_SCHEMA', memo)   # 数を覚えると、次に RELEASED_MIN_SCHEMA を上げても載らない
            else:
                self.assertIn(f'MIN_SCHEMA={value}\n', memo)
            self.assertIn(f'控え {value}・unit {unit}', self.setup_sh('min-schema')[1])

    def test_bad_values_are_refused_without_touching_files(self):
        before = self.unit.read_text(encoding='utf-8'), self.memo.read_text(encoding='utf-8')
        for bad in ('abc', '0', '', 'auto2', '-1'):
            self.assertNotEqual(self.setup_sh('min-schema-set', bad)[0], 0, bad)
        self.assertEqual((self.unit.read_text(encoding='utf-8'), self.memo.read_text(encoding='utf-8')), before)


if __name__ == '__main__':
    unittest.main()
