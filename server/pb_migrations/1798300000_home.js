/// <reference path="../pb_data/types.d.ts" />
// 2.0：一家一个空间，互相看不到。记录、照片、宝宝资料、称呼、提醒都是手机上加密好再传来的，服务器没有钥匙。
// 1.x 留下的明文先原样放着、谁都查不到，等那一家的管理员用新版登录、加密搬走后再删。
migrate((app) => {
  const users = app.findCollectionByNameOrId("users"), T = (name, max, o) => new TextField(Object.assign({ name, max }, o || {}));
  [T("fam", 15), T("box", 300), T("nick", 600), new NumberField({ name: "v" })].forEach((f) => users.fields.add(f));
  users.updateRule = null;                                                       // 自己也不能直接改：不然能把自己改到别人家去
  app.save(users);
  const auto = [{ name: "created", type: "autodate", onCreate: true, onUpdate: false }, { name: "updated", type: "autodate", onCreate: true, onUpdate: true }], text = (name, max, required) => ({ name, type: "text", max, required: !!required }), num = (name) => ({ name, type: "number" });
  const make = (name, fields, indexes, open) => app.save(new Collection({ type: "base", name, listRule: open || null, viewRule: open || null, createRule: null, updateRule: null, deleteRule: null, fields: fields.concat(auto), indexes })), mine = "@request.auth.fam != '' && fam = @request.auth.fam";
  make("fams", [text("owner", 15), text("note", 40), text("home", 60000), num("rev"), text("joinId", 60), text("joinBox", 300), text("joinCode", 300), text("recAuth", 80), text("recBox", 300), text("recCode", 300), text("useDay", 10), num("useN"), num("useAll"), text("seen", 10)], ["CREATE UNIQUE INDEX idx_fams_join ON fams (joinId) WHERE joinId != ''"]);
  make("opens", [text("code", 20, true), text("note", 40), text("used", 15)], ["CREATE UNIQUE INDEX idx_opens_code ON opens (code)"]);
  make("rows", [text("fam", 15, true), num("cu"), { name: "gone", type: "bool" }, text("pic", 80), text("data", 20000)], ["CREATE INDEX idx_rows_fam ON rows (fam, updated)"], mine);
  make("rings", [text("fam", 15, true), text("k", 60, true), text("data", 60000)], ["CREATE UNIQUE INDEX idx_rings_k ON rings (fam, k)", "CREATE INDEX idx_rings_fam ON rings (fam, created)"], mine);
  make("marks", [text("fam", 15, true), text("k", 60, true), text("by", 15), num("at"), num("n"), { name: "done", type: "bool" }], ["CREATE UNIQUE INDEX idx_marks_k ON marks (fam, k)"]);
  make("shots", [text("fam", 15, true), num("size"), { name: "file", type: "file", required: true, maxSelect: 1, maxSize: 2 << 20, protected: true }], ["CREATE INDEX idx_shots_fam ON shots (fam, created)"]);
  ["logs", "bells", "pics"].forEach((n) => { const c = app.findCollectionByNameOrId(n); c.listRule = null; c.viewRule = null; app.save(c); });
  // 原来的人算一家
  const old = app.findRecordsByFilter("users", "id != ''", "created", 0, 0); if (!old.length) return;
  let own = old[0].id; try { own = (JSON.parse(app.findFirstRecordByData("conf", "k", "admin").getString("v") || "null") || {}).id || own; } catch (_) { }
  const f = new Record(app.findCollectionByNameOrId("fams")); f.set("owner", own); f.set("note", "我家"); app.save(f);
  old.forEach((u) => { u.set("fam", f.id); app.save(u); });
  const c = new Record(app.findCollectionByNameOrId("conf")); c.set("k", "oldfam"); c.set("v", f.id); app.save(c);
}, (app) => { ["shots", "marks", "rings", "rows", "opens", "fams"].forEach((n) => app.delete(app.findCollectionByNameOrId(n))); const u = app.findCollectionByNameOrId("users"); ["fam", "box", "nick", "v"].forEach((n) => u.fields.removeByName(n)); u.updateRule = "id = @request.auth.id"; app.save(u); });
