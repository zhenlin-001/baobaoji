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
    pid = until(lambda: sh(f"pidof {P}").strip()); adb("forward", "tcp:9333", f"localabstract:webview_devtools_remote_{pid}"); u = until(lambda: next(x for x in json.loads(urllib.request.urlopen("http://127.0.0.1:9333/json").read()) if "bg=1" not in x["url"])["webSocketDebuggerUrl"]); return websocket.create_connection(u, suppress_origin=True)
def js(x):
    w = page(); w.send(json.dumps({"id": 1, "method": "Runtime.evaluate", "params": {"userGesture": True, "expression": f"(async()=>{x})()", "awaitPromise": True, "returnByValue": True}}))
    while True:
        r = json.loads(w.recv())
        if r.get("id") == 1: w.close(); assert "exceptionDetails" not in r["result"], r; return r["result"]["result"].get("value")
ui = lambda: (sh("uiautomator dump /sdcard/u.xml"), sh("cat /sdcard/u.xml"))[1]
def tap(rx):
    m = re.search(r'<node[^>]*(?:' + rx + r')[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', ui()); 
    if m: a = [int(v) for v in m.groups()]; sh(f"input tap {(a[0]+a[2])//2} {(a[1]+a[3])//2}")
    return bool(m)
try:
    A = Phone(B, "lin", "爸爸"); models(A, M); a = A.t; mom = Phone(B, "mom", "妈妈", join=A.join); STATE["see"] = {"what": "poop", "form": "软", "color": "黄", "sure": True}; today = str((datetime.datetime.utcnow() + datetime.timedelta(hours=8)).date())
    sh(f"am start -W -n {P}/.MainActivity"); until(lambda: js("window.bbReady")); js("Net.login('lin','correct-horse').then(()=>1)"); time.sleep(3); print("算密码用时（毫秒）：", js("(async()=>{const t=Date.now();await Safe.pass('x','y');return Date.now()-t})()")); png("login"); ok(js("!!Net.me")); ok(json.loads(js("BBA.state()"))["notify"] is True)
    # 后台：别的手机记了大便。软件退到桌面但还活着，当场弹；被系统关掉以后，定时醒来也能弹
    G = lambda i, c, title: ({"id": i * 15, "kind": "poop", "day": today, "time": "00:05", "color": c, "cu": 5, "name": "", "note": "", "said": "", "by": mom.id, "who": "妈妈", "bb": "a"}, {"bb": "a", "key": "a:blood:" + i * 15, "code": "blood", "day": today, "level": 3, "title": title, "text": "请尽快联系医生"}); notes = lambda: sh("dumpsys notification --noredact").split("Notification List")[-1].split("mArchive")[0]
    js("Net.sync().then(()=>1)"); time.sleep(1); sh("input keyevent 3"); time.sleep(3); r, g = G("s", "灰白", "大便颜色发白"); mom.sync(r, ring=[g]); until(lambda: "大便颜色发白" in notes(), 20); ok(True)
    sh(f"am kill {P}"); time.sleep(2); ok(not sh(f"pidof {P}").strip(), "进程已经被关掉"); r, g = G("r", "红", "大便颜色发红"); mom.sync(r, ring=[g]); sh(f"am broadcast -n {P}/.Watch -a test"); until(lambda: "大便颜色发红" in notes(), 50); ok(re.search(r"RTC_WAKEUP[^\n]*" + P, sh("dumpsys alarm")) is not None, "下一次已排好")
    sh("cmd statusbar expand-notifications"); time.sleep(3); png("notice"); ok(tap('text="大便颜色发红"')); time.sleep(6); png("bells"); ok("大便颜色发红" in until(lambda: js("document.querySelector('.sheet').innerText")))
    sh(f"am broadcast -n {P}/.Watch -a test"); time.sleep(9); ok("大便颜色" not in notes(), "看过的都收掉，也不重复弹")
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
        ok("性状" in t and js("document.querySelector('.ph[data-img]').style.backgroundImage.startsWith('url')")); time.sleep(1); png("look"); js("document.querySelector('#ef .acts .btn:last-child').click()"); pid = until(lambda: js("(Net.list().find(t=>t.pic)||{}).pic")); r = urllib.request.urlopen(urllib.request.Request(f"{B}/api/bb/shot/{pid}", headers={"Authorization": a})); ok(F.opn(A.key, r.read(), "pic:" + pid)[:2] == b"\xff\xd8", "照片加密后到了服务器"); js(f"document.querySelector('.row [data-a=pic]').click()"); time.sleep(2); png("photo"); js("document.querySelector('[data-keep]').click()"); until(lambda: "宝宝记" in sh("content query --uri content://media/external/images/media --projection _display_name:relative_path"), 10); ok(True); ok("shot.jpg" not in sh(f"run-as {P} ls cache"), "手机里不留原图")
    # 日记：在这台手机的浏览器里真录、真存、真放，再存到“下载”
    js("bbApp.back()"); A.go("POST", "ops", {"do": "diary", "id": A.go("GET", "me")[1]["fam"], "on": True}); me = js("Net.me.id"); sh(f"pm grant {P} android.permission.RECORD_AUDIO"); js(f"Net.info().then(()=>Net.member(Net.members.find(m=>m.id==='{me}'),'diary',true)).then(()=>1)"); until(lambda: js("!!document.querySelector('[data-a=diary]')")); js("document.querySelector('[data-a=diary]').click()"); time.sleep(2); png("diary")
    ok(js("Voice.long(()=>{}).then(()=>{Voice.cancel();return 1})") == 1, "话筒打得开"); STATE["heard"] = "今天你会站了"; STATE["tidy"] = "今天你会站了。"
    js("(()=>{const c=new AudioContext(),o=c.createOscillator(),g=c.createGain(),d=c.createMediaStreamDestination();g.gain.value=.4;o.connect(g);g.connect(d);o.start();c.resume();navigator.mediaDevices.getUserMedia=async()=>d.stream.clone();return 1})()"); js("document.querySelector('[data-a=dsay]').click()"); time.sleep(5); png("drec"); ok("mHoldScreen" in sh("dumpsys power; dumpsys window") or "SCREEN_BRIGHT" in sh("dumpsys power"), "录的时候屏幕不灭"); js("document.querySelector('#rB').click()"); until(lambda: "会站了" in js("(document.querySelector('.dtext')||{}).innerText||''"), 25); png("dopen"); print("录音格式：", js("JSON.stringify(Net.dlist()[0])")); js("document.querySelector('[data-a=dplay]').click()"); time.sleep(2.5); ok(js("document.querySelector('#dp u').style.width") not in ("", "0%"), "放得出来"); js("document.querySelector('[data-a=dkeep]').click()"); ok(until(lambda: ".wav" in sh("ls /sdcard/Download/*")), "存到了下载"); print(sh("ls -l /sdcard/Download/*"))
    # 菜谱：问一问里排，定下来，存成图片，调起系统的“发送给”
    from menu import week; STATE["menu"] = [week()]; C = lambda q: js(f"document.querySelector({json.dumps(q)}).click()"); js("bbApp.back()"); js("bbApp.back()"); js("Net.saveFam({...Net.fam,babies:Net.babies().map(b=>({...b,birth:Net.today().slice(0,4)-1+Net.today().slice(4,8)+'10'}))}).then(()=>1)"); time.sleep(1); C(".qline"); time.sleep(1); js("(document.querySelector('[data-a=am][data-v=menu]')||{click(){}}).click()"); time.sleep(1); js("document.querySelector('#mq').value='鳕鱼两顿，排骨三顿，蛋黄四个'"); png("menuask"); C("#mqf .btn"); until(lambda: js("document.querySelectorAll('.mm').length") == 21, 40); time.sleep(1); png("menu"); C("[data-a=mset]"); until(lambda: js("Net.menus().length") == 1); C("[data-a=mpic]"); ok(until(lambda: "一周辅食" in sh("ls /sdcard/Pictures/*")), "菜谱图片进了相册"); ok(js("!!document.querySelector('[data-a=mshare]')")); C("[data-a=mshare]"); until(lambda: re.search("Chooser|Resolver", sh("dumpsys activity activities | grep -m1 ResumedActivity")), 20); time.sleep(2); png("share"); ok(True); sh("input keyevent 4"); time.sleep(2); js("bbApp.back()"); ok("鳕鱼" in js("(document.querySelector('.mline')||{}).innerText||''") or js("!!document.querySelector('.mline')"), "首页有菜谱"); png("menuhome")
    print(f"模拟手机流程：{n} 项通过")
finally: p.kill()
