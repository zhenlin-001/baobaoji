import json, sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from server import *
p, B, M, data = start(); n = 0
def ok(c, why=""):
    global n; n += 1
    if not c: p.kill(); print(open(data + "/log").read()[-2500:]); raise AssertionError(why)
try:
    ok(call(B, "POST", "/api/bb/register", {"code": "x", "email": "a@bb.local", "password": "password1", "name": "谁"})[0] == 403); ok(call(B, "POST", "/api/bb/register", {"code": "abc123", "email": "a@bb.local", "password": "password1", "name": ""})[0] == 400); ok(call(B, "GET", "/api/bb/me")[0] == 401)
    a = setup(B, M, "爸爸的号"); time.sleep(3); b = setup(B, None, "ayi"); me = call(B, "GET", "/api/bb/me", token=a)[1]; ok(me["admin"] and me["invite"] == "abc123" and me["home"]["sups"] == ["AD", "DHA"] and len(me["members"]) == 2 and me["members"][1]["acc"] == "ayi", me)
    w = call(B, "GET", "/api/bb/me", token=b)[1]; ok(not w["admin"] and w["invite"] == "" and "acc" not in w["members"][0] and w["ready"]["voice"], w)
    for path, body in (("home", {}), ("member", {"id": "x"}), ("invite", {}), ("models", {"slot": "text"}), ("check", {})): ok(call(B, "POST", "/api/bb/" + path, body, b)[0] == 403, path)
    ok(call(B, "GET", "/api/bb/models", token=b)[0] == 403); ok(call(B, "GET", "/api/collections/conf/records", token=a)[0] == 403)
    ok(call(B, "GET", "/api/collections/users/records", token=b)[1]["totalItems"] == 1, "看不到别人的账号"); ok(call(B, "POST", "/api/collections/logs/records", {"kind": "milk", "day": "2026-12-23"}, b)[0] in (400, 403)); ok(call(B, "POST", "/api/collections/users/records", {"email": "z@bb.local", "password": "password1", "passwordConfirm": "password1"})[0] in (400, 403))
    r = call(B, "POST", "/api/bb/home", {"name": "宝宝", "birth": "2026-01-15", "sups": ["AD", "DHA", "益生菌", "AD", ""]}, a)[1]; ok(r["home"]["sups"] == ["AD", "DHA", "益生菌"], r)
    S = STATE["script"]; say = lambda t: call(B, "POST", "/api/bb/say", {"text": t, "day": "2026-12-23", "now": "16:00"}, b)
    S["1"] = {"items": [item("milk", ml=150, time="15:30"), item("poop"), item("sup", name="ad"), item("out", mins=90, note="公园")]}; i = say("1")[1]["items"]; ok([x["kind"] for x in i] == ["milk", "poop", "sup", "out"] and i[0]["ml"] == 150 and i[2]["name"] == "AD" and all(x["unsure"] == "" for x in i), i)
    f = json.loads(STATE["seen"][-1][3])["messages"][1]["content"]; ok("昨天：2026-12-22" in f and "益生菌" in f and "2026-12-23 周三 16:00" in f, f)
    S["2"] = {"items": [item("milk"), item("milk", ml=1500), item("milk", ml=600), item("out"), item("food"), item("sup"), item("milk", ml=100, time="18:00"), item("milk", "2027-01-01", ml=90), {"kind": "坏"}, "x", None, item("note")]}; i = say("2")[1]["items"]; ok([x["unsure"][:4] for x in i] == ["没说喝了", "没说喝了", "600 ", "没说多久", "没说吃了", "没说吃了", "这个时间", ""], i); ok(i[7]["day"] == "2026-12-23")
    S["3"] = {"items": [item("milk", "2026-12-22", "", ml=120)]}; i = say("3")[1]["items"][0]; ok(i["day"] == "2026-12-22" and i["time"] == "")
    S["4"] = {"items": [], "other": "ask"}; ok(say("4")[1]["other"] == "ask")
    wav = b"RIFF" + bytes(range(256)) * 40; STATE["heard"] = "1"; r = call(B, "POST", "/api/bb/say?day=2026-12-23&now=16:00", raw=wav, ctype="audio/wav", token=b); ok(r[1]["items"][0]["ml"] == 150 and wav in [x for x in STATE["seen"] if x[0] == "/asr"][-1][3], r)
    T = lambda i, k="milk", **o: {"id": i * 15, "kind": k, "day": "2026-12-23", "time": "15:30", "ml": 150 if k == "milk" else 0, "mins": 0, "name": "", "note": "", "said": "", "deleted": False, "cu": 100, **o}; sync = lambda t, since="", *x: call(B, "POST", "/api/bb/sync", {"since": since, "push": list(x)}, t)
    r = sync(b, "", T("a", who="冒充", by="x")); ok(r[1]["logs"][0]["who"] == "ayi" and r[1]["logs"][0]["ml"] == 150, r); at = r[1]["at"]; r = sync(a)[1]["logs"]; ok(len(r) == 1 and r[0]["who"] == "ayi", "别人记的能看到")
    r = sync(a, at, T("a", ml=160, cu=200))[1]["logs"][0]; ok(r["ml"] == 160 and r["who"] == "ayi", "家人能改，记的人不变"); sync(b, "", T("a", ml=1, cu=150)); ok(sync(a)[1]["logs"][0]["ml"] == 160, "旧改动不盖新的")
    ok(len(sync(a, "", T("b", "bad"), {"id": "zz"}, T("c", day="2026-13-01"), T("d", time="99:99"))[1]["logs"]) == 1); r = sync(a, at, T("a", deleted=True, cu=300))[1]["logs"]; ok(any(x["deleted"] for x in r) and sync(b)[1]["logs"] == [])
    sync(b, "", T("e")); uid = w["members"][1]["id"]; aid = w["members"][0]["id"]
    ok(call(B, "POST", "/api/bb/member", {"id": uid, "do": "password", "password": "newpass99"}, a)[0] == 200 and call(B, "GET", "/api/bb/me", token=b)[0] == 401); time.sleep(3); b = call(B, "POST", "/api/collections/users/auth-with-password", {"identity": "ayi@bb.local", "password": "newpass99"})[1]["token"]; ok(call(B, "GET", "/api/bb/me", token=b)[0] == 200)
    ok(call(B, "POST", "/api/bb/member", {"id": aid, "do": "remove"}, a)[0] == 400); ok(call(B, "POST", "/api/bb/member", {"id": uid, "do": "remove"}, a)[0] == 200); ok(call(B, "GET", "/api/bb/me", token=b)[0] == 401 and sync(b)[0] == 401, "移除后立刻看不到"); ok([x["who"] for x in sync(a)[1]["logs"]] == ["ayi"], "记过的还在")
    v = call(B, "POST", "/api/bb/invite", {}, a)[1]["invite"]; ok(len(v) == 8 and call(B, "POST", "/api/bb/register", {"code": "abc123", "email": "q@bb.local", "password": "password1", "name": "q"})[0] == 403); ok(call(B, "POST", "/api/bb/register", {"code": v, "email": "q@bb.local", "password": "password1", "name": "q"})[0] == 200)
    ok(b"sk-12345678" not in b"".join(open(data + "/pb_data/" + x, "rb").read() for x in os.listdir(data + "/pb_data") if x.startswith("data.db"))); ok(len(call(B, "POST", "/api/bb/check", {}, a)[1]["list"]) == 10)
finally: p.kill()
print(f"接口：{n} 项通过")
