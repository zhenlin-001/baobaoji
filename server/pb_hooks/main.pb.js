/// <reference path="../pb_data/types.d.ts" />
// 一家一个空间。开通码新建一家，家庭码加入一家；所有内容都是手机上加密好的，这里只管存取和放行。
// 说一句、看照片、问一问要用大模型，内容从这里经过一下，用完就丢，不写库也不写日志。

// ---------- 账号 ----------
// 1.x 的账号还没换过密码的存法，手机要先问一声
routerAdd("POST", "/api/bb/kdf", (e) => {
  const L = require(`${__hooks}/lib.js`); let v = 2; try { v = $app.findAuthRecordByEmail("users", L.str(e.requestInfo().body.email, 100).toLowerCase()).getInt("v") === 2 ? 2 : 1; } catch (_) { } return e.json(200, { v });
});
routerAdd("GET", "/api/bb/about", (e) => {
  const L = require(`${__hooks}/lib.js`), m = L.models(), who = {}; for (const k in m) if (m[k].key) { const h = m[k].url.split("/")[2]; who[/deepseek/.test(h) ? "DeepSeek" : /aliyun/.test(h) ? "阿里云" : h] = 1; } return e.json(200, { ai: Object.keys(who) });
});
// 家庭码对应的那把锁：手机拿码自己打开，服务器打不开
routerAdd("POST", "/api/bb/join", (e) => {
  const L = require(`${__hooks}/lib.js`), id = L.sealed(e.requestInfo().body.id, 60, true); L.pace(e, "join", 10); let f; try { f = $app.findFirstRecordByData("fams", "joinId", id); } catch (_) { L.fail(403, "家庭码不对，或者已经换过了"); } return e.json(200, { box: f.getString("joinBox") });
});
routerAdd("POST", "/api/bb/register", (e) => {
  const L = require(`${__hooks}/lib.js`), b = e.requestInfo().body || {}, email = L.str(b.email, 100).toLowerCase(), pw = String(b.password || ""); L.pace(e, "reg", 10);
  if (!b.box) L.fail(400, "软件有新版了，更新后再注册"); if (!/^[^@\s]+@[^@\s]+$/.test(email)) L.fail(400, "手机号格式不对"); if (pw.length < 40 || pw.length > 60) L.fail(400, "密码没处理好，再试一次");
  const box = L.sealed(b.box, 300, true), nick = L.sealed(b.nick, 600, true), admin = L.get("admin", null); let f = null, open = null, first = false;
  if (b.join) { try { f = $app.findFirstRecordByData("fams", "joinId", L.sealed(b.join, 60, true)); } catch (_) { L.fail(403, "家庭码不对，或者已经换过了"); } if ($app.countRecords("users", $dbx.hashExp({ fam: f.id })) >= 12) L.fail(400, "一家最多 12 个人"); }
  else {
    const code = L.str(b.code, 20).toUpperCase(); if (!admin) { first = !!code && $security.equal(code, String($os.getenv("BB_INVITE") || "").toUpperCase()); if (!first) L.fail(403, "开通码不对"); }
    else { try { open = $app.findFirstRecordByFilter("opens", "code = {:c} && used = ''", { c: code }); } catch (_) { L.fail(403, "开通码不对，或者已经用过了"); } }
  }
  try { $app.findAuthRecordByEmail("users", email); return e.json(409, { message: "这个手机号已经注册过，直接登录" }); } catch (_) { }
  let made = null;
  if (!f) { f = new Record($app.findCollectionByNameOrId("fams")); L.keys(f, b.keys); f.set("home", L.sealed(b.home, 60000, true)); f.set("note", first ? "我家" : open.getString("note")); f.set("seen", L.today()); $app.save(f); made = f; }
  const r = new Record($app.findCollectionByNameOrId("users")); r.set("email", email); r.setPassword(pw); r.set("verified", true); r.set("fam", f.id); r.set("box", box); r.set("nick", nick); r.set("v", 2);
  try { $app.save(r); } catch (x) { if (made) $app.delete(made); throw x; }
  if (made) { made.set("owner", r.id); $app.save(made); } if (open) { open.set("used", made.id); $app.save(open); } if (first) L.put("admin", { id: r.id }); return e.json(200, { ok: true });
}, $apis.bodyLimit(1 << 20));
// 忘了密码，或者手机全丢了：手机号加恢复码。先取回锁着的钥匙，手机打开后再设新密码
routerAdd("POST", "/api/bb/recover", (e) => {
  const L = require(`${__hooks}/lib.js`), b = e.requestInfo().body || {}, bad = () => L.fail(403, "手机号或恢复码不对"); L.pace(e, "rec", 8); let r, f; try { r = $app.findAuthRecordByEmail("users", L.str(b.email, 100).toLowerCase()); f = $app.findRecordById("fams", r.getString("fam")); } catch (_) { bad(); }
  if (!f.getString("recAuth") || !$security.equal(f.getString("recAuth"), $security.sha256(L.str(b.rec, 80)))) bad(); if (!b.password) return e.json(200, { box: f.getString("recBox") });
  if (String(b.password).length < 40) L.fail(400, "密码没处理好，再试一次"); r.setPassword(String(b.password)); r.set("box", L.sealed(b.box, 300, true)); r.set("v", 2); $app.save(r); return e.json(200, { ok: true });
});
routerAdd("POST", "/api/bb/self", (e) => {
  const L = require(`${__hooks}/lib.js`), b = e.requestInfo().body, r = $app.findRecordById("users", e.auth.id); L.fam(e);
  if (b.do === "nick") { r.set("nick", L.sealed(b.nick, 600, true)); r.set("name", ""); }
  else if (b.do === "password") { L.pace(e, "pw", 8); if (!r.validatePassword(String(b.old || ""))) L.fail(400, "原密码不对"); if (String(b.password || "").length < 40) L.fail(400, "密码没处理好，再试一次"); r.setPassword(String(b.password)); r.set("box", L.sealed(b.box, 300, true)); r.set("v", 2); if (b.nick) { r.set("nick", L.sealed(b.nick, 600, true)); r.set("name", ""); } }
  else L.fail(400, "不认识的操作"); $app.save(r); return e.json(200, { ok: true });
}, $apis.requireAuth("users"));
routerAdd("GET", "/api/bb/me", (e) => {
  const L = require(`${__hooks}/lib.js`), f = L.fam(e), owner = L.owns(e, f), ops = L.isAdmin(e), pics = L.bytes(f.id);
  const members = $app.findRecordsByFilter("users", "fam = {:f}", "created", 0, 0, { f: f.id }).map((u) => Object.assign({ id: u.id, nick: u.getString("nick"), name: u.getString("name"), owner: u.id === f.getString("owner") }, owner ? { acc: u.getString("email").replace(/@bb\.local$/, ""), diary: u.getBool("diary") } : {}));
  const due = pics.n ? $app.countRecords("shots", $dbx.exp("fam = {:f} AND created < {:t}", { f: f.id, t: L.stamp(Date.now() - (L.KEEP - 30) * 864e5) })) : 0;
  return e.json(200, { ok: true, fam: f.id, ready: L.ready(), owner, ops, members, home: f.getString("home"), rev: f.getInt("rev"), keyed: !!f.getString("joinId"), pics: { n: pics.n, bytes: pics.b, max: L.QUOTA, due }, diary: L.writes(e, f), dfam: owner && f.getBool("diary"), codes: owner ? { join: f.getString("joinCode"), rec: f.getString("recCode") } : {}, old: owner && L.get("oldfam", "") === f.id });
}, $apis.requireAuth("users"));

