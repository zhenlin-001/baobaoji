/// <reference path="../pb_data/types.d.ts" />
// 日记：默认只有写的人自己拿得到，他选了谁，谁才拿得到；内容仍是手机上加密好的。
// 默认都不开：开通软件的人按家开，这家的管理员再指定谁能写。
migrate((app) => {
  const auto = [{ name: "created", type: "autodate", onCreate: true, onUpdate: false }, { name: "updated", type: "autodate", onCreate: true, onUpdate: true }], text = (name, max, o) => Object.assign({ name, type: "text", max }, o || {});
  ["fams", "users"].forEach((n) => { const c = app.findCollectionByNameOrId(n); c.fields.add(new BoolField({ name: "diary" })); app.save(c); });
  app.save(new Collection({ type: "base", name: "diary", listRule: "@request.auth.fam != '' && fam = @request.auth.fam && (by = @request.auth.id || (gone = false && to ~ @request.auth.id))", viewRule: null, createRule: null, updateRule: null, deleteRule: null, fields: [text("fam", 15, { required: true }), text("by", 15, { required: true }), text("to", 240, { hidden: true }), { name: "cu", type: "number" }, { name: "gone", type: "bool" }, text("data", 80000), ...auto], indexes: ["CREATE INDEX idx_diary_fam ON diary (fam, updated)"] }));
  app.save(new Collection({ type: "base", name: "voices", fields: [text("fam", 15, { required: true }), text("by", 15), { name: "size", type: "number" }, { name: "file", type: "file", required: true, maxSelect: 1, maxSize: 4 << 20, protected: true }, ...auto], indexes: ["CREATE INDEX idx_voices_fam ON voices (fam)"] }));
  let id = ""; try { id = (JSON.parse(app.findFirstRecordByData("conf", "k", "admin").getString("v") || "null") || {}).id || ""; } catch (_) { } if (!id) return;
  try { const f = app.findRecordById("fams", app.findRecordById("users", id).getString("fam")); f.set("diary", true); app.save(f); } catch (_) { }                       // 开通软件的人自己家先打开，谁能写还要他来点
}, (app) => { ["voices", "diary"].forEach((n) => app.delete(app.findCollectionByNameOrId(n))); ["fams", "users"].forEach((n) => { const c = app.findCollectionByNameOrId(n); c.fields.removeByName("diary"); app.save(c); }); });
