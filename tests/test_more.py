import sys, os, datetime, tempfile, shutil; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import server as SV; from server import *
import cv2, numpy as np
n = 0; today = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=8))).date(); D = lambda k: str(today - datetime.timedelta(k))
def ok(c, why=""):
    global n; n += 1
    if not c: p.kill(); print(open(data + "/log").read()[-2500:]); raise AssertionError(why)
# 先用上一版的库结构起一次，存几条，再用新版打开：旧记录要原样在
data = tempfile.mkdtemp(); mig = ROOT + "/server/pb_migrations/1798200000_more.js"; hide = tempfile.mkdtemp(); old = os.path.join(hide, "x"); real = SV.stage
def old_stage(d): r = real(d); os.remove(r + "/pb_migrations/1798200000_more.js"); return r
SV.stage = old_stage; p, B, M, data = start(8301, data); SV.stage = real
reg = lambda u, nm: call(B, "POST", "/api/bb/register", {"code": "abc123", "email": u + "@bb.local", "password": "password1", "name": nm}); login = lambda u: (time.sleep(3.2), call(B, "POST", "/api/collections/users/auth-with-password", {"identity": u + "@bb.local", "password": "password1"})[1]["token"])[1]
reg("ba", "爸爸"); reg("yi", "阿姨"); p.kill(); p.wait()
import sqlite3; c = sqlite3.connect(data + "/pb_data/data.db"); c.execute("insert into logs (id,kind,day,time,ml,mins,name,note,said,by,who,deleted,cu,created,updated) values ('oldoldoldoldold','milk',?, '09:00',130,0,'','','','x','爸爸',0,5,'2026-12-01 00:00:00.000Z','2026-12-01 00:00:00.000Z')", (D(20),)); c.commit(); c.close()
p, B, M, data = start(8301, data)
try:
    a = login("ba"); y = login("yi"); T = lambda i, k="milk", d=0, tm="10:00", **o: {"id": (f"{i}" + "x" * 15)[:15], "kind": k, "day": D(d), "time": tm, "ml": 0, "mins": 0, "name": "", "note": "", "said": "", "deleted": False, "cu": 100, **o}
    sync = lambda t, *x, since="", bells="": call(B, "POST", "/api/bb/sync", {"since": since, "bells": bells, "push": list(x)}, t)[1]
    r = sync(a)["logs"]; ok(len(r) == 1 and r[0]["ml"] == 130 and r[0]["kg"] == 0 and r[0]["form"] == "", r)
    # 设置：旧版只传三项时，新设置不能丢
    h = call(B, "POST", "/api/bb/home", {"name": "小满", "birth": "2026-01-15", "sups": ["AD", "DHA"], "sex": "F", "weeks": 39, "bowl": 200}, a)[1]["home"]; ok(h["sex"] == "F" and h["bowl"] == 200 and h["report"] == 7, h); h = call(B, "POST", "/api/bb/home", {"name": "小满", "birth": "2026-01-15", "sups": ["AD", "DHA"]}, a)[1]["home"]; ok(h["sex"] == "F" and h["bowl"] == 200, h)
    ok(call(B, "POST", "/api/bb/home", {"weeks": 5}, a)[0] == 400); ok(call(B, "POST", "/api/bb/home", {"bowl": 9}, a)[0] == 400); ok(call(B, "POST", "/api/bb/home", {"sex": "F"}, y)[0] == 403)
    # 文字和看图共用一把钥匙
    ok(call(B, "GET", "/api/bb/me", token=a)[1]["ready"]["image"] is False); call(B, "POST", "/api/bb/models", {"slot": "text", "url": M + "/chat", "model": "m", "extra": "{}", "key": "sk-12345678", "both": False}, a); call(B, "POST", "/api/bb/models", {"slot": "image", "url": M + "/chat", "model": "v", "extra": "{}", "key": ""}, a)
    ok(call(B, "GET", "/api/bb/me", token=y)[1]["ready"] == {"text": True, "voice": False, "image": True}); mo = call(B, "GET", "/api/bb/models", token=a)[1]; ok(mo["image"]["same"] and mo["image"]["tail"] == "" and mo["text"]["tail"] == "5678", mo)
    # 照片
    jpg = cv2.imencode(".jpg", np.random.default_rng(1).integers(0, 255, (900, 1200, 3), dtype=np.uint8))[1].tobytes(); pid = "p" * 15; q = lambda i, look=1, d=0: f"/api/bb/pic?id={i}&day={D(d)}&look={look}"
    STATE["see"] = {"what": "poop", "form": "稀糊", "color": "绿", "note": "有白色奶瓣", "name": "乱写", "grp": "99", "full": 7, "sure": True}; r = call(B, "POST", q(pid), raw=jpg, ctype="image/jpeg", token=y); ok(r[1]["see"] == {"what": "poop", "form": "稀糊", "color": "绿", "name": "", "grp": "", "full": 0, "note": "有白色奶瓣", "sure": True}, r)
    seen = json.loads(STATE["seen"][-1][3]); import base64; ok(seen["model"] == "v" and base64.b64decode(seen["messages"][1]["content"][1]["image_url"]["url"].split(",")[1]) == jpg, "发给模型的就是这张")
    STATE["see"] = {"what": "food", "name": "牛肉、南瓜", "form": "碎末", "grp": "1355x", "full": .6}; r = call(B, "POST", q("f" * 15), raw=jpg, ctype="image/jpeg", token=y)[1]["see"]; ok(r["grp"] == "135" and r["full"] == .6 and r["form"] == "碎末", r)
    ok(call(B, "POST", q("g" * 15), raw=b"x" * 500, ctype="image/jpeg", token=y)[0] == 400); ok(call(B, "POST", q("../../etc/passw"), raw=jpg, ctype="image/jpeg", token=y)[0] == 400); STATE["mode"] = 402; r = call(B, "POST", q("h" * 15), raw=jpg, ctype="image/jpeg", token=y); ok(r[0] == 200 and r[1]["see"] is None and "余额" in r[1]["why"], r); STATE["mode"] = "ok"
    def get(path, tok=""):
        try:
            with urllib.request.urlopen(urllib.request.Request(B + path, headers={"Authorization": tok} if tok else {})) as x: return x.status, x.read(), dict(x.headers)
        except urllib.error.HTTPError as x: return x.code, b"", {}
    ok(get("/api/bb/pic/" + pid, a)[1] == jpg, "家里别人能看"); ok(get("/api/bb/pic/" + pid)[0] == 401, "没登录看不到"); ok(get("/api/bb/pic/" + "z" * 15, a)[0] == 404)
    f = [os.path.join(d, x) for d, _, l in os.walk(data + "/pb_data/storage") for x in l if x.endswith(".jpg")][0].split("/storage/")[1]; ok(get("/api/files/" + f)[0] in (403, 404), "直链打不开"); ok(call(B, "GET", "/api/collections/pics/records", token=a)[0] == 403)
    call(B, "POST", "/api/bb/home", {"look": False}, a); k = len(STATE["seen"]); r = call(B, "POST", q("k" * 15), raw=jpg, ctype="image/jpeg", token=y)[1]; ok(r["see"] is None and len(STATE["seen"]) == k and call(B, "GET", "/api/bb/me", token=y)[1]["ready"]["image"] is False, "只保存时一张都不发出去"); call(B, "POST", "/api/bb/home", {"look": True}, a)
    # 新字段：核对范围；旧版手机改同一条，照片和性状还在
    r = sync(y, T("po", "poop", form="稀糊", color="绿", pic=pid + ",坏的," + "f" * 15), T("bo", "body", kg=9.2, cm=74.5, hc=999, src="儿保")); g = {x["id"][:2]: x for x in r["logs"]}; ok(g["po"]["pic"] == pid + "," + "f" * 15 and g["bo"]["kg"] == 9.2 and g["bo"]["hc"] == 0, g); r = sync(a, T("po", "poop", note="改个备注", cu=200)); g = {x["id"][:2]: x for x in r["logs"]}; ok(g["po"]["form"] == "稀糊" and g["po"]["pic"] and g["po"]["note"] == "改个备注", g["po"])
    # 说一句
    S = STATE["script"]; say = lambda t: call(B, "POST", "/api/bb/say", {"text": t, "day": D(0), "now": "16:00"}, y)[1]; S["1"] = {"items": [item("body", D(0), kg=9.2, cm=74, src="儿保"), item("poop", D(0), form="稀糊", color="绿"), item("poop", D(0), form="瞎写", color="紫"), item("food", D(0), name="牛肉南瓜粥大半碗", grp="135", form="碎末"), item("food", D(0), name="米粉", bowl=.5), item("body", D(0)), item("q", D(0), name="什么时候加蛋白"), item("body", D(0), kg=92)]}; i = say("1")["items"]
    ok([x["kind"] for x in i] == ["body", "poop", "poop", "food", "food", "q", "body"] and i[0]["name"] == "体重 9.2 公斤，身高 74 厘米" and i[1]["form"] == "稀糊" and i[2]["form"] == i[2]["color"] == "" and i[3]["ml"] == 140 and i[4]["ml"] == 100 and "对吗" in i[6]["unsure"], i); k = len(STATE["seen"]); ok(say("最近一周吃得怎么样")["other"] == "ask" and len(STATE["seen"]) == k, "明显是在问，不用再让模型判断")
    # 马上提醒
    b0 = sync(a)["bells"]; ok(b0 == [], b0); r = sync(y, T("re", "poop", color="红"))["bells"]; ok(len(r) == 1 and r[0]["level"] == 3 and "医生" in r[0]["text"], r); ok(len(sync(y, T("re", "poop", color="红", cu=300))["bells"]) == 1, "同一条不重复提醒"); sync(y, *[T(f"w{k}", "poop", form="水样", tm=f"0{k}:00") for k in range(3)]); r = sync(a)["bells"]; ok(sum(x["code"] == "water" for x in r) == 1, r); at = max(x["at"] for x in r)
    sync(y, T("b1", "body", 60, kg=9.0), T("b2", "body", kg=7.4, cu=101)); r = sync(a, bells=at)["bells"]; ok(any("低于参考范围" in x["title"] for x in r) and all(x["at"] > at for x in r), r); [sync(y, T(i, "poop", deleted=True, cu=999)) for i in ("re", "w0", "w1", "w2", "po")]; [sync(y, T(i, "body", deleted=True, cu=999)) for i in ("b1", "b2")]
    l = call(B, "GET", "/api/bb/bells", token=y)[1]["list"]; ok(len(l) == 1, "第一次来取只给最新一条"); ok(call(B, "GET", "/api/bb/bells?since=" + l[0]["at"].replace(" ", "%20"), token=y)[1]["list"] == []); ok(call(B, "GET", "/api/bb/bells")[0] == 401)
    # 每天早上：前 10 天正常，昨天和前天奶少、没辅食、没 AD
    push = []
    for d in range(3, 13): push += [T(f"m{d}a", d=d, ml=350), T(f"m{d}b", d=d, ml=350, tm="16:00"), T(f"f{d}", "food", d, name="牛肉粥、青菜、苹果泥", ml=150), T(f"p{d}", "poop", d, form="软", color="黄"), T(f"s{d}", "sup", d, name="AD"), T(f"o{d}", "out", d, mins=60)]
    for d in (1, 2): push += [T(f"m{d}a", d=d, ml=300), T(f"p{d}", "poop", d, form="软")]
    sync(y, *push); base = datetime.datetime(today.year, today.month, today.day, tzinfo=datetime.timezone.utc).timestamp() * 1000; tick = lambda h, k=0: call(B, "POST", "/api/bb/tick", {"at": base + (h - 8 + 24 * k) * 36e5}, a); before = len(sync(a)["bells"]); tick(6); ok(len(sync(a)["bells"]) == before, "早上 8 点前不出声"); tick(9); r = sync(a)["bells"][:len(sync(a)["bells"]) - before]; ok({x["code"] for x in r} - {"week"} == {"milk", "food", "supAD"}, [x["code"] for x in r]); ok("300 毫升" in next(x["text"] for x in r if x["code"] == "milk") and "700" in next(x["text"] for x in r if x["code"] == "milk"), r); k = len(sync(a)["bells"]); tick(10); ok(len(sync(a)["bells"]) == k, "一天只看一遍")
    # 问答
    call(B, "POST", "/api/bb/home", {"name": "小满"}, a); sync(y, T("no", "note", name="小满打了疫苗")); ask = lambda q, **o: call(B, "POST", "/api/bb/ask", {"q": q, "day": D(0), "now": "16:00", **o}, y); STATE["asked"].clear(); r = ask("最近一个月吃得怎么样")[1]; ok(r["text"] == "记录里奶量平稳。" and r["a"] == D(29) and r["odd"] == [], r); src = STATE["asked"][-1]; ok("小满" not in src and "宝宝打了疫苗" in src and "牛肉粥" in src and "12 月龄" in src and "9.2 公斤" in src and "AD 10 天" in src, src[:1500])
    STATE["talk"] = ["平均每天 888 毫升。", "平均每天记录不多。"]; STATE["asked"].clear(); r = ask("奶量怎么样")[1]; ok(r["text"] == "平均每天记录不多。" and "888" in STATE["asked"][-1], (r, STATE["asked"][-1])); STATE["talk"] = ["还是 888 毫升。"]; r = ask("奶量怎么样")[1]; ok(r["odd"] == ["888"], r); STATE["talk"] = ["继续。"]; r = ask("那大便呢", a=D(6), b=D(0), hist=[{"q": "奶量", "a": "平稳"}])[1]; ok(r["a"] == D(6) and [m["role"] for m in json.loads(STATE["seen"][-1][3])["messages"]] == ["system", "user", "assistant", "user"], r)
    ok(ask("")[0] == 400); ok(call(B, "POST", "/api/bb/ask", {"q": "x", "day": D(0), "now": "16:00"})[0] == 401)
    # 小结：到下一个周一出一份；模型连不上重试三次后只给数字
    mon = (7 - today.weekday()) % 7 or 7; STATE["talk"] = ["这周奶量比上周少，下周多安排肉类。"]; had = sum(x["code"] == "week" for x in sync(a)["bells"]); sync(y, *[T(f"n{j}", d=-j, ml=600) for j in range(1, mon)]) if mon > 1 else None
    STATE["mode"] = 500; [tick(h, mon) for h in (9, 10)]; ok(sum(x["code"] == "week" for x in sync(a)["bells"]) == had); STATE["mode"] = "ok"; tick(11, mon); w = [x for x in sync(a)["bells"] if x["code"] == "week"]; ok(len(w) == had + 1 and "下周多安排肉类" in w[0]["text"] and "奶量：" in w[0]["text"], w); tick(12, mon); ok(sum(x["code"] == "week" for x in sync(a)["bells"]) == had + 1)
    call(B, "POST", "/api/bb/home", {"report": 0}, a); tick(9, mon + 7); ok(sum(x["code"] == "week" for x in sync(a)["bells"]) == had + 1, "关掉就不出")
    # 没人用的照片：两天后清掉；在用的留着
    p.kill(); p.wait(); c = sqlite3.connect(data + "/pb_data/data.db"); c.execute("update pics set created='2026-01-01 00:00:00.000Z'"); c.commit(); c.close(); p, B, M, data = start(8301, data); sync(y, T("ke", "food", name="粥", pic="f" * 15)); call(B, "POST", "/api/bb/tick", {"sweep": 1}, a); ok(get("/api/bb/pic/" + "f" * 15, a)[0] == 200 and get("/api/bb/pic/" + "k" * 15, a)[0] == 404)
finally: p.kill()
print(f"照片、问答和提醒：{n} 项通过")
