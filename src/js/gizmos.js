/* Motion Studio: canvas gizmos.
   Everything drawn over the page: the hover and selection outlines, the start and end handles of
   the selected animation, rotate and scale knobs, the scroll start and end lines, and a floating
   bar of scrubbable values. All of it reads and writes through the channel adapter, so the same
   handles work for editor motions, CSS keyframes and GSAP tweens. */
(function (root) {
  'use strict';
  var MS = root.MS, h = MS.h, U = MS.ui, SB = MS.sandbox;
  var NS = 'http://www.w3.org/2000/svg';
  var ov, hovB, hovT, selB, selT, boxes = [], mboxes = [], svg, poly, dots = [], rotK, sclK, pivK, ghost, lnS, lnE, hud, tip, lastKey = '', rePose = 0, dirty = false;

  /* transform-origin as two percentages of the element's box */
  function pivotOf(v) {
    var W = { left: 0, top: 0, center: 50, right: 100, bottom: 100 }, p = String(v || '50% 50%').trim().split(/\s+/);
    function one(t, d) { return t == null ? d : W[t] != null ? W[t] : /%$/.test(t) ? parseFloat(t) : d; }
    return [one(p[0], 50), one(p[1], 50)];
  }
  function spins(m) {
    var k, s;
    for (s = 0; s < 2; s++) for (k in m[s ? 'to' : 'from'] || {}) if (/^(rotate|rotateX|rotateY|scale|scaleX|scaleY|skewX|skewY)$/.test(k)) return true;
    return !!m.origin;
  }

  MS.keyOf = function (ref) { return !ref ? '' : ref.t === 'm' ? 'm:' + ref.id : ref.key; };

  function sx(v) { return SB.left + v * SB.scale; }
  function sy(v) { return v * SB.scale; }
  function put(el, r) {
    el.style.display = '';
    el.style.transform = 'translate(' + sx(r[0]) + 'px,' + sy(r[1]) + 'px)';
    el.style.width = Math.max(0, r[2] * SB.scale) + 'px'; el.style.height = Math.max(0, r[3] * SB.scale) + 'px';
  }
  function at(el, x, y) { el.style.display = ''; el.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)'; }
  function hide(el) { if (el) el.style.display = 'none'; }
  function say(e, text) { var o = ov.getBoundingClientRect(); tip.textContent = text; at(tip, e.clientX - o.left + 16, e.clientY - o.top - 34); }

  /* the rectangle the handles belong to: the picked element if the animation targets it, else its first target */
  function anchor() {
    var inf = SB.info, el = MS.sel.el, k = MS.keyOf(MS.sel.item);
    if (!k) return null;
    var r = el && inf.sel && (el.hits || []).indexOf(k) >= 0 ? inf.sel : inf.items && inf.items.length ? inf.items[0] : null;
    return r && (r[2] || r[3]) ? r : null;
  }
  function moves() {
    var c = MS.current();
    if (!c) return false;
    return c.t === 'm' ? !(c.m.split && c.m.split !== 'none') && c.m.scope !== 'children' : true;
  }
  function off(ch, st, r) {
    var x = ch.get(st, 'x') || 0, y = ch.get(st, 'y') || 0;
    if (ch.unit(st, 'x') === '%') x = x / 100 * r[2];
    if (ch.unit(st, 'y') === '%') y = y / 100 * r[3];
    return [x, y];
  }
  function points(ch, r) {
    if (ch.mode === 'ab') return ['from', 'to'].map(function (st) {
      var has = ch.states.indexOf(st) >= 0, lock = has && ch.locked && (ch.locked(st, 'x') || ch.locked(st, 'y'));
      return { st: st, fixed: !has || lock, o: has && !lock ? off(ch, st, r) : [0, 0], p: st === 'from' ? 0 : 1, tag: st === 'from' ? 'A' : 'B', cls: st, tip: has ? (st === 'from' ? 'Start position' : 'End position') + '. Drag to move it.' : 'Resting position' };
    });
    return ch.stops().map(function (s, i, a) {
      return { st: i, fixed: false, o: off(ch, i, r), p: s.o, tag: String(Math.round(s.o * 100)), cls: i === 0 ? 'from' : i === a.length - 1 ? 'to' : 'mid', tip: 'Keyframe at ' + Math.round(s.o * 100) + '%. Drag to move it.' };
    });
  }
  function offAt(pts, p) {
    if (p == null || !pts.length) return pts.length ? pts[pts.length - 1].o : [0, 0];
    for (var i = 1; i < pts.length; i++) if (p <= pts[i].p) {
      var a = pts[i - 1], b = pts[i], t = b.p === a.p ? 1 : MS.clamp((p - a.p) / (b.p - a.p), 0, 1);
      return [a.o[0] + (b.o[0] - a.o[0]) * t, a.o[1] + (b.o[1] - a.o[1]) * t];
    }
    return pts[pts.length - 1].o;
  }
  function auto(ch) { return ch.mode === 'stops' || (ch.mode === 'ab' && ch.states.indexOf('to') >= 0); }
  function hold(ch, st) { if (SB.posed == null || ch.active() !== st) ch.activate(st); }

  /* ---------- handles ---------- */
  function mkDot() {
    var d = h('button.gz-dot', { type: 'button' });
    U.drag(d, function () {
      var ch = MS.chan(), st = d._st, r = anchor();
      if (!ch || !r || d._fixed) return false;
      hold(ch, st);
      return { x: ch.get(st, 'x') || 0, y: ch.get(st, 'y') || 0, ux: ch.unit(st, 'x'), uy: ch.unit(st, 'y'), w: Math.max(1, r[2]), h: Math.max(1, r[3]), lx: null, ly: null };
    }, function (dx, dy, e, c) {
      var ch = MS.chan(), st = d._st;
      if (!ch) return;
      var px = dx / SB.scale, py = dy / SB.scale;
      if (e.shiftKey) { if (Math.abs(px) > Math.abs(py)) py = 0; else px = 0; }
      var nx = Math.round(c.x + (c.ux === '%' ? px / c.w * 100 : px)), ny = Math.round(c.y + (c.uy === '%' ? py / c.h * 100 : py));
      if (nx !== c.lx) { c.lx = nx; ch.set(st, 'x', nx); ch = MS.chan() || ch; }
      if (ny !== c.ly) { c.ly = ny; ch.set(st, 'y', ny); ch = MS.chan() || ch; }
      SB.pose(ch.p(st));
      say(e, 'x ' + nx + (c.ux === '%' ? '%' : '') + '   y ' + ny + (c.uy === '%' ? '%' : ''));
    }, function () { hide(tip); });
    ov.appendChild(d);
    return d;
  }
  function knob(cls, icon, title, chn, start, calc, fmt) {
    var k = h('button.gz-knob.' + cls, { type: 'button', title: title, 'aria-label': title }, MS.icon(icon, 12));
    U.drag(k, function (e) {
      var ch = MS.chan(), r = anchor();
      if (!ch || !r || ch.mode === 'none') return false;
      var st = ch.active();
      if (ch.locked && ch.locked(st, chn)) { MS.toast('This value is an expression. Edit it in the inspector.'); return false; }
      hold(ch, st);
      var o = ov.getBoundingClientRect(), v = ch.get(st, chn);
      return start({ st: st, v: v == null ? (chn === 'scale' ? 1 : 0) : v, cx: o.left + sx(r[0] + r[2] / 2), cy: o.top + sy(r[1] + r[3] / 2), l: null }, e);
    }, function (dx, dy, e, c) {
      var ch = MS.chan();
      if (!ch) return;
      var v = calc(c, dx, dy, e);
      if (v !== c.l) { c.l = v; ch.set(c.st, chn, v); SB.pose((MS.chan() || ch).p(c.st)); }
      say(e, fmt(v));
    }, function () { hide(tip); });
    ov.appendChild(k);
    return k;
  }
  function mkLine(k) {
    var l = h('div.gz-line.' + (k === 'start' ? 'from' : 'to'), { title: 'Drag to move where the scroll animation ' + (k === 'start' ? 'starts' : 'ends') }, h('b'));
    U.drag(l, function () { var ch = MS.chan(); return ch && ch.scroll ? { v: ch.scroll.get()[k], l: null } : false; }, function (dx, dy, e, c) {
      var ch = MS.chan();
      if (!ch || !ch.scroll) return;
      var v = Math.round(MS.clamp(c.v + dy / Math.max(1, SB.info.vh * SB.scale) * 100, -20, 120));
      if (v !== c.l) { c.l = v; ch.scroll.set(k, v); }
    });
    ov.appendChild(l);
    return l;
  }

  /* ---------- floating value bar ---------- */
  function hudBuild() {
    var ch = MS.chan(), c = MS.current();
    MS.clear(hud);
    if (!ch || !c) return;
    var st = ch.mode === 'none' ? null : ch.active(), held = SB.posed != null;
    hud.appendChild(h('span.gz-name', { text: c.t === 'm' ? c.m.name || 'Motion' : c.it.type === 'cssanim' ? c.it.name : c.it.label || c.it.sel || c.it.method }));
    if (ch.mode === 'ab') hud.appendChild(h('div.gz-states', null, ch.states.map(function (s) {
      return h('button.' + s + (held && st === s ? '.on' : ''), { type: 'button', text: s === 'from' ? 'A  From' : 'B  To', title: 'Hold this pose on the canvas and edit it', 'aria-pressed': String(held && st === s), onclick: function () { var x = MS.chan(); if (x) x.activate(s); } });
    })));
    if (ch.mode === 'stops') hud.appendChild(h('div.gz-states', null, ch.stops().map(function (s, i, a) {
      return h('button.' + (i === 0 ? 'from' : i === a.length - 1 ? 'to' : 'mid') + (held && st === i ? '.on' : ''), { type: 'button', text: i === 0 ? 'A  From' : i === a.length - 1 ? 'B  To' : Math.round(s.o * 100) + '%', title: 'Hold this keyframe on the canvas and edit it', onclick: function () { var x = MS.chan(); if (x) x.activate(i); } });
    })));
    function field(k, label, def, step, unit) {
      if (ch.locked && ch.locked(st, k)) return;
      var v = ch.get(st, k);
      hud.appendChild(U.num({ label: label, value: v == null ? def : v, step: step, unit: unit, cls: 'hud' + (v == null ? '.unset' : ''), aria: label,
        focus: function () { var x = MS.chan(); if (x) hold(x, st); },
        set: function (val) { var x = MS.chan(); if (!x) return; x.set(st, k, val); SB.pose((MS.chan() || x).p(st)); } }));
    }
    if (st != null) {
      field('x', 'X', 0, 1, ch.unit(st, 'x') === '%' ? '%' : 'px');
      field('y', 'Y', 0, 1, ch.unit(st, 'y') === '%' ? '%' : 'px');
      field('rotate', 'R', 0, 1, '°');
      field('scale', 'S', 1, 0.01, '');
      if (ch.opacity) field('opacity', 'O', 1, 0.01, '');
    }
    if (ch.time) {
      hud.appendChild(U.num({ label: 'Time', value: ch.time.dur(), step: 0.05, min: 0, max: 120, unit: 's', cls: 'hud', aria: 'Duration', set: function (v) { var t = MS.timeOf(MS.sel.item); if (t) t.setDur(v); } }));
      hud.appendChild(U.num({ label: 'Wait', value: ch.time.delay(), step: 0.05, min: 0, max: 120, unit: 's', cls: 'hud', aria: 'Delay', set: function (v) { var t = MS.timeOf(MS.sel.item); if (t) t.setDelay(v); } }));
    }
    hud.appendChild(U.btn('', 'play', function () { SB.play(); }, 'ghost.sq', 'Play (Space)'));
    hud.appendChild(U.btn('Clone', 'clone', function () { if (MS.sel.item) MS.gallery.add(MS.sel.item); }, 'tiny', 'Clone this animation to your library'));
  }

  /* ---------- layout: runs on every frame report from the page ---------- */
  function layout() {
    if (!ov) return;
    var inf = SB.info, sel = MS.sel.el, on = SB.mode === 'select' && SB.ready, i;
    ov.classList.toggle('off', !on);
    if (!on) return;

    var hv = SB.hover;
    if (hv && hv.r && !MS.busy) { put(hovB, hv.r); hovT.textContent = hv.l; } else hide(hovB);

    if (sel && inf.sel && (inf.sel[2] || inf.sel[3])) {
      put(selB, inf.sel);
      selT.textContent = sel.kind + '  ' + sel.label;
      selB.classList.toggle('flip', sy(inf.sel[1]) < 28);
    } else hide(selB);

    var r = anchor(), its = MS.sel.item ? inf.items || [] : [];
    its.forEach(function (ir, n) {
      var b = boxes[n] || (boxes[n] = ov.insertBefore(h('div.gz-item'), ov.firstChild));
      if (r && ir[0] === r[0] && ir[1] === r[1] && ir[2] === r[2] && ir[3] === r[3] && sel && r === inf.sel) hide(b); else put(b, ir);
    });
    for (i = its.length; i < boxes.length; i++) hide(boxes[i]);

    /* Shift+click selection: numbered in the order the elements will play */
    var mu = MS.sel.multi.length > 1 ? inf.multi || [] : [];
    mu.forEach(function (mr, n) {
      var b = mboxes[n] || (mboxes[n] = ov.insertBefore(h('div.gz-multi', null, h('b')), ov.firstChild));
      put(b, mr); b.firstChild.textContent = n + 1;
    });
    for (i = mu.length; i < mboxes.length; i++) hide(mboxes[i]);

    /* in the Design tab the canvas handles resize and round the element instead */
    var ch = MS.chan();
    if (ch && r && ch.mode !== 'none' && MS.ltab !== 'design') {
      var pts = points(ch, r), o = moves() ? offAt(pts, SB.posed) : [0, 0], cx = r[0] + r[2] / 2 - o[0], cy = r[1] + r[3] / 2 - o[1];
      var act = SB.posed != null ? ch.active() : null, str = '';
      var same = pts.length === 2 && Math.abs(pts[0].o[0] - pts[1].o[0]) * SB.scale < 8 && Math.abs(pts[0].o[1] - pts[1].o[1]) * SB.scale < 8;
      var mw = ov.clientWidth - 14, mh = ov.clientHeight - 14;
      /* pivot: the point rotation and scale happen around */
      var c0 = MS.current(), pv = null;
      if (c0 && c0.t === 'm' && ch.mode === 'ab' && moves() && spins(c0.m)) {
        var og = pivotOf(c0.m.origin);
        pv = [MS.clamp(sx(r[0] + r[2] * og[0] / 100), 8, mw), MS.clamp(sy(r[1] + r[3] * og[1] / 100), 8, mh)];
        at(pivK, pv[0], pv[1]);
      } else hide(pivK);
      while (dots.length < pts.length) dots.push(mkDot());
      pts.forEach(function (p, n) {
        var d = dots[n], x = sx(cx + p.o[0]), y = sy(cy + p.o[1]);
        str += x + ',' + y + ' ';
        if (same) x += n ? 14 : -14;
        /* a handle that lands on the pivot steps aside, so each of the three can be grabbed on its own */
        if (pv && Math.abs(x - pv[0]) < 24 && Math.abs(y - pv[1]) < 22) x = pv[0] + (n ? 24 : -24);
        d._st = p.st; d._fixed = p.fixed;
        d.className = 'gz-dot ' + p.cls + (p.fixed ? ' fixed' : '') + (act === p.st ? ' on' : '');
        d.textContent = p.tag; d.title = p.tip; d.setAttribute('aria-label', p.tip);
        at(d, x, y);
      });
      for (i = pts.length; i < dots.length; i++) hide(dots[i]);
      poly.setAttribute('points', str); svg.style.display = '';
      at(rotK, MS.clamp(sx(r[0] + r[2]) + 20, 14, mw), MS.clamp(sy(r[1] + r[3] / 2), 14, mh));
      at(sclK, MS.clamp(sx(r[0] + r[2]), 14, mw), MS.clamp(sy(r[1] + r[3]), 14, mh));

      /* onion skin: an outline of the pose you are not looking at, so start and end are both on screen */
      var gs = 1, gr = 0, far = null;
      if (ch.mode === 'ab' && pts.length === 2 && moves()) {
        var here = SB.posed != null && SB.posed < 0.5 ? pts[0] : pts[1];
        far = here === pts[0] ? pts[1] : pts[0];
        var s1 = ch.get(here.st, 'scale'), s2 = ch.get(far.st, 'scale');
        gs = (s2 == null ? 1 : s2) / ((s1 == null ? 1 : s1) || 1);
        gr = (ch.get(far.st, 'rotate') || 0) - (ch.get(here.st, 'rotate') || 0);
        if (same && gs === 1 && gr === 0) far = null;
      }
      if (far) {
        ghost.className = 'gz-ghost ' + far.cls;
        ghost.style.display = '';
        ghost.style.width = r[2] * SB.scale + 'px'; ghost.style.height = r[3] * SB.scale + 'px';
        ghost.style.transform = 'translate(' + sx(cx + far.o[0] - r[2] / 2) + 'px,' + sy(cy + far.o[1] - r[3] / 2) + 'px) rotate(' + gr + 'deg) scale(' + gs + ')';
      } else hide(ghost);
    } else {
      dots.forEach(hide); hide(svg); hide(rotK); hide(sclK); hide(ghost); hide(pivK);
    }

    if (ch && ch.scroll && inf.vh) {
      var v = ch.scroll.get(), w = inf.vw * SB.scale;
      at(lnS, SB.left, sy(inf.vh * v.start / 100)); lnS.style.width = w + 'px'; lnS.firstChild.textContent = (ch.scroll.single ? 'plays at ' : 'start ') + Math.round(v.start) + '%';
      if (!ch.scroll.single) { at(lnE, SB.left, sy(inf.vh * v.end / 100)); lnE.style.width = w + 'px'; lnE.firstChild.textContent = 'end ' + Math.round(v.end) + '%'; } else hide(lnE);
    } else { hide(lnS); hide(lnE); }

    if (hud.firstChild) {
      hud.style.display = '';
      /* docked to the top edge of the canvas, out of the way of the handles; it drops to the bottom when the element sits up there */
      var W = ov.clientWidth, H = ov.clientHeight, hw = hud.offsetWidth, hh = hud.offsetHeight;
      var up = r && sy(r[1]) < hh + 44 && sy(r[1] + r[3]) > 0;
      at(hud, Math.max(6, (W - hw) / 2), up ? H - hh - 8 : 8);
    } else hide(hud);
  }
  var lay = MS.raf(layout);
  var refresh = MS.raf(function () {
    if (MS.busy && hud.contains(MS.busy)) dirty = true; else { dirty = false; hudBuild(); }
    layout();
  });

  MS.gizmos = {
    init: function (el) {
      ov = el;
      hovT = h('span'); hovB = h('div.gz-hover', null, hovT);
      selT = h('span.gz-tag');
      selB = h('div.gz-sel', null, h('div.gz-top', null, selT,
        U.btn('Animate', 'plus', function () { MS.emit('left', 'add'); }, 'tiny', 'Add an animation to this element'),
        U.btn('', 'pen', function () { MS.emit('left', 'design'); }, 'tiny.sq', 'Edit this element\u2019s design'),
        U.btn('', 'code', function () { MS.emit('tab', 'code'); }, 'tiny.sq', 'Edit this element\u2019s code'),
        U.btn('', 'layers', function () { var p = MS.sel.el && MS.sel.el.path; if (p && p.length > 1) SB.post('sel', { i: p[p.length - 2].i }); }, 'tiny.sq', 'Select the parent element')));
      svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'gz-path'); svg.setAttribute('aria-hidden', 'true');
      poly = document.createElementNS(NS, 'polyline'); svg.appendChild(poly);
      tip = h('div.gz-tip'); hud = h('div.gz-hud', { role: 'toolbar', 'aria-label': 'Values of the selected animation' });
      [hovB, selB, svg].forEach(function (n) { ov.appendChild(n); });
      lnS = mkLine('start'); lnE = mkLine('end');
      rotK = knob('rot', 'reload', 'Drag to rotate. Hold Shift to snap to 15°.', 'rotate', function (c, e) {
        c.pa = Math.atan2(e.clientY - c.cy, e.clientX - c.cx); c.acc = 0; return c;
      }, function (c, dx, dy, e) {
        var a = Math.atan2(e.clientY - c.cy, e.clientX - c.cx), d = a - c.pa;
        if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI;
        c.acc += d; c.pa = a;
        var v = c.v + c.acc * 180 / Math.PI;
        return e.shiftKey ? Math.round(v / 15) * 15 : Math.round(v);
      }, function (v) { return 'rotate ' + v + '°'; });
      sclK = knob('scl', 'view', 'Drag to scale', 'scale', function (c) { return c; }, function (c, dx, dy) {
        return Math.max(0, +(c.v + (dx + dy) / 180).toFixed(2));
      }, function (v) { return 'scale ' + v; });
      ghost = h('div.gz-ghost'); ov.insertBefore(ghost, ov.firstChild);
      pivK = h('button.gz-pivot', { type: 'button', title: 'Pivot. Drag to move the point the element rotates and scales around. Hold Shift to snap to edges and centre.', 'aria-label': 'Pivot point' });
      U.drag(pivK, function () {
        var c = MS.current(), r = anchor();
        if (!c || c.t !== 'm' || !r) return false;
        var og = pivotOf(c.m.origin);
        return { id: c.m.id, x: og[0], y: og[1], w: Math.max(1, r[2]), h: Math.max(1, r[3]), l: '' };
      }, function (dx, dy, e, c) {
        var step = e.shiftKey ? 50 : 5;
        var x = MS.clamp(Math.round((c.x + dx / SB.scale / c.w * 100) / step) * step, 0, 100), y = MS.clamp(Math.round((c.y + dy / SB.scale / c.h * 100) / step) * step, 0, 100), v = x + '% ' + y + '%';
        if (v !== c.l) { c.l = v; MS.patchMotion(c.id, function (m) { m.origin = v; }); }
        say(e, 'pivot ' + x + '%  ' + y + '%');
      }, function () { hide(tip); });
      ov.appendChild(pivK);
      ov.appendChild(hud); ov.appendChild(tip);
      [hovB, selB, svg, rotK, sclK, pivK, ghost, lnS, lnE, hud, tip].forEach(hide);

      MS.on('frame hover mode vp multi ltab', lay);
      MS.on('state change counts loaded', refresh);
      MS.on('idle', function () { if (dirty) refresh(); else lay(); });
      MS.on('select', function () {
        var k = MS.keyOf(MS.sel.item);
        if (k !== lastKey) {
          lastKey = k; clearTimeout(rePose);
          SB.watch();
          var ch = MS.chan();
          if (ch && auto(ch)) ch.activate(ch.active());
        }
        refresh();
      });
      /* after a preview run, settle back into the pose being edited so the handles line up again */
      MS.on('played', function () {
        clearTimeout(rePose);
        var ch = MS.chan(), key = MS.keyOf(MS.sel.item);
        if (!ch || !auto(ch)) return;
        var t = ch.time ? ch.time.delay() + ch.time.dur() + ch.time.extra() : 1.4;
        rePose = setTimeout(function () {
          var x = MS.chan();
          if (x && MS.keyOf(MS.sel.item) === key && SB.posed == null && auto(x)) x.activate(x.active());
        }, MS.clamp(t, 0.3, 10) * 1000 + 500);
        refresh();
      });
      MS.on('loaded', function () {
        if (SB.posed != null) setTimeout(function () { if (SB.posed != null) SB.pose(SB.posed); }, 320);
      });
    }
  };
})(window);
