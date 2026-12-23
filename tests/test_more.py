"""从 1.x 升级：明文搬成密文、一条不少；提醒和小结在手机上算，几台手机只出一份。"""
import sys, os, datetime, tempfile, shutil, sqlite3; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import server as SV; from server import *
import cv2, numpy as np
from playwright.sync_api import sync_playwright
n = 0; errs = []; T0 = datetime.date(2026, 12, 23); D = lambda k: str(T0 - datetime.timedelta(k))
def ok(c, why=""):
    global n; n += 1
    if not c: p.kill(); print(open(data + "/log").read()[-2500:]); raise AssertionError(why)
# 用 1.1 的程序起一次，照 1.1 的样子注册、记几条、存一张照片
data = tempfile.mkdtemp(); old = tempfile.mkdtemp(); subprocess.run(f"git -C {ROOT} archive 914da87 | tar x -C {old}", shell=True, check=True); real = SV.ROOT; SV.ROOT = old; p, B, M, data = start(8301, data); SV.ROOT = real
def v1(who, nick): assert call(B, "POST", "/api/bb/register", {"code": "abc123", "email": who + "@bb.local", "password": "password1", "name": nick})[0] == 200; time.sleep(3.2); return call(B, "POST", "/api/collections/users/auth-with-password", {"identity": who + "@bb.local", "password": "password1"})[1]["token"]
a = v1("13800000001", "爸爸"); y = v1("13800000003", "阿姨"); L = lambda i, k, d, tm="10:00", **o: {"id": (i + "x" * 15)[:15], "kind": k, "day": D(d), "time": tm, "ml": 0, "mins": 0, "name": "", "note": "", "said": "", "deleted": False, "cu": 100, **o}
for s in ("text", "voice"): call(B, "POST", "/api/bb/models", {"slot": s, "url": M + ("/chat" if s == "text" else "/asr"), "model": "m", "extra": "{}", "key": "sk-12345678", "both": False}, a)
call(B, "POST", "/api/bb/models", {"slot": "image", "url": M + "/chat", "model": "v", "extra": "{}", "key": ""}, a); call(B, "POST", "/api/bb/home", {"name": "小满", "birth": "2026-01-15", "sups": ["AD", "DHA"], "sex": "F", "bowl": 200, "std": "who"}, a)
jpg = cv2.imencode(".jpg", cv2.resize(np.random.default_rng(1).integers(0, 255, (90, 120, 3), dtype=np.uint8), (1600, 1200)), [1, 92])[1].tobytes(); pid = "p" * 15; assert call(B, "POST", f"/api/bb/pic?id={pid}&day={D(1)}&look=0", raw=jpg, ctype="image/jpeg", token=y)[0] == 200
push = []
for d in range(3, 13): push += [L(f"m{d}a", "milk", d, ml=350), L(f"m{d}b", "milk", d, "16:00", ml=350), L(f"f{d}", "food", d, name="牛肉粥、青菜、苹果泥", ml=150), L(f"p{d}", "poop", d, form="软", color="黄"), L(f"s{d}", "sup", d, name="AD"), L(f"o{d}", "out", d, mins=60)]
for d in (1, 2): push += [L(f"m{d}a", "milk", d, ml=300), L(f"p{d}", "poop", d, form="软", pic=pid if d == 1 else "")]
push += [L("bo", "body", 20, kg=9.2, cm=74, name="体重 9.2 公斤，身高 74 厘米"), L("gone", "note", 5, name="删掉的那条")]; assert call(B, "POST", "/api/bb/sync", {"since": "", "push": push}, y)[0] == 200; call(B, "POST", "/api/bb/sync", {"since": "", "push": [L("gone", "note", 5, name="删掉的那条", deleted=True, cu=200)]}, y); total = len(push) - 1
p.kill(); p.wait(); p, B, M2, data = start(8301, data)
c = sqlite3.connect(data + "/pb_data/data.db"); c.execute("update conf set v=replace(v, ?, ?) where k='models'", (M, M2)); c.commit()
def out(path, tok=""): return call(B, "GET", path, token=tok)
try:
    # 升级后、搬完前：旧明文谁都取不到，旧版手机会被提示更新
    ok(call(B, "POST", "/api/bb/sync", {"since": ""}, y)[0] == 410 and "更新" in call(B, "POST", "/api/bb/sync", {"since": ""}, y)[1]["message"]); [ok(out(f"/api/collections/{t}/records", a)[0] == 403) for t in ("logs", "bells", "pics")]; ok(out("/api/bb/old", y)[0] == 403 and out(f"/api/bb/old/{pid}", y)[0] == 403)
    with sync_playwright() as w:
        b = w.chromium.launch()
        def page(at=(2026, 12, 23, 7, 30)): g = b.new_context(viewport={"width": 393, "height": 830}, timezone_id="Asia/Shanghai").new_page(); g.on("pageerror", lambda e: errs.append(str(e))); g.clock.set_fixed_time(datetime.datetime(*at)); return g
        g = page(); g.goto(B); g.evaluate("([t,l])=>{localStorage.setItem('bb.auth',JSON.stringify({token:t,me:{id:'x',name:'爸爸',email:'13800000001@bb.local'}}))}", [a, []]); uid = c.execute("select id from users where email like '13800000001%'").fetchone()[0]; g.evaluate("([u,t])=>localStorage.setItem('bb.data.'+u,JSON.stringify({logs:[t],dirty:[t.id],since:'x'}))", [uid, {**L("late", "note", 0, name="没传上去的那条"), "by": uid, "who": "爸爸"}]); g.reload()
        ok("升级了" in g.inner_text("#gate") and g.input_value("#ga") == "13800000001"); g.fill("#gp", "wrong-pass"); g.click("#gf .btn"); g.wait_for_selector("#ge:has-text('不对')", timeout=15000)
        # 阿姨先登录：还没钥匙，要等管理员
        q = page(); q.goto(B); q.fill("#ga", "13800000003"); q.fill("#gp", "password1"); time.sleep(3.2); q.click("#gf .btn"); q.wait_for_selector("#ge:has-text('先让管理员')", timeout=15000)
        time.sleep(3.2); g.fill("#gp", "password1"); g.click("#gf .btn"); g.wait_for_selector("h3:has-text('先抄下恢复码')", timeout=30000); g.click(".acts [data-a=close]"); g.wait_for_function("Net.old===false", timeout=60000); ok(g.evaluate("Net.list().length") == total + 1, (g.evaluate("Net.list().length"), total)); t = g.evaluate("Net.logs.get('m3axxxxxxxxxxxx')"); ok(t["ml"] == 350 and t["who"] == "阿姨" and t["bb"] == "a", t); ok(g.evaluate("Net.list().some(t=>t.name==='没传上去的那条')") and g.evaluate("[Net.home.name,Net.home.std,Net.home.bowl].join()") == "小满,who,200")
        ok([c.execute(f"select count(*) from {t}").fetchone()[0] for t in ("logs", "pics", "bells")] == [0, 0, 0], "明文删干净了"); ok(c.execute("select count(*) from rows").fetchone()[0] == total + 1 and c.execute("select count(*),max(size) from shots").fetchone()[0] == 1); ok(g.evaluate(f"Net.pic.url('{pid}').then(u=>fetch(u)).then(r=>r.blob()).then(b=>b.size)") > 5000, "旧照片还能看")
        c.execute("pragma wal_checkpoint(truncate)"); c.execute("vacuum"); c.commit(); c.execute("pragma wal_checkpoint(truncate)"); blob = open(data + "/pb_data/data.db", "rb").read(); [ok(x.encode() not in blob, x) for x in ("牛肉粥", "小满", "爸爸", "没传上去的那条")]
        join = g.evaluate("Net.codes.join"); time.sleep(3.2); q.fill("#gp", "password1"); q.click("#gf .btn"); q.wait_for_selector("#gc", timeout=15000); time.sleep(3.2); q.fill("#gc", join); q.click("#gf .btn"); q.wait_for_selector(".tiles", timeout=30000); q.wait_for_function(f"Net.list().length=={total + 1}"); ok(q.evaluate("Net.me.name") == "阿姨")
        # 早上 8 点前不出声；9 点两台手机同时算，只出一份；一天只算一遍
        ok(g.evaluate("Net.bells.length") == 0); nine = datetime.datetime(2026, 12, 23, 9, 5); STATE["talk"] = ["这周奶量比上周少，下周多安排肉类。"]; k = len(STATE["seen"]); [x.clock.set_fixed_time(nine) for x in (g, q)]; [x.evaluate("Net.sync()") for x in (g, q)]; [x.wait_for_function("Net.bells.length>=4 && !Net.out.length", timeout=15000) for x in (g, q)]; g.wait_for_timeout(1500); [x.evaluate("Net.sync()") for x in (g, q)]
        l = g.evaluate("Net.bells.map(b=>b.code)"); ok(sorted(l) == ["food", "milk", "supAD", "week"], l); ok(sorted(q.evaluate("Net.bells.map(b=>b.code)")) == sorted(l)); m = g.evaluate("Net.bells.find(b=>b.code==='milk').text"); ok("300 毫升" in m and "700" in m, m); wk = g.evaluate("Net.bells.find(b=>b.code==='week')"); ok("下周多安排肉类" in wk["text"] and "奶量：" in wk["text"] and wk["title"] == "12月14日到12月20日小结", wk); asked = [json.loads(x[3]) for x in STATE["seen"][k:]]; ok(len(asked) == 1 and "小满" not in json.dumps(asked, ensure_ascii=False), len(asked))
        g.evaluate("Net.sync()"); g.wait_for_timeout(600); ok(g.evaluate("Net.bells.length") == 4)
        # 刚记下的便血：当场提醒，家里别的手机也收到；同一条不重复
        q.evaluate("Net.put(Net.fresh({kind:'poop',color:'红'}))"); g.wait_for_function("Net.bells.some(b=>b.code==='blood')", timeout=9000); q.evaluate("(()=>{const t=Net.list().find(t=>t.color==='红');Net.put({...t,note:'改一下'})})()"); q.wait_for_timeout(900); g.evaluate("Net.sync()"); ok(g.evaluate("Net.bells.filter(b=>b.code==='blood').length") == 1)
        # 第二天：同一种提醒隔几天才再说；问不到大模型，试三次后只给数字
        STATE["mode"] = 500; g.evaluate("Net.saveFam({...Net.fam,report:3})"); g.wait_for_timeout(500); n0 = g.evaluate("Net.bells.filter(b=>b.code==='week').length")
        for _ in range(4): g.evaluate("Care.reset(),Net.sync()"); g.wait_for_timeout(3600)
        STATE["mode"] = "ok"; r = g.evaluate("Net.bells.filter(b=>b.code==='week')"); ok(len(r) == n0 + 1 and "奶量：" in next(x["text"] for x in r if x["title"] != wk["title"]), r)
        # 后台叫醒：不画界面，只把新的弹出去，做完就关
        z = page((2026, 12, 23, 10, 30)); z.add_init_script("window.rung=[];window.BBA={ring:s=>rung.push(...JSON.parse(s)),done:()=>{window.closed_=1},watch(){}}"); st = g.evaluate("JSON.stringify(localStorage)"); z.goto(B + "/icon.svg"); z.evaluate("s=>{const o=JSON.parse(s);for(const k in o)localStorage.setItem(k,o[k]);localStorage.setItem('bb.told',JSON.parse(o['bb.data.'+JSON.parse(o['bb.auth']).me.id]).bells.map(b=>b.s).sort().pop())}", st)
        q.evaluate("Net.put(Net.fresh({kind:'poop',color:'灰白'}))"); q.wait_for_function("!Net.dirty.size&&!Net.out.length"); z.goto(B + "/?bg=1"); z.wait_for_function("window.closed_", timeout=20000); r = z.evaluate("rung"); ok([x["title"] for x in r] == ["大便颜色发白"] and z.locator(".tiles").count() == 0, r); z.reload(); z.wait_for_function("window.closed_", timeout=20000); ok(z.evaluate("rung") == [], "弹过的不再弹"); b.close()
finally: p.kill()
errs = [e for e in errs if "Failed to fetch" not in e]; assert not errs, errs; print(f"升级、提醒和小结：{n} 项通过")
