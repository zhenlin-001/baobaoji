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
  D.KINDS = { milk: '喝奶', food: '辅食', poop: '大便', out: '户外', sup: '补剂', body: '身高体重', q: '想问医生', note: '其他' };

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
  // 大便性状和颜色；“没有血”“不稀”不算
  var no = function (s) { return String(s || '').replace(/干净/g, '').replace(/(没有?|无|不|未见|别)(什么|太|怎么|是|见|带|发|很)?(血丝?|红|黑|绿|白|稀|水|干|硬|软|成形|成型)+/g, ''); };
  D.form = function (s) { s = no(s); return /水样|水便|拉水|像水|拉肚子|腹泻/.test(s) ? '水样' : /稀|糊|蛋花|烂|不成形|不成型/.test(s) ? '稀糊' : /干|硬|羊粪|羊屎|颗粒|便秘/.test(s) ? '干硬' : /软/.test(s) ? '软' : /成形|成型|条状|香蕉/.test(s) ? '成形' : ''; };
  D.color = function (s) { s = no(s).replace(/黑芝麻|红薯|红枣|火龙果|奶瓣|白色(颗粒|奶瓣|小块)/g, ''); return /血|红/.test(s) ? '红' : /黑/.test(s) ? '黑' : /灰白|发白|陶土|白色/.test(s) ? '灰白' : /绿/.test(s) ? '绿' : /棕|褐|咖啡/.test(s) ? '棕' : /黄/.test(s) ? '黄' : ''; };
  // 辅食吃了多少，折成毫升：碗按家里那只碗的容量算，一勺约 10 毫升，“几口”约 20 毫升
  D.amount = function (s, bowl) {
    s = String(s || ''); bowl = bowl || 250; var t = 0, m, re = new RegExp('(小半|大半|多半|半|' + CN + ')碗(半)?|(几|两三|三四|' + CN + ')(大|小)?(口|勺)|' + CN + '\\s*(毫升|ml|ML|克|g)(?![a-z])', 'g');
    while ((m = re.exec(s))) { if (m[2] !== undefined || /碗/.test(m[0])) t += bowl * (m[1] === '小半' ? .35 : m[1] === '大半' || m[1] === '多半' ? .7 : m[1] === '半' ? .5 : (D.num(m[1]) || 0) + (m[3] ? .5 : 0)); else if (m[7]) t += /^(几|两三|三四)$/.test(m[4]) ? (m[7] === '勺' ? 30 : 20) : (D.num(m[4]) || 0) * (m[7] === '勺' ? 10 : 7); else if (m[8]) t += D.num(m[8]) || 0; }
    return t > 0 && t <= 1500 ? Math.round(t / 5) * 5 || 5 : 0;
  };
  // 体重 9.2 公斤、十八斤四两、身高七十四点五
  var DEC = '(\\d+(?:\\.\\d+)?|[零一二两三四五六七八九十百]+(?:点[零一二三四五六七八九]+)?)', dec = function (s) { var p = s.split('点'); if (p.length < 2) return D.num(s); return D.num(p[0]) + +('0.' + p[1].split('').map(function (c) { return N1[c]; }).join('')); };
  D.body = function (s) {
    var o = {}, m, rest = s;
    if ((m = s.match(new RegExp('(?:体重|重)(?:是|有|到|长到|量了|大概|约|：|:)*\\s*' + DEC + '\\s*(公斤|千克|kg|KG|Kg|斤)?(?:\\s*' + DEC + '两|半)?')))) { var v = dec(m[1]); if (m[2] === '斤') v = (v + (m[3] ? dec(m[3]) / 10 : /半$/.test(m[0]) ? .5 : 0)) / 2; else if (/半$/.test(m[0])) v += .5; o.kg = Math.round(v * 100) / 100; o.unit = !!m[2]; rest = rest.replace(m[0], ''); }
    if ((m = rest.match(new RegExp('(?:身高|身长|个子|高)(?:是|有|到|长到|量了|大概|约|：|:)*\\s*' + DEC + '\\s*(厘米|公分|cm|CM)?')))) { o.cm = Math.round(dec(m[1]) * 10) / 10; rest = rest.replace(m[0], ''); }
    if ((m = rest.match(new RegExp('头围(?:是|有|到|大概|约|：|:)*\\s*' + DEC + '\\s*(厘米|公分|cm|CM)?')))) { o.hc = Math.round(dec(m[1]) * 10) / 10; rest = rest.replace(m[0], ''); }
    if (!o.kg && !o.cm && !o.hc) return null; o.src = /儿保|体检|社康|保健/.test(s) ? '儿保' : /医院|医生/.test(s) ? '医院' : ''; o.rest = rest; return o;
  };
  D.bodyName = function (t) { return [t.kg && '体重 ' + t.kg + ' 公斤', t.cm && '身高 ' + t.cm + ' 厘米', t.hc && '头围 ' + t.hc + ' 厘米'].filter(Boolean).join('，'); };
  D.bodyWhy = function (t) { return t.kg && (t.kg < 1.5 || t.kg > 30) ? '体重 ' + t.kg + ' 公斤，对吗' : t.cm && (t.cm < 40 || t.cm > 125) ? '身高 ' + t.cm + ' 厘米，对吗' : t.hc && (t.hc < 28 || t.hc > 56) ? '头围 ' + t.hc + ' 厘米，对吗' : ''; };
  // 是在安排以后吃什么，不是在说已经吃了。拿不准时宁可不记
  D.planning = function (s) {
    s = String(s).trim(); if (/菜谱|食谱|菜单/.test(s)) return !/[吃喝做]了|吃完|刚/.test(s) || /排(一|个|下|七|7)|生成|做(一)?(个|份)/.test(s); if (/([?？]|吗|呢)$/.test(s)) return false;
    if (/(排|安排|计划|规划|搭配|制定|设计|列)(一下|个|一个|一份)?.{0,12}(辅食|吃的|吃什么|一周|这周|下周|几天|一天)/.test(s)) return true; if (/[吃喝拉做]了|吃完|喝完|刚/.test(s)) return false;
    return /^(明天|明早|明晚|后天|大后天|下周|下个?星期|下礼拜|接下来|以后)/.test(s) && /吃|喝|做|煮|蒸|辅食/.test(s) || /(这周|本周|一周|下周|这几天|这个?星期)/.test(s) && /(要|想|打算|准备|给.{0,6}(吃|做)|安排)/.test(s) && /[吃做]|顿|辅食/.test(s) || /(想|打算|准备|计划)(让|给)?.{0,6}(吃|做|喂)/.test(s) && /[顿次个]/.test(s);
  };
  // 是在问，不是在记
  D.asking = function (s) { s = String(s).trim(); return /[?？]$/.test(s) || /(吗|呢|么|没有|不|多少|几次|几天|怎么样|怎样|咋样|如何|为什么|够不够|好不好|健不健全|正不正常)[啊呀呢吧。]*$/.test(s) && /多少|几|吗|怎么样|怎样|咋样|如何|为什么|够|好不好|有没有|是不是|正常|健全|全不全|分析/.test(s) || /^(帮我|给我|麻烦)?(分析|看看|总结|评估|对比|说说)/.test(s); };

  // 说的是哪个宝宝：先认小名，再认老大老二；“两个都”是全部。返回第几个，没说返回空
  var ORD = [/老大|大宝|大的那个/, /老二|二宝|小的那个/, /老三|三宝/, /老四|四宝/], ALL = /(两|俩|三|四|几)个?(宝宝|孩子|娃|人)?都|(两|俩|三|四|几)个(宝宝|孩子|娃)|^都(喝|吃|拉|量|去|出|补|换)|一人(?=\d|[一二两三四五六七八九十半])|每人|各(喝|吃)|他俩|她俩|哥俩|姐俩|姐妹俩|兄弟俩|兄妹俩|姐弟俩/;
  D.who = function (s, kids) { var o = [], r = String(s); kids.map(function (k, i) { return [k.name, i]; }).sort(function (a, b) { return b[0].length - a[0].length; }).forEach(function (k) { if (k[0] && r.indexOf(k[0]) >= 0) { o.push(k[1]); r = r.split(k[0]).join(' '); } }); if (!o.length) ORD.forEach(function (re, i) { if (i < kids.length && re.test(r)) o.push(i); }); if (!o.length && ALL.test(r.trim())) return kids.map(function (k, i) { return i; }); return o.sort(); };
  D.anon = function (s, kids) { s = String(s); kids.forEach(function (k) { if (k.name) s = s.split(k.name).join(''); }); return s.replace(/老[大二三四]|[大二三四]宝|(两|俩|三|四|几)个(宝宝|孩子|娃|人)?都|(两|俩|三|四|几)个(宝宝|孩子|娃)|[哥姐]俩|姐妹俩|兄弟俩|兄妹俩|姐弟俩|[他她]俩|每人|一人(?=\d|[一二两三四五六七八九十半])/g, ''); };

  D.parse = function (text, today, now, sups, bowl, kids) {
    if (kids && kids.length > 1) {                                             // 几个宝宝：按标点断开，各段记住说的是谁，再分别识别
      var cur = [], g = [], any = D.body(text) || /^\s*(想问|要问|问一?下?)/.test(text); if (any) { cur = D.who(text, kids); return D.parse(D.anon(text, kids), today, now, sups, bowl).map(function (r) { r.kids = cur; return r; }); }
      String(text).split(/([，。；！,;!\n]|然后|接着|另外|还有就是)/).forEach(function (c) { var w = D.who(c, kids); if (w.length && w.join() !== cur.join()) { cur = w; g.push([cur, '']); } else if (!g.length) g.push([cur, '']); g[g.length - 1][1] += D.anon(c, kids); });
      return g.reduce(function (o, x) { return o.concat(D.parse(x[1], today, now, sups, bowl).map(function (r) { r.kids = x[0]; return r; })); }, []);
    }
    var day = today, time = now, said = false, out = [], push = function (kind, o) { var r = { kind: kind, day: day, time: time, ml: 0, mins: 0, name: '', note: '', kg: 0, cm: 0, hc: 0, form: '', color: '', grp: '', src: '', unsure: '' }; for (var k in o) r[k] = o[k]; out.push(r); };
    var wh = D.body(text), qm = String(text).match(/^\s*(?:想问|要问|问一?下?)(?:一?下)?医生[：:，,]?\s*(.+)$/); if (qm) { push('q', { name: qm[1].trim() }); return out; }
    if (wh) { text = wh.rest; (function () { var o = { kg: wh.kg || 0, cm: wh.cm || 0, hc: wh.hc || 0, src: wh.src }; o.name = D.bodyName(o); o.unsure = D.bodyWhy(o) || (o.kg > 14 && !wh.unit ? '体重 ' + o.kg + ' 是公斤吗' : ''); push('body', o); if (/昨天|前天/.test(text)) out[0].day = D.add(today, /前天/.test(text) ? -2 : -1); if (out[0].day !== today) out[0].time = ''; })(); text = text.replace(/今天|昨天|前天|去?(儿保|体检|社康|医院)(量|测|称)?了?一?下?|(量|测|称)了?一?下?/g, ''); }
    String(text).split(/[，。；！,;!\n]|然后|接着|另外|还有就是/).forEach(function (c) {
      c = c.trim(); if (!c || wh && c.length < 3) return; var m, i, prev = out[out.length - 1];
      if ((m = c.match(/前天|昨天|昨晚|今天|今早|今晚/))) { day = D.add(today, m[0] === '前天' ? -2 : /昨/.test(m[0]) ? -1 : 0); c = c.replace(/前天|昨天|今天|昨(?=晚)|今(?=早|晚)/, ''); if (day !== today && !said) time = ''; }
      if ((m = c.match(new RegExp('(半|' + CN + ')个?(半)?(小时|分钟|钟头)(?:之|以)?前')))) { time = D.hm(D.min(now) - Math.round((D.num(m[1]) + (m[3] ? .5 : 0)) * (m[4] === '分钟' ? 1 : 60))); c = c.replace(m[0], ''); said = true; }
      else if ((m = c.match(new RegExp('(凌晨|早上|早晨|早|上午|中午|下午|傍晚|晚上|晚|夜里|半夜)?\\s*' + CN + '(?:[:：](\\d{2})|点(?:钟|整)?(半|一刻|三刻|' + CN + '分?)?)')))) {
        var h = D.num(m[2]), z = m[4], mm = m[3] ? +m[3] : !z ? 0 : z === '半' ? 30 : z === '一刻' ? 15 : z === '三刻' ? 45 : D.num(z.replace('分', ''));
        if (h <= 24 && mm < 60) { if (/下午|傍晚|晚/.test(m[1] || '') && h < 12) h += 12; else if (/中午/.test(m[1] || '') && h < 11) h += 12; else if (!m[1] && h < 12 && day === today && (h + 12) * 60 + mm <= D.min(now)) h += 12; time = D.hm(h * 60 + mm); said = true; c = c.replace(m[0], ''); }
      }
      c = c.replace(/^(刚才|刚刚|刚|宝宝|宝贝|孩子|给|她|他)+/g, '').trim(); var neg = /没|不(?!知|湿|成形|成型)/.test(c), sup = D.supName(c, sups), did = false;
      if (prev && prev.kind === 'poop' && !/大便|便便|粑粑|拉屎|拉臭|拉了|臭臭|奶|喝|吃/.test(c) && (D.form(c) || D.color(c))) { prev.form = prev.form || D.form(c); prev.color = prev.color || D.color(c); prev.note = (prev.note ? prev.note + '，' : '') + c; return; }
      if (prev && prev.kind === 'food' && !prev.ml && /^(一共|大概|差不多|总共)?(吃了?|喝了?)?(大概|差不多)?(小半|大半|半|几|[一二两三四五六七八九\d]+)(大|小)?(碗|口|勺)半?(左右)?$/.test(c)) { prev.ml = D.amount(c, bowl); prev.name += (prev.name ? '，' : '') + c.replace(/^(一共|总共)?(吃了?|喝了?)/, ''); if (prev.name) prev.unsure = ''; return; }
      if (neg && prev && prev.kind === 'poop' && /血|稀|干|硬|黑|红|绿/.test(c)) { prev.note = (prev.note ? prev.note + '，' : '') + c; return; }
      if (neg) return push('note', { name: c });
      if (sup && !/奶\s*粉/.test(c)) { push('sup', { name: sup }); (c.match(/[和跟、与]/) ? sups : []).forEach(function (n) { if (n !== sup && c.replace(/\s/g, '').toUpperCase().indexOf(n.toUpperCase()) >= 0) push('sup', { name: n }); }); did = true; }
      if (/大便|便便|粑粑|拉屎|拉臭|拉了|臭臭/.test(c)) { i = (m = c.match(new RegExp(CN + '次'))) ? Math.min(6, D.num(m[1]) || 1) : 1; while (i-- > 0) push('poop', { form: D.form(c), color: D.color(c), note: D.form(c) || D.color(c) ? c : '' }); did = true; }
      if (/户外|出去|外面|散步|遛|公园|晒太阳|下楼|出门|溜达/.test(c)) { i = D.mins(c); push('out', { mins: i, unsure: i ? '' : '没说多久' }); did = true; }
      if (!did && /奶|喝|母乳|亲喂/.test(c) && !/奶粉没|酸奶|奶酪|喝(?:了)?(?:水|粥|汤)/.test(c)) {
        if (/母乳|亲喂/.test(c) && (i = D.mins(c))) push('milk', { mins: i });
        else { var l = c.match(new RegExp(CN, 'g')) || [], ns = l.map(D.num).filter(function (x) { return x >= 5; }); if (ns.length) ns.forEach(function (x) { push('milk', { ml: Math.round(x) }); }); else push('milk', { unsure: '没说喝了多少' }); } did = true;
      }
      if (!did && (m = c.match(/(?:辅食)?(?:吃了?|喂了?|喝了?|加了?)(?:了|点|一点|些|辅食)*(.+)/) || c.match(/辅食(?:是|有)?(.*)/))) { var f = m[1].replace(/^(辅食|了|点|些)+/, '').trim(); if (/药|退烧|美林|滴剂|颗粒/.test(f)) push('sup', { name: f }); else push('food', { name: f, ml: D.amount(f, bowl), unsure: f ? '' : '没说吃了什么' }); did = true; }
      if (!did && c.length > 1) push('note', { name: c });
    });
    return out;
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = D; else root.Day = D;
})(typeof window !== 'undefined' ? window : this);