// ---------- 记录 ----------
routerAdd("POST", "/api/bb/s", (e) => {
  const L = require(`${__hooks}/lib.js`), f = L.fam(e), b = e.requestInfo().body, since = L.str(b.since, 30), push = Array.isArray(b.push) ? b.push.slice(0, 2000) : [], ring = Array.isArray(b.ring) ? b.ring.slice(0, 100) : [];
  if (push.length) $app.runInTransaction((tx) => { push.forEach((t) => L.apply(tx, f.id, t)); });
  ring.forEach((x) => { const k = L.sealed(x && x.k, 60, true); try { $app.findFirstRecordByFilter("rings", "fam = {:f} && k = {:k}", { f: f.id, k }); } catch (_) { const r = new Record($app.findCollectionByNameOrId("rings")); r.set("fam", f.id); r.set("k", k); r.set("data", L.sealed(x.data, 60000, true)); $app.save(r); } });        // 同一件事，家里几台手机都算出来，只留第一份
  const d = L.today(); if (f.getString("seen") !== d) $app.nonconcurrentDB().newQuery("UPDATE fams SET seen={:d} WHERE id={:f}").bind({ d, f: f.id }).execute();
  const rows = $app.findRecordsByFilter("rows", "fam = {:f} && " + (since ? "updated >= {:s}" : "gone = false"), "updated", 0, 0, { f: f.id, s: since }), rs = $app.findRecordsByFilter("rings", "fam = {:f}" + (b.rings ? " && created > {:s}" : ""), "-created", 80, 0, { f: f.id, s: L.str(b.rings, 30) });
  return e.json(200, { ok: true, rev: f.getInt("rev"), dn: L.dn(f.id, e.auth.id), rings: rs.map(L.ring), rows: rows.map(L.row), at: rows.length ? rows[rows.length - 1].getString("updated") : since || new DateTime().string() });
}, $apis.requireAuth("users"), $apis.bodyLimit(20 << 20));
// 谁来算今天的提醒、谁来写这周的小结：先到先得，免得几台手机重复做。占了 5 分钟没做完，别人可以接手
routerAdd("POST", "/api/bb/mark", (e) => {
  const L = require(`${__hooks}/lib.js`), f = L.fam(e), b = e.requestInfo().body, k = L.str(b.k, 60), now = Date.now(); if (!/^[a-z0-9:-]{3,60}$/.test(k)) L.fail(400, "不认识的操作");
  let r = null; try { r = $app.findFirstRecordByFilter("marks", "fam = {:f} && k = {:k}", { f: f.id, k }); } catch (_) { }
  if (b.do === "done" || b.do === "drop") { if (r && r.getString("by") === e.auth.id) { r.set("done", b.do === "done"); r.set("at", 0); $app.save(r); } return e.json(200, { ok: true }); }
  if (r && (r.getBool("done") || r.getInt("at") > now - 3e5)) return e.json(200, { mine: false, done: r.getBool("done") });
  if (!r) { r = new Record($app.findCollectionByNameOrId("marks")); r.set("fam", f.id); r.set("k", k); } r.set("by", e.auth.id); r.set("at", now); r.set("n", r.getInt("n") + 1);
  try { $app.save(r); } catch (_) { return e.json(200, { mine: false, done: false }); } return e.json(200, { mine: true, n: r.getInt("n") });
}, $apis.requireAuth("users"));
["/api/bb/sync", "/api/bb/bells", "/api/bb/home", "/api/bb/pic"].forEach((p) => routerAdd("POST", p, (e) => { throw new ApiError(410, "宝宝记升级了，请更新到新版"); }));

