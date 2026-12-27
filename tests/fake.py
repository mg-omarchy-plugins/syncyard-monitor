#!/usr/bin/env python3
"""A model server that always says the same, to look at one state of the page.

python3 tests/fake.py <port> tests/replies/<state>

Serves the folder's slots.json, props.json and metrics.json on this PC only. A
missing file is a 404. With a file named "code", every path answers that code.
Each request is printed as a line.
"""
import http.server
import pathlib
import sys


class Handler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        name = self.path.strip("/")
        file = folder / (name + ".json")
        code, body = 404, b"{}"
        if name in ("slots", "props", "metrics"):
            if (folder / "code").exists():
                code = int((folder / "code").read_text())
            elif file.exists():
                code, body = 200, file.read_bytes()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, form, *values):
        print(self.log_date_time_string(), form % values, flush=True)


port, folder = int(sys.argv[1]), pathlib.Path(sys.argv[2])
if not folder.is_dir():
    sys.exit(f"There is no folder {folder}")
http.server.ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
