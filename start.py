"""Applydesk desktop edition. Launch with Python 3.10 or newer."""
from __future__ import annotations

import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import threading
from urllib.parse import urlsplit
import webbrowser

from desktop.bridge import Desktop, UserError

WEB = (Path(__file__).resolve().parent / "dist").resolve()
ADDRESS = "127.0.0.1"
PORT = 8765
HOST = f"{ADDRESS}:{PORT}"
ORIGIN = "http://" + HOST
TYPES = {".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript",
         ".mjs": "text/javascript", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".ttf": "font/ttf",
         ".gz": "application/octet-stream", ".wasm": "application/wasm", ".txt": "text/plain"}


class AppHandler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def respond(self, status, content, mime="application/json"):
        if not isinstance(content, bytes):
            content = json.dumps(content).encode()
        self.send_response(status)
        for name, value in (("Content-Type",mime),("Content-Length",str(len(content))),
                            ("Cache-Control","no-store"),("Referrer-Policy","no-referrer"),
                            ("X-Content-Type-Options","nosniff"),("X-Frame-Options","DENY"),
                            ("Cross-Origin-Resource-Policy","same-origin")):
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(content)

    def do_GET(self):
        if self.headers.get("Host") != HOST:
            return self.respond(403, {})
        target = urlsplit(self.path).path
        file = (WEB / ("index.html" if target == "/" else target.lstrip("/"))).resolve()
        if WEB not in file.parents or file.suffix not in TYPES or not file.is_file():
            return self.respond(404, {})
        return self.respond(200, file.read_bytes(), TYPES[file.suffix])

    def do_POST(self):
        if (self.headers.get("Host") != HOST or self.headers.get("Origin") != ORIGIN
                or self.headers.get("X-Applydesk") != "desktop-v1"
                or self.headers.get_content_type() != "application/json"):
            return self.respond(403, {"error":"Open Applydesk at " + ORIGIN})
        try:
            size = int(self.headers.get("Content-Length","0"))
            if not 0 < size <= (9_000_000 if self.path == "/api/draft" else 24_000):
                return self.respond(413, {"error":"Check the request size."})
            data = json.loads(self.rfile.read(size))
            if not isinstance(data,dict):
                raise ValueError
            service = self.server.desktop
            endpoints = {"/api/status":service.status, "/api/queue":service.queue,
                         "/api/connect":service.connect, "/api/disconnect":service.disconnect,
                         "/api/sync":service.sync, "/api/settings":lambda:service.settings(data),
                         "/api/draft":lambda:service.draft(data), "/api/rewrite":lambda:service.rewrite(data)}
            if self.path not in endpoints:
                return self.respond(404, {"error":"Unknown operation."})
            result = endpoints[self.path]()
        except UserError as e:
            return self.respond(400, {"error":str(e)})
        except (ValueError, TypeError):
            return self.respond(400, {"error":"Check the supplied fields."})
        except Exception:
            return self.respond(500, {"error":"Desktop operation failed. Check local storage and connections."})
        return self.respond(200,result)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--no-browser",action="store_true")
    args = parser.parse_args()
    if os.name != "nt":
        os.umask(0o077)
    folder = Path.home() / ".applydesk"
    with ThreadingHTTPServer((ADDRESS,PORT),AppHandler) as server:
        server.desktop = Desktop(folder)
        thread = threading.Thread(target=server.desktop.background,daemon=True)
        thread.start()
        print("Applydesk is running at", ORIGIN)
        print("Desktop settings folder",folder)
        print("Keep this window open. Press Ctrl+C to stop.")
        if not args.no_browser:
            webbrowser.open(ORIGIN)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            server.desktop.stop.set()

if __name__ == "__main__":
    main()

