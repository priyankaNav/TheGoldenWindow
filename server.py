"""Run:  python3 server.py   then open http://localhost:8000  (no packages to install)"""
import json, os, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import agent, tools

HERE = Path(__file__).parent
PORT = int(os.environ.get("PORT", "8000"))
HISTORY, LOCK = [], threading.Lock()


def load_env():
    f = HERE / ".env"
    if f.exists():
        for line in f.read_text(encoding="utf-8-sig").splitlines():
            if "=" in line and not line.strip().startswith("#"):
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip().strip("\"'"))


class Handler(BaseHTTPRequestHandler):
    def _local(self):
        # only this computer's own page may call the server (protects your API key)
        ok = {f"localhost:{PORT}", f"127.0.0.1:{PORT}"}
        origin = self.headers.get("Origin")
        return self.headers.get("Host") in ok and (origin is None or origin.split("//")[-1] in ok)

    def _send(self, code, ctype, data):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _json(self, code, obj):
        self._send(code, "application/json", json.dumps(obj).encode())

    def do_GET(self):
        if not self._local():
            return self._json(403, {"error": "Open this from http://localhost"})
        if self.path == "/":
            return self._send(200, "text/html; charset=utf-8", (HERE / "static" / "index.html").read_bytes())
        if self.path == "/api/feed":
            try:
                return self._json(200, tools.feed())
            except tools.ToolError as e:
                return self._json(500, {"error": str(e)})
        self._json(404, {"error": "Not found"})

    def do_POST(self):
        if not self._local() or "application/json" not in (self.headers.get("Content-Type") or ""):
            return self._json(403, {"error": "Request refused"})
        if self.path == "/api/reset":
            with LOCK:
                HISTORY.clear()
            return self._json(200, {"ok": True})
        if self.path != "/api/ask":
            return self._json(404, {"error": "Not found"})
        try:
            body = json.loads(self.rfile.read(min(int(self.headers.get("Content-Length", 0)), 20000)))
            question = str(body["question"]).strip()
            assert question
        except Exception:
            return self._json(400, {"error": "Type a question first."})
        self.send_response(200)
        self.send_header("Content-Type", "application/x-ndjson")
        self.send_header("Connection", "close")
        self.end_headers()
        with LOCK:
            try:
                for event in agent.run(question, HISTORY):
                    self.wfile.write((json.dumps(event) + "\n").encode())
                    self.wfile.flush()
            except (BrokenPipeError, ConnectionResetError):
                pass
            except Exception as e:
                self.wfile.write((json.dumps({"type": "error", "text": f"Server problem: {e}"}) + "\n").encode())


if __name__ == "__main__":
    load_env()
    print(f"Season agent running at http://localhost:{PORT}  (Ctrl+C to stop)")
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
