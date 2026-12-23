"""起一个临时服务器和假的模型接口，测试共用。"""
import json, os, re, shutil, subprocess, sys, tempfile, threading, time, urllib.request, urllib.error
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PB = os.environ.get("PB", "/home/claude/sx_x/shengxin-server/pocketbase")
STATE = {"mode": "ok", "seen": [], "heard": "", "script": {}, "see": {}, "talk": ["记录里奶量平稳。"], "asked": []}
def item(kind, day="2026-12-23", time="16:00", **k): return {"kind": kind, "day": day, "time": time, "ml": 0, "mins": 0, "name": "", "note": "", "unsure": "", **k}
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        raw = self.rfile.read(int(self.headers["content-length"])); STATE["seen"].append((self.path, self.headers.get("authorization"), self.headers.get("content-type"), raw)); m = STATE["mode"]
        if m == "flaky": STATE["mode"] = "ok"; return self.out(503, {})
        if m in (401, 402, 500): return self.out(m, {})
        if self.path == "/asr": return self.out(200, {"text": STATE["heard"]}) if b"RIFF" in raw and b'name="file"' in raw else self.out(400, {})
        last = json.loads(raw)["messages"][-1]["content"]
        if isinstance(last, list): return self.chat(json.dumps(STATE["see"], ensure_ascii=False) if last[-1].get("type") == "image_url" else STATE["heard"])
        if "【问题】" in last or "这些数字不在数据里" in last: STATE["asked"].append(last); return self.chat(STATE["talk"].pop(0) if len(STATE["talk"]) > 1 else STATE["talk"][0])
        v = STATE["script"].get(json.loads(re.search(r"用户说的话：(.*)$", last, re.S).group(1)), {"items": [], "other": "none"})
        if m == "blank": STATE["mode"] = "ok"; return self.chat("  ")
        self.chat("```json\n" + json.dumps(v, ensure_ascii=False) + "\n```" if m == "fence" else json.dumps(v, ensure_ascii=False))
    def chat(self, t): self.out(200, {"choices": [{"message": {"content": t}}]})
    def out(self, c, v): b = json.dumps(v).encode(); self.send_response(c); self.send_header("content-type", "application/json"); self.send_header("content-length", str(len(b))); self.end_headers(); self.wfile.write(b)
def stage(data, web=True):
    """按部署后的样子摆好：hooks 里带上网页共用的两个文件。"""
    d = data + "/app"; shutil.rmtree(d, ignore_errors=True); shutil.copytree(ROOT + "/server", d); [shutil.copy(f"{ROOT}/web/{f}", d + "/pb_hooks/") for f in ("day.js", "grow.js")]; return d
def start(port=8291, data=None, migrations=None):
    s = ThreadingHTTPServer(("127.0.0.1", 0), H); threading.Thread(target=s.serve_forever, daemon=True).start()
    data = data or tempfile.mkdtemp(); d = stage(data); env = {**os.environ, "BB_INVITE": "abc123", "BB_SECRET": "x" * 32, "BB_TEST": "1", "NO_PROXY": "127.0.0.1", "no_proxy": "127.0.0.1"}
    p = subprocess.Popen([PB, "serve", "--http", f"127.0.0.1:{port}", "--dir", data + "/pb_data", "--migrationsDir", d + "/pb_migrations", "--hooksDir", d + "/pb_hooks", "--publicDir", ROOT + "/web"], env=env, stdout=open(data + "/log", "w"), stderr=subprocess.STDOUT)
    for _ in range(100):
        try: urllib.request.urlopen(f"http://127.0.0.1:{port}/api/health"); break
        except Exception: time.sleep(.1)
    else: print(open(data + "/log").read()); sys.exit("服务没起来")
    return p, f"http://127.0.0.1:{port}", f"http://127.0.0.1:{s.server_address[1]}", data
def call(base, method, path, body=None, token="", raw=None, ctype=None):
    r = urllib.request.Request(base + path, method=method, data=raw if raw is not None else json.dumps(body).encode() if body is not None else None, headers={"content-type": ctype or "application/json", **({"Authorization": token} if token else {})})
    try:
        with urllib.request.urlopen(r, timeout=60) as x: return x.status, json.loads(x.read() or b"null")
    except urllib.error.HTTPError as x:
        t = x.read(); return x.code, json.loads(t) if t[:1] in b"{[" else {"raw": t}
def setup(base, mock, who="lin", pw="password1"):
    assert call(base, "POST", "/api/bb/register", {"code": "abc123", "email": who + "@bb.local", "password": pw, "name": who})[0] == 200
    t = call(base, "POST", "/api/collections/users/auth-with-password", {"identity": who + "@bb.local", "password": pw})[1]["token"]
    if mock: assert call(base, "POST", "/api/bb/models", {"slot": "text", "url": mock + "/chat", "model": "m", "extra": "{}", "key": "sk-12345678", "both": False}, t)[0] == 200 and call(base, "POST", "/api/bb/models", {"slot": "voice", "url": mock + "/asr", "key": "sk-12345678"}, t)[0] == 200 and call(base, "POST", "/api/bb/models", {"slot": "image", "url": mock + "/chat", "model": "m", "extra": "{}", "key": ""}, t)[0] == 200
    return t
