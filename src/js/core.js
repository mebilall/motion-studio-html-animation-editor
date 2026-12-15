/* Motion Studio: core. Event bus, DOM helper, project store, history, persistence. */
(function (root) {
  'use strict';
  var MS = (root.MS = { version: '3.0' });
  var bus = {};

  MS.on = function (evs, fn) { evs.split(' ').forEach(function (e) { (bus[e] = bus[e] || []).push(fn); }); };
  MS.emit = function (ev, a, b) { (bus[ev] || []).slice().forEach(function (fn) { fn(a, b); }); };

  function add(el, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) c.forEach(function (x) { add(el, x); });
    else el.appendChild(c.nodeType ? c : document.createTextNode(String(c)));
  }
  MS.h = function (tag, attrs) {
    var parts = tag.split('.'), el = document.createElement(parts[0] || 'div'), k, i;
    if (parts.length > 1) el.className = parts.slice(1).join(' ');
    if (attrs) for (k in attrs) {
      var v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') el.className += (el.className ? ' ' : '') + v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  };
  MS.clear = function (el) { while (el.firstChild) el.removeChild(el.firstChild); return el; };
  MS.$ = function (s, r) { return (r || document).querySelector(s); };

  var IC = {
    cursor: 'm4 4 7 16 2.5-7L20 10.5 4 4Z', hand: 'M8 13V5.5a1.5 1.5 0 0 1 3 0V12m0-.5v-2a1.5 1.5 0 0 1 3 0V12m0-1.5a1.5 1.5 0 0 1 3 0V12m0-.5a1.5 1.5 0 0 1 3 0V16a6 6 0 0 1-6 6h-2a6 6 0 0 1-5-2.7L4.3 15a1.5 1.5 0 0 1 2.5-1.6L8 15',
    play: 'M7 4.5v15l12-7.5-12-7.5Z', plus: 'M12 5v14M5 12h14', x: 'M18 6 6 18M6 6l12 12', eye: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
    eyeOff: 'm3 3 18 18M10.6 5.1A10.6 10.6 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3 3.9M6.5 6.6A16.6 16.6 0 0 0 2 12s3.6 7 10 7a10 10 0 0 0 4.4-1',
    copy: 'M9 9h11v11H9zM5 15H4V4h11v1', trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3', undo: 'M3 7v6h6M21 17a9 9 0 0 0-15-6.7L3 13', redo: 'M21 7v6h-6M3 17a9 9 0 0 1 15-6.7L21 13',
    download: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3', layers: 'm12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5', spark: 'M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18',
    grid: 'M4 4h7v7H4zM13 4h7v7h-7zM13 13h7v7h-7zM4 13h7v7H4z', code: 'm8 6-6 6 6 6M16 6l6 6-6 6M14 4l-4 16', file: 'M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8l6 6v12a2 2 0 0 1-2 2zM14 2v6h6',
    reload: 'M3 12a9 9 0 0 1 15.5-6.3L21 8M21 3v5h-5M21 12a9 9 0 0 1-15.5 6.3L3 16M3 21v-5h5', chev: 'm9 6 6 6-6 6', clone: 'M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z',
    cube: 'm12 2 9 5v10l-9 5-9-5V7l9-5Zm0 10 9-5M12 12 3 7m9 5v10', scroll: 'M12 3v18M7 8l5-5 5 5M7 16l5 5 5-5', loop: 'M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3',
    bolt: 'M13 2 4 14h7l-1 8 9-12h-7l1-8Z', view: 'M3 7V4h3M21 7V4h-3M3 17v3h3M21 17v3h-3M8 12h8', mouse: 'M12 3a6 6 0 0 0-6 6v6a6 6 0 0 0 12 0V9a6 6 0 0 0-6-6Zm0 4v3', click: 'M9 9l10 4-4 2-2 4L9 9ZM4 4l2 2M9 2v2.5M2 9h2.5',
    link: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7', pen: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5Z',
    desktop: 'M3 4h18v12H3zM8 20h8M12 16v4', tablet: 'M6 2h12v20H6zM11 18h2', phone: 'M8 2h8v20H8zM11 18h2', fit: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
    event: 'M12 12h.01M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.6 5.6a9 9 0 0 0 0 12.8M18.4 5.6a9 9 0 0 1 0 12.8', popover: 'M4 4h16v11h-7l-4 4v-4H4z', modal: 'M3 5h18v14H3zM3 9h18M7 13h10',
    move: 'M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3M2 12h20M12 2v20', pivot: 'M12 2v6M12 16v6M2 12h6M16 12h6M12 12h.01',
    panel: 'M3 4h18v16H3zM9 4v16', sliders: 'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M16 4v4M10 10v4M18 16v4', check: 'm5 12 5 5 9-10', warn: 'M12 3 2 20h20L12 3Zm0 6v5m0 3v.5', dup: 'M8 8h12v12H8zM4 16V4h12', menu: 'M4 6h16M4 12h16M4 18h16'
  };
  MS.icon = function (name, size) {
    var s = size || 16;
    return MS.h('span.ic', { 'aria-hidden': 'true', html: '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' + (IC[name] || '') + '"/></svg>' });
  };

  MS.clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  MS.fmt = function (v, d) { var p = Math.pow(10, d == null ? 3 : d); return String(Math.round(v * p) / p); };
  MS.uid = function (p) { return (p || 'm') + Math.random().toString(36).slice(2, 8); };
  MS.esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  MS.debounce = function (fn, ms) { var t; return function () { var a = arguments, me = this; clearTimeout(t); t = setTimeout(function () { fn.apply(me, a); }, ms); }; };
  MS.raf = function (fn) { var id = 0; return function () { if (!id) id = requestAnimationFrame(function () { id = 0; fn(); }); }; };
  MS.toast = function (msg) {
    var t = MS.$('#toast'); if (!t) return;
    t.textContent = msg; t.classList.add('on'); clearTimeout(MS.toast.t);
    MS.toast.t = setTimeout(function () { t.classList.remove('on'); }, 2200);
  };

  MS.copy = function (text) {
    function fallback() {
      var ta = MS.h('textarea', { style: { position: 'fixed', opacity: '0' } }); ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (e) {} ta.remove();
    }
    try { navigator.clipboard.writeText(text).catch(fallback); } catch (e) { fallback(); }
  };
  MS.download = function (name, data, type) {
    try {
      var url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type: type || 'text/html' }));
      var a = MS.h('a', { href: url, download: name }); document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    } catch (e) { MS.toast('Download is blocked here. Use Copy instead.'); }
  };

  /* Store-only ZIP writer, enough to hand back several HTML files at once. */
  MS.zip = function (files) {
    var enc = new TextEncoder(), parts = [], central = [], off = 0, tbl = [], n, c, k;
    for (n = 0; n < 256; n++) { c = n; for (k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; tbl[n] = c >>> 0; }
    function crc(b) { var x = -1; for (var i = 0; i < b.length; i++) x = tbl[(x ^ b[i]) & 255] ^ (x >>> 8); return (x ^ -1) >>> 0; }
    function head(sig, name, data, extra) {
      var b = new Uint8Array(extra ? 46 + name.length : 30 + name.length), v = new DataView(b.buffer), p = 4;
      v.setUint32(0, sig, true);
      if (extra) { v.setUint16(p, 20, true); p += 2; }
      v.setUint16(p, 20, true); v.setUint16(p + 2, 0x0800, true); v.setUint16(p + 4, 0, true); v.setUint32(p + 6, 0x00210000, true);
      v.setUint32(p + 10, crc(data), true); v.setUint32(p + 14, data.length, true); v.setUint32(p + 18, data.length, true); v.setUint16(p + 22, name.length, true);
      if (extra) v.setUint32(42, extra.off, true);
      b.set(name, extra ? 46 : 30);
      return b;
    }
    files.forEach(function (f) {
      var name = enc.encode(f.name), data = enc.encode(f.text), lh = head(0x04034b50, name, data);
      central.push(head(0x02014b50, name, data, { off: off }));
      parts.push(lh, data); off += lh.length + data.length;
    });
    var cs = central.reduce(function (a, b) { return a + b.length; }, 0), end = new Uint8Array(22), ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true); ev.setUint32(12, cs, true); ev.setUint32(16, off, true);
    return new Blob(parts.concat(central, [end]), { type: 'application/zip' });
  };

  /* ---------- project ---------- */
  MS.files = [];
  MS.cur = null;
  MS.sel = { el: null, item: null, state: 'to', stop: 0, multi: [], common: '' };
  MS.file = function () { return MS.cur; };

  var BLOCK = /\n?<!-- mx:begin[\s\S]*?<!-- mx:end -->\n?/;
  MS.addFile = function (name, text, quiet) {
    var f = { id: MS.uid('f'), name: name || 'untitled.html', source: String(text || ''), motions: [], snips: [], hist: [], hpos: -1, model: null, sy: 0 };
    var m = BLOCK.exec(f.source);
    if (m) {
      var j = /<script type="application\/json" id="mx-data">([\s\S]*?)<\/script>/.exec(m[0]);
      try { var d = JSON.parse(j[1]); f.motions = d.motions || []; f.snips = d.snips || []; } catch (e) {}
      f.source = f.source.replace(BLOCK, '\n');
    }
    MS.rescan(f);
    f.hist = [snap(f)]; f.hpos = 0;
    MS.files.push(f);
    if (!quiet) MS.openFile(f.id);
    return f;
  };
  MS.openFile = function (id) {
    var f = MS.files.find(function (x) { return x.id === id; });
    if (!f) return;
    MS.cur = f; MS.sel = { el: null, item: null, state: 'to', stop: 0, multi: [], common: '' };
    MS.sandbox.reload(true);
    MS.emit('files'); MS.emit('change', { kind: 'all' }); MS.emit('select'); MS.emit('history'); MS.save();
  };
  MS.closeFile = function (id) {
    var i = MS.files.findIndex(function (x) { return x.id === id; });
    if (i < 0) return;
    MS.files.splice(i, 1);
    if (!MS.files.length) { MS.cur = null; MS.addFile('blank.html', MS.BLANK); return; }
    if (MS.cur && MS.cur.id === id) MS.openFile(MS.files[Math.max(0, i - 1)].id); else { MS.emit('files'); MS.save(); }
  };
  MS.rescan = function (f) { f.model = MS.scan(f.source); };

  function snap(f) { return { s: f.source, m: JSON.stringify(f.motions), n: JSON.stringify(f.snips) }; }
  MS.commit = function () {
    var f = MS.cur; if (!f) return;
    var s = snap(f), c = f.hist[f.hpos];
    if (c && c.s === s.s && c.m === s.m && c.n === s.n) return;
    f.hist.length = f.hpos + 1; f.hist.push(s);
    if (f.hist.length > 80) f.hist.shift();
    f.hpos = f.hist.length - 1;
    MS.emit('history'); MS.save();
  };
  MS.undo = function (dir) {
    var f = MS.cur; if (!f) return;
    var s = f.hist[f.hpos + dir]; if (!s) return;
    f.hpos += dir;
    var srcChanged = s.s !== f.source;
    f.source = s.s; f.motions = JSON.parse(s.m); f.snips = JSON.parse(s.n);
    MS.rescan(f);
    if (MS.sel.item && MS.sel.item.t === 'm' && !MS.motion(MS.sel.item.id)) MS.sel.item = null;
    if (MS.sel.item && MS.sel.item.t === 's' && !MS.item(MS.sel.item.key)) MS.sel.item = null;
    if (srcChanged) MS.sandbox.reload(); else MS.sandbox.sync();
    MS.emit('change', { kind: 'all' }); MS.emit('history'); MS.emit('select'); MS.save();
  };

  MS.motion = function (id) { return MS.cur ? MS.cur.motions.find(function (m) { return m.id === id; }) : null; };
  MS.item = function (key) { return MS.cur ? MS.cur.model.items.find(function (i) { return i.key === key; }) : null; };
  MS.current = function () {
    var r = MS.sel.item; if (!r) return null;
    if (r.t === 'm') { var m = MS.motion(r.id); return m ? { t: 'm', m: m } : null; }
    var it = MS.item(r.key); return it ? { t: 's', it: it } : null;
  };

  /* Managed motions: change, sync the live preview, tell the UI. No reload. */
  MS.patchMotion = function (id, fn, quiet) {
    var m = MS.motion(id); if (!m) return;
    fn(m);
    MS.sandbox.sync();
    MS.emit('change', { kind: 'motion', id: id, quiet: quiet });
  };
  MS.addMotion = function (m) {
    m.id = MS.uid('m');
    MS.cur.motions.push(m);
    MS.sandbox.sync();
    MS.selectItem({ t: 'm', id: m.id });
    MS.emit('change', { kind: 'all' });
    MS.commit();
    setTimeout(function () { MS.sandbox.post('play', { id: m.id }); }, 60);
    return m;
  };
  MS.removeMotion = function (id) {
    var f = MS.cur; f.motions = f.motions.filter(function (m) { return m.id !== id; });
    if (MS.sel.item && MS.sel.item.id === id) MS.sel.item = null;
    MS.sandbox.sync(); MS.emit('change', { kind: 'all' }); MS.emit('select'); MS.commit();
  };

  MS.selectItem = function (ref, keepEl) {
    var prev = MS.sel.item, same = !!prev && !!ref && MS.keyOf(prev) === MS.keyOf(ref);
    if (prev && !same) MS.sandbox.unpose(prev);
    MS.sel.item = ref;
    if (!same) MS.sel.stop = 0;
    if (ref && !keepEl) {
      var sel = MS.targetOf(ref);
      if (sel) MS.sandbox.post('sel', { q: sel, reveal: true, quiet: true, keep: true });
    }
    MS.emit('select');
  };
  MS.targetOf = function (ref) {
    if (!ref) return '';
    if (ref.t === 'm') { var m = MS.motion(ref.id); return m ? m.sel : ''; }
    var it = MS.item(ref.key); return it ? it.q || '' : '';
  };

  /* ---------- persistence ---------- */
  /* Some hosts (sandboxed frames, private windows) block localStorage. The library and settings
     then live in memory, so cloning still works for the session instead of silently doing nothing. */
  var store = null, mem = {};
  try { store = root.localStorage; store.getItem('ms'); } catch (e) { store = null; }
  MS.store = {
    persistent: !!store,
    get: function (k, d) { try { var v = mem[k] != null ? mem[k] : store ? store.getItem(k) : null; return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set: function (k, v) {
      var s = JSON.stringify(v);
      try { if (store) { store.setItem(k, s); delete mem[k]; } else mem[k] = s; } catch (e) { mem[k] = s; }
    }
  };
  MS.save = MS.debounce(function () {
    MS.store.set('ms.project', {
      active: MS.cur ? MS.files.indexOf(MS.cur) : 0,
      files: MS.files.map(function (f) { return { name: f.name, text: MS.sandbox.exportText(f, { deps: false }) }; })
    });
  }, 600);
})(window);
