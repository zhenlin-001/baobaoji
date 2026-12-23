/// <reference path="../pb_data/types.d.ts" />
// 加身高体重、大便性状、食物类别、照片和提醒。旧记录原样保留。
migrate((app) => {
  const logs = app.findCollectionByNameOrId("logs");
  ["kg", "cm", "hc"].forEach((n) => logs.fields.add(new NumberField({ name: n })));
  [["form", 10], ["color", 10], ["grp", 10], ["src", 10], ["pic", 80]].forEach((x) => logs.fields.add(new TextField({ name: x[0], max: x[1] })));
  app.save(logs);
  const auto = [{ name: "created", type: "autodate", onCreate: true, onUpdate: false }, { name: "updated", type: "autodate", onCreate: true, onUpdate: true }];
  // 照片只能经自己的接口取，要登录；文件直链也关掉
  app.save(new Collection({ type: "base", name: "pics", fields: [{ name: "file", type: "file", required: true, maxSelect: 1, maxSize: 5 << 20, mimeTypes: ["image/jpeg"], protected: true }, { name: "by", type: "text", max: 15 }, { name: "day", type: "text", max: 10 }, ...auto] }));
  app.save(new Collection({
    type: "base", name: "bells", listRule: "@request.auth.id != ''", viewRule: "@request.auth.id != ''",
    fields: [{ name: "key", type: "text", required: true, max: 60 }, { name: "code", type: "text", max: 40 }, { name: "day", type: "text", max: 10 }, { name: "level", type: "number" }, { name: "title", type: "text", max: 60 }, { name: "text", type: "text", max: 4000 }, ...auto],
    indexes: ["CREATE UNIQUE INDEX idx_bells_key ON bells (key)", "CREATE INDEX idx_bells_created ON bells (created)"],
  }));
}, (app) => { ["pics", "bells"].forEach((n) => app.delete(app.findCollectionByNameOrId(n))); const l = app.findCollectionByNameOrId("logs"); ["kg", "cm", "hc", "form", "color", "grp", "src", "pic"].forEach((n) => l.fields.removeByName(n)); app.save(l); });
