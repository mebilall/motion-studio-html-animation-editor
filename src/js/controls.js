/* Motion Studio: visual controls. Every value in the editor is one of these: a field you drag
   to scrub, a curve you bend, a pad you orbit, a box whose edges you pull. */
(function (root) {
  'use strict';
  var MS = root.MS, h = MS.h, U = (MS.ui = {});

  /* drag helper: fn(dx, dy, e) while moving, done(moved) at the end */
  var live = null;
  /* a drag whose release never arrived (the window lost focus mid-drag) is closed by the next press anywhere */
  window.addEventListener('pointerdown', function (e) { if (live) live(e, true); }, true);
  U.drag = function (el, start, move, end) {
    el.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return;
      var ctx = start ? start(e) : {}, x0 = e.clientX, y0 = e.clientY, id = e.pointerId, moved = false;
      if (ctx === false) return;
      e.preventDefault(); e.stopPropagation();
      try { el.setPointerCapture(id); } catch (x) {}
      MS.busy = el;
      /* The page under the handles is a frame, and a frame keeps the pointer events that land on it.
         From the press until the release, frames are switched off and the moves are heard on the
         window, so a drag keeps working even where pointer capture is not honoured. */
      document.body.classList.add('grab');
      function mv(ev) {
        if (ev.pointerId !== id) return;
        var dx = ev.clientX - x0, dy = ev.clientY - y0;
        if (!moved && Math.abs(dx) + Math.abs(dy) < 3) return;
        if (!moved) { moved = true; MS.busy = el; document.body.classList.add('dragging'); }
        move(dx, dy, ev, ctx);
      }
      function up(ev, stale) {
        if (!stale && ev.pointerId !== id) return;
        window.removeEventListener('pointermove', mv, true); window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', up, true);
        document.body.classList.remove('dragging', 'grab');
        live = null;
        var was = moved; MS.busy = null;
        if (end) end(was, ev, ctx);
        if (was) MS.commit();
        MS.emit('idle');
      }
      live = up;
      window.addEventListener('pointermove', mv, true); window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', up, true);
    });
  };

  function prec(step) { var s = String(step), i = s.indexOf('.'); return i < 0 ? 0 : s.length - i - 1; }

  /* scrubbable number: drag sideways to change, click to type, arrows to nudge */
  U.num = function (o) {
    var step = o.step || 1, d = Math.max(prec(step), o.dec || 0), val = o.value == null ? (o.def || 0) : o.value;
    var input = h('input', { type: 'text', inputmode: 'decimal', spellcheck: 'false', 'aria-label': o.aria || o.label || 'value', value: show(val) });
    var el = h('span.num' + (o.cls ? '.' + o.cls : ''), { title: o.title || 'Drag to scrub, click to type' },
      o.label ? h('span.nl', { text: o.label }) : null, input, o.unit ? h('span.nu', { text: o.unit }) : null);
    if (o.min != null && o.max != null) { el.classList.add('ranged'); fill(); }
    function show(v) { return MS.fmt(v, Math.max(d, 2)); }
    function fill() { if (o.min != null && o.max != null) el.style.setProperty('--f', MS.clamp((val - o.min) / (o.max - o.min), 0, 1) * 100 + '%'); }
    function apply(v, live) {
      if (isNaN(v)) return;
      if (o.min != null) v = Math.max(o.min, v);
      if (o.max != null) v = Math.min(o.max, v);
      v = +v.toFixed(Math.max(d, 3));
      val = v; if (document.activeElement !== input || live) input.value = show(v);
      fill(); o.set(v, live);
    }
    U.drag(el, function (e) {
      if (document.activeElement === input) return false;
      if (o.focus) o.focus();
      return { v0: val };
    }, function (dx, dy, e, c) {
      var mul = e.shiftKey ? 10 : e.altKey ? 0.1 : 1;
      apply(c.v0 + Math.round(dx / 2) * step * mul, true);
    }, function (moved) { if (!moved) { input.focus(); input.select(); } });
    input.addEventListener("focus", function () { MS.busy = input; if (o.focus) o.focus(); });
    input.addEventListener("blur", function () { MS.busy = null; var v = parseFloat(input.value); if (!isNaN(v) && v !== val) { apply(v); MS.commit(); } else input.value = show(val); MS.emit('idle'); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); input.blur(); }
      else if (e.key === 'Escape') { input.value = show(val); input.blur(); }
      else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        apply(val + (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1), true); MS.commit();
      }
      e.stopPropagation();
    });
    el.setValue = function (v) { val = v; input.value = show(v); fill(); };
    return el;
  };

  U.seg = function (opts, value, set, cls) {
    var el = h('div.seg' + (cls ? '.' + cls : ''), { role: 'group' });
    opts.forEach(function (o) {
      var b = h('button', { type: 'button', title: o.hint || o.label, 'aria-pressed': String(o.k === value), class: o.k === value ? 'on' : '', onclick: function () {
        [].forEach.call(el.children, function (c) { c.classList.remove('on'); c.setAttribute('aria-pressed', 'false'); });
        b.classList.add('on'); b.setAttribute('aria-pressed', 'true'); set(o.k);
      } }, o.icon ? MS.icon(o.icon, 14) : null, o.short !== false ? h('span', { text: o.short || o.label }) : null);
      el.appendChild(b);
    });
    return el;
  };
  U.toggle = function (label, value, set, hint) {
    var b = h('button.tog', { type: 'button', role: 'switch', 'aria-checked': String(!!value), title: hint || label, class: value ? 'on' : '', onclick: function () {
      value = !value; b.classList.toggle('on', value); b.setAttribute('aria-checked', String(value)); set(value);
    } }, h('i'), h('span', { text: label }));
    return b;
  };
  U.select = function (opts, value, set, aria) {
    var s = h('select.in', { 'aria-label': aria || 'option', onchange: function () { set(s.value); } });
    opts.forEach(function (o) { var k = typeof o === 'string' ? o : o.k, op = h('option', { value: k, text: typeof o === 'string' ? o : o.label }); if (k === value) op.selected = true; s.appendChild(op); });
    if (value != null && !opts.some(function (o) { return (typeof o === 'string' ? o : o.k) === value; })) { var x = h('option', { value: value, text: value }); x.selected = true; s.insertBefore(x, s.firstChild); }
    return s;
  };
  U.text = function (value, set, ph, aria) {
    var i = h('input.in', { type: 'text', spellcheck: 'false', placeholder: ph || '', 'aria-label': aria || ph || 'value', value: value == null ? '' : value });
    i.addEventListener("focus", function () { MS.busy = i; });
    i.addEventListener("blur", function () { MS.busy = null; if (i.value !== value) { value = i.value; set(i.value); MS.commit(); } MS.emit('idle'); });
    i.addEventListener('keydown', function (e) { if (e.key === 'Enter') i.blur(); e.stopPropagation(); });
    return i;
  };
  function fill(el, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) c.forEach(function (x) { fill(el, x); });
    else el.appendChild(c.nodeType ? c : document.createTextNode(String(c)));
  }
  U.row = function (label) {
    var r = h('div.row', null, h('span.rl', { text: label }), h('div.rc'));
    for (var i = 1; i < arguments.length; i++) fill(r.lastChild, arguments[i]);
    return r;
  };
  U.sec = function (title, open) {
    var body = h('div.sec-b'), s = h('section.sec' + (open === false ? '.shut' : ''), null,
      h('button.sec-h', { type: 'button', 'aria-expanded': String(open !== false), onclick: function () { s.classList.toggle('shut'); this.setAttribute('aria-expanded', String(!s.classList.contains('shut'))); } }, MS.icon('chev', 12), h('span', { text: title })), body);
    for (var i = 2; i < arguments.length; i++) fill(body, arguments[i]);
    s.body = body;
    return s;
  };
  U.btn = function (label, icon, fn, cls, title) {
    return h('button.btn' + (cls ? '.' + cls : ''), { type: 'button', title: title || label, 'aria-label': title || label, onclick: fn }, icon ? MS.icon(icon, 14) : null, label ? h('span', { text: label }) : null);
  };

  /* ---------- easing curve ---------- */
  U.ease = function (value, set, o) {
    o = o || {};
    /* The unit square sits in the middle of a taller canvas: overshoot curves (Back, Anticipate)
       put their control points above 1 or below 0, and the handles have to stay inside the SVG
       to be seen and grabbed. LO and HI are how far a handle may travel. */
    var NS = 'http://www.w3.org/2000/svg', X0 = 22, X1 = 178, Y0 = 127, Y1 = 57, VH = 184, LO = -0.7, HI = 1.7;
    var svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 200 ' + VH); svg.setAttribute('class', 'curve'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Easing curve');
    function mk(tag, at) { var e = document.createElementNS(NS, tag); for (var k in at) e.setAttribute(k, at[k]); svg.appendChild(e); return e; }
    mk('rect', { x: X0, y: Y1, width: X1 - X0, height: Y0 - Y1, class: 'cv-box' });
    var l1 = mk('line', { class: 'cv-arm' }), l2 = mk('line', { class: 'cv-arm' }), path = mk('path', { class: 'cv-path' });
    var h1 = mk('circle', { r: 6, class: 'cv-h from', tabindex: 0 }), h2 = mk('circle', { r: 6, class: 'cv-h to', tabindex: 0 });
    var ball = h('i'), demo = h('div.ease-demo', null, ball), txt = h('code.ease-txt');
    var chips = h('div.chips');
    var pts = null;
    function px(x) { return X0 + x * (X1 - X0); }
    function py(y) { return Y0 - y * (Y0 - Y1); }
    function draw() {
      pts = MS.easePoints(value);
      var b = pts && pts.bz;
      h1.style.display = h2.style.display = l1.style.display = l2.style.display = b && !o.gsap ? '' : 'none';
      if (b) {
        path.setAttribute('d', 'M' + px(0) + ',' + py(0) + ' C' + px(b[0]) + ',' + py(b[1]) + ' ' + px(b[2]) + ',' + py(b[3]) + ' ' + px(1) + ',' + py(1));
        h1.setAttribute('cx', px(b[0])); h1.setAttribute('cy', py(b[1])); h2.setAttribute('cx', px(b[2])); h2.setAttribute('cy', py(b[3]));
        l1.setAttribute('x1', px(0)); l1.setAttribute('y1', py(0)); l1.setAttribute('x2', px(b[0])); l1.setAttribute('y2', py(b[1]));
        l2.setAttribute('x1', px(1)); l2.setAttribute('y1', py(1)); l2.setAttribute('x2', px(b[2])); l2.setAttribute('y2', py(b[3]));
      } else if (pts && pts.pts) {
        path.setAttribute('d', pts.pts.map(function (v, i) { return (i ? 'L' : 'M') + px(i / (pts.pts.length - 1)) + ',' + py(v); }).join(' '));
      } else path.setAttribute('d', 'M' + px(0) + ',' + py(0) + ' L' + px(1) + ',' + py(1));
      txt.textContent = value;
      [].forEach.call(chips.children, function (c) { c.classList.toggle('on', c.dataset.v === value); });
    }
    function run() {
      var css = o.gsap ? (pts && pts.bz ? 'cubic-bezier(' + pts.bz.join(',') + ')' : pts && pts.pts ? 'linear(' + pts.pts.join(',') + ')' : 'ease') : value;
      try { ball.getAnimations().forEach(function (a) { a.cancel(); }); ball.animate({ left: ['0%', '100%'] }, { duration: 900, easing: css, fill: 'both' }); } catch (e) {}
    }
    function handle(hd, i) {
      function put(x, y, live) {
        var b = (pts && pts.bz ? pts.bz : [0.25, 0.1, 0.25, 1]).slice();
        b[i] = +MS.clamp(x, 0, 1).toFixed(2); b[i + 1] = +MS.clamp(y, LO, HI).toFixed(2);
        value = 'cubic-bezier(' + b.join(', ') + ')'; draw(); set(value, live);
      }
      hd.setAttribute('role', 'slider'); hd.setAttribute('aria-label', (i ? 'End' : 'Start') + ' curve handle. Arrow keys move it.');
      U.drag(hd, function () { return {}; }, function (dx, dy, e) {
        var r = svg.getBoundingClientRect(), sx = 200 / r.width, sy = VH / r.height;
        put(((e.clientX - r.left) * sx - X0) / (X1 - X0), (Y0 - (e.clientY - r.top) * sy) / (Y0 - Y1), true);
      }, function () { run(); });
      hd.addEventListener('keydown', function (e) {
        var d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
        if (!d) return;
        e.preventDefault(); e.stopPropagation();
        var b = pts && pts.bz ? pts.bz : [0.25, 0.1, 0.25, 1], s = e.shiftKey ? 0.1 : 0.02;
        put(b[i] + d[0] * s, b[i + 1] + d[1] * s); run(); MS.commit();
      });
    }
    if (!o.gsap) { handle(h1, 0); handle(h2, 2); }
    MS.EASES.forEach(function (e) {
      var v = o.gsap ? e.g : e.v;
      chips.appendChild(h('button.chip', { type: 'button', 'data-v': v, text: e.n, onclick: function () { value = v; draw(); run(); set(value); MS.commit(); } }));
    });
    draw();
    var el = h('div.ease', null, svg, demo, o.gsap ? U.select(MS.GSAP_EASES, value, function (v) { value = v; draw(); run(); set(v); MS.commit(); }, 'GSAP ease') : txt, chips);
    el.run = run;
    return el;
  };

  /* ---------- 3D orbit pad ---------- */
  U.pad3d = function (get, set, focus) {
    var card = h('div.p3-card', null, h('span', { text: 'A' })), stage = h('div.p3-stage', null, h('div.p3-floor'), card), read = h('div.p3-read');
    var el = h('div.pad3d', { title: 'Drag to orbit. Double-click to reset.' }, stage, read);
    function paint() {
      var v = get();
      stage.style.perspective = (v.p || 800) / 4 + 'px';
      card.style.transform = 'rotateX(' + v.rx + 'deg) rotateY(' + v.ry + 'deg) rotate(' + v.rz + 'deg) translateZ(' + v.z / 6 + 'px)';
      read.textContent = 'X ' + Math.round(v.rx) + '°   Y ' + Math.round(v.ry) + '°';
    }
    U.drag(stage, function () { if (focus) focus(); var v = get(); return { rx: v.rx, ry: v.ry }; }, function (dx, dy, e, c) {
      var snap = e.shiftKey ? 15 : 1;
      set('rotateY', Math.round((c.ry + dx * 0.8) / snap) * snap, true); set('rotateX', Math.round((c.rx - dy * 0.8) / snap) * snap, true); paint();
    });
    stage.addEventListener('dblclick', function () { set('rotateX', 0); set('rotateY', 0); paint(); MS.commit(); MS.emit('idle'); });
    el.refresh = paint; paint();
    return el;
  };

  /* ---------- transform origin ---------- */
  U.origin = function (value, set) {
    var el = h('div.origin', { role: 'group', 'aria-label': 'Transform origin' }), cur = (value || '50% 50%').replace(/\s+/g, ' ');
    ['0%', '50%', '100%'].forEach(function (y) { ['0%', '50%', '100%'].forEach(function (x) {
      var v = x + ' ' + y;
      el.appendChild(h('button', { type: 'button', class: v === cur ? 'on' : '', title: 'Origin ' + v, 'aria-label': 'Origin ' + v, onclick: function () {
        [].forEach.call(el.children, function (c) { c.classList.remove('on'); }); this.classList.add('on'); set(v); MS.commit();
      } }));
    }); });
    return el;
  };

  /* ---------- clip box: pull the edges ---------- */
  U.clip = function (get, set, focus) {
    var win = h('div.clip-win'), el = h('div.clipbox', null, win);
    var edges = { clipT: 'top', clipR: 'right', clipB: 'bottom', clipL: 'left' };
    function paint() { var v = get(); win.style.inset = v.clipT + '% ' + v.clipR + '% ' + v.clipB + '% ' + v.clipL + '%'; }
    Object.keys(edges).forEach(function (k) {
      var hd = h('i.clip-h.' + edges[k], { title: 'Drag to clip the ' + edges[k] + ' edge' });
      U.drag(hd, function () { if (focus) focus(); return { v: get()[k], r: el.getBoundingClientRect() }; }, function (dx, dy, e, c) {
        var d = k === 'clipT' ? dy / c.r.height : k === 'clipB' ? -dy / c.r.height : k === 'clipL' ? dx / c.r.width : -dx / c.r.width;
        set(k, MS.clamp(Math.round(c.v + d * 100), 0, 100), true); paint();
      });
      win.appendChild(hd);
    });
    el.refresh = paint; paint();
    return el;
  };

  /* ---------- scroll range: where in the viewport the animation starts and ends ---------- */
  U.scrollRange = function (get, set, single) {
    var a = h('i.sr-line.from', null, h('b')), b = h('i.sr-line.to', null, h('b')), band = h('i.sr-band'), el = h('div.srange', null, h('span.sr-cap', { text: 'viewport' }), band, a, single ? null : b);
    function y(p) { return MS.clamp(p, -20, 120) * 0.72 + 14 + '%'; }
    function paint() {
      var v = get();
      a.style.top = y(v.start); a.firstChild.textContent = 'start ' + Math.round(v.start) + '%';
      if (!single) { b.style.top = y(v.end); b.firstChild.textContent = 'end ' + Math.round(v.end) + '%'; band.style.top = y(Math.min(v.start, v.end)); band.style.height = Math.abs(v.start - v.end) * 0.72 + '%'; }
      else { band.style.top = y(v.start); band.style.height = (100 - v.start) * 0.72 + '%'; }
    }
    function mk(hd, k) {
      U.drag(hd, function () { return { v: get()[k], r: el.getBoundingClientRect() }; }, function (dx, dy, e, c) { set(k, Math.round(MS.clamp(c.v + dy / (c.r.height * 0.72) * 100, -20, 120)), true); paint(); });
    }
    mk(a, 'start'); if (!single) mk(b, 'end');
    el.refresh = paint; paint();
    return el;
  };

  /* ---------- value tokens: any CSS or JS value becomes scrubbable numbers and colour swatches ---------- */
  var TOK = /(#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b)|((?<![A-Za-z_#\d.])-?(?:\d+\.?\d*|\.\d+))/g;
  U.tokens = function (value, set, o) {
    o = o || {};
    var el = h('span.tokens'), parts = [], last = 0, m, str = String(value);
    TOK.lastIndex = 0;
    while ((m = TOK.exec(str))) {
      if (m.index > last) parts.push({ t: str.slice(last, m.index) });
      parts.push(m[1] ? { c: m[1] } : { n: parseFloat(m[2]), raw: m[2] });
      last = m.index + m[0].length;
    }
    if (last < str.length) parts.push({ t: str.slice(last) });
    function join() { return parts.map(function (p) { return p.t != null ? p.t : p.c != null ? p.c : MS.fmt(p.n, 4); }).join(''); }
    function edit() {
      var i = U.text(join(), function (v) { set(v); }, '', o.aria || 'value');
      i.classList.add('tok-raw'); MS.clear(el).appendChild(i); i.focus(); i.select();
    }
    if (!parts.some(function (p) { return p.t == null; })) { el.appendChild(h('button.tok-t', { type: 'button', text: str || '(empty)', title: 'Click to edit', onclick: edit })); return el; }
    parts.forEach(function (p, i) {
      if (p.t != null) { el.appendChild(h('span.tok-t', { text: p.t, ondblclick: edit })); return; }
      if (p.c != null) {
        var full = p.c.length === 4 ? '#' + p.c[1] + p.c[1] + p.c[2] + p.c[2] + p.c[3] + p.c[3] : p.c;
        el.appendChild(h('input.tok-c', { type: 'color', value: full, 'aria-label': 'colour', oninput: function () { p.c = this.value; set(join(), true); }, onchange: function () { MS.commit(); } }));
        return;
      }
      var next = parts[i + 1] && parts[i + 1].t ? parts[i + 1].t : '', unit = (/^(px|%|deg|ms|s|em|rem|vw|vh|turn)\b/.exec(next) || [''])[0];
      var dec = (p.raw.split('.')[1] || '').length;
      var step = unit === 's' ? 0.05 : unit === 'ms' ? 10 : unit ? 1 : (dec || (Math.abs(p.n) <= 1 && o.frac)) ? 0.01 : 1;
      el.appendChild(U.num({ value: p.n, step: step, dec: dec, cls: 'tok', aria: o.aria, focus: o.focus, set: function (v, live) { p.n = v; set(join(), live); } }));
    });
    el.appendChild(h('button.tok-e', { type: 'button', title: 'Edit as text', 'aria-label': 'Edit as text', onclick: edit }, MS.icon('code', 12)));
    return el;
  };

  /* ---------- keyframe strip ---------- */
  U.kf = function (o) {
    var track = h('div.kf-track', { title: 'Click the track to add a keyframe' }), el = h('div.kf', null, track);
    o.stops.forEach(function (s, i) {
      var d = h('button.kf-d' + (i === o.sel ? '.on' : ''), { type: 'button', style: { left: s.o * 100 + '%' }, title: Math.round(s.o * 100) + '%', 'aria-label': 'Keyframe at ' + Math.round(s.o * 100) + ' percent' });
      U.drag(d, function () { return { r: track.getBoundingClientRect(), o: s.o }; }, function (dx, dy, e, c) {
        var v = MS.clamp(Math.round((c.o + dx / c.r.width) * 100) / 100, 0, 1);
        d.style.left = v * 100 + '%'; d.title = Math.round(v * 100) + '%'; o.move(i, v);
      }, function (moved) { if (!moved) o.select(i); });
      track.appendChild(d);
    });
    track.addEventListener('click', function (e) { if (e.target !== track) return; var r = track.getBoundingClientRect(); o.add(MS.clamp(Math.round((e.clientX - r.left) / r.width * 100) / 100, 0, 1)); });
    el.appendChild(h('div.kf-scale', null, h('span', { text: '0%' }), h('span', { text: '50%' }), h('span', { text: '100%' })));
    return el;
  };

  /* ---------- stagger order picture ---------- */
  U.staggerViz = function (from) {
    var el = h('div.stg'), n = 9, c = (n - 1) / 2;
    for (var i = 0; i < n; i++) {
      var k = from === 'end' ? n - 1 - i : from === 'center' ? Math.abs(i - c) : from === 'edges' ? c - Math.abs(i - c) : from === 'random' ? (i * 7919 + 13) % n : i;
      el.appendChild(h('i', { style: { height: 20 + (1 - k / (n - 1)) * 80 + '%' } }));
    }
    return el;
  };
})(window);
