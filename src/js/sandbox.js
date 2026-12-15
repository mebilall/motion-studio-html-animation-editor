/* Motion Studio: sandbox host and export.
   Builds the preview document (annotated copy of the source + agent + auto-resolved libraries),
   swaps it in without a flash when a reload is unavoidable, and produces the export text. */
(function (root) {
  'use strict';
  var MS = root.MS, h = MS.h;
  var S = (MS.sandbox = { token: '', frame: null, ready: false, info: { vw: 0, vh: 0, sy: 0, sh: 0 }, logs: [], counts: {}, mode: 'select', vp: MS.store.get('ms.vp', 'desktop'), vpw: MS.store.get('ms.vpw', 1440), scale: 1 });
  var SKIP = /^(html|head|meta|link|script|style|title|base|noscript|template|br|wbr|source|track|param)$/;
  var END = '</' + 'script>';

  /* ---------- dependency resolver ---------- */
  var CDN = 'https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/';
  var LIBS = [
    { n: 'GSAP', use: /\bgsap\s*\./, tag: /gsap(\.min)?\.js|gsap@|\/gsap\/|gsap\/3/i, url: CDN + 'gsap.min.js', file: /(^|\/)gsap(\.min)?\.js/i },
    { n: 'ScrollTrigger', use: /\bScrollTrigger\b|scrollTrigger\s*:/, tag: /ScrollTrigger/i, url: CDN + 'ScrollTrigger.min.js', file: /ScrollTrigger(\.min)?\.js/i },
    { n: 'ScrollToPlugin', use: /\bScrollToPlugin\b|scrollTo\s*:/, tag: /ScrollToPlugin/i, url: CDN + 'ScrollToPlugin.min.js', file: /ScrollToPlugin(\.min)?\.js/i },
    { n: 'Flip', use: /\bFlip\s*\.\s*(getState|from|to|fit)\b/, tag: /Flip(\.min)?\.js/i, url: CDN + 'Flip.min.js', file: /Flip(\.min)?\.js/i },
    { n: 'Draggable', use: /\bDraggable\s*\.\s*create\b/, tag: /Draggable/i, url: CDN + 'Draggable.min.js', file: /Draggable(\.min)?\.js/i },
    { n: 'MotionPathPlugin', use: /\bMotionPathPlugin\b|motionPath\s*:/, tag: /MotionPathPlugin/i, url: CDN + 'MotionPathPlugin.min.js', file: /MotionPathPlugin(\.min)?\.js/i },
    { n: 'TextPlugin', use: /\bTextPlugin\b/, tag: /TextPlugin/i, url: CDN + 'TextPlugin.min.js', file: /TextPlugin(\.min)?\.js/i },
    { n: 'CustomEase', use: /\bCustomEase\b/, tag: /CustomEase/i, url: CDN + 'CustomEase.min.js', file: /CustomEase(\.min)?\.js/i },
    { n: 'Observer', use: /\bObserver\s*\.\s*create\b/, tag: /Observer(\.min)?\.js/i, url: CDN + 'Observer.min.js', file: /Observer(\.min)?\.js/i },
    { n: 'SplitText', use: /\bSplitText\b/, tag: /SplitText/i, url: 'https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/SplitText.min.js', file: /SplitText(\.min)?\.js/i },
    { n: 'Lenis', use: /\bnew\s+Lenis\b/, tag: /lenis/i, url: 'https://unpkg.com/lenis@1.1.18/dist/lenis.min.js', file: /lenis(\.min)?\.js/i },
    { n: 'three.js', use: /\bTHREE\s*\./, tag: /three(\.min|\.module)?\.js|three@/i, url: 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js', file: /three(\.min)?\.js/i },
    { n: 'anime.js', use: /\banime\s*(\(\s*\{|\.\s*(timeline|stagger|set)\b)/, tag: /anime/i, url: 'https://cdn.jsdelivr.net/npm/animejs@3.2.2/lib/anime.min.js', file: /anime(\.min)?\.js/i },
    { n: 'Motion', use: /\bMotion\s*\.\s*(animate|scroll|inView|stagger|spring|timeline)\b/, tag: /motion(@|\.js|\/dist)/i, url: 'https://cdn.jsdelivr.net/npm/motion@11.11.13/dist/motion.js', file: /motion(\.min)?\.js/i },
    { n: 'SplitType', use: /\bSplitType\b/, tag: /split-type/i, url: 'https://unpkg.com/split-type@0.3.4/umd/index.min.js', file: /split-?type/i },
    { n: 'Swiper', use: /\bnew\s+Swiper\b/, tag: /swiper/i, url: 'https://cdn.jsdelivr.net/npm/swiper@11/swiper-bundle.min.js', file: /swiper/i },
    { n: 'Lottie', use: /\blottie\s*\.\s*loadAnimation\b/, tag: /lottie/i, url: 'https://cdnjs.cloudflare.com/ajax/libs/lottie-web/5.12.2/lottie.min.js', file: /lottie/i },
    { n: 'jQuery', use: /(^|[^\w.$])(jQuery|\$)\s*\(\s*(document|function|window)\b/, tag: /jquery/i, url: 'https://code.jquery.com/jquery-3.7.1.min.js', file: /jquery/i },
    { n: 'React', use: /\bReact\s*\.\s*(createElement|useState|useEffect|useRef)\b/, tag: /react(\.development|\.production)?(\.min)?\.js|react@/i, url: 'https://unpkg.com/react@18/umd/react.production.min.js', file: /(^|\/)react(\.\w+)*\.js/i },
    { n: 'ReactDOM', use: /\bReactDOM\s*\./, tag: /react-dom/i, url: 'https://unpkg.com/react-dom@18/umd/react-dom.production.min.js', file: /react-dom/i }
  ];
  MS.deps = function (f) {
    var src = f.source, sc = f.model.html.scripts, code = '', mods = '', out = { inject: [], swaps: [], map: null, notes: [] };
    var srcs = sc.filter(function (s) { return s.src != null; });
    sc.forEach(function (s) {
      if (s.src != null || /json|importmap/.test(s.type)) return;
      var t = src.slice(s.start, s.end);
      code += '\n' + t;
      if (s.type === 'module') mods += '\n' + t;
    });
    srcs.forEach(function (s) {
      if (/^(https?:)?\/\/|^data:|^blob:/i.test(s.src)) return;
      var lib = LIBS.find(function (l) { return l.file.test(s.src); });
      if (lib) { out.swaps.push({ a: s.srcRange[0], b: s.srcRange[1], url: lib.url, n: lib.n }); out.notes.push({ n: lib.n, why: 'local path "' + s.src + '" replaced with a CDN build' }); }
      else out.notes.push({ n: s.src, why: 'local script that the sandbox cannot reach', warn: true });
    });
    var imported = function (lib) { return new RegExp('from\\s*["\'][^"\']*' + lib.n.replace(/\W/g, '') , 'i').test(mods); };
    LIBS.forEach(function (lib) {
      if (!lib.use.test(code)) return;
      if (srcs.some(function (s) { return lib.tag.test(s.src); }) || out.swaps.some(function (w) { return w.n === lib.n; }) || imported(lib)) return;
      if (/^(ScrollTrigger|ScrollToPlugin|Flip|Draggable|MotionPathPlugin|TextPlugin|CustomEase|Observer|SplitText)$/.test(lib.n) && /from\s*["']gsap/.test(mods)) return;
      out.inject.push({ n: lib.n, url: lib.url }); out.notes.push({ n: lib.n, why: 'used by the page but never loaded, added from a CDN' });
    });
    if (sc.some(function (s) { return /babel|jsx/.test(s.type); }) && !srcs.some(function (s) { return /babel/i.test(s.src); })) {
      out.inject.push({ n: 'Babel', url: 'https://unpkg.com/@babel/standalone@7/babel.min.js' }); out.notes.push({ n: 'Babel', why: 'needed to run the JSX script blocks' });
    }
    if (mods && !sc.some(function (s) { return s.type === 'importmap'; })) {
      var re = /(?:\bfrom\s*|\bimport\s*\(?\s*)["']([^"'./][^"']*)["']/g, m, map = {};
      while ((m = re.exec(mods))) if (!/^(https?:|data:|blob:)/.test(m[1])) map[m[1]] = 'https://esm.sh/' + m[1];
      if (Object.keys(map).length) { out.map = map; Object.keys(map).forEach(function (k) { out.notes.push({ n: k, why: 'bare module import, mapped to esm.sh' }); }); }
    }
    return out;
  };
  function depTags(d) {
    return (d.map ? '<script type="importmap">' + JSON.stringify({ imports: d.map }) + END + '\n' : '') +
      d.inject.map(function (x) { return '<script src="' + x.url + '">' + END; }).join('\n') + (d.inject.length ? '\n' : '');
  }

  function applyEdits(src, edits) {
    edits.sort(function (x, y) { return x[0] - y[0] || x[1] - y[1]; });
    var out = '', p = 0;
    edits.forEach(function (e) { if (e[0] < p) return; out += src.slice(p, e[0]) + e[2]; p = e[1]; });
    return out + src.slice(p);
  }
  function headPos(mdl) { return mdl.headOpen >= 0 ? mdl.headOpen : mdl.htmlOpen >= 0 ? mdl.htmlOpen : mdl.doctype; }
  function safe(o) { return JSON.stringify(o).replace(/</g, '\\u003c'); }

  /* ---------- preview document ---------- */
  S.build = function (f, token, sy) {
    var mdl = f.model, html = mdl.html, body = html.body, edits = [], d = MS.deps(f);
    f.deps = d;
    html.els.forEach(function (e) {
      if (SKIP.test(e.tag)) return;
      if (body && (e.start < body.start || e.start >= body.end)) return;
      edits.push([e.nameEnd, e.nameEnd, ' data-mx-i="' + e.i + '"']);
    });
    html.styles.forEach(function (s) { edits.push([s.nameEnd, s.nameEnd, ' data-mx-s="' + s.i + '"']); });
    mdl.items.forEach(function (it) {
      if (it.type !== 'gsap') return;
      it.vars.forEach(function (v) { edits.push([v.node.a, v.node.a, '__mxv(' + JSON.stringify(v.id) + ',']); edits.push([v.node.b, v.node.b, ')']); });
    });
    d.swaps.forEach(function (w) { edits.push([w.a, w.b, w.url]); });
    var cfg = { token: token, mode: S.mode, sy: sy || 0, motions: f.motions, snips: f.snips };
    var head = '<script data-mx-ui>(' + MS.MXAgent.toString() + ')(' + safe(cfg) + ',' + MS.MXRuntime.toString() + ');' + END +
      '<style data-mx-ui>html[data-mx-select],html[data-mx-select] *{cursor:default !important;-webkit-user-select:none !important;user-select:none !important}</style>\n' + depTags(d);
    var hp = headPos(html);
    edits.push([hp, hp, head]);
    return applyEdits(f.source, edits);
  };

  /* ---------- export ---------- */
  /* the same selector weighting the runtime applies, so the stylesheet in the file and the one
     the runtime keeps in sync are identical */
  function strong(sel) { return /::|\(.*,/.test(sel) ? sel : sel.split(',').map(function (p) { return p.trim() + ':not(#mx)'; }).join(', '); }
  S.block = function (f, o) {
    var snips = f.snips.filter(function (s) { return (s.css && s.css.trim()) || (s.js && s.js.trim()); });
    if (!f.motions.length && !snips.length) return '';
    var css = snips.map(function (s) { return !s.css || !s.css.trim() ? '' : s.sel ? strong(s.sel) + ' {\n' + s.css + '\n}' : s.css; }).filter(Boolean).join('\n');
    var data = { v: 3, motions: f.motions, snips: snips };
    if (o && o.force) data.force = true;
    return '\n<!-- mx:begin Motion Studio. Animations, design edits and custom code added in the editor. Open this file in Motion Studio again to keep editing them. -->\n' +
      (css ? '<style id="mx-css">' + css + '</style>\n' : '') +
      '<script type="application/json" id="mx-data">' + safe(data) + END + '\n' +
      '<script id="mx-runtime">(' + MS.MXRuntime.toString() + ')(JSON.parse(document.getElementById("mx-data").textContent));' + END + '\n<!-- mx:end -->\n';
  };
  S.exportText = function (f, o) {
    o = o || {};
    var mdl = f.model.html, edits = [], block = S.block(f, o);
    if (o.deps !== false) {
      var d = MS.deps(f), tags = depTags(d);
      d.swaps.forEach(function (w) { edits.push([w.a, w.b, w.url]); });
      if (tags) { var hp = headPos(mdl); edits.push([hp, hp, '\n' + tags]); }
    }
    if (block) { var bp = mdl.bodyClose >= 0 ? mdl.bodyClose : f.source.length; edits.push([bp, bp, block]); }
    return applyEdits(f.source, edits);
  };

  /* ---------- frames: a reload builds the next document off-screen, then swaps ---------- */
  var pending = null, swapT = 0;
  function mkFrame() {
    return h('iframe.frame', { title: 'Sandboxed preview of the page being edited', sandbox: 'allow-scripts allow-pointer-lock allow-forms' });
  }
  S.reload = function (fresh) {
    var f = MS.cur, stage = MS.$('#stage');
    if (!f || !stage) return;
    clearTimeout(S.reloadT);
    var token = 'mx' + Math.random().toString(36).slice(2), fr = mkFrame(), sy = fresh ? 0 : S.info.sy;
    if (fresh) { S.logs = []; MS.emit('logs'); }
    fr.dataset.token = token;
    fr.classList.add('pending');
    if (pending) pending.remove();
    pending = fr;
    stage.insertBefore(fr, stage.firstChild);
    S.layout();
    fr.srcdoc = S.build(f, token, sy);
    stage.classList.toggle('loading', !S.frame);
    clearTimeout(swapT);
    swapT = setTimeout(function () { swap(token); }, 2500);
  };
  S.reloadSoon = MS.debounce(function () { S.reload(); }, 220);
  S.reloadSoon = (function (fn) { return function () { MS.emit('reloading'); fn(); }; })(S.reloadSoon);
  function swap(token) {
    if (!pending || pending.dataset.token !== token) return;
    clearTimeout(swapT);
    if (S.frame) S.frame.remove();
    S.frame = pending; pending = null;
    S.frame.classList.remove('pending');
    S.token = token; S.ready = true;
    MS.$('#stage').classList.remove('loading');
    S.afterLoad();
  }
  S.afterLoad = function () {
    var f = MS.cur;
    S.post('targets', { list: S.targets(f) });
    if (MS.sel.el) S.post('sel', { i: MS.sel.el.i, quiet: true });
    if (MS.sel.multi.length > 1) S.post('multi', { sels: MS.sel.multi.map(function (x) { return x.sel; }) });
    S.watch();
    MS.emit('loaded');
  };
  S.targets = function (f) {
    var out = [];
    f.model.items.forEach(function (it) { if (it.q) out.push({ key: it.key, sel: it.q }); });
    f.motions.forEach(function (m) { out.push({ key: 'm:' + m.id, sel: m.sel }); });
    return out;
  };
  S.post = function (type, d) {
    if (!S.frame || !S.frame.contentWindow) return;
    d = d || {}; d.mx = S.token; d.type = type;
    S.frame.contentWindow.postMessage(d, '*');
  };

  var syncQ = MS.raf(function () {
    var f = MS.cur; if (!f) return;
    S.post('motions', { list: f.motions, snips: f.snips });
    S.post('targets', { list: S.targets(f) });
    S.watch();
  });
  S.sync = function () { syncQ(); };
  S.gsap = function (g) { S.post('gsap', g); };
  S.watch = function () {
    var sels = [], t = MS.targetOf(MS.sel.item);
    if (t) sels.push(t);
    S.post('watch', { sels: sels });
  };

  /* A CSS transition has no timeline to seek. Its end pose is shown by applying the declarations
     of its state rule (:hover, .open, …) to the resting selector; with `glide` the page's own
     transition animates the change, which is exactly what Play should show. */
  var transT = 0;
  function transCss(it, on, glide) {
    var st = on ? MS.transStates(it)[0] : null;
    if (!st) return '';
    var d = st.rule.decls.filter(function (x) { return x.prop !== 'transition'; }).map(function (x) { return x.prop + ':' + String(x.value).replace(/\s*!important\s*$/, '') + ' !important'; });
    if (!glide) d.push('transition:none !important');
    return it.sel + '{' + d.join(';') + '}';
  }

  /* hold the selected animation at a moment in time (0..1), or let it go */
  S.pose = function (p) {
    var c = MS.current(); if (!c) return;
    S.posed = p;
    if (c.t === 'm') S.post('seek', { id: c.m.id, p: p });
    else if (c.it.type === 'cssanim') S.post('cssPose', { sel: c.it.q, name: c.it.name, p: p });
    else if (c.it.type === 'gsap' && !c.it.tl) S.post('gPose', { ids: c.it.vars.map(function (v) { return v.id; }), p: p });
    else if (c.it.type === 'trans') { clearTimeout(transT); S.post('tpose', { css: transCss(c.it, p >= 0.5) }); }
  };
  S.unpose = function (ref) {
    S.posed = null;
    if (ref.t === 'm') S.post('release', { id: ref.id });
    else {
      var it = MS.item(ref.key);
      if (it && it.type === 'cssanim') S.post('cssPose', { sel: it.q, name: it.name, p: null });
      else if (it && it.type === 'gsap' && !it.tl) S.post('gResume', { ids: it.vars.map(function (v) { return v.id; }) });
      else if (it && it.type === 'trans') { clearTimeout(transT); S.post('tpose', { css: '' }); }
    }
  };
  S.play = function () {
    var c = MS.current(); if (!c) return;
    S.posed = null;
    if (c.t === 'm') (c.m.link ? MS.link.members(c.m.link) : [c.m]).forEach(function (m) { S.post('play', { id: m.id }); });
    else if (c.it.type === 'cssanim') S.post('cssPose', { sel: c.it.q, name: c.it.name, p: null });
    else if (c.it.type === 'gsap' && !c.it.tl && !c.it.st) S.post('gPlay', { ids: c.it.vars.map(function (v) { return v.id; }) });
    else if (c.it.type === 'trans' && MS.transStates(c.it).length) {
      var it = c.it, tm = MS.timeOf({ t: 's', key: it.key });
      clearTimeout(transT);
      S.post('tpose', { css: '' });
      setTimeout(function () { S.post('tpose', { css: transCss(it, true, true) }); }, 60);
      transT = setTimeout(function () { S.post('tpose', { css: '' }); }, ((tm ? tm.dur() + tm.delay() : 0.4) * 1000) + 900);
    }
    else S.reload();
    MS.emit('played');
  };
  S.fire = function (name) { S.post('fire', { name: name }); };
  S.overlay = function (m) { var o = m.over || {}; S.post('overlay', { sel: m.sel, kind: m.trigger, src: o.src || '', cls: o.cls || '' }); };
  S.setMode = function (m) { S.mode = m; S.post('mode', { mode: m }); MS.emit('mode'); };

  /* ---------- viewport ---------- */
  /* The page is always laid out at the chosen width, then scaled down to fit the canvas. "Fit"
     lays it out at the canvas width instead, which between two side panels is tablet-sized, so
     Desktop is the default: what you edit is the real desktop layout, just zoomed out. */
  var VP = { fit: 0, wide: 1920, desktop: 1440, laptop: 1280, tablet: 820, phone: 390 };
  S.layout = function () {
    var stage = MS.$('#stage'); if (!stage) return;
    var w = stage.clientWidth, hgt = stage.clientHeight, vw = S.vp === 'custom' ? MS.clamp(S.vpw || 1440, 240, 3840) : VP[S.vp] || w, sc = Math.min(1, w / vw);
    S.scale = sc; S.left = Math.max(0, (w - vw * sc) / 2);
    [].forEach.call(stage.querySelectorAll('iframe.frame'), function (fr) {
      fr.style.width = vw + 'px'; fr.style.height = hgt / sc + 'px'; fr.style.transform = 'translateX(' + S.left + 'px) scale(' + sc + ')';
    });
    stage.classList.toggle('device', S.left > 0);
    var z = MS.$('#zoom');
    if (z) { z.textContent = Math.round(vw) + ' × ' + Math.round(hgt / sc) + '  ' + Math.round(sc * 100) + '%'; z.title = 'The page is laid out ' + Math.round(vw) + 'px wide and shown at ' + Math.round(sc * 100) + '% zoom'; }
    MS.emit('frame');
  };
  S.setVP = function (v, w) {
    S.vp = v; MS.store.set('ms.vp', v);
    if (w) { S.vpw = w; MS.store.set('ms.vpw', w); }
    S.layout(); MS.emit('vp');
  };

  root.addEventListener('message', function (e) {
    var d = e.data;
    if (!d || typeof d.mx !== 'string') return;
    if (d.type === 'ready' && pending && pending.dataset.token === d.mx) { swap(d.mx); return; }
    if (d.mx !== S.token) return;
    if (d.type === 'frame') { S.info = d; MS.emit('frame'); }
    else if (d.type === 'pick') {
      MS.sel.el = d.info;
      if (!d.quiet) MS.emit('picked', d.info);
      MS.emit('select', { el: true });
    }
    else if (d.type === 'multi') {
      MS.sel.multi = d.list && d.list.length > 1 ? d.list : [];
      MS.sel.common = d.common || '';
      MS.emit('multi'); MS.emit('select', { el: true });
    }
    else if (d.type === 'hover') { S.hover = d.r ? d : null; MS.emit('hover'); }
    else if (d.type === 'counts') { S.counts = d.c; MS.emit('counts'); }
    else if (d.type === 'stale') S.reloadSoon();
    else if (d.type === 'log') { if (S.logs.length < 60 && !S.logs.some(function (l) { return l.msg === d.msg; })) { S.logs.push({ lv: d.lv, msg: d.msg }); MS.emit('logs'); } }
    else if (d.type === 'key') MS.emit('key', d);
  });
  root.addEventListener('resize', function () { S.layout(); });
})(window);