// ---------- 照片：收到的是密文 ----------
routerAdd("POST", "/api/bb/shot/{id}", (e) => {
  const L = require(`${__hooks}/lib.js`), f = L.fam(e), id = e.request.pathValue("id"), bytes = toBytes(e.request.body, 2 << 20); L.pace(e, "shot", 60); if (!/^[a-z0-9]{15}$/.test(id) || bytes.length < 100) L.fail(400, "照片编号不对");
  let r = null; try { r = $app.findRecordById("shots", id); } catch (_) { } if (r) { if (r.getString("fam") !== f.id) L.fail(400, "照片编号不对"); return e.json(200, { ok: true }); }        // 同一张重传，不再存一份
  if (L.bytes(f.id).b + bytes.length > L.QUOTA) L.fail(507, "照片空间满了，请管理员在“我的”里清掉一些旧照片");
  r = new Record($app.findCollectionByNameOrId("shots")); r.set("id", id); r.set("fam", f.id); r.set("size", bytes.length); r.set("file", $filesystem.fileFromBytes(bytes, id + ".bin")); $app.save(r); return e.json(200, { ok: true });
}, $apis.requireAuth("users"), $apis.bodyLimit(2 << 20));
routerAdd("GET", "/api/bb/shot/{id}", (e) => {
  const L = require(`${__hooks}/lib.js`), r = L.mine(e, L.fam(e).id, "shots", e.request.pathValue("id")); if (!r) L.fail(404, "照片找不到了"); const fs = $app.newFilesystem();
  try { e.response.header().set("Cache-Control", "private, max-age=86400"); fs.serve(e.response, e.request, r.baseFilesPath() + "/" + r.getString("file"), "photo.bin"); } finally { fs.close(); }
}, $apis.requireAuth("users"));
// 快满一年的有哪些；管理员可以提前清掉多少天以前的
routerAdd("GET", "/api/bb/shots/due", (e) => { const L = require(`${__hooks}/lib.js`); return e.json(200, { list: $app.findRecordsByFilter("shots", "fam = {:f} && created < {:t}", "created", 0, 0, { f: L.fam(e).id, t: L.stamp(Date.now() - (L.KEEP - 30) * 864e5) }).map((r) => ({ id: r.id, at: r.getString("created") })) }); }, $apis.requireAuth("users"));
routerAdd("POST", "/api/bb/shots/trim", (e) => {
  const L = require(`${__hooks}/lib.js`), f = L.needOwner(e), d = Math.max(30, Math.min(365, Math.round(+e.requestInfo().body.days) || 180)), l = $app.findRecordsByFilter("shots", "fam = {:f} && created < {:t}", "", 0, 0, { f: f.id, t: L.stamp(Date.now() - d * 864e5) }); l.forEach((r) => $app.delete(r)); return e.json(200, { n: l.length });
}, $apis.requireAuth("users"));

