// 账号、本机数据、同步。全家共用一份记录，各人手机上都存着，断网也能看能记。发出去之前先加密，见 safe.js。
(function () {
  const ls = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); return true; } catch { return false; } } };
  const N = window.Net = { base: '', token: '', me: null, logs: new Map(), dirty: new Set(), since: '', fam: null, kid: '', key: null, rev: -1, out: [], bells: [], members: [], can: { text: false, voice: false, image: false }, owner: false, ops: false, codes: {}, pics: { n: 0, bytes: 0, max: 1, due: 0 }, dia: { write: false, fam: false }, ds: new Map(), dd: new Set(), dsince: '', dtok: '', online: true, busy: false, last: 0, on: () => { }, ls };
  const J = s => { try { return JSON.parse(s); } catch { return null; } };
  class Fail extends Error { constructor(m, code) { super(m); this.code = code; } }

  // ---------- 一家的设置，可以有几个宝宝 ----------
  // 宝宝：weeks 出生孕周，bowl 家里宝宝碗的容量。全家：ai 用不用大模型，look 照片给不给它看，report 几天一份小结
  const BABY = { id: 'a', name: '', birth: '', sex: '', weeks: 40, sups: ['AD', 'DHA'], bowl: 250 }, FAM = { std: 'cn', ai: true, look: true, report: 7 };
  const famOf = f => ({ ...FAM, ...(f || {}), babies: (f && f.babies && f.babies.length ? f.babies : [{}]).map(b => ({ ...BABY, ...b })) }); N.fam = famOf(null); N.newFam = famOf;
  N.babies = () => N.fam.babies; N.many = () => N.fam.babies.length > 1; N.baby = i => N.fam.babies.find(b => b.id === (i || N.kid)) || N.fam.babies[0]; N.homeOf = i => { const { babies, ...o } = N.fam; return { ...o, ...N.baby(i) }; }; N.call_ = i => { const b = N.baby(i), k = N.fam.babies.indexOf(b); return b.name || (N.many() ? '老' + '大二三四五六'[k] : '宝宝'); };
  Object.defineProperty(N, 'home', { get: () => N.homeOf() }); Object.defineProperty(N, 'ready', { get: () => { const on = N.fam.ai !== false; return { text: on && N.can.text, voice: on && N.can.voice, image: on && N.can.image && N.fam.look !== false }; } });
  N.pick = i => { N.kid = i; ls.set('bb.kid', i); N.on('data'); };

  // ---------- 主地址和备用地址：一个连不上就换另一个，12 小时后再回头试主地址 ----------
  const trim = b => String(b || '').replace(/\/+$/, ''), bases = [trim(window.BB_BASE), trim(window.BB_SPARE)].filter((b, i, a) => b && a.indexOf(b) === i);
  const [was, at0] = (ls.get('bb.on') || '').split(' '); N.base = bases.includes(was) && Date.now() - at0 < 12 * 3600e3 ? was : bases[0] || ''; N.bases = bases;
  const alive = async b => { const ac = new AbortController(), t = setTimeout(() => ac.abort(), 6000); try { const r = await fetch(b + '/api/health', { signal: ac.signal, cache: 'no-store' }); return (await r.json()).code === 200; } catch { return false; } finally { clearTimeout(t); } };
  let hopping;
  const hop = () => hopping || (hopping = (async () => {
    if (bases.length < 2 || await alive(N.base)) return false;
    for (const b of bases) if (b !== N.base && await alive(b)) { N.base = b; ls.set('bb.on', b === bases[0] ? null : `${b} ${Date.now()}`); live(); return true; }
    return false;
  })().finally(() => hopping = null));

  const once = async (method, path, body, o) => {
    const ac = new AbortController(), timer = setTimeout(() => ac.abort(), o.timeout || 25000), raw = body instanceof Blob || body instanceof Uint8Array;
    try {
      const r = await fetch(N.base + path, { method, signal: ac.signal, cache: 'no-store', headers: { ...(N.token && !o.anon ? { Authorization: N.token } : {}), ...(body && !raw ? { 'Content-Type': 'application/json' } : raw ? { 'Content-Type': body.type || 'application/octet-stream' } : {}) }, body: body ? raw ? body : JSON.stringify(body) : undefined });
      const j = r.status === 204 ? {} : await r.json().catch(() => null);
      if (r.status >= 502 && r.status <= 504 || r.ok && !j) throw new Fail('服务器暂时连不上', 0);
      N.online = true;
      if (r.ok) return j;
      if (r.status === 401 && N.token && !o.anon) { N.logout(); throw new Fail('登录已过期，请重新登录', 401); }
      throw new Fail(j && /[\u4e00-\u9fff]/.test(j.message || '') ? j.message : '出错了，再试一次', r.status);
    } catch (e) {
      if (e instanceof Fail) { if (!e.code) N.online = false; throw e; }
      N.online = false; throw new Fail('没连上服务器', 0);
    } finally { clearTimeout(timer); }
  };
  // 每个请求都可以放心重发：日程带着编号和修改时间，重复提交结果一样
  N.call = async (method, path, body, o = {}) => { const b = N.base; try { return await once(method, path, body, o); } catch (e) { if (e.code || N.base === b && !await hop()) throw e; return once(method, path, body, o); } };

  // ---------- 日记：和记录分开存、分开传。默认只有自己；选了谁，服务器才给谁 ----------
  const dkey = () => 'bb.diary.' + N.me.id;
  const dsave = N.dsave = () => { if (N.me) ls.set(dkey(), N.ds.size || N.dtok ? JSON.stringify({ l: [...N.ds.values()], dirty: [...N.dd], since: N.dsince, tok: N.dtok }) : null); }, dread = () => { const d = J(ls.get(dkey())) || {}; N.ds = new Map((d.l || []).map(t => [t.id, t])); N.dd = new Set(d.dirty || []); N.dsince = d.since || ''; N.dtok = d.tok || ''; };
  N.dlist = () => [...N.ds.values()].filter(t => !t.deleted).sort((a, b) => a.day < b.day ? 1 : a.day > b.day ? -1 : a.time < b.time ? 1 : a.time > b.time ? -1 : b.cu - a.cu); N.dmine = t => t.by === N.me.id;
  N.dput = t => { t.cu = Math.max(Date.now(), (t.cu || 0) + 1); N.ds.set(t.id, t); N.dd.add(t.id); dsave(); N.on('data'); soon(300); };
  N.dfresh = o => ({ id: N.id(), by: N.me.id, day: N.today(), time: N.now(), text: '', secs: 0, mime: '', bb: N.baby().id, to: [], deleted: false, cu: 0, ...o });
  const dseen = () => new Set(J(ls.get('bb.dseen')) || []); N.dnew = () => { const s = dseen(); return N.dlist().filter(t => !N.dmine(t) && !s.has(t.id)); }; N.dsee = () => { const l = N.dnew(); if (l.length) ls.set('bb.dseen', JSON.stringify([...dseen(), ...l.map(t => t.id)].slice(-500))); };
  const syncD = async () => {
    const uid = N.me.id, sent = [...N.dd].map(i => N.ds.get(i)).filter(Boolean).slice(0, 100), stamp = new Map(sent.map(t => [t.id, t.cu]));
    const push = await Promise.all(sent.map(async ({ id, cu, to, deleted, by, ...o }) => ({ id, cu, gone: !!deleted, to: deleted ? [] : to, data: deleted ? '' : await Safe.put(N.key, o, 'diary:' + id) }))), j = await N.call('POST', '/api/bb/d', { since: N.dsince, push }, { timeout: 60000 }); if (!N.me || N.me.id !== uid) return;
    for (const [i, cu] of stamp) if ((N.ds.get(i) || {}).cu === cu) N.dd.delete(i); const ids = new Set(j.ids), was = new Set(N.ds.keys());
    for (const r of j.rows) { const o = N.ds.get(r.id); if (o && N.dd.has(r.id) && o.cu > r.cu) continue; if (r.gone) { N.ds.delete(r.id); continue; } try { N.ds.set(r.id, { text: '', secs: 0, day: '', time: '', bb: 'a', ...await Safe.get(N.key, r.data, 'diary:' + r.id), id: r.id, by: r.by, cu: r.cu, to: r.to || [], deleted: false }); } catch { } }
    for (const i of [...N.ds.keys()]) if (!ids.has(i) && !N.dd.has(i)) N.ds.delete(i);          // 对方收回了，手机上也不留
    N.dsince = j.at; N.dtok = j.dn; dsave(); const neu = N.dnew().filter(t => !was.has(t.id)); if (neu.length && N.heardD) N.heardD(neu);
  };

  // ---------- 本机数据 ----------
  const key = () => 'bb.data.' + N.me.id, bc = typeof BroadcastChannel === 'function' ? new BroadcastChannel('bb') : null;
  let saving;
  const write = () => { clearTimeout(saving); saving = null; if (!N.me) return; if (!ls.set(key(), JSON.stringify({ v: 2, logs: [...N.logs.values()], dirty: [...N.dirty], since: N.since, fam: N.fam, rev: N.rev, members: N.members, can: N.can, owner: N.owner, ops: N.ops, pics: N.pics, dia: N.dia, bells: N.bells, out: N.out }))) N.full = true; bc && bc.postMessage('data'); };
  const save = N.save = () => { saving = saving || setTimeout(write, 120); };
  const read = merge => {
    const d = J(ls.get(key())) || {}, old = d.logs && d.v !== 2;                   // 1.x 留在手机里的：没传上去的那几条要带过来，其他重新取
    if (!merge) { N.logs = new Map(); N.dirty = new Set(); N.out = []; }
    for (const t of d.logs || []) { if (old && !(d.dirty || []).includes(t.id)) continue; const o = N.logs.get(t.id); if (!o || t.cu >= o.cu) N.logs.set(t.id, t); }
    (d.dirty || []).forEach(i => N.dirty.add(i)); if (old) return dread(); if (!merge) N.since = d.since || '';
    if (d.out) { const h = new Set(N.out.map(x => x.key)); N.out.push(...d.out.filter(x => !h.has(x.key))); } if (d.bells) N.bells = d.bells; if (d.fam) { N.fam = famOf(d.fam); N.rev = d.rev; N.members = d.members || []; N.can = d.can || N.can; N.owner = !!d.owner; N.ops = !!d.ops; N.pics = d.pics || N.pics; N.dia = d.dia || N.dia; }
    dread();
  };
  if (bc) bc.onmessage = e => { if (e.data === 'auth') { boot(); N.on('auth'); } else if (N.me) { read(true); N.on('data'); } };
  window.addEventListener('pagehide', () => saving && write());

  // 有令牌没钥匙，说明是从 1.x 升上来的，要重新登录一次，用密码把钥匙配好
  const boot = () => { const a = J(ls.get('bb.auth')); N.token = N.me = N.key = null; N.kid = ls.get('bb.kid') || ''; if (!a) return; if (!a.key) { N.was = a.me && a.me.email ? a.me.email.replace(/@bb\.local$/, '') : ''; return; } N.token = a.token; N.me = a.me; N.key = Safe.un(a.key); read(); };
  const enter = (j, raw) => { const r = j.record; N.token = j.token; N.me = { id: r.id, name: N.me && N.me.id === r.id ? N.me.name : '', email: r.email }; if (raw) { N.key = raw; read(); } ls.set('bb.auth', JSON.stringify({ token: N.token, me: N.me, key: Safe.b64(N.key) })); };
  const acc = a => { a = a.trim().toLowerCase(); return a.includes('@') ? a : a + '@bb.local'; }, post = (p, b, o) => N.call('POST', '/api/bb/' + p, b, o), anon = { anon: true };
  N.account = () => N.me ? N.me.email.replace(/@bb\.local$/, '') : '';
  const auth = async (id, pw) => { try { return await N.call('POST', '/api/collections/users/auth-with-password', { identity: id, password: pw }, anon); } catch (e) { throw e.code === 400 ? new Fail('手机号或密码不对', 400) : e.code === 429 ? new Fail('试得太快了，等几秒再试', 429) : e; } };
  const done = async (j, raw) => { enter(j, raw); write(); N.was = ''; await N.info(); bc && bc.postMessage('auth'); start(); N.on('auth'); };
  const weak = (pw, a) => { if (pw.length < 8) throw new Fail('密码至少 8 位', 400); if (/^(.)\1+$/.test(pw) || '01234567890123456789'.includes(pw) || '98765432109876543210'.includes(pw) || a && a.includes(pw) || /^(password|qwerty|abc123)/i.test(pw)) throw new Fail('这个密码太好猜了，换一个', 400); };
  const openBy = async (code, kind) => { const k = await Safe[kind](code); return { k, raw: async box => { try { return await Safe.unwrap(k.key, box, kind); } catch { throw new Fail(kind === 'join' ? '家庭码不对' : '恢复码不对', 403); } } }; };
  // code：只有 1.x 升级上来、又不是管理员的人才需要，用来拿到家里的钥匙
  N.login = async (a, pw, code) => {
    const id = acc(a), v = (await post('kdf', { email: id }, anon)).v, s = await Safe.pass(pw, id);
    if (v === 2) { const j = await auth(id, s.auth); let raw; try { raw = await Safe.unwrap(s.key, j.record.box, 'pass'); } catch { throw new Fail('钥匙打不开，用恢复码重设一次密码', 403); } return done(j, raw); }
    const j = await auth(id, pw), as = (m, p, b) => { N.token = j.token; return N.call(m, p, b).finally(() => N.token = null); }, me = await as('GET', '/api/bb/me'), nm = j.record.name || '家长';
    if (!me.owner) {
      if (!me.keyed) throw new Fail('先让管理员更新到新版并登录一次，再来', 403); if (!code) throw Object.assign(new Fail('软件升级了，填一次家庭码。让管理员在“我的”里看', 400), { need: 'code' });
      const o = await openBy(code, 'join'), raw = await o.raw((await post('join', { id: o.k.auth }, anon)).box); await as('POST', '/api/bb/self', { do: 'password', old: pw, password: s.auth, box: await Safe.wrap(s.key, raw, 'pass'), nick: await Safe.put(raw, nm, 'nick') }); return done(await auth(id, s.auth), raw);
    }
    const old = await as('GET', '/api/bb/old'), raw = Safe.fresh(), h = old.home || {}, { std, look, report, ...b } = h, f = famOf({ ...(std ? { std } : {}), ...(look === false ? { look } : {}), ...(report != null ? { report } : {}), babies: [{ ...b, id: 'a' }] });
    await as('POST', '/api/bb/fam', { do: 'setup', old: pw, password: s.auth, box: await Safe.wrap(s.key, raw, 'pass'), nick: await Safe.put(raw, nm, 'nick'), home: await Safe.put(raw, f, 'home'), keys: await Safe.keys(raw, true) }); await done(await auth(id, s.auth), raw); N.first = true; N.on('data');
  };
  // 开通码新建一家，家庭码加入一家：看长短就知道是哪种
  N.register = async (code, name, a, pw) => {
    const id = acc(a), c = Safe.norm(code), nick = name.trim().slice(0, 12); if (!nick) throw new Fail('写一下宝宝怎么叫你', 400); weak(pw, a.trim()); const s = await Safe.pass(pw, id), b = { email: id, password: s.auth }; let raw;
    if (c.length === 12) { const o = await openBy(c, 'join'); raw = await o.raw((await post('join', { id: o.k.auth }, anon)).box); b.join = o.k.auth; } else { raw = Safe.fresh(); b.code = c; b.keys = await Safe.keys(raw, true); b.home = await Safe.put(raw, famOf(null), 'home'); }
    await post('register', { ...b, nick: await Safe.put(raw, nick, 'nick'), box: await Safe.wrap(s.key, raw, 'pass') }, anon); await done(await auth(id, s.auth), raw); if (!b.join) { N.first = true; N.on('data'); }
  };
  N.recover = async (a, code, pw) => { const id = acc(a); weak(pw, a.trim()); const o = await openBy(code, 'rec'), raw = await o.raw((await post('recover', { email: id, rec: o.k.auth }, anon)).box), s = await Safe.pass(pw, id); await post('recover', { email: id, rec: o.k.auth, password: s.auth, box: await Safe.wrap(s.key, raw, 'pass') }, anon); await done(await auth(id, s.auth), raw); };
  N.logout = () => { stop(); N.gone = N.me && N.me.id; if (N.me && !N.dirty.size) { clearTimeout(saving); saving = null; ls.set(key(), null); } if (N.me && !N.dd.size) ls.set(dkey(), null);      // 退出或被移除后，手机上不留记录；还没传上去的先留着
    N.token = N.me = N.key = null; N.logs = new Map(); N.dirty = new Set(); N.out = []; N.since = ''; N.bells = []; N.members = []; N.fam = famOf(null); N.rev = -1; N.owner = N.ops = false; N.codes = {}; N.dia = { write: false, fam: false }; N.ds = new Map(); N.dd = new Set(); N.dsince = N.dtok = ''; if (N.gone) ls.set('bb.menu.' + N.gone, null); ['bb.dseen', 'bb.seen', 'bb.told', 'bb.tick', 'bb.auth', 'bb.kid'].forEach(k => ls.set(k, null)); P.wipe(); bc && bc.postMessage('auth'); N.on('auth'); };
  N.rename = async n => { n = n.trim().slice(0, 12); if (!n) throw new Fail('称呼不能空', 400); await post('self', { do: 'nick', nick: await Safe.put(N.key, n, 'nick') }); return N.info(); };
  N.password = async (old, pw) => { const id = N.me.email; weak(pw, N.account()); const o = await Safe.pass(old, id), s = await Safe.pass(pw, id); await post('self', { do: 'password', old: o.auth, password: s.auth, box: await Safe.wrap(s.key, N.key, 'pass') }); enter(await auth(id, s.auth)); start(); };
  N.member = async (m, what, v) => { const b = { id: m.id, do: what }; if (what === 'nick') b.nick = await Safe.put(N.key, v.trim().slice(0, 12), 'nick'); if (what === 'password') { weak(v, m.acc); const s = await Safe.pass(v, acc(m.acc)); b.password = s.auth; b.box = await Safe.wrap(s.key, N.key, 'pass'); } if (what === 'diary') b.on = v; await post('member', b); return N.info(); };
  N.newCode = async rec => { await post('fam', { do: 'codes', keys: await Safe.keys(N.key, rec) }); return N.info(); };
  N.saveFam = async f => {
    f = famOf(f); for (const b of f.babies) { b.name = b.name.trim().slice(0, 20); if (b.birth && !Day.ok(b.birth)) throw new Fail('生日格式不对', 400); b.weeks = Math.round(+b.weeks) || 40; b.bowl = Math.round(+b.bowl) || 250; if (b.weeks < 22 || b.weeks > 43) throw new Fail('出生孕周填 22 到 43 之间的数', 400); if (b.bowl < 50 || b.bowl > 800) throw new Fail('碗的容量填 50 到 800 毫升', 400); b.avoid = String(b.avoid || '').trim().slice(0, 100); b.sups = b.sups.map(x => x.trim().slice(0, 20)).filter((x, i, a) => x && a.indexOf(x) === i).slice(0, 20); }
    if (f.babies.length > 1) { const ns = f.babies.map(b => b.name); if (ns.some(n => !n) || new Set(ns).size < ns.length) throw new Fail('不止一个宝宝时，每个都要有自己的小名', 400); }
    try { const j = await post('fam', { do: 'home', rev: N.rev, home: await Safe.put(N.key, f, 'home') }); N.fam = f; N.rev = j.rev; save(); } catch (e) { if (e.code === 409) await N.info().catch(() => { }); throw e; } N.on('data');
  };
  // 1.x 存在服务器上的明文：取回来，加密传上去，核对够数后让服务器删掉
  N.move = async () => {
    const d = await N.call('GET', '/api/bb/old'), who = Object.fromEntries(N.members.map(m => [m.id, m.name])); for (const t of d.logs) if (!N.logs.has(t.id)) { N.logs.set(t.id, { ...t, who: who[t.by] || t.who, bb: 'a', said: t.said || '', deleted: false }); N.dirty.add(t.id); }
    N.out.push(...d.bells.map(b => ({ ...b, bb: 'a', key: 'old:' + b.key }))); save(); const used = new Set(d.logs.flatMap(t => (t.pic || '').split(',').filter(Boolean)));
    for (const id of d.pics) if (used.has(id)) { const r = await fetch(`${N.base}/api/bb/old/${id}`, { headers: { Authorization: N.token } }); if (!r.ok) throw new Fail('旧照片没取到，稍后会再试', 0); await send(id, await P.shrink(await r.blob())); }
    for (let i = 0; i < 6 && (N.dirty.size || N.out.length); i++) await N.sync(); await post('old', {}); await N.info();
  };

  // ---------- 照片 ----------
  // 拍完先缩小（顺带去掉拍摄地点），存进手机里的待传箱，传上去再删；看过的只留在内存里
  const seen = new Map(), P = N.pic = {}; let dbp;
  const db = () => dbp || (dbp = new Promise((ok, no) => { const r = indexedDB.open('bb-pics', 1); r.onupgradeneeded = () => r.result.createObjectStore('out', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => { dbp = null; no(r.error); }; }));
  const box = async (mode, f) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction('out', mode), q = f(t.objectStore('out')); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error); }); };
  const url = (id, b) => { if (!seen.has(id)) seen.set(id, URL.createObjectURL(b)); if (seen.size > 60) { const [k, u] = seen.entries().next().value; URL.revokeObjectURL(u); seen.delete(k); } return seen.get(id); };
  // big：给 AI 看的，字小的表格要清楚一点；看完就丢。存下来的是小的
  P.shrink = async (file, big) => {
    const img = new Image(), src = URL.createObjectURL(file);                    // 用图片元素读：旧手机也认，横竖方向会自动摆正
    try { await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = src; }); } catch { URL.revokeObjectURL(src); throw new Error('这张照片打不开，换一张试试'); }
    const jpg = (L, q) => { const k = Math.min(1, L / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('这张照片打不开，换一张试试')), 'image/jpeg', q)); };
    try { if (big) { let b = await jpg(1900, .8); if (b.size > 1.6e6) b = await jpg(1600, .7); return b; } let b = await jpg(1280, .74); if (b.size > 160 * 1024) b = await jpg(1280, .6); if (b.size > 200 * 1024) b = await jpg(1024, .55); return b; } finally { URL.revokeObjectURL(src); }          // 一般在 100 到 150KB
  };
  P.add = async file => { const blob = await P.shrink(file), big = N.ready.image ? await P.shrink(file, true) : null, id = N.id(); url(id, blob); await box('readwrite', s => s.put({ id, blob, big, day: N.today(), uid: N.me.id })); return id; };
  const send = async (id, blob) => N.call('POST', `/api/bb/shot/${id}`, await Safe.lock(N.key, new Uint8Array(await blob.arrayBuffer()), 'pic:' + id), { timeout: 60000 }), up = async x => { await send(x.id, x.blob); await box('readwrite', s => s.delete(x.id)); };
  P.look = async id => { const x = await box('readonly', s => s.get(id)); if (!x) return { see: null }; const [j] = await Promise.all([N.call('POST', '/api/bb/look?v=2', x.big || x.blob, { timeout: 90000 }), up(x).catch(() => { })]); return j; };        // 看一眼的是原图，存下来的是加密的
  P.flush = async () => { let l = []; try { l = await box('readonly', s => s.getAll()); } catch { return; } for (const x of l) if (N.me && !x.voice && x.uid === N.me.id && !P.busy) try { await up(x); } catch (e) { if (!e.code) throw e; if (e.code === 507) { N.picFull = e.message; return; } if (e.code === 400) await box('readwrite', s => s.delete(x.id)); } N.picFull = ''; };
  P.drop = id => box('readwrite', s => s.delete(id)).catch(() => { });
  P.url = async id => {
    if (seen.has(id)) return seen.get(id); const x = await box('readonly', s => s.get(id)).catch(() => null); if (x) return url(id, x.blob);
    let r; for (const b of [N.base, ...N.bases.filter(q => q !== N.base)]) try { r = await fetch(`${b}/api/bb/shot/${id}`, { headers: { Authorization: N.token } }); break; } catch { } if (!r || !r.ok) throw new Error(r ? '照片找不到了，满一年的会自动删掉' : '没连上服务器，照片看不了'); let b; try { b = await Safe.open(N.key, new Uint8Array(await r.arrayBuffer()), 'pic:' + id); } catch { throw new Error('这张照片打不开'); } return url(id, new Blob([b], { type: 'image/jpeg' }));
  };
  // 日记的录音：先存在手机里，日记传上去以后再传；要听时取回来解开
  const V = N.voice = { keep: (id, blob) => box('readwrite', s => s.put({ id, blob, voice: true, uid: N.me.id })), local: async id => { const x = await box('readonly', s => s.get(id)).catch(() => null); return x && x.voice ? x.blob : null; }, drop: id => P.drop(id) };
  V.flush = async () => { let l = []; try { l = (await box('readonly', s => s.getAll())).filter(x => x.voice); } catch { return; } for (const x of l) if (N.me && x.uid === N.me.id && !N.dd.has(x.id)) { if (!N.ds.has(x.id)) { await P.drop(x.id); continue; } try { await N.call('POST', '/api/bb/voice/' + x.id, await Safe.lock(N.key, new Uint8Array(await x.blob.arrayBuffer()), 'voice:' + x.id), { timeout: 90000 }); await P.drop(x.id); } catch (e) { if (!e.code) throw e; V.why = e.message; } } };
  V.get = async t => { const b = await V.local(t.id); if (b) return b; let r; try { r = await fetch(`${N.base}/api/bb/voice/${t.id}`, { headers: { Authorization: N.token } }); } catch { throw new Error('没连上服务器，录音听不了'); } if (!r.ok) throw new Error('录音还没传上来，或者已经删了'); try { return new Blob([await Safe.open(N.key, new Uint8Array(await r.arrayBuffer()), 'voice:' + t.id)], { type: t.mime || 'audio/webm' }); } catch { throw new Error('这段录音打不开'); } };
  // 转成文字：切段去听，拼起来再加标点。tell 报告进度
  V.text = async (blob, tell = () => { }) => { const ps = Voice.pieces(await Voice.pcm(blob)); let s = ''; for (let i = 0; i < ps.length; i++) { tell(i, ps.length); const j = await N.call('POST', '/api/bb/hear', Voice.encode([ps[i]], 16000), { timeout: 90000 }); s += j.text || ''; } if (!s.trim()) return ''; if (!N.ready.text) return s; tell(ps.length, ps.length); return (await N.call('POST', '/api/bb/tidy', { text: s }, { timeout: 90000 })).text; };
  P.wipe = () => { for (const u of seen.values()) URL.revokeObjectURL(u); seen.clear(); };

  // ---------- 改动和同步 ----------
  N.id = () => { const a = 'abcdefghijklmnopqrstuvwxyz0123456789', r = crypto.getRandomValues(new Uint8Array(15)); return [...r].map(x => a[x % 36]).join(''); };
  N.put = (...list) => { for (const t of list) { t.cu = Math.max(Date.now(), (t.cu || 0) + 1); N.logs.set(t.id, t); N.dirty.add(t.id); } for (const t of list) try { Care.now(t); } catch { } save(); N.on('data'); soon(500); };
  // 默认只看当前这个宝宝；没写是谁的，算第一个
  N.of = t => N.fam.babies.some(b => b.id === t.bb) ? t.bb : N.fam.babies[0].id; N.all = () => [...N.logs.values()].filter(t => !t.deleted && t.kind !== 'menu');          // 菜谱不是记录，任何统计、列表、问答都看不到它
  N.list = i => { const l = N.all(); if (!N.many()) return l; const k = N.baby(i).id; return l.filter(t => N.of(t) === k); };
  const pack = async t => { const { id, cu, deleted, ...o } = t; return { id, cu, gone: !!deleted, pic: deleted ? '' : t.pic || '', data: deleted ? '' : await Safe.put(N.key, o, 'row:' + id) }; }, BLANK = { kind: 'note', day: '', time: '', ml: 0, mins: 0, name: '', note: '', kg: 0, cm: 0, hc: 0, form: '', color: '', grp: '', src: '', pic: '', said: '', by: '', who: '', bb: 'a' };
  const unpack = async r => { if (r.gone) return { id: r.id, cu: r.cu, deleted: true }; try { return { ...BLANK, ...await Safe.get(N.key, r.data, 'row:' + r.id), id: r.id, cu: r.cu, deleted: false }; } catch { return null; } }, bell = async r => { try { const o = await Safe.get(N.key, r.data, 'ring:' + r.k); return { ...o, id: r.id, s: r.at, at: o.at || r.at }; } catch { return null; } };
  let timer, running; const soon = ms => { clearTimeout(timer); timer = setTimeout(() => N.sync().catch(() => { }), ms); };
  N.sync = () => !N.me ? Promise.resolve() : running || (running = (async () => {      // 没登录不能占住 running，否则登录后再也不同步
    N.busy = true; N.on('state');
    try {
      const uid = N.me.id, sent = [...N.dirty].map(i => N.logs.get(i)).filter(Boolean).slice(0, 1500), stamp = new Map(sent.map(t => [t.id, t.cu])), out = N.out.slice(0, 80);
      await P.flush();
      const push = await Promise.all(sent.map(pack)), ring = await Promise.all(out.map(async o => { const k = await Safe.mix(N.key, o.key); return { k, data: await Safe.put(N.key, o, 'ring:' + k) }; })), top = N.bells.reduce((m, b) => b.s > m ? b.s : m, '');
      const j = await N.call('POST', '/api/bb/s', { since: N.since, push, ring, rings: top }, { timeout: 60000 }); if (!N.me || N.me.id !== uid) return soon(100);
      const got = (await Promise.all(j.rows.map(unpack))).filter(Boolean), bs = (await Promise.all(j.rings.map(bell))).filter(Boolean); if (!N.me || N.me.id !== uid) return soon(100);
      for (const [i, cu] of stamp) if ((N.logs.get(i) || {}).cu === cu) N.dirty.delete(i); N.out = N.out.filter(o => !out.includes(o));
      for (const t of got) { const o = N.logs.get(t.id); if (o && N.dirty.has(t.id) && o.cu > t.cu) continue; t.deleted ? N.logs.delete(t.id) : N.logs.set(t.id, t); }
      for (const [i, t] of N.logs) if (t.deleted && !N.dirty.has(i)) N.logs.delete(i);
      if (bs.length) { const have = new Set(N.bells.map(b => b.id)), neu = bs.filter(b => !have.has(b.id)); N.bells = [...neu, ...N.bells].sort((a, b) => a.at < b.at ? 1 : -1).slice(0, 100); if (neu.length && N.heard) N.heard(neu); }
      N.since = j.at; N.last = Date.now(); if (j.rev !== N.rev) N.info().catch(() => { }); save(); if (N.dd.size || (j.dn || '') !== N.dtok) await syncD(); await V.flush(); if (N.dirty.size || N.out.length) soon(300); else Care.tick().catch(() => { });
    } finally { N.busy = false; running = null; N.on(N.online ? 'data' : 'state'); }
  })());
  N.info = async () => {
    const j = await N.call('GET', '/api/bb/me'), open = async (s, tag, d) => { try { return s ? await Safe.get(N.key, s, tag) : d; } catch { return d; } }; if (!N.me) return;
    N.can = j.ready; N.owner = j.owner; N.ops = j.ops; N.pics = j.pics; N.old = j.old; N.dia = { write: !!j.diary, fam: !!j.dfam }; N.members = await Promise.all(j.members.map(async m => ({ id: m.id, owner: m.owner, acc: m.acc, diary: m.diary, name: await open(m.nick, 'nick', m.name || '家人') }))); N.codes = { join: await open(j.codes.join, 'joinCode', ''), rec: await open(j.codes.rec, 'recCode', '') };
    const h = await open(j.home, 'home', null); if (h) { N.fam = famOf(h); N.rev = j.rev; } const me = N.members.find(m => m.id === N.me.id); if (me && me.name !== N.me.name) { N.me.name = me.name; ls.set('bb.auth', JSON.stringify({ token: N.token, me: N.me, key: Safe.b64(N.key) })); }
    save(); N.on('data'); if (N.old && !N.moving) { N.moving = true; N.move().then(() => N.on('data'), () => { }).finally(() => N.moving = false); }
  };
  let es, tick;
  const live = () => {
    if (es) es.close(); es = null; if (!N.me || typeof EventSource !== 'function') return;
    es = new EventSource(N.base + '/api/realtime');
    es.addEventListener('PB_CONNECT', e => { N.call('POST', '/api/realtime', { clientId: J(e.data).clientId, subscriptions: ['rows/*', 'rings/*', 'diary/*'] }).then(() => soon(100), () => { }); });
    ['rows/*', 'rings/*', 'diary/*'].forEach(k => es.addEventListener(k, () => soon(250)));
  };
  const stop = () => { if (es) es.close(); es = null; clearInterval(tick); clearTimeout(timer); };
  const start = N.start = () => {
    if (!N.me) return; stop(); live(); soon(0); N.info().catch(() => { });
    tick = setInterval(() => document.visibilityState !== 'hidden' && soon(0), 60000);
    const t = J(atob((N.token.split('.')[1] || '').replace(/-/g, '+').replace(/_/g, '/') || 'e30=')) || {};
    N.call('POST', '/api/collections/users/auth-refresh').then(j => { if (!N.me) return; if (t.exp * 1000 - Date.now() > 330 * 864e5) j.token = N.token; enter(j); save(); }, () => { });
  };
  window.addEventListener('online', () => soon(200)); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') soon(100); });
  boot();

  // ---------- 一周菜谱：定下来的跟记录一样加密同步，没定的只在自己手机里 ----------
  // wk 从哪天开始，days 七天，want 说好要几顿的，ask 说过的要求，at 什么时候定的
  N.menus = i => { const k = N.baby(i).id; return [...N.logs.values()].filter(t => t.kind === 'menu' && !t.deleted && N.of(t) === k && Array.isArray(t.days)).sort((a, b) => b.at - a.at); }; N.menuOn = (day, i) => N.menus(i).find(t => t.wk <= day && day <= Day.add(t.wk, 6)) || null;
  const mk = () => 'bb.menu.' + N.me.id; N.draft = i => { if (!N.me) return null; const d = J(ls.get(mk())), k = N.baby(i).id; return d && d[k] || null; }; N.setDraft = (m, i) => { const k = m ? N.of(m) : N.baby(i).id, d = J(ls.get(mk())) || {}; if (m) d[k] = m; else delete d[k]; ls.set(mk(), Object.keys(d).length ? JSON.stringify(d) : null); };
  // 谁能定：管理员点过名的按点名；没点过，就是管理员和叫爸爸、妈妈的人
  N.chef = i => { const l = N.fam.chefs, m = N.members.find(x => x.id === (i || (N.me || {}).id)); return !!m && (Array.isArray(l) ? l.includes(m.id) : !!m.owner || /^(宝|老|孩子)?[爸妈]/.test(m.name)); };
  N.menuAsk = async (q, o) => {
    const b = N.baby(o.bb), h = N.homeOf(b.id), t = N.today(), ag = Grow.age(h, t), g = Grow.guide(ag.m), r = Grow.recentFood(N.list(b.id), t), hide = s => b.name ? String(s).split(b.name).join('宝宝') : s, ate = r.days >= 14 ? r.names.join('、') : '';
    if (ag.m < 0) throw new Fail('先在“我的”里填上宝宝生日，菜谱要按月龄排', 400); if (ag.m < 6) throw new Fail('满 6 个月以后再排辅食', 400);
    const facts = `宝宝 ${Grow.ageText(ag.m)}。这个月龄：辅食每天 ${g.meal}，每天至少 4 类${g.each ? '；' + g.each : ''}${g.feel ? '；粗细：' + g.feel : ''}。${r.ml ? `最近每次大约吃 ${r.ml} 毫升。` : ''}从 ${Grow.md(o.wk)} 周${Day.WK[Day.wd(o.wk)]} 开始排 7 天，第 1 天就是这天。`;
    const j = await N.call('POST', '/api/bb/menu', { q: hide(q), ask: (o.ask || []).map(hide), m: ag.m, facts: hide(facts), avoid: b.avoid || '', ate, n: o.n, wd: Day.wd(o.wk), prev: o.prev, only: o.only }, { timeout: 280000 }); return { ...j, ate };
  };
  N.hear = async wav => (await N.call('POST', '/api/bb/hear?for=ask', wav, { timeout: 90000 })).text || '';

  // ---------- 一句话变记录 ----------
  N.today = () => { const d = new Date(); return `${d.getFullYear()}-${Day.pad(d.getMonth() + 1)}-${Day.pad(d.getDate())}`; };
  N.now = () => { const d = new Date(); return Day.pad(d.getHours()) + ':' + Day.pad(d.getMinutes()); };
  const kids = () => N.many() ? N.babies() : null, ctx = () => ({ sups: [...new Set(N.babies().flatMap(b => b.sups))], bowl: N.home.bowl, kids: N.many() ? N.babies().map(b => b.name) : [] });
  const local = text => { const plan = Day.planning(text), items = plan || Day.asking(text) ? [] : Day.parse(text, N.today(), N.now(), ctx().sups, N.home.bowl, kids()); return { said: text, items, other: items.length ? '' : plan ? 'plan' : Day.asking(text) ? 'ask' : 'none' }; };
  // 听出是哪个宝宝：几个宝宝各记一条；没说是谁的，先不记，问一声
  const split = j => { if (!j.items) return local(j.said); const l = N.babies(); j.items = j.items.flatMap(({ kids: k, ...o }) => !N.many() ? [{ ...o, bb: l[0].id }] : k && k.length ? k.map(i => ({ ...o, bb: l[i].id })) : [{ ...o, bb: '' }]); return j; };
  N.say = async x => {
    const day = N.today(), now = N.now(), c = ctx();
    if (typeof x !== 'string') { const h = new TextEncoder().encode(JSON.stringify({ day, now, ctx: c })), w = new Uint8Array(await x.arrayBuffer()), b = new Uint8Array(4 + h.length + w.length); b[0] = h.length >> 16; b[1] = h.length >> 8; b[2] = h.length; b.set(h, 4); b.set(w, 4 + h.length); const j = await N.call('POST', '/api/bb/say', b, { timeout: 90000 }); return split(j.items ? j : local(j.said)); }
    if (!N.ready.text) return split(local(x));
    try { return split(await N.call('POST', '/api/bb/say', { text: x, day, now, ctx: c }, { timeout: 60000 })); } catch (e) { if (e.code === 401) throw e; return split({ ...local(x), why: e.message }); }
  };
  // 问一问：数字在手机上算好，只把这段时间的汇总发出去；小名换成“宝宝”或“老大、老二”
  N.ask = async (q, o = {}) => {
    const t = N.today(), l = N.babies(), said = N.many() ? Day.who(q, l) : [], who = said.length ? said.map(i => l[i]) : [N.baby()], [a, b] = o.a ? [o.a, o.b] : Grow.range(q, t), al = {}; l.forEach((x, i) => { if (x.name) al[x.name] = who.length > 1 ? '老' + '大二三四五六'[i] : '宝宝'; });
    const d = who.map(x => Grow.brief(N.list(x.id), N.homeOf(x.id), a, b, t, al, who.length > 1 ? '老' + '大二三四五六'[l.indexOf(x)] : '')), many = who.length > 1, tag = (i, r) => r.map(x => [(many ? N.call_(who[i].id) + ' ' : '') + x[0], x[1]]), base = { a, b, lines: d.flatMap((x, i) => tag(i, x.lines)), grow: d.flatMap((x, i) => tag(i, x.grow)) };
    if (!N.ready.text) return { text: '', why: N.fam.ai === false ? 'AI 关着，先看下面的数' : '还没开通 AI，先看下面的数', ...base }; let ask = q; for (const n of Object.keys(al)) ask = ask.split(n).join(al[n]);
    const r = await N.call('POST', '/api/bb/ask', { q: ask, text: d.map(x => x.text).join('\n\n'), hist: o.hist || [] }, { timeout: 120000 }); if (many) l.forEach((x, i) => { r.text = r.text.split('老' + '大二三四五六'[i]).join(x.name); }); return { ...r, ...base };
  };
  N.fresh = o => ({ id: N.id(), kind: 'milk', day: N.today(), time: N.now(), ml: 0, mins: 0, name: '', note: '', kg: 0, cm: 0, hc: 0, form: '', color: '', grp: '', src: '', pic: '', said: '', by: N.me.id, who: N.me.name, bb: N.baby().id, deleted: false, cu: 0, ...o });
})();
