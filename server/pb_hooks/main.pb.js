/// <reference path="../pb_data/types.d.ts" />
// 全家共用一份记录：注册过的人都能看、能记、能改；成员、宝宝资料和接口只有管理员能动。
routerAdd("POST", "/api/bb/register", (e) => {
  const L = require(`${__hooks}/lib.js`), b = e.requestInfo().body || {}, first = !L.get("admin", null), invite = L.get("invite", null) || $os.getenv("BB_INVITE");
  if (!invite || !$security.equal(L.str(b.code, 40), String(invite))) L.fail(403, "邀请码不正确");
  const email = L.str(b.email, 100).toLowerCase(), name = L.str(b.name, 12), pw = String(b.password || "");
  if (!name) L.fail(400, "写一下宝宝怎么叫你"); if (!/^[^@\s]+@[^@\s]+$/.test(email)) L.fail(400, "手机号格式不对"); if (pw.length < 8) L.fail(400, "密码至少 8 位");
  try { $app.findAuthRecordByEmail("users", email); return e.json(409, { message: "这个手机号已经注册过，直接登录" }); } catch (_) { }
  const r = new Record($app.findCollectionByNameOrId("users")); r.set("email", email); r.setPassword(pw); r.set("name", name); r.set("verified", true); $app.save(r);
  if (first) L.put("admin", { id: r.id });
  return e.json(200, { ok: true });
});
routerAdd("GET", "/api/bb/me", (e) => {
  const L = require(`${__hooks}/lib.js`), admin = L.isAdmin(e), adm = (L.get("admin", null) || {}).id;
  const members = $app.findRecordsByFilter("users", "id != ''", "created", 0, 0).map((u) => Object.assign({ id: u.id, name: u.getString("name"), admin: u.id === adm }, admin ? { acc: u.getString("email").replace(/@bb\.local$/, "") } : {}));
  return e.json(200, { ok: true, ready: L.ready(), admin, home: L.home(), members, invite: admin ? L.get("invite", null) || $os.getenv("BB_INVITE") : "" });
}, $apis.requireAuth("users"));
routerAdd("POST", "/api/bb/sync", (e) => {
  const L = require(`${__hooks}/lib.js`), b = e.requestInfo().body, since = L.str(b.since, 30), push = Array.isArray(b.push) ? b.push.slice(0, 3000) : [], me = e.auth;
  if (push.length) $app.runInTransaction((tx) => { push.forEach((t) => L.apply(tx, me, t)); });
  const rows = $app.findRecordsByFilter("logs", since ? "updated >= {:s}" : "deleted = false", "updated", 0, 0, { s: since });
  return e.json(200, { ok: true, logs: rows.map(L.out), at: rows.length ? rows[rows.length - 1].getString("updated") : since || new DateTime().string() });
}, $apis.requireAuth("users"), $apis.bodyLimit(20 << 20));
routerAdd("POST", "/api/bb/say", (e) => {
  const L = require(`${__hooks}/lib.js`), m = L.models(); L.pace(e); let text, at;
  if ((e.request.header.get("content-type") || "").indexOf("audio/") === 0) {
    const q = e.request.url.query(); at = L.when({ day: q.get("day"), now: q.get("now") }); const bytes = toBytes(e.request.body, 12 << 20);
    if (bytes.length < 100) L.fail(400, "没收到录音");
    text = L.hear(m.voice, bytes, () => L.b64(bytes)); if (!text) return e.json(200, { said: "", items: [], other: "quiet" });
  } else { const b = e.requestInfo().body; at = L.when(b); text = L.str(b.text, 500); if (!text) L.fail(400, "没有内容"); }
  if (!m.text.key) return e.json(200, { said: text, items: null, other: "" });
  return e.json(200, L.parse(m.text, text, at[0], at[1]));
}, $apis.requireAuth("users"), $apis.bodyLimit(12 << 20));

