#!/bin/bash
# 安装或升级宝宝记。用法：sudo bash deploy/install.sh [域名 ...]
# 只动自己的 /opt/baobao、baobao 服务和自己的 Caddy 配置；升级前整库备份，出错自动退回。
set -euo pipefail
{
APP=/opt/baobao; PORT=8092; SRC=$(cd "$(dirname "$0")/.." && pwd); REL=https://github.com/zhenlin-001/baobaoji/releases/latest/download; CF=/etc/caddy/Caddyfile; T=$(date +%Y%m%d%H%M%S); N=$APP/new-$T; OLD=$APP/before-$T
[ "$(id -u)" = 0 ] || { echo "请用 sudo 运行"; exit 1; }
for d in "$@"; do [[ $d =~ ^[a-z0-9.-]+$ ]] || { echo "域名写得不对：$d"; exit 1; }; done
if ! systemctl is-active -q baobao && ss -ltn | grep -q ":$PORT "; then echo "端口 $PORT 被占用"; exit 1; fi
others() { ps -eo pid,comm,lstart --sort=pid | grep -E 'caddy|python|node|docker|mysqld|postgres|nginx|pocketbase' | grep -vw "$(systemctl show -p MainPID --value baobao 2>/dev/null || echo x)" || true; }
O4=$(others); git -C "$SRC" pull -q --ff-only
install -d -m 755 $APP; mkdir -p "$N"; trap 'rm -rf "$N"' EXIT
curl -fsSL -m 60 -o "$N/app.json" $REL/app.json; curl -fsSL -m 300 -o "$N/baobaoji.apk" $REL/baobaoji.apk
CODE=$(python3 - "$N" <<'P'
import hashlib, json, sys
d = sys.argv[1]; j = json.load(open(d + "/app.json"))
if hashlib.sha256(open(d + "/baobaoji.apk", "rb").read()).hexdigest() != j["sha256"]: sys.exit("安装包校验不通过，停止")
print(int(j["code"]))
P
)
cp -r "$SRC/server/pb_hooks" "$SRC/server/pb_migrations" "$N/"; cp "$SRC/web/day.js" "$SRC/web/grow.js" "$N/pb_hooks/"; cp -r "$SRC/web" "$N/pb_public"; mv "$N/app.json" "$N/baobaoji.apk" "$N/pb_public/"
sed -i -E "s/(src|href)=\"([a-z]+\.(js|css))\"/\1=\"\2?v=$CODE\"/g" "$N/pb_public/index.html"; chmod -R u=rwX,go=rX "$N"
id baobao &>/dev/null || useradd --system --home $APP --shell /usr/sbin/nologin baobao
[ -x $APP/pocketbase ] || install -m 755 /opt/shengxin/pocketbase $APP/pocketbase            # 用服务器上已有的同一版程序，复制一份
install -d -o baobao -g baobao -m 700 $APP/pb_data $APP/backups
[ -f $APP/env ] || { umask 077; printf 'BB_INVITE=%s\nBB_SECRET=%s\n' "$(openssl rand -hex 4)" "$(openssl rand -hex 16)" > $APP/env; umask 022; FIRST=1; }
cat > /etc/systemd/system/baobao.service <<U
[Unit]
Description=宝宝记
After=network-online.target
Wants=network-online.target
[Service]
User=baobao
WorkingDirectory=$APP
EnvironmentFile=$APP/env
ExecStart=$APP/pocketbase serve --http 127.0.0.1:$PORT --dir $APP/pb_data --migrationsDir $APP/pb_migrations --hooksDir $APP/pb_hooks --publicDir $APP/pb_public
Restart=always
RestartSec=3
MemoryMax=400M
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
ReadWritePaths=$APP/pb_data
[Install]
WantedBy=multi-user.target
U
cat > /etc/cron.daily/baobao-backup <<C
#!/bin/sh
# 数据库每天一份，留 14 天；照片另存一份，只补新的；软件里已经清掉的，副本也跟着清
tar czf $APP/backups/pb_data-\$(date +%F).tgz --exclude=pb_data/storage -C $APP pb_data
[ -d $APP/pb_data/storage ] || exit 0
mkdir -p $APP/backups/photos && cp -ru $APP/pb_data/storage/. $APP/backups/photos/
find $APP/backups -maxdepth 1 -name "pb_data-*.tgz" -mtime +14 -delete
[ -d $APP/backups/photos ] && cd $APP/backups/photos && find . -type f | while read -r f; do [ -e "$APP/pb_data/storage/\$f" ] || rm -f "\$f"; done
exit 0
C
chmod 755 /etc/cron.daily/baobao-backup
systemctl daemon-reload; systemctl stop baobao 2>/dev/null || true; mkdir -p "$OLD"; chmod 700 "$OLD"; tar czf "$OLD/pb_data.tgz" --exclude=pb_data/storage -C $APP pb_data
for d in pb_hooks pb_migrations pb_public; do [ -d "$APP/$d" ] && mv "$APP/$d" "$OLD/"; mv "$N/$d" "$APP/"; done
back() { echo "没装成，正在退回"; systemctl stop baobao || true; if [ -d "$OLD/pb_hooks" ]; then for d in pb_hooks pb_migrations pb_public; do rm -rf "${APP:?}/$d"; mv "$OLD/$d" "$APP/"; done; mv $APP/pb_data "$OLD/pb_data.bad"; tar xzf "$OLD/pb_data.tgz" -C $APP; [ -d "$OLD/pb_data.bad/storage" ] && mv "$OLD/pb_data.bad/storage" $APP/pb_data/; systemctl start baobao; fi; [ -f "${BAK:-}" ] && cp "$BAK" $CF && systemctl reload caddy; exit 1; }
systemctl enable -q baobao; systemctl start baobao; for _ in $(seq 20); do [ "$(curl -s -m 2 -o /dev/null -w '%{http_code}' http://127.0.0.1:$PORT/api/bb/me)" = 401 ] && UP=1 && break; sleep 1; done
[ "${UP:-}" ] || { journalctl -u baobao -n 25 --no-pager; back; }
for d in "$@"; do grep -q "^$d {" $CF && continue
  [ "${BAK:-}" ] || { BAK=$CF.bak-baobao-$T; cp $CF "$BAK"; }
  printf '\n%s {\n\tencode gzip\n\trequest_body {\n\t\tmax_size 25MB\n\t}\n\t@dash path /_/*\n\trespond @dash 404\n\treverse_proxy 127.0.0.1:%s\n}\n' "$d" "$PORT" >> $CF; done
if [ "${BAK:-}" ]; then caddy validate --config $CF --adapter caddyfile >/dev/null 2>&1 || back; systemctl reload caddy || back; fi
for d in "$@"; do OK=; for _ in $(seq 30); do curl -fs -m 5 "https://$d/api/health" >/dev/null && OK=1 && break; sleep 2; done; echo "https://$d ${OK:+通了}${OK:-还没通，可能证书还在申请，过一分钟再看}" | sed 's/通了1/通了/'; done
[ "$(others)" = "$O4" ] && echo "其他程序没有动过" || { echo "注意：其他程序有变化"; diff <(echo "$O4") <(others) || true; }
ls -1dt $APP/before-* | tail -n +4 | xargs -r rm -rf; echo "装好了，版本 1.1.$CODE"
[ "${FIRST:-}" ] && echo "第一个注册的人是管理员。邀请码：$(sed -n 's/^BB_INVITE=//p' $APP/env)"
exit 0
}
