"""模拟手机上的真流程：页面用调试口驱动，服务器跑在外面这台机器上。"""
import sys, os, re, subprocess, datetime; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from server import *
import websocket
P = "com.shuaxinzhixing.baobao"; adb = lambda *a, **k: subprocess.run(["adb", *a], capture_output=True, text=True, **k).stdout; sh = lambda c: adb("shell", c); png = lambda n: open(f"phone/{n}.png", "wb").write(subprocess.run(["adb", "exec-out", "screencap", "-p"], capture_output=True).stdout)
p, B, M, data = start(8291); n = 0
def ok(c, w=""):
    global n; n += 1; assert c, w
def until(f, t=30):
    for _ in range(t * 2):
        try:
            v = f()
            if v: return v
        except Exception: pass
        time.sleep(.5)
    raise AssertionError("等不到")
def page():
    pid = until(lambda: sh(f"pidof {P}").strip()); adb("forward", "tcp:9333", f"localabstract:webview_devtools_remote_{pid}"); u = until(lambda: json.loads(urllib.request.urlopen("http://127.0.0.1:9333/json").read())[0]["webSocketDebuggerUrl"]); return websocket.create_connection(u, suppress_origin=True)
def js(x):
    w = page(); w.send(json.dumps({"id": 1, "method": "Runtime.evaluate", "params": {"expression": f"(async()=>{x})()", "awaitPromise": True, "returnByValue": True}}))
    while True:
        r = json.loads(w.recv())
        if r.get("id") == 1: w.close(); assert "exceptionDetails" not in r["result"], r; return r["result"]["result"].get("value")
ui = lambda: (sh("uiautomator dump /sdcard/u.xml"), sh("cat /sdcard/u.xml"))[1]
def tap(rx):
    m = re.search(r'<node[^>]*(?:' + rx + r')[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', ui()); 
    if m: a = [int(v) for v in m.groups()]; sh(f"input tap {(a[0]+a[2])//2} {(a[1]+a[3])//2}")
    return bool(m)
try:
    a = setup(B, M, "lin"); STATE["see"] = {"what": "poop", "form": "软", "color": "黄", "sure": True}; today = str((datetime.datetime.utcnow() + datetime.timedelta(hours=8)).date())
    sh(f"am start -W -n {P}/.MainActivity"); until(lambda: js("window.bbReady")); js("Net.login('lin','password1').then(()=>1)"); time.sleep(3); png("login"); ok(js("!!Net.me")); ok(json.loads(js("BBA.state()"))["notify"] is True)
    # 后台取提醒：别的手机记了一条红色大便，这台退到桌面，后台被叫醒后弹通知
    sh("input keyevent 3"); time.sleep(2); T = {"id": "r" * 15, "kind": "poop", "day": today, "time": "00:05", "color": "红", "cu": 5, "name": "", "note": "", "said": ""}
    js("Net.sync().then(()=>1)"); seen = js("Net.bells.length"); w = {"id": "s" * 15, "kind": "poop", "day": today, "time": "00:04", "color": "灰白", "cu": 5, "name": "", "note": "", "said": ""}; call(B, "POST", "/api/bb/sync", {"since": "", "push": [w]}, a); until(lambda: js("Net.sync().then(()=>Net.bells.length)") == seen + 1); time.sleep(1)
    sh(f"am kill {P}"); call(B, "POST", "/api/bb/sync", {"since": "", "push": [T]}, a); sh(f"am broadcast -n {P}/.Watch -a test"); note = until(lambda: (lambda d: d if "大便颜色发红" in d else "")(sh("dumpsys notification --noredact"))); ok(note.count("大便颜色发白") == 0, "看过的不再弹"); ok(f"{P}" in sh("dumpsys alarm") and re.search(r"RTC_WAKEUP[^\n]*" + P, sh("dumpsys alarm")) is not None, "下一次已排好")
    sh("cmd statusbar expand-notifications"); time.sleep(3); png("notice"); ok(tap('text="大便颜色发红"')); time.sleep(6); png("bells"); ok("大便颜色发红" in until(lambda: js("document.querySelector('.sheet').innerText")))
    sh(f"am broadcast -n {P}/.Watch -a test"); time.sleep(4); ok("大便颜色发红" not in sh("dumpsys notification --noredact").split("Notification List")[-1].split("mArchive")[0], "点过的不重复弹")
    ok(js("document.querySelectorAll('.al,.bb i').length") == 0, "看过就不再挂红点")
    # 相机
    js("(window.said=[],new MutationObserver(()=>said.push(document.querySelector('#toast').innerText)).observe(document.querySelector('#toast'),{childList:true}),1)"); print("浏览器：", js("navigator.userAgent")); js("bbApp.back()"); js("document.querySelector('.dock [data-a=snap]').click()"); time.sleep(6); png("camera"); cam = sh("dumpsys activity activities | grep -m1 ResumedActivity"); print("相机：", cam)
    if "camera" in cam.lower():
        for _ in range(4):
            if tap('text="(?:NEXT|Next|OK|Deny|DENY|Skip)"') or tap('resource-id="[^"]*permission_allow[^"]*"'): time.sleep(2)
        for _ in range(4):
            tap('resource-id="[^"]*shutter_button"'); time.sleep(4); png("shot")
            if tap('resource-id="[^"]*(?:done_button|btn_done)"') or tap('content-desc="(?:Done|Review done)"'): break
        try: t = until(lambda: (lambda x: x if "看看对不对" in x else "")(js("(document.querySelector('.sheet')||{}).innerText||''")), 25)
        except AssertionError: png("look"); print("页面提示：", js("said")); print(adb("logcat", "-d", "-t", "400")[-6000:]); raise
        ok("性状" in t and js("document.querySelector('.ph[data-img]').style.backgroundImage.startsWith('url')")); time.sleep(1); png("look"); js("document.querySelector('#ef .acts .btn:last-child').click()"); pid = until(lambda: js("(Net.list().find(t=>t.pic)||{}).pic")); r = urllib.request.urlopen(urllib.request.Request(f"{B}/api/bb/pic/{pid}", headers={"Authorization": a})); ok(r.status == 200 and len(r.read()) > 3000, "照片到了服务器"); ok("shot.jpg" not in sh(f"run-as {P} ls cache"), "手机里不留原图")
    print(f"模拟手机流程：{n} 项通过")
finally: p.kill()
