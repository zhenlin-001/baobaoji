// 录音：录成 16 kHz 单声道 WAV。网页和安装包共用。
window.Voice = (() => {
  let ctx, stream, node, chunks, rate, peak, onLevel;
  const stopAll = () => { try { node && node.disconnect(); } catch { } stream && stream.getTracks().forEach(t => t.stop()); ctx && ctx.close().catch(() => { }); ctx = stream = node = null; };
  async function start(level) {
    if (!navigator.mediaDevices) throw new Error('这个浏览器不能录音，请打字');
    onLevel = level; chunks = []; peak = 0;
    let s;
    try { s = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: true, autoGainControl: true } }); }
    catch (e) { throw new Error(e.name === 'NotAllowedError' ? '没有麦克风权限，请在手机设置里允许' : '麦克风打不开'); }
    stream = s; ctx = new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') await ctx.resume().catch(() => { });
    rate = ctx.sampleRate; node = ctx.createScriptProcessor(4096, 1, 1);
    node.onaudioprocess = e => { const d = new Float32Array(e.inputBuffer.getChannelData(0)); let m = 0; for (let i = 0; i < d.length; i += 4) m = Math.max(m, Math.abs(d[i])); peak = Math.max(peak, m); chunks.push(d); onLevel && onLevel(m); };
    ctx.createMediaStreamSource(s).connect(node); node.connect(ctx.destination);
  }
  function encode(parts, from) {
    let n = 0; for (const c of parts) n += c.length;
    const all = new Float32Array(n); n = 0; for (const c of parts) { all.set(c, n); n += c.length; }
    const step = from / 16000, len = Math.floor(all.length / step), v = new DataView(new ArrayBuffer(44 + len * 2)), w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + len * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, len * 2, true);
    for (let i = 0; i < len; i++) { const a = Math.floor(i * step), b = Math.max(a + 1, Math.min(all.length, Math.floor((i + 1) * step))); let s = 0; for (let k = a; k < b; k++) s += all[k]; s = Math.max(-1, Math.min(1, s / (b - a))); v.setInt16(44 + i * 2, s * 32767, true); }
    return new Blob([v], { type: 'audio/wav' });
  }
  function stop() { const c = chunks || [], r = rate, p = peak; stopAll(); let n = 0; for (const x of c) n += x.length; if (n < r * .4) return { why: '说得太短了' }; if (p < .004) return { why: '没听到声音，看看麦克风是不是被占用' }; return { wav: encode(c, r) }; }
  // 日记：直接录成压缩的人声（一分钟约 180 到 240KB），最长 5 分钟。转文字时再从这份录音里取
  let mr, parts, t0, meter;
  const TYPES = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4', 'audio/webm'];
  async function long(level) {
    const type = window.MediaRecorder && TYPES.find(t => MediaRecorder.isTypeSupported(t)); if (!navigator.mediaDevices || !type) throw new Error('这个浏览器不能录音，请打字');
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, noiseSuppression: true, autoGainControl: true } }); } catch (e) { throw new Error(e.name === 'NotAllowedError' ? '没有麦克风权限，请在手机设置里允许' : '麦克风打不开'); }
    ctx = new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') await ctx.resume().catch(() => { }); const an = ctx.createAnalyser(), b = new Float32Array(1024); an.fftSize = 1024; ctx.createMediaStreamSource(stream).connect(an); peak = 0;
    meter = setInterval(() => { an.getFloatTimeDomainData(b); let m = 0; for (const x of b) m = Math.max(m, Math.abs(x)); peak = Math.max(peak, m); level(m, (performance.now() - t0) / 1000); }, 100);
    parts = []; mr = new MediaRecorder(stream, { mimeType: type, audioBitsPerSecond: /opus/.test(type) ? 24000 : 40000 }); mr.ondataavailable = e => e.data.size && parts.push(e.data); mr.start(5000); t0 = performance.now();
  }
  const longEnd = () => new Promise(ok => { clearInterval(meter); const r = mr, secs = Math.round((performance.now() - t0) / 1000), p = peak; mr = null; if (!r) return ok(null); r.onstop = () => { const blob = new Blob(parts, { type: r.mimeType.split(';')[0] }); stopAll(); ok({ blob, secs, mime: blob.type, quiet: p < .004 }); }; r.state === 'inactive' ? r.onstop() : r.stop(); });
  const longOff = () => { clearInterval(meter); const r = mr; mr = null; if (r && r.state !== 'inactive') { r.onstop = null; r.stop(); } stopAll(); };
  const pcm = async blob => (await new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 16000).decodeAudioData(await blob.arrayBuffer())).getChannelData(0);
  // 长录音切成一段段，每段不超过 55 秒，挑最安静的地方下刀，免得把字切断
  const pieces = d => { const R = 16000, o = []; let i = 0; while (i < d.length) { let e = Math.min(d.length, i + 55 * R); if (e < d.length) { let best = 1e9, at = e; for (let k = i + 38 * R; k + R / 4 <= i + 55 * R; k += R / 20) { let s = 0; for (let q = k; q < k + R / 4; q += 4) s += Math.abs(d[q]); if (s < best) { best = s; at = k + R / 8; } } e = Math.round(at); } if (e - i > R * .3) o.push(d.subarray(i, e)); i = e; } return o; };
  return { start, stop, cancel: () => { longOff(); }, encode, long, longEnd, pcm, pieces };
})();
