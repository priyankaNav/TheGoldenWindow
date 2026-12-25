"""Run:  python3 server.py   then open http://localhost:8000  (no packages to install)"""
import json, logging, os, threading
from logging.handlers import RotatingFileHandler
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import agent, tools
import terminal

HERE = Path(__file__).parent
PORT = int(os.environ.get("PORT", "8000"))
HISTORY, LOCK = [], threading.Lock()
LOG = logging.getLogger("season-agent")


def start_log():
    """Everything the app would print goes to agent.log (kept under about 1 MB, plus one older file)."""
    handler = RotatingFileHandler(HERE / "agent.log", maxBytes=1_000_000, backupCount=1, encoding="utf-8")
    handler.setFormatter(logging.Formatter("%(asctime)s %(message)s"))
    LOG.addHandler(handler)
    LOG.setLevel(logging.INFO)
    LOG.propagate = False


def log_step(event):
    if "result" in event:   # leave Google's long HTML chips out of the log
        event = {**event, "result": {k: v for k, v in event["result"].items() if k != "search_suggestions"}}
    LOG.info(json.dumps(event, ensure_ascii=False))
    terminal.show(terminal.describe(event))


def load_env():
    f = HERE / ".env"
    if f.exists():
        for line in f.read_text(encoding="utf-8-sig").splitlines():
            if "=" in line and not line.strip().startswith("#"):
                k, v = line.split("=", 1)
                k, v = k.strip(), v.strip().strip("\"'")
                # a blank or placeholder value left in the shell must not hide the real one in .env
                if os.environ.get(k) in (None, "", "paste_your_key_here"):
                    os.environ[k] = v


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):   # request lines go to the log, not the Terminal
        LOG.info("%s %s", self.address_string(), fmt % args)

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
        if self.path.split("?")[0] == "/":
            return self._send(200, "text/html; charset=utf-8", (HERE / "static" / "index.html").read_bytes())
        if self.path in ("/api/states", "/api/cities"):
            return self._send(200, "application/json", (HERE / "static" / f"{self.path[5:]}.json").read_bytes())
        if self.path in ("/loader-bg.jpg", "/loader-car.png", "/home-banner.jpg", "/idea-1.jpg", "/idea-2.jpg", "/idea-3.jpg"):
            kind = "image/jpeg" if self.path.endswith("jpg") else "image/png"
            return self._send(200, kind, (HERE / "static" / self.path[1:]).read_bytes())
        if self.path == "/jspdf.umd.min.js":
            return self._send(200, "text/javascript; charset=utf-8", (HERE / "static" / "jspdf.umd.min.js").read_bytes())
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
        if self.path == "/api/place":
            try:
                body = json.loads(self.rfile.read(min(int(self.headers.get("Content-Length", 0)), 2000)))
                with LOCK:
                    tools.select_place(str(body["state"]), body.get("city", ""))
                    HISTORY.clear()   # a new place starts a new chat
                    return self._json(200, tools.feed())
            except tools.ToolError as e:
                return self._json(502, {"error": str(e)})
            except Exception:
                return self._json(400, {"error": "Pick a state first."})
        if self.path != "/api/ask":
            return self._json(404, {"error": "Not found"})
        try:
            body = json.loads(self.rfile.read(min(int(self.headers.get("Content-Length", 0)), 20000)))
            question = str(body["question"]).strip()
            tools.FOCUS = str(body.get("dest") or "")[:80]
            assert question
        except Exception:
            return self._json(400, {"error": "Type a question first."})
        self.send_response(200)
        self.send_header("Content-Type", "application/x-ndjson")
        self.send_header("Connection", "close")
        self.end_headers()
        with LOCK:
            try:
                log_step({"type": "question", "text": question})
                for event in agent.run(question, HISTORY):
                    log_step(event)
                    self.wfile.write((json.dumps(event) + "\n").encode())
                    self.wfile.flush()
            except (BrokenPipeError, ConnectionResetError):
                pass
            except Exception as e:
                LOG.exception("Server problem")
                self.wfile.write((json.dumps({"type": "error", "text": f"Server problem: {e}"}) + "\n").encode())


if __name__ == "__main__":
    load_env()
    start_log()
    print(f"Season agent running at http://localhost:{PORT}  (Ctrl+C to stop). Agent steps print here and in agent.log")
    terminal.start_file()
    terminal.show(terminal.tool_list(tools.DECLARATIONS))
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
