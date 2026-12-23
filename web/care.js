// 提醒和小结。服务器看不懂记录，所以都在手机上算：刚记下的马上看，每天早上 8 点后看一遍前几天，到时间出一份小结。
// 家里几台手机先到先算，算好的加密后存一份，大家都能看到。
(() => {
  const C = window.Care = {}, D = Day, G = Grow, N = Net, title = (b, t) => (N.many() ? N.call_(b) + '：' : '') + t;
  const ring = (bb, l) => { const have = new Set([...N.bells, ...N.out].map(b => b.key)); for (const x of l) { const key = bb + ':' + x.key; if (have.has(key)) continue; have.add(key); N.out.push({ bb, key, code: x.code, day: x.day, level: x.level, title: x.title, text: x.text }); } };
  C.title = b => title(b.bb, b.title);
  // 便血、发白、水样便多、体重身高掉队：一记下就算
  C.now = t => { if (t.deleted || !/^(poop|body)$/.test(t.kind) || D.diff(t.day, N.today()) > 7) return; const bb = N.of(t); ring(bb, G.instant(t, N.list(bb), N.homeOf(bb))); };
  const daily = day => { for (const b of N.babies()) { const l = N.list(b.id); ring(b.id, G.daily(l, N.homeOf(b.id), day).filter(x => ![...N.bells, ...N.out].some(o => o.bb === b.id && o.code === x.code && D.diff(o.day, x.day) < (G.QUIET[x.code] || 3)))); } };
  // 小结：每周的，周一起出上一周的；每 3 天的，按固定的三天一段。问不到大模型就只给数字
  const due = day => { const n = N.fam.report; if (!n) return null; const p = n === 7 ? D.mon(day) : D.add('2026-01-05', Math.floor(D.diff('2026-01-05', day) / 3) * 3); return { n, key: `rep${n}:${p}`, a: D.add(p, -n), b: D.add(p, -1) }; };
  const report = async (r, day, last) => {
    for (const b of N.babies()) {
      const l = N.list(b.id), key = r.key + ':' + b.id; if ([...N.bells, ...N.out].some(x => x.key === b.id + ':' + r.key)) continue; const al = Object.fromEntries(N.babies().filter(x => x.name).map(x => [x.name, '宝宝'])), d = G.brief(l, N.homeOf(b.id), r.a, r.b, day, al); if (d.rec < Math.ceil(r.n * .4)) continue;
      let t = ''; if (N.ready.text) try { t = (await N.call('POST', '/api/bb/ask', { text: d.text, q: `写一份${r.n === 7 ? '这一周' : '这 ' + r.n + ' 天'}的小结：先说和前一段比有什么变化，再说吃的种类和大便，最后给下${r.n === 7 ? '周' : '几天'}的建议。` }, { timeout: 120000 })).text; } catch (e) { if (!last) throw e; }
      ring(b.id, [{ key: r.key, code: 'week', day: r.b, level: 0, title: `${G.md(r.a)}到${G.md(r.b)}小结`, text: (t ? t + '\n\n' : '') + d.lines.filter(x => !/参考|吃过的/.test(x[0])).map(x => x[0] + '：' + x[1]).join('\n') }]);
    }
  };
  const mark = (k, how = 'take') => N.call('POST', '/api/bb/mark', { k, do: how }); let on = false, wait = 0;
  C.tick = async () => {
    const day = N.today(), h = +N.now().slice(0, 2), got = N.ls.get('bb.tick') || ''; if (on || !N.me || h < 8 || h > 21 || Date.now() < wait || N.rev < 0) return; on = true;
    try {
      if (!got.includes('d' + day)) { const m = await mark('day:' + day); if (m.mine) { daily(day); if (N.pics.due && !N.bells.some(b => b.code === 'pics' && D.diff(b.day, day) < 28)) ring(N.babies()[0].id, [{ key: 'pics:' + day, code: 'pics', day, level: 1, title: `有 ${N.pics.due} 张照片快满一年`, text: '服务器上的照片存满一年会自动删掉。想留的，到“我的”里点“快满一年的照片”，存到手机。' }]); await push(); await mark('day:' + day, 'done'); } if (m.mine || m.done) N.ls.set('bb.tick', 'd' + day + (N.ls.get('bb.tick') || '').replace(/d[\d-]{10}/, '')); }
      const r = due(day); if (r && !got.includes(r.key)) { const m = await mark(r.key); if (m.mine) { try { await report(r, day, m.n >= 3); } catch (e) { await mark(r.key, 'drop'); throw e; } await push(); await mark(r.key, 'done'); } if (m.mine || m.done) N.ls.set('bb.tick', (N.ls.get('bb.tick') || '').replace(/rep.*$/, '') + r.key); }
    } catch (e) { wait = Date.now() + 15 * 60e3; } finally { on = false; }
  };
  const push = async () => { N.save(); for (let i = 0; i < 3 && N.out.length; i++) await N.sync(); }; C.reset = () => { wait = 0; };
})();
