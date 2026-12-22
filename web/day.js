// 日期小工具，外加不联网也能用的识别：没配接口或断网时，用它听懂最常说的几种话。手机和服务器共用。
(function (root) {
  var D = {}, pad = function (n) { return (n < 10 ? '0' : '') + n; }, ms = function (s) { return Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)); };
  D.pad = pad; D.WK = '日一二三四五六';
  D.str = function (t) { var d = new Date(t); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); };
  D.add = function (s, n) { return D.str(ms(s) + n * 864e5); };
  D.diff = function (a, b) { return Math.round((ms(b) - ms(a)) / 864e5); };
  D.wd = function (s) { return new Date(ms(s)).getUTCDay(); };
  D.mon = function (s) { return D.add(s, -((D.wd(s) + 6) % 7)); };                                   // 这周的周一
  D.dim = function (s) { return new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7), 0)).getUTCDate(); };
  D.addMonth = function (s, n) { var m = +s.slice(0, 4) * 12 + +s.slice(5, 7) - 1 + n; return Math.floor(m / 12) + '-' + pad(m % 12 + 1) + '-01'; };
  D.ok = function (s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && D.str(ms(s)) === s; };
  D.min = function (t) { return +t.slice(0, 2) * 60 + +t.slice(3, 5); };
  D.hm = function (m) { m = (m % 1440 + 1440) % 1440; return pad(Math.floor(m / 60)) + ':' + pad(m % 60); };
  D.KINDS = { milk: '喝奶', food: '辅食', poop: '大便', out: '户外', sup: '补剂', note: '其他' };

  // 一百五=150，一百二十=120，两百=200，九十=90
  var N1 = { 零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
  D.num = function (s) {
    if (/^\d+(\.\d+)?$/.test(s)) return +s;
    if (s === '半') return .5;
    var t = 0, r = s, m = r.match(/^([一二两三四五六七八九])百/); if (m) { t = N1[m[1]] * 100; r = r.slice(2); if (r.length === 1 && N1[r]) return t + N1[r] * 10; r = r.replace(/^零/, ''); }
    var i = r.indexOf('十'); if (i >= 0) { t += (i ? N1[r[i - 1]] : 1) * 10; r = r.slice(i + 1); }
    if (r) { if (r.length > 1 || N1[r] == null) return NaN; t += N1[r]; } return t;
  };
  var CN = '(\\d+(?:\\.\\d+)?|[零一二两三四五六七八九十百]+)';
  // 时长：一个半小时、1.5 小时、四十分钟、两小时二十分钟
  D.mins = function (s) {
    var m, t = 0, hit = false;
    if ((m = s.match(new RegExp(CN + '个半(?:小时|钟头)')))) return D.num(m[1]) * 60 + 30;
    if ((m = s.match(new RegExp('(半|' + CN + ')个?(?:小时|钟头)(半)?')))) { t += D.num(m[1]) * 60 + (m[3] ? 30 : 0); hit = true; s = s.slice(m.index + m[0].length); }
    if ((m = s.match(new RegExp(CN + '分钟?')))) { t += D.num(m[1]); hit = true; } else if ((m = s.match(/一刻钟/))) { t += 15; hit = true; }
    return hit && t > 0 ? Math.round(t) : 0;
  };
  D.supName = function (s, sups) {
    var x = s.replace(/\s/g, '').toUpperCase(), i; for (i = 0; i < sups.length; i++) if (x.indexOf(sups[i].replace(/\s/g, '').toUpperCase()) >= 0) return sups[i];
    return /维生素AD|诶地|艾迪|爱迪/.test(x) ? 'AD' : /DHA/.test(x) ? 'DHA' : /益生菌/.test(x) ? '益生菌' : /D3|D三/.test(x) ? 'D3' : '';
  };
  D.parse = function (text, today, now, sups) {
    var day = today, time = now, said = false, out = [], push = function (kind, o) { var r = { kind: kind, day: day, time: time, ml: 0, mins: 0, name: '', note: '', unsure: '' }; for (var k in o) r[k] = o[k]; out.push(r); };
    String(text).split(/[，。；！,;!\n]|然后|接着|另外|还有就是/).forEach(function (c) {
      c = c.trim(); if (!c) return; var m, i;
      if ((m = c.match(/前天|昨天|昨晚|今天|今早|今晚/))) { day = D.add(today, m[0] === '前天' ? -2 : /昨/.test(m[0]) ? -1 : 0); c = c.replace(/前天|昨天|今天|昨(?=晚)|今(?=早|晚)/, ''); if (day !== today && !said) time = ''; }
      if ((m = c.match(new RegExp('(半|' + CN + ')个?(半)?(小时|分钟|钟头)(?:之|以)?前')))) { time = D.hm(D.min(now) - Math.round((D.num(m[1]) + (m[3] ? .5 : 0)) * (m[4] === '分钟' ? 1 : 60))); c = c.replace(m[0], ''); said = true; }
      else if ((m = c.match(new RegExp('(凌晨|早上|早晨|早|上午|中午|下午|傍晚|晚上|晚|夜里|半夜)?\\s*' + CN + '(?:[:：](\\d{2})|点(?:钟|整)?(半|一刻|三刻|' + CN + '分?)?)')))) {
        var h = D.num(m[2]), z = m[4], mm = m[3] ? +m[3] : !z ? 0 : z === '半' ? 30 : z === '一刻' ? 15 : z === '三刻' ? 45 : D.num(z.replace('分', ''));
        if (h <= 24 && mm < 60) { if (/下午|傍晚|晚/.test(m[1] || '') && h < 12) h += 12; else if (/中午/.test(m[1] || '') && h < 11) h += 12; else if (!m[1] && h < 12 && day === today && (h + 12) * 60 + mm <= D.min(now)) h += 12; time = D.hm(h * 60 + mm); said = true; c = c.replace(m[0], ''); }
      }
      c = c.replace(/^(刚才|刚刚|刚|宝宝|宝贝|孩子|给|她|他)+/g, '').trim(); var no = /没|不(?!知|湿)/.test(c), sup = D.supName(c, sups), did = false;
      if (no) return push('note', { name: c });
      if (sup && !/奶\s*粉/.test(c)) { push('sup', { name: sup }); (c.match(/[和跟、与]/) ? sups : []).forEach(function (n) { if (n !== sup && c.replace(/\s/g, '').toUpperCase().indexOf(n.toUpperCase()) >= 0) push('sup', { name: n }); }); did = true; }
      if (/大便|便便|粑粑|拉屎|拉臭|拉了|臭臭/.test(c)) { i = (m = c.match(new RegExp(CN + '次'))) ? Math.min(6, D.num(m[1]) || 1) : 1; while (i-- > 0) push('poop', {}); did = true; }
      if (/户外|出去|外面|散步|遛|公园|晒太阳|下楼|出门|溜达/.test(c)) { i = D.mins(c); push('out', { mins: i, unsure: i ? '' : '没说多久' }); did = true; }
      if (!did && /奶|喝|母乳|亲喂/.test(c) && !/奶粉没|酸奶|奶酪|喝(?:了)?(?:水|粥|汤)/.test(c)) {
        if (/母乳|亲喂/.test(c) && (i = D.mins(c))) push('milk', { mins: i });
        else { var l = c.match(new RegExp(CN, 'g')) || [], ns = l.map(D.num).filter(function (x) { return x >= 5; }); if (ns.length) ns.forEach(function (x) { push('milk', { ml: Math.round(x) }); }); else push('milk', { unsure: '没说喝了多少' }); } did = true;
      }
      if (!did && (m = c.match(/(?:辅食)?(?:吃了?|喂了?|喝了?|加了?)(?:了|点|一点|些|辅食)*(.+)/) || c.match(/辅食(?:是|有)?(.*)/))) { var f = m[1].replace(/^(辅食|了|点|些)+/, '').trim(); if (/药|退烧|美林|滴剂|颗粒/.test(f)) push('sup', { name: f }); else push('food', { name: f, unsure: f ? '' : '没说吃了什么' }); did = true; }
      if (!did && c.length > 1) push('note', { name: c });
    });
    return out;
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = D; else root.Day = D;
})(typeof window !== 'undefined' ? window : this);
