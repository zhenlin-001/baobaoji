"""测试里当一台“手机”：和 web/safe.js 用同样的办法加密。只在测试里用。"""
import base64, hashlib, hmac, json, os
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
b64 = lambda b: base64.urlsafe_b64encode(b).decode().rstrip("="); un = lambda s: base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))
def half(secret, salt, n): k = hashlib.pbkdf2_hmac("sha256", secret.encode(), salt.encode(), n, 64); return b64(k[:32]), k[32:]
passw = lambda pw, acc: half(pw, "bb-pass:" + acc, 600000); joinc = lambda c: half(c.replace("-", "").upper(), "bb-join", 200000); recc = lambda c: half(c.replace("-", "").upper(), "bb-rec", 200000)
def lock(raw, data, tag): iv = os.urandom(12); return iv + AESGCM(raw).encrypt(iv, data, tag.encode())
def opn(raw, blob, tag): return AESGCM(raw).decrypt(blob[:12], blob[12:], tag.encode())
put = lambda raw, v, tag: b64(lock(raw, json.dumps(v, ensure_ascii=False).encode(), tag)); get = lambda raw, s, tag: json.loads(opn(raw, un(s), tag))
mix = lambda raw, s: b64(hmac.new(hashlib.sha256(b"bb-mix" + raw).digest(), s.encode(), hashlib.sha256).digest())
def keys(raw, join, rec):
    j, jk = joinc(join); r, rk = recc(rec); return {"joinId": j, "joinBox": b64(lock(jk, raw, "join")), "joinCode": put(raw, join, "joinCode"), "recAuth": r, "recBox": b64(lock(rk, raw, "rec")), "recCode": put(raw, rec, "recCode")}