// ---------- 要用大模型的三件事：内容只是经过 ----------
routerAdd("POST", "/api/bb/say", (e) => {
  const L = require(`${__hooks}/lib.js`), m = L.models(); L.pace(e); let text, at, H;
  if ((e.request.header.get("content-type") || "").indexOf("octet-stream") >= 0) {                  // 前 4 字节是说明的长度，接着是说明，剩下是录音
    const bytes = toBytes(e.request.body, 12 << 20), n = bytes.length > 4 ? bytes[0] << 16 | bytes[1] << 8 | bytes[2] : 0; if (n < 2 || n > 20000 || bytes.length < n + 104) L.fail(400, "没收到录音"); const head = JSON.parse(toString(new Uint8Array(bytes.slice(4, 4 + n)))), wav = bytes.slice(4 + n);
    at = L.when(head); H = L.ctx(head.ctx); L.use(e); text = L.hear(m.voice, wav, () => L.b64(wav)); if (!text) return e.json(200, { said: "", items: [], other: "quiet" });
  } else { const b = e.requestInfo().body; at = L.when(b); H = L.ctx(b.ctx); text = L.str(b.text, 500); if (!text) L.fail(400, "没有内容"); if (m.text.key) L.use(e); }
  if (!m.text.key) return e.json(200, { said: text, items: null, other: "" }); if (L.Day.planning(text)) return e.json(200, { said: text, items: [], other: "plan" }); if (L.Day.asking(text)) return e.json(200, { said: text, items: [], other: "ask" });
  return e.json(200, L.parse(m.text, text, at[0], at[1], H));
}, $apis.requireAuth("users"), $apis.bodyLimit(12 << 20));
routerAdd("POST", "/api/bb/look", (e) => {
  const L = require(`${__hooks}/lib.js`), bytes = toBytes(e.request.body, 2 << 20), m = L.models(); L.pace(e, "look", 30); if (bytes.length < 200 || bytes[0] !== 0xff || bytes[1] !== 0xd8) L.fail(400, "只收 JPG 照片"); if (!m.image.key) return e.json(200, { see: null }); L.use(e);
  try { return e.json(200, { see: L.look(m.image, L.b64(bytes), e.request.url.query().get("v") === "2") }); } catch (x) { return e.json(200, { see: null, why: L.str(x.message || x, 100) }); }
}, $apis.requireAuth("users"), $apis.bodyLimit(2 << 20));
// 数字由手机算好写在 text 里，这里只负责拿去问
routerAdd("POST", "/api/bb/ask", (e) => {
  const L = require(`${__hooks}/lib.js`), b = e.requestInfo().body, q = L.str(b.q, 300), text = L.str(b.text, 40000), conf = L.models().text; L.pace(e, "ask", 8); if (!q || !text) L.fail(400, "没有内容"); if (!conf.key) return e.json(200, { text: "", why: "还没开通 AI，先看下面的数" }); L.use(e);
  const r = L.talk(conf, text, q, (Array.isArray(b.hist) ? b.hist : []).filter((h) => h && h.q && h.a)); return e.json(200, { text: r.text, odd: r.odd });
}, $apis.requireAuth("users"), $apis.bodyLimit(1 << 20));

