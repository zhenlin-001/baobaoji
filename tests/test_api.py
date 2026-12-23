"""接口：一家一个空间。重点查：别家看不到、动不了；开通的人和数据库里都看不到内容。"""
import json, sys, os, base64, sqlite3; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from server import *
p, B, M, data = start(); n = 0
def ok(c, why=""):
    global n; n += 1
    if not c: p.kill(); print(open(data + "/log").read()[-2500:]); raise AssertionError(why)
def get(path, tok=""):
    try:
        with urllib.request.urlopen(urllib.request.Request(B + path, headers={"Authorization": tok} if tok else {})) as x: return x.status, x.read()
    except urllib.error.HTTPError as x: return x.code, b""
D = "2026-12-23"; T = lambda i, k="milk", **o: {"id": (i + "x" * 15)[:15], "kind": k, "day": D, "time": "15:30", "ml": 150 if k == "milk" else 0, "mins": 0, "name": "", "note": "", "said": "", "by": "", "who": "", "bb": "a", **o}
try:
    ok(call(B, "GET", "/api/bb/me")[0] == 401); ok(call(B, "POST", "/api/bb/register", {"code": "abc123", "email": "a@bb.local", "password": "password1", "name": "旧版"})[0] == 400, "旧版注册不了")
    A = Phone(B, "13800000001", "爸爸", home={"babies": [{"id": "a", "name": "小满"}]}); me = A.go("GET", "me")[1]; ok(me["ops"] and me["owner"] and F.get(A.key, me["home"], "home")["babies"][0]["name"] == "小满" and F.get(A.key, me["codes"]["rec"], "recCode") == A.rec, me)
    try: Phone(B, "13800000009", "谁"); ok(False, "第一个人之后，初始码作废")
    except AssertionError as e: ok("403" in str(e), e)
    models(A, M); m = Phone(B, "13800000002", "阿姨", join=A.join); me = m.go("GET", "me")[1]; ok(m.key == A.key and not me["ops"] and not me["owner"] and me["codes"] == {} and "acc" not in me["members"][0] and me["ready"]["voice"] and len(me["members"]) == 2, me); ok(m.go("GET", "ops")[0] == 403 and m.go("GET", "models")[0] == 403)
    # 给朋友开通
    code = A.go("POST", "ops", {"do": "code", "note": "老王家"})[1]["code"]; ok(len(code) == 8 and A.go("GET", "ops")[1]["codes"][0]["note"] == "老王家"); X = Phone(B, "13900000001", "王爸", code=code.lower(), home={"babies": [{"id": "a", "name": "王小宝"}]}); o = A.go("GET", "ops")[1]; ok(o["codes"] == [] and [f["note"] for f in o["fams"]] == ["我家", "老王家"] and "home" not in o["fams"][1], o)
    try: Phone(B, "13900000002", "再来", code=code); ok(False, "一个码只能用一次")
    except AssertionError as e: ok("用过" in str(e), e)
    me = X.go("GET", "me")[1]; ok(me["owner"] and not me["ops"] and len(me["members"]) == 1 and X.go("GET", "ops")[0] == 403 and X.go("POST", "models", {"slot": "text"})[0] == 403, me)
    # 记录：自家人互相看得到，别家一条都看不到
    r = m.sync(T("a", by=m.id, who="阿姨", note="奶粉")); ok(r["logs"][0]["note"] == "奶粉"); at = r["at"]; ok(A.sync()["logs"][0]["who"] == "阿姨", "家里人看得到"); ok(X.sync()["logs"] == [], "别家看不到")
    time.sleep(.01); r = A.sync(T("a", ml=160, cu=200), since=at)["logs"][0]; ok(r["ml"] == 160); m.sync(T("a", ml=1, cu=150)); ok(A.sync()["logs"][0]["ml"] == 160, "旧改动不盖新的")
    X.sync(T("a", ml=999, cu=9999)); X.sync(T("a", deleted=True, cu=99999)); ok(A.sync()["logs"][0]["ml"] == 160 and X.sync()["logs"] == [], "拿着编号也改不动、删不掉别家的")
    for c in ("rows", "rings", "fams", "opens", "marks", "shots", "logs", "bells", "pics", "conf"): r = call(B, "GET", f"/api/collections/{c}/records", token=X.t); ok(r[0] == 403 or r[1]["totalItems"] == 0, (c, r)); r = call(B, "GET", f"/api/collections/{c}/records"); ok(r[0] != 200 or r[1]["totalItems"] == 0, (c, r))
    ok(call(B, "GET", f"/api/collections/rows/records/{T('a')['id']}", token=X.t)[0] == 404 and call(B, "GET", f"/api/collections/rows/records/{T('a')['id']}", token=A.t)[0] == 200)
    fam = A.go("GET", "me")[1]["fam"]; ok(call(B, "PATCH", f"/api/collections/users/records/{X.id}", {"fam": fam}, X.t)[0] in (403, 404), "不能把自己改到别人家"); ok(call(B, "PATCH", f"/api/collections/users/records/{X.id}", {"password": "x" * 43, "passwordConfirm": "x" * 43, "oldPassword": "x"}, X.t)[0] in (403, 404)); ok(call(B, "GET", "/api/collections/users/records", token=X.t)[1]["totalItems"] == 1)
    ok(call(B, "POST", "/api/collections/users/records", {"email": "z@bb.local", "password": "x" * 43, "passwordConfirm": "x" * 43, "fam": fam})[0] in (400, 403)); ok(call(B, "POST", "/api/collections/rows/records", {"fam": fam, "data": "x"}, X.t)[0] in (400, 403))
    r = A.sync(T("a", deleted=True, cu=300), since=at)["logs"]; ok(r[0]["deleted"] and m.sync()["logs"] == []); ok(A.go("POST", "s", {"push": [{"id": "z" * 15, "cu": 1, "data": '{"kind":"milk"}'}]})[0] == 400, "明文不收")
    # 照片
    jpg = bytes([0xff, 0xd8]) + os.urandom(9000); pid = "p" * 15; ok(m.shot(pid, jpg)[0] == 200 and m.shot(pid, jpg)[0] == 200); s, b = get("/api/bb/shot/" + pid, A.t); ok(s == 200 and F.opn(A.key, b, "pic:" + pid) == jpg and jpg[:200] not in b); ok(get("/api/bb/shot/" + pid, X.t)[0] == 404 and get("/api/bb/shot/" + pid)[0] == 401, "别家打不开照片"); ok(X.shot(pid, jpg)[0] == 400 and F.opn(A.key, get("/api/bb/shot/" + pid, A.t)[1], "pic:" + pid) == jpg, "盖不掉别家的照片")
    f = [os.path.join(d, x) for d, _, l in os.walk(data + "/pb_data/storage") for x in l if x.endswith(".bin")]; ok(len(f) == 1 and get("/api/files/" + f[0].split("/storage/")[1], X.t)[0] in (403, 404) and get("/api/files/" + f[0].split("/storage/")[1])[0] in (403, 404), "直链打不开"); ok(A.go("GET", "me")[1]["pics"]["n"] == 1 and X.go("GET", "me")[1]["pics"]["n"] == 0 and m.go("POST", "shots/trim", {"days": 30})[0] == 403)
    # 提醒：两台手机算出同一条，只留一份；别家看不到；先占先做
    g = {"key": "a:milk:" + D, "code": "milk", "title": "昨天奶量少了很多", "text": "奶少", "day": D, "level": 2, "bb": "a"}; A.sync(ring=[g]); m.sync(ring=[{**g, "title": "第二份"}]); r = m.sync()["bells"]; ok(len(r) == 1 and r[0]["title"] == "昨天奶量少了很多" and X.sync()["bells"] == [] and m.sync(rings=r[0]["at"])["bells"] == [], r)
    k = lambda q, how="take": q.go("POST", "mark", {"k": "day:" + D, "do": how})[1]; r = k(A); ok(r["mine"] and r["n"] == 1 and not k(m)["mine"] and k(X)["mine"], "各家各算各的"); k(m, "done"); ok(not k(m)["done"], "不是自己占的，不能说做完"); k(A, "drop"); r = k(m); ok(r["mine"] and r["n"] == 2); k(m, "done"); ok(k(A) == {"mine": False, "done": True})
    # 大模型：内容只经过
    S = STATE["script"]; H = {"sups": ["AD", "DHA", "益生菌"], "bowl": 200, "kids": []}; say = lambda t, c=H, q=m: q.go("POST", "say", {"text": t, "day": D, "now": "16:00", "ctx": c})
    S["1"] = {"items": [item("milk", ml=150, time="15:30"), item("poop"), item("sup", name="ad"), item("out", mins=90, note="公园"), item("food", name="米粉", bowl=.5)]}; i = say("1")[1]["items"]; ok([x["kind"] for x in i] == ["milk", "poop", "sup", "out", "food"] and i[0]["ml"] == 150 and i[2]["name"] == "AD" and i[4]["ml"] == 100 and "kids" not in i[0], i)
    q = json.loads(STATE["seen"][-1][3])["messages"]; ok("昨天：2026-12-22" in q[1]["content"] and "益生菌" in q[1]["content"] and "宝宝名单" not in q[1]["content"] and "baby" not in q[0]["content"], q[1])
    K = {**H, "kids": ["小满", "小圆"]}; S["2"] = {"items": [item("milk", ml=120, baby="12"), item("poop", baby=2), item("milk", ml=90, baby=""), item("milk", ml=90, baby="7x")]}; i = say("2", K)[1]["items"]; ok([x["kids"] for x in i] == [[0, 1], [1], [], []], i); q = json.loads(STATE["seen"][-1][3])["messages"]; ok('2 号 "小圆"' in q[1]["content"] and "baby" in q[0]["content"])
    S["3"] = {"items": [item("milk"), item("milk", ml=1500), item("milk", ml=600), item("out"), item("food"), item("sup"), item("milk", ml=100, time="18:00"), item("milk", "2027-01-01", ml=90), {"kind": "坏"}, "x", None, item("note")]}; i = say("3")[1]["items"]; ok([x["unsure"][:4] for x in i] == ["没说喝了", "没说喝了", "600 ", "没说多久", "没说吃了", "没说吃了", "这个时间", ""], i)
    wav = b"RIFF" + bytes(range(256)) * 40; STATE["heard"] = "1"; h = json.dumps({"day": D, "now": "16:00", "ctx": H}).encode(); voice = lambda raw: m.go("POST", "say", raw=raw, ctype="application/octet-stream"); r = voice(bytes([0, len(h) >> 8, len(h) & 255, 0]) + h + wav); ok(r[1].get("items") and r[1]["items"][0]["ml"] == 150 and wav in [x for x in STATE["seen"] if x[0] == "/asr"][-1][3], r); ok(voice(b"\0\0\5\0short")[0] == 400)
    STATE["see"] = {"what": "food", "name": "牛肉、南瓜", "form": "碎末", "grp": "1355x", "full": .6}; r = m.go("POST", "look", raw=jpg, ctype="image/jpeg")[1]["see"]; ok(r["grp"] == "135" and r["full"] == .6, r); ok(base64.b64decode(json.loads(STATE["seen"][-1][3])["messages"][1]["content"][1]["image_url"]["url"].split(",")[1]) == jpg); STATE["mode"] = 402; ok("余额" in m.go("POST", "look", raw=jpg, ctype="image/jpeg")[1]["why"]); STATE["mode"] = "ok"
    STATE["talk"] = ["平均每天 888 毫升。", "平均每天 640 毫升。"]; r = m.go("POST", "ask", {"text": "奶量：平均每天 640 毫升", "q": "吃得怎么样"})[1]; ok(r["text"] == "平均每天 640 毫升。" and r["odd"] == [], r); ok(m.go("POST", "ask", {"text": "", "q": "x"})[0] == 400 and call(B, "POST", "/api/bb/ask", {"text": "a", "q": "x"})[0] == 401); use = [f["use"] for f in A.go("GET", "ops")[1]["fams"]]; ok(use[0] == 7 and use[1] == 0, use)
    # 设置、成员、换码
    H2 = F.put(A.key, {"babies": [{"id": "a", "name": "小满"}, {"id": "b", "name": "小圆"}]}, "home"); ok(m.go("POST", "fam", {"do": "home", "rev": 0, "home": H2})[0] == 403 and A.go("POST", "fam", {"do": "home", "rev": 0, "home": H2})[1]["rev"] == 1 and A.go("POST", "fam", {"do": "home", "rev": 0, "home": H2})[0] == 409 and m.sync()["rev"] == 1)
    ok(X.go("POST", "member", {"id": m.id, "do": "remove"})[0] == 404 and A.go("POST", "member", {"id": X.id, "do": "remove"})[0] == 404, "管不了别家的人"); ok(m.go("POST", "member", {"id": A.id, "do": "remove"})[0] == 403 and A.go("POST", "member", {"id": A.id, "do": "remove"})[0] == 400)
    a2, k2 = F.passw("new-pass-word", m.mail); ok(A.go("POST", "member", {"id": m.id, "do": "password", "password": a2, "box": F.b64(F.lock(k2, A.key, "pass"))})[0] == 200 and m.go("GET", "me")[0] == 401); m.pw = "new-pass-word"; ok(F.opn(k2, F.un(m.login()["record"]["box"]), "pass") == A.key)
    ok(A.go("POST", "member", {"id": m.id, "do": "remove"})[0] == 200 and m.go("POST", "s", {})[0] == 401, "移除后立刻看不到"); old = A.join; A.go("POST", "fam", {"do": "codes", "keys": {x: y for x, y in F.keys(A.key, "ABCDEFGHJKMN", "x").items() if x.startswith("join")}}); ok(call(B, "POST", "/api/bb/join", {"id": F.joinc(old)[0]})[0] == 403 and call(B, "POST", "/api/bb/join", {"id": F.joinc("abcd-efgh-jkmn")[0]})[0] == 200, "旧家庭码失效")
    # 恢复码：重设密码；错的不行；换家庭码不影响恢复码
    rec = lambda c, **o: call(B, "POST", "/api/bb/recover", {"email": A.mail, "rec": F.recc(c)[0], **o}); ok(rec("WRONG")[0] == 403 and call(B, "POST", "/api/bb/recover", {"email": X.mail, "rec": F.recc(A.rec)[0]})[0] == 403); r = rec(A.rec); raw = F.opn(F.recc(A.rec)[1], F.un(r[1]["box"]), "rec"); ok(raw == A.key); a2, k2 = F.passw("brand-new-pass", A.mail); ok(rec(A.rec, password=a2, box=F.b64(F.lock(k2, raw, "pass")))[0] == 200); A.pw = "brand-new-pass"; A.login(); ok(A.go("GET", "me")[0] == 200)
    # 整个数据目录里翻一遍：没有一处明文
    A.sync(T("z", "food", name="牛肉南瓜粥特别记号", note="起疹子了", who="爸爸")); c = sqlite3.connect(data + "/pb_data/data.db"); c.execute("pragma wal_checkpoint(truncate)"); c.close(); blob = b"".join(open(os.path.join(d, x), "rb").read() for d, _, l in os.walk(data + "/pb_data") for x in l)
    for w in ("牛肉南瓜粥特别记号", "起疹子了", "小满", "王小宝", "王爸", "阿姨", "昨天奶量少了很多", "sk-12345678", A.pw, A.rec, "ABCDEFGHJKMN"): ok(w.encode() not in blob, "数据库里能翻到：" + w)
    ok(jpg[50:300] not in blob and A.key not in blob and F.b64(A.key).encode() not in blob); ok(len(A.go("POST", "check", {})[1]["list"]) == 10)
    # 注销、删除一家：只动那一家
    ok(A.go("POST", "fam", {"do": "end"})[0] == 400 and A.go("POST", "ops", {"do": "drop", "id": fam})[0] == 400); X.sync(T("w")); X.shot("w" * 15, jpg); ok(X.go("POST", "fam", {"do": "end"})[0] == 200 and X.go("GET", "me")[0] == 401 and len(A.go("GET", "ops")[1]["fams"]) == 1 and len(A.sync()["logs"]) == 1 and get("/api/bb/shot/" + pid, A.t)[0] == 200); c = sqlite3.connect(data + "/pb_data/data.db"); ok(c.execute("select count(*) from rows").fetchone()[0] == 2 and c.execute("select count(*) from shots").fetchone()[0] == 1)
    # 照片：满一年删，没人用的删，在用的留
    for q in "bcde": A.shot(q * 15, jpg)
    A.sync(T("k1", "food", pic="b" * 15), T("k2", "food", pic="c" * 15)); c.execute("update shots set created='2025-01-01 00:00:00.000Z' where id=?", ("b" * 15,)); c.execute("update shots set created=datetime('now','-340 days')||'.000Z' where id=?", ("c" * 15,)); c.execute("update shots set created=datetime('now','-5 days')||'.000Z' where id in (?,?)", ("d" * 15, pid)); c.commit(); ok(A.go("GET", "me")[1]["pics"]["due"] == 2 and len(A.go("GET", "shots/due")[1]["list"]) == 2); call(B, "POST", "/api/bb/tick", {}); left = {x[0][0] for x in c.execute("select id from shots")}; ok(left == {"c", "e"}, left)
    c.execute("update shots set size=314570000 where id=?", ("c" * 15,)); c.commit(); ok(A.shot("f" * 15, jpg)[0] == 507); ok(A.go("POST", "shots/trim", {"days": 183})[1]["n"] == 1 and A.shot("f" * 15, jpg)[0] == 200); c.execute("update fams set useN=200, useDay=(select max(useDay) from fams)"); c.commit(); ok(say("1", q=A)[0] == 429)
finally: p.kill()
print(f"接口：{n} 项通过")
