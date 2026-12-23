import sys, os, datetime, tempfile; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from server import *
from playwright.sync_api import sync_playwright
import cv2, numpy as np
out = sys.argv[1] if len(sys.argv) > 1 else "/tmp/bb2"; os.makedirs(out, exist_ok=True)
now = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=8))); T0 = now.date(); D = lambda k: str(T0 - datetime.timedelta(k)); p, B, M, data = start(8305); n = 0; errs = []
def ok(c, w=""):
    global n; n += 1; assert c, w
img = np.full((3000, 4000, 3), (225, 235, 240), np.uint8); cv2.ellipse(img, (2000, 1500), (700, 460), 15, 0, 360, (60, 130, 175), -1); shot = tempfile.mktemp(suffix=".jpg"); cv2.imwrite(shot, img)
bowl = np.full((1500, 2000, 3), (235, 240, 245), np.uint8); cv2.circle(bowl, (1000, 750), 560, (250, 250, 250), -1); cv2.circle(bowl, (1000, 750), 470, (70, 150, 230), -1); food = tempfile.mktemp(suffix=".jpg"); cv2.imwrite(food, bowl)
STATE["see"] = {"what": "poop", "form": "稀糊", "color": "绿", "note": "有白色奶瓣", "sure": True}; STATE["talk"] = ["这一周记录比较全，奶量和前一段差不多。\n辅食每天能到 4 类的日子还不多，下周可以把蛋和绿叶菜排到同一天。"]
try:
    A = Phone(B, "lin", "爸爸"); models(A, M); a = A.t
    L = lambda i, k, d, tm="10:00", **o: {"id": (i + "x" * 15)[:15], "kind": k, "day": D(d), "time": tm, "ml": 0, "mins": 0, "name": "", "note": "", "said": "", "by": A.id, "who": "爸爸", "deleted": False, "cu": 100, **o}; push = []
    foods = [("牛肉南瓜粥", "碎末"), ("鸡蛋羹、青菜碎", "碎末"), ("鳕鱼土豆泥、西兰花", "泥糊"), ("番茄鸡肉面、苹果", "碎块"), ("米粉、香蕉", "泥糊")]
    for d in range(1, 40):
        push += [L(f"a{d}q", "milk", d, "07:00", ml=170 + d % 3 * 10), L(f"b{d}q", "milk", d, "15:00", ml=180), L(f"c{d}q", "milk", d, "20:30", ml=210), L(f"d{d}q", "food", d, "11:30", name=foods[d % 5][0], form=foods[d % 5][1], ml=125), L(f"e{d}q", "poop", d, "08:30", form=["软", "成形", "软"][d % 3], color=["黄", "棕"][d % 2]), L(f"f{d}q", "sup", d, name="AD"), L(f"g{d}q", "out", d, mins=60)]
        if d % 2: push.append(L(f"h{d}q", "food", d, "17:30", name="酸奶、蓝莓", ml=80))
    for i, (d, kg, cm, hc, src) in enumerate([(340, 3.2, 49.5, 33.6, "医院"), (300, 4.6, 54.8, 36.8, "儿保"), (245, 6.4, 61.5, 39.8, "儿保"), (155, 8.0, 67.8, 42.6, "儿保"), (62, 8.9, 72.1, 44.3, "儿保"), (20, 9.2, 73.6, 0, "")]): push.append(L(f"w{i}q", "body", d, kg=kg, cm=cm, hc=hc, src=src, name=f"体重 {kg} 公斤，身高 {cm} 厘米"))
    push.append(L("qq", "q", 3, name="什么时候可以加蛋白")); A.sync(*push); ok(True)
    with sync_playwright() as w:
        b = w.chromium.launch(args=["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"])
        def dev(vw, vh, touch=True):
            time.sleep(3.3); g = b.new_context(viewport={"width": vw, "height": vh}, has_touch=touch, device_scale_factor=2 if touch else 1, timezone_id="Asia/Shanghai", permissions=["microphone"]).new_page(); g.on("pageerror", lambda e: errs.append(str(e))); g.goto(B); g.fill("#ga", "lin"); g.fill("#gp", "correct-horse"); g.click("#gf .btn"); g.wait_for_selector(".tiles", timeout=20000); g.wait_for_function("Net.all().length>200"); return g
        g = dev(393, 830); pic = lambda k: (g.wait_for_timeout(350), g.screenshot(path=f"{out}/{k}.png"))
        # 没填性别时先提示
        g.click("[data-v=stat]"); g.click("[data-a=span][data-v=grow]"); ok("先填宝宝的生日" in g.inner_text("#body")); g.click("#body [data-a=tab]"); g.click("[data-a=baby][data-v=a]"); g.fill("#hN", "小满"); g.fill("#hB", D(340)); g.select_option("#hX", "F"); g.fill("#hC", "200"); g.click("#hf .btn"); g.wait_for_selector("#toast:has-text('保存好了')"); ok(g.evaluate("[Net.home.sex,Net.home.bowl,Net.home.weeks].join()") == "F,200,40"); pic("me")
        g.click("[data-a=tab][data-v=stat]"); ok(g.locator(".gt button").count() == 3 and "约第" in g.inner_text(".gt") and "20 天" not in g.inner_text(".gh"), g.inner_text("#body")); ok(g.locator(".cv .pt").count() == 6); pic("grow"); t1 = g.inner_text(".gt"); g.click("[data-a=std][data-v=who]"); ok(g.inner_text(".gt") != t1); g.click("[data-a=std][data-v=cn]"); g.click("[data-a=gkey][data-v=hc]"); ok("头围" in g.inner_text(".gc h3") and g.locator(".cv .pt").count() == 5)
        # 记体重：先错后对
        g.click("[data-a=add][data-v=body]"); g.fill("#e_kg", "94"); g.click("#ef .btn:has-text('保存')"); g.wait_for_selector("#toast:has-text('对吗')"); g.fill("#e_kg", "9.4"); g.fill("#e_cm", "74.8"); g.click("[data-a=esrc][data-v=儿保]"); g.click("#ef .btn:has-text('保存')"); g.wait_for_selector(".row:has-text('体重 9.4 公斤，身高 74.8 厘米')"); ok("儿保量的" in g.inner_text("#body"))
        g.click("[data-a=span][data-v=week]"); g.click("[data-a=span][data-v=month]"); g.wait_for_selector(".kinds"); ok("谷薯" in g.inner_text(".kinds")); pic("month")
        # 拍大便：先看图，核对后保存，列表里遮着
        g.click("[data-a=tab][data-v=day]"); g.set_input_files("#cam", shot); g.wait_for_selector("h3:has-text('看看对不对')"); ok(g.locator("[data-a=eform].on").inner_text() == "稀糊" and g.locator("[data-a=ecol].on").inner_text() == "绿" and g.input_value("#eM") == "有白色奶瓣"); pic("poop"); g.click("#ef .btn:has-text('保存')"); g.wait_for_selector(".row.poop .th.mask"); ok("大便 稀糊 绿色" in g.inner_text(".row.poop")); big = [x for x in STATE["seen"] if b"image_url" in x[3]][-1][3]; import base64; im = cv2.imdecode(np.frombuffer(base64.b64decode(json.loads(big)["messages"][1]["content"][1]["image_url"]["url"].split(",")[1]), np.uint8), 1); ok(max(im.shape) == 1280 and len(big) < 350000, (im.shape, len(big)))
        g.click(".row.poop .th"); g.wait_for_selector("#view img"); ok(g.evaluate("document.querySelector('#view img').naturalWidth") == 1280); g.evaluate("bbApp.back()"); ok(g.is_hidden("#view") and g.locator(".sheet").count() == 0, "返回键先关照片")
        # 拍辅食：点“大半碗”
        STATE["see"] = {"what": "food", "name": "牛肉、南瓜", "form": "泥糊", "grp": "135", "full": .8, "sure": False}; g.set_input_files("#alb", food); g.wait_for_selector("h3:has-text('看看对不对')"); ok("不太清楚" in g.inner_text(".sheet") and "再粗一点" in g.inner_text(".sheet") and "约 160 毫升" in g.inner_text(".sheet"), g.inner_text(".sheet")); g.fill("#eT", "牛肉南瓜粥"); g.click("[data-a=eamt]:has-text('大半碗')"); ok(g.input_value("#eT") == "牛肉南瓜粥"); g.locator(".ph").first.scroll_into_view_if_needed(); pic("food"); g.click("#ef .btn:has-text('保存')"); g.wait_for_selector(".row.food:has-text('牛肉南瓜粥')"); ok("3 类食物" in g.inner_text(".tile.food"), g.inner_text(".tile.food")); g.click(".tile.food"); ok("约 140 毫升" in g.inner_text(".sheet") and "肉肝血" in g.inner_text(".sheet"), g.inner_text(".sheet")); pic("kind"); g.click(".sh .ib"); g.wait_for_function("getComputedStyle(document.querySelector('.row.food .th')).backgroundImage.startsWith('url')"); pic("day")
        # 看不出来、接口出错：让人自己点
        STATE["see"] = {"what": "other"}; g.set_input_files("#cam", shot); g.wait_for_selector("h3:has-text('这张是什么')"); g.click("[data-a=pickk][data-v=poop]"); ok(g.locator(".ph[data-img]").count() == 1); STATE["see"] = {"what": "poop", "form": "软", "color": "黄"}; g.set_input_files("#cam", food); g.wait_for_timeout(200); ok(True); g.click(".sh .ib")
        # 没网也能拍，联网自动传
        g.wait_for_timeout(600); g.context.set_offline(True); g.set_input_files("#cam", shot); g.wait_for_selector("h3:has-text('这张是什么')"); ok("先存在手机里" in g.inner_text(".sheet")); g.click("[data-a=pickk][data-v=poop]"); g.click("[data-a=ecol][data-v=红]"); g.click("#ef .btn:has-text('保存')"); g.wait_for_selector("h3:has-text('大便颜色发红')"); ok("尽快联系医生" in g.inner_text(".sheet")); pic("warn"); g.click(".acts .btn"); g.context.set_offline(False); g.evaluate("Net.sync()"); pid = g.evaluate("Net.list().find(t=>t.color=='红').pic")
        for _ in range(40):
            try: z = urllib.request.urlopen(urllib.request.Request(f"{B}/api/bb/shot/{pid}", headers={"Authorization": a})); x = z.status; ok(F.opn(A.key, z.read(), "pic:" + pid)[:2] == b"\xff\xd8"); break
            except urllib.error.HTTPError: g.wait_for_timeout(250); x = 0
        ok(x == 200, "断网拍的照片传上去了")
        # 提醒
        g.wait_for_selector(".al.l3", timeout=9000); ok(g.locator(".bb i").count() == 1); pic("alert"); g.click(".al"); g.wait_for_selector(".bl.l3"); pic("bells"); g.click(".sh .ib"); ok(g.locator(".al").count() == 0 and g.locator(".bb i").count() == 0, "看过就不再挂着")
        # 说一句问问题、接着问
        STATE["heard"] = "最近一周吃得怎么样"; g.click("#mic"); g.wait_for_selector("#rB"); g.wait_for_timeout(1300); g.click("#rB"); g.wait_for_selector(".an details"); ok("下周可以把蛋" in g.inner_text(".an") and g.locator(".me2").inner_text() == "最近一周吃得怎么样"); pic("ask"); g.click(".an summary"); ok("各类吃到几天" in g.inner_text(".an .vt")); STATE["talk"] = ["大便都记了性状。"]; g.fill("#qx", "那大便呢"); g.press("#qx", "Enter"); g.wait_for_function("document.querySelectorAll('.an').length==2"); STATE["mode"] = 402; g.fill("#qx", "还有呢"); g.press("#qx", "Enter"); g.wait_for_selector(".an .late:has-text('余额不足')"); STATE["mode"] = "ok"; g.click("[data-a=reask]"); g.wait_for_function("document.querySelectorAll('.an details').length==3"); ok(True); g.click(".sh .ib")
        # 一句话里的体重
        g.click("[data-a=type]"); STATE["script"]["想问医生什么时候断夜奶"] = {"items": [item("q", D(0), "00:05", name="什么时候断夜奶")]}; g.fill("#tx", "想问医生什么时候断夜奶"); g.press("#tx", "Enter"); g.wait_for_selector(".slip.q"); g.click(".acts [data-a=close]")
        # 儿保小结
        g.click("[data-a=tab][data-v=me]"); g.click("[data-a=visit]"); t = g.inner_text(".vd"); ok("什么时候断夜奶" in t and "什么时候可以加蛋白" in t and "9.4 公斤" in t and "约第" in t and "牛肉南瓜粥" in t and g.locator(".vd .cv").count() == 2, t); pic("visit"); g.click("[data-a=qdone] >> nth=0"); g.wait_for_timeout(300); ok(g.locator(".vq li").count() == 1, g.inner_text(".vq") + str(g.evaluate("Net.list().filter(t=>t.kind=='q')"))); g.click(".pk button:not(.on) >> nth=0"); k = g.locator(".vps figure").count(); ok(k >= 1); g.evaluate("void(window.print=()=>{window.done=1})"); g.click("[data-a=vprint]"); g.wait_for_function("window.done"); ok(g.locator("#paper.visit img").count() == k, (k, g.locator("#paper.visit img").count(), g.inner_html("#paper .vps"))); g.pdf(path=out + "/visit.pdf", prefer_css_page_size=True); g.evaluate("bbApp.back()"); ok("生长" in g.inner_text("#hd"))
        # 开关
        g.click("[data-a=tab][data-v=me]"); g.click("[data-a=look]"); g.wait_for_function("Net.fam.look===false && !Net.ready.image"); g.click("[data-a=rep][data-v='3']"); g.wait_for_function("Net.fam.report===3"); g.click("[data-a=tab][data-v=day]"); cnt = lambda: sum(b"image_url" in x[3] for x in STATE["seen"]); k = cnt(); g.set_input_files("#cam", shot); g.wait_for_selector("h3:has-text('这张是什么')"); ok(cnt() == k, "关了看照片，一张都不发出去"); g.click(".sh .ib")
        # 电脑
        pc = dev(1360, 820, False); [(pc.click(f"[data-a=tab][data-v={v}]"), pc.wait_for_timeout(400), pc.screenshot(path=f"{out}/w-{v}.png")) for v in ("day", "week", "month", "grow", "bells", "visit", "list", "me")]; ok(pc.locator(".vd").count() == 0); pc.click(".side [data-a=ask]"); pc.click(".qs button >> nth=0"); pc.wait_for_selector(".an details"); pc.click(".sh .ib")
        # 退出：手机上不留照片和提醒
        g.click("[data-a=tab][data-v=me]"); g.click("[data-a=out]"); g.click("[data-a=godup]"); g.wait_for_selector("#gf"); ok(g.evaluate("Object.keys(localStorage).filter(k=>/data|seen/.test(k)).length") == 0); b.close()
finally: p.kill()
errs = [e for e in errs if "Failed to fetch" not in e]; assert not errs, errs; print(f"新界面：{n} 项通过")