// ---------- 管理 ----------
routerAdd("POST", "/api/bb/home", (e) => {
  const L = require(`${__hooks}/lib.js`); L.needAdmin(e); const b = e.requestInfo().body, birth = L.str(b.birth, 10); if (birth && !L.Day.ok(birth)) L.fail(400, "生日格式不对");
  const sups = (Array.isArray(b.sups) ? b.sups : []).map((s) => L.str(s, 20)).filter((s, i, a) => s && a.indexOf(s) === i).slice(0, 20);
  L.put("home", { name: L.str(b.name, 20), birth, sups }); return e.json(200, { ok: true, home: L.home() });
}, $apis.requireAuth("users"));
routerAdd("POST", "/api/bb/member", (e) => {
  const L = require(`${__hooks}/lib.js`); L.needAdmin(e); const b = e.requestInfo().body, r = $app.findRecordById("users", L.str(b.id, 15));
  if (b.do === "remove") { if (r.id === e.auth.id) L.fail(400, "不能移除自己"); $app.delete(r); }                                   // 记过的内容都留着
  else if (b.do === "password") { if (String(b.password || "").length < 8) L.fail(400, "密码至少 8 位"); r.setPassword(String(b.password)); $app.save(r); }
  else if (b.do === "name") { const n = L.str(b.name, 12); if (!n) L.fail(400, "称呼不能空"); r.set("name", n); $app.save(r); } else L.fail(400, "不认识的操作");
  return e.json(200, { ok: true });
}, $apis.requireAuth("users"));
routerAdd("POST", "/api/bb/invite", (e) => { const L = require(`${__hooks}/lib.js`); L.needAdmin(e); L.put("invite", $security.randomStringWithAlphabet(8, "23456789abcdefghjkmnpqrstuvwxyz")); return e.json(200, { invite: L.get("invite", "") }); }, $apis.requireAuth("users"));
routerAdd("GET", "/api/bb/models", (e) => {
  const L = require(`${__hooks}/lib.js`); L.needAdmin(e);
  const m = L.models(), o = {}; for (const k in m) { const key = L.unseal(m[k].key); o[k] = { type: m[k].type, url: m[k].url, model: m[k].model, extra: m[k].extra, tail: key.length > 8 ? key.slice(-4) : key ? "已填" : "" }; }
  return e.json(200, o);
}, $apis.requireAuth("users"));
routerAdd("POST", "/api/bb/models", (e) => {
  const L = require(`${__hooks}/lib.js`); L.needAdmin(e);
  const b = e.requestInfo().body, m = L.models(), k = b.slot, key = L.str(b.key, 400); if (!m[k]) L.fail(400, "没有这一项");
  const url = L.str(b.url, 300) || L.DEFAULTS[k].url; L.checkUrl(url);
  try { JSON.parse(L.str(b.extra, 2000) || "{}"); } catch (_) { L.fail(400, "附加参数不是合法的 JSON"); }
  if (m[k].key && !key && url.split("/")[2] !== m[k].url.split("/")[2]) L.fail(400, "换了接口地址，密钥要重新填一次");
  m[k] = { type: k === "voice" && b.type === "qwen" ? "qwen" : L.DEFAULTS[k].type, url, model: L.str(b.model, 100), extra: L.str(b.extra, 2000), key: key ? L.seal(key) : m[k].key };
  if (key && b.both) { const o = k === "text" ? "voice" : "text"; m[o] = Object.assign({}, m[o]); if (m[o].url.split("/")[2] === url.split("/")[2]) m[o].key = m[k].key; }
  L.put("models", m); return e.json(200, { ok: true, ready: L.ready() });
}, $apis.requireAuth("users"));
// 换了模型先试八句。固定按 2026-12-23 周三 16:00 算
routerAdd("POST", "/api/bb/check", (e) => {
  const L = require(`${__hooks}/lib.js`); L.needAdmin(e); const conf = L.models().text, out = [];
  const CASES = [["宝宝拉大便了换了尿不湿", "大便 16:00"], ["刚才喝了一百五", "喝奶 16:00 150毫升"], ["宝宝户外一个半小时", "户外 16:00 90分钟"], ["中午十二点吃了南瓜粥和半个蛋黄", "辅食 12:00"], ["AD 和 DHA 都吃了", "补剂 16:00 AD + 补剂 16:00 DHA"], ["早上八点喝了九十，十一点又喝了一百二", "喝奶 08:00 90毫升 + 喝奶 11:00 120毫升"], ["只换了尿不湿", "其他 16:00"], ["今天还没拉大便", "其他 16:00"]];
  const show = (i) => `${L.Day.KINDS[i.kind]} ${i.time}${i.ml ? " " + i.ml + "毫升" : ""}${i.mins ? " " + i.mins + "分钟" : ""}${i.kind === "sup" ? " " + i.name : ""}`;
  CASES.forEach((c) => { let got; try { got = L.parse(conf, c[0], "2026-12-23", "16:00").items.map(show).join(" + "); } catch (x) { got = String(x.message || x); } out.push({ text: c[0], want: c[1], got, ok: got === c[1] }); });
  return e.json(200, { list: out });
}, $apis.requireAuth("users"));
