// 账号、本机数据、同步。全家共用一份记录，各人手机上都存着，断网也能看能记。
(function () {
  const ls = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); return true; } catch { return false; } } };
  const N = window.Net = { base: '', token: '', me: null, logs: new Map(), dirty: new Set(), since: '', home: { name: '', birth: '', sups: ['AD', 'DHA'] }, members: [], ready: { text: false, voice: false }, admin: false, invite: '', online: true, busy: false, last: 0, on: () => { }, ls };
  const J = s => { try { return JSON.parse(s); } catch { return null; } };
  class Fail extends Error { constructor(m, code) { super(m); this.code = code; } }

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
    const ac = new AbortController(), timer = setTimeout(() => ac.abort(), o.timeout || 25000), raw = body instanceof Blob || body instanceof FormData;
    try {
      const r = await fetch(N.base + path, { method, signal: ac.signal, cache: 'no-store', headers: { ...(N.token && !o.anon ? { Authorization: N.token } : {}), ...(body && !raw ? { 'Content-Type': 'application/json' } : body instanceof Blob ? { 'Content-Type': 'audio/wav' } : {}) }, body: body ? raw ? body : JSON.stringify(body) : undefined });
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

  // ---------- 本机数据 ----------
  const key = () => 'bb.data.' + N.me.id, bc = typeof BroadcastChannel === 'function' ? new BroadcastChannel('bb') : null;
  let saving;
  const write = () => { clearTimeout(saving); saving = null; if (!N.me) return; if (!ls.set(key(), JSON.stringify({ logs: [...N.logs.values()], dirty: [...N.dirty], since: N.since, home: N.home, members: N.members, ready: N.ready, admin: N.admin, invite: N.invite }))) N.full = true; bc && bc.postMessage('data'); };
  const save = () => { saving = saving || setTimeout(write, 120); };
  const read = merge => {
    const d = J(ls.get(key())) || {};
    if (!merge) { N.logs = new Map(); N.dirty = new Set(); }
    for (const t of d.logs || []) { const o = N.logs.get(t.id); if (!o || t.cu >= o.cu) N.logs.set(t.id, t); }
    (d.dirty || []).forEach(i => N.dirty.add(i)); if (!merge) N.since = d.since || '';
    if (d.home) { N.home = d.home; N.members = d.members || []; } if (d.ready) { N.ready = d.ready; N.admin = !!d.admin; N.invite = d.invite || ''; }
  };
  if (bc) bc.onmessage = e => { if (e.data === 'auth') { boot(); N.on('auth'); } else if (N.me) { read(true); N.on('data'); } };
  window.addEventListener('pagehide', () => saving && write());

  const boot = () => { const a = J(ls.get('bb.auth')); N.token = a ? a.token : ''; N.me = a ? a.me : null; if (N.me) read(); };
  const enter = (j, fresh) => {
    const r = j.record; N.token = j.token; N.me = { id: r.id, name: r.name || '', email: r.email };
    if (fresh) read();
    ls.set('bb.auth', JSON.stringify({ token: N.token, me: N.me }));
  };
  const acc = a => { a = a.trim().toLowerCase(); return a.includes('@') ? a : a + '@bb.local'; };
  N.account = () => N.me ? N.me.email.replace(/@bb\.local$/, '') : '';
  N.login = async (a, pw) => {
    let j; try { j = await N.call('POST', '/api/collections/users/auth-with-password', { identity: acc(a), password: pw }, { anon: true }); } catch (e) { throw e.code === 400 ? new Fail('账号或密码不对', 400) : e.code === 429 ? new Fail('试得太快了，等几秒再试', 429) : e; }
    enter(j, true); write(); bc && bc.postMessage('auth'); start(); N.on('auth');
  };
  N.register = async (code, name, a, pw) => { await N.call('POST', '/api/bb/register', { code, name, email: acc(a), password: pw }, { anon: true }); return N.login(a, pw); };
  N.logout = () => { stop(); if (N.me && !N.dirty.size) { clearTimeout(saving); saving = null; ls.set(key(), null); }      // 退出或被移除后，手机上不留记录；还没传上去的先留着
    N.token = ''; N.me = null; N.logs = new Map(); N.dirty = new Set(); N.since = ''; ls.set('bb.auth', null); bc && bc.postMessage('auth'); N.on('auth'); };
  N.profile = async f => { enter({ token: N.token, record: await N.call('PATCH', '/api/collections/users/records/' + N.me.id, f) }); N.on('data'); };
  N.password = async (old, pw) => { const a = N.me.email; try { await N.call('PATCH', '/api/collections/users/records/' + N.me.id, { oldPassword: old, password: pw, passwordConfirm: pw }); } catch (e) { throw e.code === 400 ? new Fail('原密码不对，或新密码不够 8 位', 400) : e; } await N.login(a, pw); };

  // ---------- 改动和同步 ----------
  N.id = () => { const a = 'abcdefghijklmnopqrstuvwxyz0123456789', r = crypto.getRandomValues(new Uint8Array(15)); return [...r].map(x => a[x % 36]).join(''); };
  N.put = (...list) => { for (const t of list) { t.cu = Math.max(Date.now(), (t.cu || 0) + 1); N.logs.set(t.id, t); N.dirty.add(t.id); } save(); N.on('data'); soon(500); };
  N.list = () => [...N.logs.values()].filter(t => !t.deleted);
  let timer, running; const soon = ms => { clearTimeout(timer); timer = setTimeout(() => N.sync().catch(() => { }), ms); };
  N.sync = () => !N.me ? Promise.resolve() : running || (running = (async () => {      // 没登录不能占住 running，否则登录后再也不同步
    N.busy = true; N.on('state');
    try {
      const uid = N.me.id, sent = [...N.dirty].map(i => N.logs.get(i)).filter(Boolean), stamp = new Map(sent.map(t => [t.id, t.cu]));
      const j = await N.call('POST', '/api/bb/sync', { since: N.since, push: sent }, { timeout: 60000 }); if (!N.me || N.me.id !== uid) return soon(100);
      for (const [i, cu] of stamp) if ((N.logs.get(i) || {}).cu === cu) N.dirty.delete(i);
      for (const t of j.logs) { const o = N.logs.get(t.id); if (o && N.dirty.has(t.id) && o.cu > t.cu) continue; t.deleted ? N.logs.delete(t.id) : N.logs.set(t.id, t); }
      for (const [i, t] of N.logs) if (t.deleted && !N.dirty.has(i)) N.logs.delete(i);
      N.since = j.at; N.last = Date.now(); save(); if (N.dirty.size) soon(300);
    } finally { N.busy = false; running = null; N.on(N.online ? 'data' : 'state'); }
  })());
  N.info = async () => { const j = await N.call('GET', '/api/bb/me'); N.ready = j.ready; N.admin = j.admin; N.invite = j.invite; N.home = j.home; N.members = j.members; save(); N.on('data'); };
  let es, tick;
  const live = () => {
    if (es) es.close(); es = null; if (!N.me || typeof EventSource !== 'function') return;
    es = new EventSource(N.base + '/api/realtime');
    es.addEventListener('PB_CONNECT', e => { N.call('POST', '/api/realtime', { clientId: J(e.data).clientId, subscriptions: ['logs/*'] }).then(() => soon(100), () => { }); });
    es.addEventListener('logs/*', () => soon(250));
  };
  const stop = () => { if (es) es.close(); es = null; clearInterval(tick); clearTimeout(timer); };
  const start = N.start = () => {
    if (!N.me) return; stop(); live(); soon(0); N.info().catch(() => { });
    tick = setInterval(() => document.visibilityState !== 'hidden' && soon(0), 60000);
    const t = J(atob((N.token.split('.')[1] || '').replace(/-/g, '+').replace(/_/g, '/') || 'e30=')) || {};
    N.call('POST', '/api/collections/users/auth-refresh').then(j => { if (t.exp * 1000 - Date.now() > 330 * 864e5) j.token = N.token; enter(j); save(); N.on('data'); }, () => { });
  };
  window.addEventListener('online', () => soon(200)); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') soon(100); });
  boot();

  // ---------- 一句话变记录 ----------
  N.today = () => { const d = new Date(); return `${d.getFullYear()}-${Day.pad(d.getMonth() + 1)}-${Day.pad(d.getDate())}`; };
  N.now = () => { const d = new Date(); return Day.pad(d.getHours()) + ':' + Day.pad(d.getMinutes()); };
  const local = text => { const items = Day.parse(text, N.today(), N.now(), N.home.sups); return { said: text, items, other: items.length ? '' : 'none' }; };
  N.say = async x => {
    const day = N.today(), now = N.now();
    if (typeof x !== 'string') { const j = await N.call('POST', `/api/bb/say?day=${day}&now=${now}`, x, { timeout: 90000 }); return j.items ? j : local(j.said); }
    if (!N.ready.text) return local(x);
    try { return await N.call('POST', '/api/bb/say', { text: x, day, now }, { timeout: 60000 }); } catch (e) { if (e.code === 401) throw e; return { ...local(x), why: e.message }; }
  };
  N.fresh = o => ({ id: N.id(), kind: 'milk', day: N.today(), time: N.now(), ml: 0, mins: 0, name: '', note: '', said: '', by: N.me.id, who: N.me.name, deleted: false, cu: 0, ...o });
})();