routerAdd("POST", "/api/bb/menu", (e) => {
  const L = require(`${__hooks}/lib.js`), conf = L.models().text; L.pace(e, "menu", 6); if (!conf.key) L.fail(424, "还没开通 AI"); L.use(e); return e.json(200, L.menu(conf, e.requestInfo().body));
}, $apis.requireAuth("users"), $apis.bodyLimit(1 << 20));

// ---------- 日记 ----------
routerAdd("POST", "/api/bb/d", (e) => {
  const L = require(`${__hooks}/lib.js`), f = L.fam(e), me = e.auth.id, b = e.requestInfo().body, since = L.str(b.since, 30), push = Array.isArray(b.push) ? b.push.slice(0, 200) : [], may = L.writes(e, f);
  if (push.length) $app.runInTransaction((tx) => { push.forEach((t) => L.dput(tx, f, me, may, t)); });
  const l = L.dlist(f.id, me, since), all = since ? L.dlist(f.id, me, "") : l; return e.json(200, { rows: l.map((r) => L.drow(r, me)), ids: all.filter((r) => !r.getBool("gone")).map((r) => r.id), at: l.length ? l[l.length - 1].getString("updated") : since, dn: L.dn(f.id, me) });
}, $apis.requireAuth("users"), $apis.bodyLimit(8 << 20));
routerAdd("POST", "/api/bb/voice/{id}", (e) => {
  const L = require(`${__hooks}/lib.js`), f = L.needWrite(e), id = e.request.pathValue("id"), bytes = toBytes(e.request.body, 4 << 20), d = L.mine(e, f.id, "diary", id); if (!d || d.getString("by") !== e.auth.id || d.getBool("gone") || bytes.length < 100) L.fail(400, "没有这篇日记");
  if (L.mine(e, f.id, "voices", id)) return e.json(200, { ok: true }); if (L.bytes(f.id, "voices").b + bytes.length > L.VQUOTA) L.fail(507, "日记录音的空间满了，先把旧的存到手机再删掉");
  const r = new Record($app.findCollectionByNameOrId("voices")); r.set("id", id); r.set("fam", f.id); r.set("by", e.auth.id); r.set("size", bytes.length); r.set("file", $filesystem.fileFromBytes(bytes, id + ".bin")); $app.save(r); return e.json(200, { ok: true });
}, $apis.requireAuth("users"), $apis.bodyLimit(4 << 20));
routerAdd("GET", "/api/bb/voice/{id}", (e) => {
  const L = require(`${__hooks}/lib.js`), f = L.fam(e), id = e.request.pathValue("id"), r = L.mine(e, f.id, "voices", id); if (!r || !L.sees(L.mine(e, f.id, "diary", id), e.auth.id)) L.fail(404, "录音找不到了"); const fs = $app.newFilesystem();
  try { e.response.header().set("Cache-Control", "no-store"); fs.serve(e.response, e.request, r.baseFilesPath() + "/" + r.getString("file"), "voice.bin"); } finally { fs.close(); }
}, $apis.requireAuth("users"));
// 日记的录音一段一段转成文字，再整理标点。都是经过一下，不存
routerAdd("POST", "/api/bb/hear", (e) => {
  const L = require(`${__hooks}/lib.js`), m = L.models(); const quick = e.request.url.query().get("for") === "ask"; quick ? L.fam(e) : L.needWrite(e); L.pace(e, quick ? "hearq" : "hear", quick ? 10 : 30); const wav = toBytes(e.request.body, 4 << 20); if (wav.length < 100) L.fail(400, "没收到录音"); L.use(e); return e.json(200, { text: L.hear(m.voice, wav, () => L.b64(wav), 3000) });
}, $apis.requireAuth("users"), $apis.bodyLimit(4 << 20));
routerAdd("POST", "/api/bb/tidy", (e) => { const L = require(`${__hooks}/lib.js`); L.needWrite(e); L.pace(e, "tidy", 10); const t = L.str(e.requestInfo().body.text, 8000); if (!t) L.fail(400, "没有内容"); L.use(e); return e.json(200, { text: L.tidy(L.models().text, t) }); }, $apis.requireAuth("users"));

