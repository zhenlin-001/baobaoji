/// <reference path="../pb_data/types.d.ts" />
// 宝宝记：全家共用一份记录。账号只能用邀请码注册；记录只能经同步接口读写。
migrate((app) => {
  const users = app.findCollectionByNameOrId("users");
  users.createRule = null; users.deleteRule = null; users.authToken.duration = 31536000;
  app.save(users);
  const auto = [{ name: "created", type: "autodate", onCreate: true, onUpdate: false }, { name: "updated", type: "autodate", onCreate: true, onUpdate: true }];
  app.save(new Collection({
    type: "base", name: "logs", listRule: "@request.auth.id != ''", viewRule: "@request.auth.id != ''", createRule: null, updateRule: null, deleteRule: null,
    fields: [
      { name: "kind", type: "text", required: true, max: 10 }, { name: "day", type: "text", required: true, max: 10 }, { name: "time", type: "text", max: 5 },
      { name: "ml", type: "number" }, { name: "mins", type: "number" }, { name: "name", type: "text", max: 300 }, { name: "note", type: "text", max: 1000 },
      { name: "said", type: "text", max: 500 }, { name: "by", type: "text", max: 15 }, { name: "who", type: "text", max: 40 }, { name: "deleted", type: "bool" }, { name: "cu", type: "number" }, ...auto,
    ],
    indexes: ["CREATE INDEX idx_logs_updated ON logs (updated)", "CREATE INDEX idx_logs_day ON logs (day)"],
  }));
  // 只有服务器程序能读写
  app.save(new Collection({ type: "base", name: "conf", fields: [{ name: "k", type: "text", required: true, max: 40 }, { name: "v", type: "json", maxSize: 200000 }], indexes: ["CREATE UNIQUE INDEX idx_conf_k ON conf (k)"] }));
  const s = app.settings();
  s.meta.appName = "宝宝记"; s.rateLimits.enabled = true; s.trustedProxy.headers = ["X-Forwarded-For"]; s.trustedProxy.useLeftmostIP = false;
  app.save(s);
}, (app) => { ["logs", "conf"].forEach((n) => app.delete(app.findCollectionByNameOrId(n))); });
