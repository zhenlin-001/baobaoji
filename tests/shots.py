import sys, os, datetime, random; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from server import *
from playwright.sync_api import sync_playwright
out = sys.argv[1] if len(sys.argv) > 1 else "/tmp/bb"; os.makedirs(out, exist_ok=True); p, B, M, data = start(8293); random.seed(5)
def fake():
    l = []; k = 0
    def T(kind, day, time, **o): nonlocal_k[0] += 1; l.append({"id": f"{nonlocal_k[0]:015d}", "kind": kind, "day": day, "time": time, "ml": 0, "mins": 0, "name": "", "note": "", "said": "", "deleted": False, "cu": 100, **o})
    nonlocal_k = [0]; base = datetime.date(2026, 12, 23)
    for d in range(0, 30):
        day = str(base - datetime.timedelta(d)); hs = [6, 9, 12, 15, 18, 21][:4 if d == 0 else 6]
        for h in hs:
            if random.random() < .95: T("milk", day, f"{h:02d}:{random.choice([5, 20, 35, 50])}".replace(":5", ":05") if False else f"{h:02d}:{random.choice(['05','20','35','50'])}", ml=random.choice([90, 120, 120, 150, 150, 180]))
        T("food", day, "11:30", name=random.choice(["南瓜粥半碗、蛋黄半个", "米粉、苹果泥", "胡萝卜土豆泥", "小米粥、西兰花碎"])); random.random() < .5 and d and T("food", day, "17:30", name=random.choice(["香蕉半根", "面条、番茄碎"]))
        for _ in range(random.choice([0, 1, 1, 2]) if d else 1): T("poop", day, "08:40", note="" if d else "偏软")
        random.random() < .85 and T("out", day, "10:00", mins=random.choice([30, 45, 60, 90, 120]), note="楼下公园" if d == 0 else ""); random.random() < .9 and T("sup", day, "08:00", name="AD"); random.random() < .7 and d and T("sup", day, "08:05", name="DHA")
    T("note", str(base), "13:10", name="睡了一个半小时"); return l
try:
    a = setup(B, M, "lin"); t2 = None; time.sleep(3); b2 = setup(B, None, "ayi"); L_ = fake(); L_ = [x for x in L_ if x]; h = len(L_) // 2
    call(B, "POST", "/api/bb/sync", {"since": "", "push": L_[::2]}, a); call(B, "POST", "/api/bb/sync", {"since": "", "push": L_[1::2]}, b2); call(B, "POST", "/api/bb/home", {"name": "宝宝", "birth": "2026-01-15", "sups": ["AD", "DHA"]}, a)
    for u, nm in ((a, "爸爸"), (b2, "阿姨")): call(B, "PATCH", "/api/collections/users/records/" + json.loads(__import__("base64").b64decode(u.split(".")[1] + "=="))["id"], {"name": nm}, u)
    S = STATE["script"]; S["刚才喝了一百五，大便了，AD也吃了"] = {"items": [item("milk", ml=150), item("poop"), item("sup", name="AD")]}; S["喝奶了"] = {"items": [item("milk")]}
    with sync_playwright() as w:
        b = w.chromium.launch(); errs = []
        for name, vp in (("m", (393, 830)), ("w", (1360, 820))):
            time.sleep(3.2); g = b.new_context(viewport={"width": vp[0], "height": vp[1]}, device_scale_factor=2 if name == "m" else 1, has_touch=name == "m").new_page(); g.on("pageerror", lambda e: errs.append(str(e))); g.clock.set_fixed_time(datetime.datetime(2026, 12, 23, 16, 0)); g.goto(B); g.fill("#ga", "lin"); g.fill("#gp", "password1"); g.click("#gf .btn"); g.wait_for_selector(".row"); s = lambda n, **k: (g.wait_for_timeout(350), g.screenshot(path=f"{out}/{name}-{n}.png", **k))
            s("day")
            if name == "m":
                g.click("[data-a=tab][data-v=stat]"); s("week"); g.click("[data-a=span][data-v=month]"); s("month"); g.click("[data-a=tab][data-v=me]"); s("me"); g.click("[data-a=type]"); g.fill("#tx", "刚才喝了一百五，大便了，AD也吃了"); g.press("#tx", "Enter"); g.wait_for_selector(".slip"); s("res"); g.click(".acts [data-a=close]"); g.click("[data-a=type]"); g.fill("#tx", "喝奶了"); g.press("#tx", "Enter"); g.wait_for_selector(".slip.ask"); s("ask"); g.click(".sh [data-a=close]"); g.click("[data-a=tab][data-v=day]"); g.click(".tile.food .add"); s("edit")
            else:
                g.click("[data-a=tab][data-v=week]"); s("week"); g.evaluate("window.print = () => {}"); g.click("[data-a=print]"); g.pdf(path=out + "/print.pdf", prefer_css_page_size=True); g.click("[data-a=tab][data-v=month]"); s("month"); g.click("[data-a=tab][data-v=list]"); s("list"); g.click("[data-a=tab][data-v=me]"); s("me")
        b.close(); print("页面报错：", errs)
finally: p.kill()