// ---------- 这家的管理员 ----------
routerAdd("POST", "/api/bb/fam", (e) => {
  const L = require(`${__hooks}/lib.js`), f = L.needOwner(e), b = e.requestInfo().body;
  if (b.do === "home") { if (Math.round(+b.rev) !== f.getInt("rev")) L.fail(409, "别的手机刚改过设置，看一眼再改"); f.set("home", L.sealed(b.home, 60000, true)); f.set("rev", f.getInt("rev") + 1); $app.save(f); }
  else if (b.do === "codes") { if (!b.keys) L.fail(400, "没有内容"); L.keys(f, b.keys); $app.save(f); }
  else if (b.do === "setup") {                                                   // 1.x 的那家第一次用新版：一次把钥匙、密码、设置都换好
    if (f.getString("joinId")) L.fail(400, "已经升级过了"); const r = $app.findRecordById("users", e.auth.id); if (!r.validatePassword(String(b.old || ""))) L.fail(400, "密码不对"); if (String(b.password || "").length < 40) L.fail(400, "密码没处理好，再试一次");
    L.keys(f, b.keys); f.set("home", L.sealed(b.home, 60000, true)); $app.save(f); r.setPassword(String(b.password)); r.set("box", L.sealed(b.box, 300, true)); r.set("nick", L.sealed(b.nick, 600, true)); r.set("name", ""); r.set("v", 2); $app.save(r);
  } else if (b.do === "end") { if (L.isAdmin(e)) L.fail(400, "你是开通软件的人，不能注销自己家"); L.drop(f.id); }
  else L.fail(400, "不认识的操作"); return e.json(200, { ok: true, rev: f.getInt("rev") });
}, $apis.requireAuth("users"), $apis.bodyLimit(1 << 20));
routerAdd("POST", "/api/bb/member", (e) => {
  const L = require(`${__hooks}/lib.js`), f = L.needOwner(e), b = e.requestInfo().body, r = L.mine(e, f.id, "users", L.str(b.id, 15)); if (!r) L.fail(404, "没有这个人");
  if (b.do === "remove") { if (r.id === e.auth.id) L.fail(400, "不能移除自己"); ["voices", "diary"].forEach((n) => $app.findRecordsByFilter(n, "fam = {:f} && by = {:u}", "", 0, 0, { f: f.id, u: r.id }).forEach((x) => $app.delete(x))); $app.delete(r); }                                   // 记过的内容都留着
  else if (b.do === "password") { if (String(b.password || "").length < 40) L.fail(400, "密码没处理好，再试一次"); r.setPassword(String(b.password)); r.set("box", L.sealed(b.box, 300, true)); r.set("v", 2); $app.save(r); }
  else if (b.do === "nick") { r.set("nick", L.sealed(b.nick, 600, true)); r.set("name", ""); $app.save(r); }
  else if (b.do === "diary") { if (!f.getBool("diary")) L.fail(403, "这家还没有开通日记"); r.set("diary", b.on === true); $app.save(r); } else L.fail(400, "不认识的操作");
  return e.json(200, { ok: true });
}, $apis.requireAuth("users"));
// 搬走 1.x 的明文：手机取回去加密，传上来核对够数，再把明文删掉
routerAdd("GET", "/api/bb/old", (e) => {
  const L = require(`${__hooks}/lib.js`), f = L.needOwner(e); if (L.get("oldfam", "") !== f.id) L.fail(404, "没有要搬的");
  const S = ["kind", "day", "time", "name", "note", "said", "by", "who", "form", "color", "grp", "src", "pic"], N = ["ml", "mins", "kg", "cm", "hc", "cu"], logs = $app.findRecordsByFilter("logs", "deleted = false", "", 0, 0).map((r) => { const o = { id: r.id }; S.forEach((k) => { o[k] = r.getString(k); }); N.forEach((k) => { o[k] = r.getFloat(k); }); return o; });
  return e.json(200, { home: L.get("home", {}) || {}, logs, bells: $app.findRecordsByFilter("bells", "id != ''", "created", 0, 0).map((r) => ({ key: r.getString("key"), code: r.getString("code"), day: r.getString("day"), level: r.getInt("level"), title: r.getString("title"), text: r.getString("text"), at: r.getString("created") })), pics: $app.findRecordsByFilter("pics", "id != ''", "", 0, 0).map((r) => r.id) });
}, $apis.requireAuth("users"));
routerAdd("GET", "/api/bb/old/{id}", (e) => {
  const L = require(`${__hooks}/lib.js`), f = L.needOwner(e); if (L.get("oldfam", "") !== f.id) L.fail(404, "没有要搬的"); const r = $app.findRecordById("pics", e.request.pathValue("id")), fs = $app.newFilesystem(); try { fs.serve(e.response, e.request, r.baseFilesPath() + "/" + r.getString("file"), "photo.jpg"); } finally { fs.close(); }
}, $apis.requireAuth("users"));
routerAdd("POST", "/api/bb/old", (e) => {
  const L = require(`${__hooks}/lib.js`), f = L.needOwner(e); if (L.get("oldfam", "") !== f.id) return e.json(200, { ok: true });
  const has = (n, id) => { try { return $app.findRecordById(n, id).getString("fam") === f.id; } catch (_) { return false; } }; let miss = 0; $app.findRecordsByFilter("logs", "deleted = false", "", 0, 0).forEach((r) => { if (!has("rows", r.id)) miss++; });
  const used = {}; $app.findRecordsByFilter("logs", "deleted = false && pic != ''", "", 0, 0).forEach((r) => r.getString("pic").split(",").forEach((x) => { used[x] = 1; })); $app.findRecordsByFilter("pics", "id != ''", "", 0, 0).forEach((r) => { if (used[r.id] && !has("shots", r.id)) miss++; }); if (miss) L.fail(409, `还有 ${miss} 条没搬完`);
  ["logs", "bells", "pics"].forEach((n) => $app.findRecordsByFilter(n, "id != ''", "", 0, 0).forEach((r) => $app.delete(r))); L.put("home", {}); L.put("oldfam", ""); return e.json(200, { ok: true });
}, $apis.requireAuth("users"));

