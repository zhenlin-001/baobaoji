import sys, os, datetime, csv, io; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from server import *
from playwright.sync_api import sync_playwright
p, B, M, data = start(8297); S = STATE["script"]; n = 0; errs = []
def ok(c, w=""):
    global n; n += 1; assert c, w
S["喝了一百五"] = {"items": [item("milk", ml=150)]}; S["AD吃了"] = {"items": [item("sup", name="AD")]}; S["出去玩了"] = {"items": [item("out")]}; S["宝宝大便了"] = {"items": [item("poop", note="偏软")]}; S["今天喝了多少奶"] = {"items": [], "other": "ask"}; STATE["heard"] = "宝宝大便了"
try:
    with sync_playwright() as w:
        b = w.chromium.launch(args=["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"])
        def dev(name, phone, code, wide=False):
            time.sleep(3.3); c = b.new_context(viewport={"width": 1360, "height": 820} if wide else {"width": 393, "height": 830}, has_touch=not wide, permissions=["microphone"], accept_downloads=True); g = c.new_page(); g.on("pageerror", lambda e: errs.append(name + str(e))); g.clock.set_fixed_time(datetime.datetime(2026, 12, 23, 16, 0)); g.goto(B); g.wait_for_selector("#ga")
            g.evaluate("bbApp.resumed()"); g.evaluate("window.dispatchEvent(new Event('online'))")          # 登录前先被系统叫醒一次，不能影响之后的同步
            if code: g.click("[data-a=gate]"); g.fill("#gc", code); g.fill("#gn", name)
            g.fill("#ga", phone); g.fill("#gp", "password1"); g.click("#gf .btn"); g.wait_for_selector(".tiles, .tb"); return g
        ba = dev("爸爸", "13800000001", "abc123"); ma = dev("妈妈", "13800000002", "abc123"); yi = dev("阿姨", "13800000003", "abc123"); ok(ba.evaluate("Net.admin") or ba.wait_for_function("Net.admin")); typ = lambda g, t: (g.click("[data-a=type]"), g.fill("#tx", t), g.press("#tx", "Enter"), g.wait_for_selector(".slip, .said"))
        # 还没配接口：本机规则也能记
        typ(yi, "上午十点喝了120"); ok("120 毫升" in yi.inner_text(".slip") and "10:00" in yi.inner_text(".slip")); yi.click(".acts [data-a=close]"); ba.wait_for_selector(".row:has-text('喝奶 120 毫升')", timeout=8000); ma.wait_for_selector(".row:has-text('阿姨')", timeout=8000); ok(True)
        yi.click("#mic"); yi.wait_for_selector("#rB"); yi.wait_for_timeout(1300); yi.click("#rB"); yi.wait_for_selector("h3:has-text('语音还没开通')"); ok("管理员" in yi.inner_text(".sheet")); yi.click(".sh .ib"); yi.click("[data-v=me]"); ok(yi.locator("#hf, [data-a=api], [data-a=mem]").count() == 0 and "abc123" not in yi.inner_text("#body"), "阿姨看不到管理项"); yi.click("[data-a=tab][data-v=day]")
        ba.click("[data-v=me]"); ba.click("[data-a=api]"); f = ba.locator("form[data-slot=text]"); f.locator("summary").click(); f.locator("[name=url]").fill(M + "/chat"); f.locator("[name=extra]").fill("{}"); f.locator("[name=key]").fill("sk-abcdefgh"); f.locator(".btn:has-text('保存')").click(); ba.wait_for_selector("text=尾号 efgh"); f = ba.locator("form[data-slot=voice]"); f.locator("summary").click(); f.locator("[name=url]").fill(M + "/asr"); f.locator("[name=key]").fill("sk-abcdefgh"); f.locator(".btn").click(); ba.wait_for_function("Net.ready.voice"); ok(True)
        ba.fill("#hN", "小满"); ba.fill("#hB", "2026-01-15"); ba.fill("#hS", "AD，DHA、益生菌"); ba.click("#hf .btn"); ba.wait_for_selector("#toast:has-text('保存好了')"); ba.click("[data-a=tab][data-v=day]"); ok("第 343 天" in ba.inner_text("#hd") and ba.locator(".sups button").count() == 4)
        [g.evaluate("Net.info()") for g in (ma, yi)]; yi.wait_for_function("Net.ready.voice && Net.home.sups.length === 3")
        # 语音
        yi.click("#mic"); yi.wait_for_selector("#rB"); yi.wait_for_timeout(1400); yi.click("#rB"); yi.wait_for_selector(".slip:has-text('大便')"); ok("偏软" in yi.inner_text(".slip")); yi.click(".acts [data-a=close]"); ma.wait_for_selector(".row:has-text('大便')", timeout=8000)
        # 补剂：点一下就记；别人再说一遍要先问
        ma.click(".sups button:has-text('AD')"); ma.wait_for_selector("#toast:has-text('记下了：AD')"); yi.wait_for_selector(".sups .on:has-text('AD')", timeout=8000); typ(yi, "AD吃了"); ok("妈妈 16:00 已经记过 AD" in yi.inner_text(".slip.ask"), yi.inner_text(".sheet")); ok(yi.evaluate("Net.list().filter(t=>t.kind=='sup').length") == 1); yi.click("[data-a=rdel]"); yi.wait_for_selector(".sheet", state="detached")
        # 同一顿奶两个人都记：先问
        typ(ba, "喝了一百五"); ba.click(".acts [data-a=close]"); ma.wait_for_selector(".row:has-text('150 毫升')", timeout=8000); typ(ma, "喝了一百五"); ok("是同一次吗" in ma.inner_text(".slip.ask")); ma.click("[data-a=ryes]"); ma.wait_for_selector(".slip:not(.ask)"); ma.click(".acts [data-a=close]"); ba.wait_for_function("Net.list().filter(t=>t.ml==150).length==2", timeout=8000); ba.wait_for_timeout(300); ok("420" in ba.inner_text(".tile.milk"), ba.inner_text(".tile.milk"))
        typ(ma, "出去玩了"); ma.click(".slip.ask .chips button:has-text('1 小时 30 分')"); ma.wait_for_selector(".slip:not(.ask)"); ma.click(".acts [data-a=close]"); ma.wait_for_timeout(300); ok("1\n小时 30 分" in ma.inner_text(".tile.out") or "1小时 30 分" in ma.inner_text(".tile.out"), ma.inner_text(".tile.out")); ma.click("[data-a=type]"); ma.fill("#tx", "今天喝了多少奶"); ma.press("#tx", "Enter"); ma.wait_for_selector(".an details"); ok("记录里奶量平稳" in ma.inner_text(".an") and "420 毫升" in ma.inner_text(".an .vt", timeout=3000) or ma.locator(".an .vt td:has-text('420 毫升')").count() == 1, ma.inner_html(".an")); ma.click(".sh .ib")
        # 手动加辅食、改、删、撤销
        ma.click(".tile.food .add"); ma.fill("#eT", "南瓜粥半碗"); ma.fill("#eH", "11:30"); ma.click("#ef .btn:has-text('保存')"); ba.wait_for_selector(".row:has-text('南瓜粥半碗')", timeout=8000); ba.click(".row:has-text('南瓜粥半碗')"); ok("妈妈记的" in ba.inner_text(".sheet")); ba.fill("#eT", "南瓜粥一碗"); ba.click("#ef .btn:has-text('保存')"); ma.wait_for_selector(".row:has-text('南瓜粥一碗')", timeout=8000); ok("妈妈" in ma.inner_text(".row:has-text('南瓜粥一碗')"))
        ma.click(".row:has-text('南瓜粥一碗')"); ma.click("[data-a=edel]"); ba.wait_for_selector(".row:has-text('南瓜粥')", state="detached", timeout=8000); ma.click("#toast button"); ba.wait_for_selector(".row:has-text('南瓜粥一碗')", timeout=8000); ok(True)
        # 断网也能记，联网自动补
        yi.context.set_offline(True); typ(yi, "昨天晚上八点喝了90"); yi.click(".acts [data-a=close]"); ok(ba.evaluate("Net.list().filter(t=>t.ml==90).length") == 0); yi.context.set_offline(False); ba.wait_for_function("Net.list().some(t=>t.ml==90&&t.day=='2026-12-22'&&t.time=='20:00')", timeout=15000); ba.wait_for_timeout(300)
        # 换天、周、月
        ba.click("[data-a=move][data-v='-1']"); ok("昨天" in ba.inner_text("#hd") and "90" in ba.inner_text(".tile.milk")); ba.evaluate("bbApp.back()"); ok("今天" in ba.inner_text("#hd")); ba.click("[data-v=stat]"); ok("奶 420 毫升" in ba.inner_text("#body") and "90 毫升" in ba.inner_text(".avg"), ba.inner_text("#body")); ba.click("[data-a=span][data-v=month]"); ok("12月" in ba.inner_text("#hd") and ba.locator(".bars").count() == 4 and ba.locator(".bars >> nth=0 >> button").count() == 31)
        # 电脑后台
        pc = dev("爸爸", "13800000001", "", True); pc.click("[data-a=tab][data-v=week]"); r = pc.inner_text(".tb tbody tr.now"); ok("420 毫升" in r and "南瓜粥一碗" in r and "1 小时 30 分" in r and "✓" in r, r); pc.evaluate("window.print=()=>{}"); pc.click("[data-a=print]"); ok(pc.locator("#paper tbody tr").count() == 7 and "小满" in pc.inner_html("#paper h2") and "南瓜粥" in pc.inner_html("#paper")); pc.click("[data-a=tab][data-v=month]"); ok(pc.locator(".bars >> nth=0 >> button").count() == 31)
        pc.click("[data-a=tab][data-v=list]"); k = pc.locator(".tb tbody tr").count(); pc.select_option("#fK", "milk"); ok(pc.locator(".tb tbody tr").count() == 4 < k); pc.select_option("#fK", ""); pc.fill("#fQ", "南瓜"); pc.wait_for_function("document.querySelectorAll('.tb tbody tr').length===1")
        with pc.expect_download() as d: pc.click("[data-a=csv]")
        rows = list(csv.reader(io.StringIO(open(d.value.path(), encoding="utf-8-sig").read()))); ok(rows[1][:2] == ["2026-12-23", "11:30"] and rows[1][5] == "南瓜粥一碗" and rows[1][7] == "妈妈", rows)
        # 移除阿姨：马上退出，手机上不留记录，记过的还在
        pc.click("[data-a=tab][data-v=me]"); pc.click(".ln:has-text('阿姨') [data-a=mem]"); pc.click("[data-a=mdel]"); pc.click("[data-a=godup]"); pc.wait_for_function("Net.members.length===2"); yi.evaluate("Net.sync().catch(()=>0)"); yi.wait_for_selector("#gf", timeout=8000); ok(yi.evaluate("Object.keys(localStorage).filter(k=>k.startsWith('bb.data')).length") == 0); ok(ba.evaluate("Net.list().filter(t=>t.who=='阿姨').length") == 3, ba.evaluate("Net.list().filter(t=>t.who=='阿姨').length")); b.close()
finally: p.kill()
errs = [e for e in errs if "Failed to fetch" not in e]; assert not errs, errs; print(f"界面：{n} 项通过")
