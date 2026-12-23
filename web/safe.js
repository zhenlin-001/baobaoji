// 加密。家里的钥匙只存在自家人的手机里，服务器只拿到锁好的内容。
// 钥匙怎么到别的手机上：密码、家庭码、恢复码各配一把锁，锁着同一把钥匙；三样东西本身都不发给服务器。
window.Safe = (() => {
  const te = new TextEncoder(), td = new TextDecoder(), sub = crypto.subtle, S = {};
  const b64 = S.b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const un = S.un = s => { const x = atob(s.replace(/-/g, '+').replace(/_/g, '/')), o = new Uint8Array(x.length); for (let i = 0; i < o.length; i++) o[i] = x.charCodeAt(i); return o; };
  const stretch = async (secret, salt, n) => new Uint8Array(await sub.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: te.encode(salt), iterations: n }, await sub.importKey('raw', te.encode(secret), 'PBKDF2', false, ['deriveBits']), 512));
  // 前一半当登录口令或编号交给服务器，后一半留在手机里当钥匙；从前一半推不出后一半
  const half = b => ({ auth: b64(b.slice(0, 32)), key: b.slice(32) });
  S.pass = async (pw, acc) => half(await stretch(pw, 'bb-pass:' + acc, 600000)); S.join = async c => half(await stretch(S.norm(c), 'bb-join', 200000)); S.rec = async c => half(await stretch(S.norm(c), 'bb-rec', 200000));
  // 好认的 31 个字，去掉了 0、1、I、L、O
  const A = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; S.code = n => { let s = ''; while (s.length < n) for (const x of crypto.getRandomValues(new Uint8Array(n * 2))) if (x < 248 && s.length < n) s += A[x % 31]; return s; };
  S.norm = s => String(s || '').toUpperCase().replace(/[^0-9A-Z]/g, ''); S.pretty = s => S.norm(s).replace(/(.{4})(?=.)/g, '$1-'); S.fresh = () => crypto.getRandomValues(new Uint8Array(32));
  const ks = new Map(), aes = async raw => { const k = b64(raw); if (!ks.has(k)) { if (ks.size > 8) ks.clear(); ks.set(k, await sub.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])); } return ks.get(k); };
  // tag 把密文和它的位置绑在一起，换个地方就打不开
  S.lock = async (raw, bytes, tag) => { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await sub.encrypt({ name: 'AES-GCM', iv, additionalData: te.encode(tag) }, await aes(raw), bytes)), o = new Uint8Array(12 + c.length); o.set(iv); o.set(c, 12); return o; };
  S.open = async (raw, u, tag) => new Uint8Array(await sub.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12), additionalData: te.encode(tag) }, await aes(raw), u.subarray(12)));
  S.put = async (raw, v, tag) => b64(await S.lock(raw, te.encode(JSON.stringify(v)), tag)); S.get = async (raw, s, tag) => JSON.parse(td.decode(await S.open(raw, un(s), tag)));
  S.wrap = async (by, raw, tag) => b64(await S.lock(by, raw, tag)); S.unwrap = async (by, s, tag) => S.open(by, un(s), tag);
  // 提醒的编号里有内容（比如哪天奶少），搅过再给服务器，只用来认重复
  S.mix = async (raw, s) => b64(new Uint8Array(await sub.sign('HMAC', await sub.importKey('raw', await sub.digest('SHA-256', new Uint8Array([...te.encode('bb-mix'), ...raw])), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), te.encode(s))));
  // 给一家配钥匙：家庭码随时能换；恢复码也给一个
  S.keys = async (raw, rec) => { const c = S.code(12), j = await S.join(c), o = { joinId: j.auth, joinBox: await S.wrap(j.key, raw, 'join'), joinCode: await S.put(raw, c, 'joinCode') }; if (rec) { const r = S.code(20), k = await S.rec(r); Object.assign(o, { recAuth: k.auth, recBox: await S.wrap(k.key, raw, 'rec'), recCode: await S.put(raw, r, 'recCode') }); } return o; };
  return S;
})();