// ---------- 开通软件的人：只管开通和接口，看不到内容 ----------
routerAdd("GET", "/api/bb/ops", (e) => {
  const L = require(`${__hooks}/lib.js`); L.needAdmin(e); const d = L.today();
  return e.json(200, { codes: $app.findRecordsByFilter("opens", "used = ''", "-created", 0, 0).map((r) => ({ id: r.id, code: r.getString("code"), note: r.getString("note") })), fams: $app.findRecordsByFilter("fams", "id != ''", "created", 0, 0).map((f) => ({ id: f.id, note: f.getString("note"), me: f.id === e.auth.getString("fam"), n: $app.countRecords("users", $dbx.hashExp({ fam: f.id })), bytes: L.bytes(f.id).b, diary: f.getBool("diary"), voice: L.bytes(f.id, "voices").b, use: f.getString("useDay") === d ? f.getInt("useN") : 0, all: f.getInt("useAll"), seen: f.getString("seen") })) });
}, $apis.requireAuth("users"));
routerAdd("POST", "/api/bb/ops", (e) => {
  const L = require(`${__hooks}/lib.js`), b = e.requestInfo().body; L.needAdmin(e);
  if (b.do === "code") { const r = new Record($app.findCollectionByNameOrId("opens")); r.set("code", $security.randomStringWithAlphabet(8, "23456789ABCDEFGHJKMNPQRSTUVWXYZ")); r.set("note", L.str(b.note, 40)); $app.save(r); return e.json(200, { code: r.getString("code") }); }
  if (b.do === "undo") { const r = $app.findRecordById("opens", L.str(b.id, 15)); if (!r.getString("used")) $app.delete(r); return e.json(200, { ok: true }); }
  if (b.do === "note") { const r = $app.findRecordById("fams", L.str(b.id, 15)); $app.nonconcurrentDB().newQuery("UPDATE fams SET note={:n} WHERE id={:f}").bind({ n: L.str(b.note, 40), f: r.id }).execute(); return e.json(200, { ok: true }); }
  if (b.do === "diary") { const r = $app.findRecordById("fams", L.str(b.id, 15)); $app.nonconcurrentDB().newQuery("UPDATE fams SET diary={:n} WHERE id={:f}").bind({ n: b.on === true ? 1 : 0, f: r.id }).execute(); return e.json(200, { ok: true }); }
  if (b.do === "drop") { const id = L.str(b.id, 15); if (id === e.auth.getString("fam")) L.fail(400, "不能删自己家"); L.drop(id); return e.json(200, { ok: true }); }
  L.fail(400, "不认识的操作");
}, $apis.requireAuth("users"));
cronAdd("bb-sweep", "40 4 * * *", () => { require(`${__hooks}/lib.js`).sweep(); });
if ($os.getenv("BB_TEST")) routerAdd("POST", "/api/bb/tick", (e) => { require(`${__hooks}/lib.js`).sweep(); return e.json(200, {}); });
routerAdd("GET", "/api/bb/models", (e) => {
  const L = require(`${__hooks}/lib.js`); L.needAdmin(e);
  const m = L.models(), o = {}; for (const k in m) { const key = m[k].same ? "" : L.unseal(m[k].key); o[k] = { type: m[k].type, url: m[k].url, model: m[k].model, extra: m[k].extra, same: !!m[k].same, tail: key.length > 8 ? key.slice(-4) : key ? "已填" : "" }; }
  return e.json(200, o);
}, $apis.requireAuth("users"));
routerAdd("POST", "/api/bb/models", (e) => {
  const L = require(`${__hooks}/lib.js`); L.needAdmin(e);
  const b = e.requestInfo().body, m = L.models(), k = b.slot, key = L.str(b.key, 400); if (!m[k]) L.fail(400, "没有这一项");
  const url = L.str(b.url, 300) || L.DEFAULTS[k].url; L.checkUrl(url);
  try { JSON.parse(L.str(b.extra, 2000) || "{}"); } catch (_) { L.fail(400, "附加参数不是合法的 JSON"); }
  if (m[k].same) { m[k].key = ""; } if (m[k].key && !key && url.split("/")[2] !== m[k].url.split("/")[2]) L.fail(400, "换了接口地址，密钥要重新填一次");
  m[k] = { type: k === "voice" && b.type === "qwen" ? "qwen" : L.DEFAULTS[k].type, url, model: L.str(b.model, 100), extra: L.str(b.extra, 2000), key: key ? L.seal(key) : m[k].key };
  if (key && b.both) { const o = k === "text" ? "voice" : "text"; m[o] = Object.assign({}, m[o]); if (m[o].url.split("/")[2] === url.split("/")[2]) m[o].key = m[k].key; }
  delete m[k].same; if (m.image.same) { m.image.key = ""; delete m.image.same; } L.put("models", m); return e.json(200, { ok: true, ready: L.ready() });
}, $apis.requireAuth("users"));
// 换了模型先试十句。固定按 2026-12-23 周三 16:00 算
routerAdd("POST", "/api/bb/check", (e) => {
  const L = require(`${__hooks}/lib.js`); L.needAdmin(e); const conf = L.models().text, out = [];
  const CASES = [["宝宝拉大便了换了尿不湿", "大便 16:00"], ["刚才喝了一百五", "喝奶 16:00 150毫升"], ["宝宝户外一个半小时", "户外 16:00 90分钟"], ["中午十二点吃了南瓜粥和半个蛋黄", "辅食 12:00"], ["AD 和 DHA 都吃了", "补剂 16:00 AD + 补剂 16:00 DHA"], ["早上八点喝了九十，十一点又喝了一百二", "喝奶 08:00 90毫升 + 喝奶 11:00 120毫升"], ["只换了尿不湿", "其他 16:00"], ["今天还没拉大便", "其他 16:00"], ["拉大便了有点稀绿色的", "大便 16:00 稀糊 绿"], ["体重十八斤四两身高七十四", "身高体重 16:00 9.2 74"]];
  const show = (i) => `${L.Day.KINDS[i.kind]} ${i.time}${i.ml ? " " + i.ml + "毫升" : ""}${i.mins ? " " + i.mins + "分钟" : ""}${i.kind === "sup" ? " " + i.name : ""}${i.kind === "poop" && i.form ? " " + i.form : ""}${i.color ? " " + i.color : ""}${i.kg ? " " + i.kg : ""}${i.cm ? " " + i.cm : ""}`.replace(i.kind === "food" ? / \d+毫升/ : /$^/, "");
  CASES.forEach((c) => { let got; try { got = L.parse(conf, c[0], "2026-12-23", "16:00", L.ctx({ sups: ["AD", "DHA"] })).items.map(show).join(" + "); } catch (x) { got = String(x.message || x); } out.push({ text: c[0], want: c[1], got, ok: got === c[1] }); });
  return e.json(200, { list: out });
}, $apis.requireAuth("users"));
