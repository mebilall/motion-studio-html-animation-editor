/* Motion Studio: the motion runtime.
   One self-contained function. The editor serialises it into the sandbox for the live canvas
   and into the exported file, so what you see while editing is what ships. No dependencies:
   it drives the Web Animations API, which gives exact seeking for scroll scrub, hover reverse
   and the editor's playhead. */
(function (root) {
  'use strict';
  root.MS.MXRuntime = function (data, opt) {
    opt = opt || {};
    var W = window, D = document, scope = opt.root || D, ed = !!opt.editor;
    var insts = {}, order = [], held = {}, rafId = 0, lastSH = -1, bound = false;
    /* data.force is the export option "play even when the visitor asks for reduced motion" */
    var reduce = !ed && !opt.preview && !data.force && W.matchMedia && W.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var TF = ['x', 'y', 'z', 'rotateX', 'rotateY', 'rotate', 'skewX', 'skewY', 'scale', 'scaleX', 'scaleY'];
    var ONE = { scale: 1, scaleX: 1, scaleY: 1, opacity: 1 };

    function val(s, k) { return s[k] == null ? (ONE[k] != null ? ONE[k] : 0) : s[k]; }
    function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
    function tf(s, keys, m) {
      var t = m.persp ? 'perspective(' + m.persp + 'px) ' : '';
      if (keys.x || keys.y || keys.z) t += 'translate3d(' + val(s, 'x') + (m.xu || 'px') + ',' + val(s, 'y') + (m.yu || 'px') + ',' + val(s, 'z') + 'px) ';
      if (keys.rotateX) t += 'rotateX(' + val(s, 'rotateX') + 'deg) ';
      if (keys.rotateY) t += 'rotateY(' + val(s, 'rotateY') + 'deg) ';
      if (keys.rotate) t += 'rotate(' + val(s, 'rotate') + 'deg) ';
      if (keys.skewX || keys.skewY) t += 'skew(' + val(s, 'skewX') + 'deg,' + val(s, 'skewY') + 'deg) ';
      if (keys.scale || keys.scaleX || keys.scaleY) t += 'scale(' + val(s, 'scale') * val(s, 'scaleX') + ',' + val(s, 'scale') * val(s, 'scaleY') + ')';
      return t.trim();
    }
    function clip(s) { return 'inset(' + val(s, 'clipT') + '% ' + val(s, 'clipR') + '% ' + val(s, 'clipB') + '% ' + val(s, 'clipL') + '%)'; }
    function camel(p) { return p === 'float' ? 'cssFloat' : p === 'offset' ? 'cssOffset' : p.indexOf('--') === 0 ? p : p.replace(/-([a-z])/g, function (_, c) { return c.toUpperCase(); }); }

    /* transform and filter are layered on top of whatever the page already applies (composite add),
       everything else replaces, exactly like a CSS animation would */
    function frames(m) {
      var k, add = null, rep = null;
      if (m.keys) return { rep: m.keys.map(function (s) { var o = { offset: s.o }; for (var p in s.css) o[camel(p)] = s.css[p]; return o; }) };
      var A = m.from || {}, B = m.to || {}, keys = {};
      for (k in A) keys[k] = 1;
      for (k in B) keys[k] = 1;
      if (TF.some(function (t) { return keys[t]; })) { add = {}; add.transform = [tf(A, keys, m), tf(B, keys, m)]; }
      if (keys.blur) { add = add || {}; add.filter = ['blur(' + val(A, 'blur') + 'px)', 'blur(' + val(B, 'blur') + 'px)']; }
      if (keys.opacity) { rep = {}; rep.opacity = [val(A, 'opacity'), val(B, 'opacity')]; }
      if (keys.clipT || keys.clipR || keys.clipB || keys.clipL) { rep = rep || {}; rep.clipPath = [clip(A), clip(B)]; }
      if (m.css) for (k in m.css) { rep = rep || {}; rep[camel(k)] = m.css[k]; }
      return { add: add, rep: rep };
    }
    function anim(el, kf, t, add, bag) {
      var a;
      try { a = el.animate(kf, add ? Object.assign({ composite: 'add' }, t) : t); } catch (e) { try { a = el.animate(kf, t); } catch (e2) { return; } }
      a.pause(); a._d = t.delay || 0; bag.push(a);
    }

    /* ---------- text splitting ---------- */
    function split(el, mode, mask, I) {
      var pieces = [], words = [], tw = D.createTreeWalker(el, NodeFilter.SHOW_TEXT), nodes = [], n;
      while ((n = tw.nextNode())) if (n.nodeValue.trim() && !/^(script|style)$/i.test(n.parentNode.tagName)) nodes.push(n);
      nodes.forEach(function (node) {
        var frag = D.createDocumentFragment(), made = [];
        node.nodeValue.split(/(\s+)/).forEach(function (tok) {
          if (!tok) return;
          if (/^\s+$/.test(tok)) { var sp = D.createTextNode(' '); frag.appendChild(sp); made.push(sp); return; }
          var w = D.createElement('span'); w.className = 'mx-w'; w.style.cssText = 'display:inline-block;white-space:pre';
          if (mode === 'chars') {
            Array.from(tok).forEach(function (ch) {
              var c = D.createElement('span'); c.className = 'mx-c'; c.style.display = 'inline-block'; c.textContent = ch;
              w.appendChild(wrap(c)); pieces.push(c);
            });
          } else { w.textContent = tok; pieces.push(w); }
          var top = mode === 'chars' ? w : wrap(w);
          words.push(top); frag.appendChild(top); made.push(top);
        });
        node.parentNode.insertBefore(frag, node);
        node.parentNode.removeChild(node);
        I.undo.push(function () { if (made[0] && made[0].parentNode) { made[0].parentNode.insertBefore(node, made[0]); made.forEach(function (x) { x.remove(); }); } });
      });
      function wrap(inner) {
        if (!mask) return inner;
        var o = D.createElement('span'); o.className = 'mx-m';
        o.style.cssText = 'display:inline-block;overflow:hidden;vertical-align:top;padding:0.1em 0.04em 0.16em;margin:-0.1em -0.04em -0.16em';
        o.appendChild(inner); return o;
      }
      var lines = null;
      if (mode === 'lines') {
        var tops = [], lastTop = null, li = -1;
        lines = words.map(function (w) { var t = Math.round(w.getBoundingClientRect().top + W.scrollY); if (lastTop == null || Math.abs(t - lastTop) > 3) { li++; lastTop = t; } tops.push(t); return li; });
      }
      return { pieces: pieces, lines: lines };
    }

    function order_(n, st, lines) {
      var from = (st && st.from) || 'start', cnt = lines ? Math.max.apply(null, lines.concat([0])) + 1 : n, c = (cnt - 1) / 2, out = [];
      for (var i = 0; i < n; i++) {
        var k = lines ? lines[i] : i;
        out.push(from === 'end' ? cnt - 1 - k : from === 'center' ? Math.abs(k - c) : from === 'edges' ? c - Math.abs(k - c) : from === 'random' ? (k * 7919 + 13) % cnt : k);
      }
      return out;
    }
    function find(m) {
      var els = [];
      try { els = [].slice.call(scope.querySelectorAll(m.sel)); } catch (e) {}
      return els.filter(function (e) { return !e.closest('[data-mx-ui]'); });
    }
    /* Linked animations share one trigger element: the nearest ancestor that matches m.trig,
       or the first match on the page. Hovering a card can then move its image, title and arrow. */
    function lead(m, el) {
      if (!m.trig) return el;
      var t = null;
      try { t = el.closest(m.trig) || scope.querySelector(m.trig); } catch (e) {}
      return t || el;
    }

    /* ---------- build one motion ---------- */
    function build(m) {
      var I = { m: m, units: [], undo: [], scroll: false };
      if (m.enabled === false || reduce) return I;
      var els = find(m);
      if (!els.length) return I;
      if (m.kind === 'mouse') return mouse(I, els);
      if (m.kind === 'marquee') return marquee(I, els);
      if (m.kind === 'counter') return counter(I, els);
      var f = frames(m), dur = Math.max(1, (m.dur == null ? 0.8 : m.dur) * 1000), each = ((m.stagger && m.stagger.each) || 0) * 1000;
      var loop = m.trigger === 'loop', base = m.trigger === 'scrub' || m.trigger === 'mousemove' ? 0 : (m.delay || 0) * 1000;
      var T = { duration: dur, easing: m.ease || 'ease', fill: 'both', iterations: loop ? (m.repeat > 0 ? m.repeat : Infinity) : 1, direction: loop && m.alt !== false ? 'alternate' : 'normal' };
      I.each = each;
      els.forEach(function (el) {
        var pieces = [el], lines = null, trig = lead(m, el);
        if (m.scope === 'children') pieces = [].slice.call(el.children);
        if (m.split && m.split !== 'none') {
          var all = [], allLines = [], off = 0;
          pieces.forEach(function (p) {
            var r = split(p, m.split, m.mask, I);
            all = all.concat(r.pieces);
            if (r.lines) { allLines = allLines.concat(r.lines.map(function (x) { return x + off; })); off = allLines.length ? Math.max.apply(null, allLines) + 1 : 0; }
          });
          pieces = all; lines = m.split === 'lines' ? allLines : null;
        }
        if (!pieces.length) return;
        var u = { el: trig, anims: [], total: 0, on: false, p: -1 }, ord = order_(pieces.length, m.stagger, lines), mx = 0;
        pieces.forEach(function (p, i) {
          var t = Object.assign({}, T, { delay: base + ord[i] * each });
          mx = Math.max(mx, ord[i] * each);
          if (m.origin) { var po = p.style.transformOrigin; I.undo.push(function () { p.style.transformOrigin = po; }); p.style.transformOrigin = m.origin; }
          if (m.draw && p.getTotalLength) {
            var L = p.getTotalLength(), pd = p.style.strokeDasharray;
            I.undo.push(function () { p.style.strokeDasharray = pd; });
            p.style.strokeDasharray = L; anim(p, { strokeDashoffset: [L, 0] }, t, false, u.anims);
          }
          if (f.add) anim(p, f.add, t, true, u.anims);
          if (f.rep) anim(p, f.rep, t, false, u.anims);
        });
        u.total = base + dur + mx;
        I.units.push(u);
      });
      bind(I);
      return I;
    }

    /* ---------- unit playback ---------- */
    function seekU(u, t) {
      if (u.set) { u.set(clamp(t / u.total)); return; }
      for (var i = 0; i < u.anims.length; i++) { var a = u.anims[i]; if (a.playState !== 'paused') a.pause(); a.currentTime = t; }
    }
    function startU(I, u, k) {
      var shift = (k || 0) * (I.each || 0);
      if (u.run) { u.run(); return; }
      u.anims.forEach(function (a) {
        if (a.effect && a.effect.updateTiming && I.units.length > 1) a.effect.updateTiming({ delay: a._d + shift });
        a.playbackRate = 1; a.currentTime = 0; a.play();
      });
    }
    function dirU(u, dir) {
      u.anims.forEach(function (a) {
        if (dir < 0 && !(a.currentTime > 0)) return;
        if (dir > 0 && a.playState === 'finished' && a.playbackRate > 0) return;
        a.playbackRate = dir; a.play();
      });
    }
    function listen(I, el, ev, fn, o) { el.addEventListener(ev, fn, o); I.undo.push(function () { el.removeEventListener(ev, fn, o); }); }
    function bind(I) {
      var m = I.m, tr = m.trigger || 'load';
      if (opt.preview) return;
      if (tr === 'load' || tr === 'loop') I.units.forEach(function (u, i) { startU(I, u, i); });
      else if (tr === 'hover') I.units.forEach(function (u) {
        listen(I, u.el, 'pointerenter', function () { if (held[m.id] == null) dirU(u, 1); });
        listen(I, u.el, 'pointerleave', function () { if (held[m.id] == null) dirU(u, -1); });
      });
      else if (tr === 'click') I.units.forEach(function (u) {
        listen(I, u.el, 'click', function () { if (held[m.id] != null) return; u.on = !u.on; dirU(u, u.on ? 1 : -1); });
      });
      else if (tr === 'mousemove') pointer(I);
      else if (tr === 'event') custom(I);
      else if (tr === 'popover' || tr === 'modal') overlay(I, tr);
      else I.scroll = true;
    }

    /* ---------- mouse move: the pointer position is the playhead ---------- */
    function pointer(I) {
      var m = I.m, o = m.move || {}, axis = o.axis || 'x', near = axis === 'near', page = near || o.area !== 'element';
      var sm = Math.min(0.97, o.smooth == null ? 0.85 : o.smooth), rest = near || !page ? 0 : 0.5;
      I.units.forEach(function (u) { u.tp = rest; u.p = -1; });
      function aim(e, one) {
        (one ? [one] : I.units).forEach(function (u) {
          if (near) {
            var b = u.el.getBoundingClientRect(), dx = e.clientX - (b.left + b.width / 2), dy = e.clientY - (b.top + b.height / 2);
            u.tp = clamp(1 - Math.sqrt(dx * dx + dy * dy) / Math.max(1, o.radius || 300));
            return;
          }
          var r = page ? { left: 0, top: 0, width: W.innerWidth, height: W.innerHeight } : u.el.getBoundingClientRect();
          u.tp = axis === 'y' ? clamp((e.clientY - r.top) / Math.max(1, r.height)) : clamp((e.clientX - r.left) / Math.max(1, r.width));
        });
        kick();
      }
      if (page) listen(I, W, 'pointermove', function (e) { aim(e); }, { passive: true });
      else I.units.forEach(function (u) {
        listen(I, u.el, 'pointermove', function (e) { aim(e, u); }, { passive: true });
        listen(I, u.el, 'pointerleave', function () { u.tp = rest; kick(); });
      });
      I.frame = function () {
        var busy = false;
        if (held[m.id] != null) return false;
        I.units.forEach(function (u) {
          if (u.p < 0 || !sm) u.p = u.tp; else u.p += (u.tp - u.p) * (1 - sm);
          if (Math.abs(u.tp - u.p) > 0.0005) busy = true; else u.p = u.tp;
          if (u.lp !== u.p) { u.lp = u.p; seekU(u, u.p * u.total); }
        });
        return busy;
      };
    }

    /* ---------- custom event: window.dispatchEvent(new CustomEvent(name)) from anywhere ----------
       Listening in the capture phase on window catches events dispatched on any node, bubbling or not. */
    function custom(I) {
      var m = I.m, ev = m.event || {}, name = ev.name || 'ms:play';
      listen(I, W, name, function () {
        if (held[m.id] != null) return;
        I.units.forEach(function (u, i) {
          if (ev.mode === 'toggle') { u.on = !u.on; dirU(u, u.on ? 1 : -1); } else { u.on = true; startU(I, u, i); }
        });
      }, true);
      if (ev.off) listen(I, W, ev.off, function () {
        if (held[m.id] != null) return;
        I.units.forEach(function (u) { u.on = false; dirU(u, -1); });
      }, true);
    }

    /* ---------- popover and modal: play on open, reverse on close ----------
       A popover reports itself with a toggle event. A <dialog> has no open event, and hand-built
       modals flip a class or an attribute, so those are watched with a MutationObserver. */
    function overlay(I, tr) {
      var m = I.m, o = m.over || {};
      I.units.forEach(function (u, i) {
        var host = null;
        try { host = o.src ? scope.querySelector(o.src) : null; } catch (e) {}
        if (!host) host = u.el.closest(tr === 'popover' ? '[popover],details' : 'dialog,[role="dialog"],[aria-modal="true"]') || u.el;
        function isOpen() {
          if (o.cls) return host.classList.contains(o.cls);
          if (host.tagName === 'DIALOG' || host.tagName === 'DETAILS') return !!host.open;
          if (host.hasAttribute('popover')) { try { return host.matches(':popover-open'); } catch (e) { return false; } }
          if (host.hasAttribute('hidden') || host.getAttribute('aria-hidden') === 'true') return false;
          var cs = W.getComputedStyle(host);
          return cs.display !== 'none' && cs.visibility !== 'hidden';
        }
        var was = isOpen();
        function check() {
          var now = isOpen();
          if (now === was) return;
          was = now;
          if (held[m.id] != null) return;
          u.on = now;
          if (now) startU(I, u, i); else dirU(u, -1);
        }
        listen(I, host, 'toggle', function () { setTimeout(check, 0); });
        listen(I, host, 'close', check);
        if (W.MutationObserver) {
          var mo = new MutationObserver(check);
          mo.observe(host, { attributes: true, attributeFilter: ['open', 'class', 'hidden', 'aria-hidden', 'style'] });
          I.undo.push(function () { mo.disconnect(); });
        }
        if (was) { u.on = true; seekU(u, u.total); }
      });
    }

    /* ---------- scroll: in-view and scrub share one frame loop ---------- */
    function docTop(el) {
      if (!('offsetTop' in el) || scope !== D) return el.getBoundingClientRect().top + W.scrollY;
      for (var y = 0, e = el; e; e = e.offsetParent) y += e.offsetTop;
      return y;
    }
    /* Pages that scroll inside a wrapper (html and body locked, a tall div doing the scrolling)
       never move window.scrollY. Each unit remembers its scrolling ancestors so their offsets count. */
    function scrollers(el) {
      var out = [];
      for (var e = el.parentElement; e && e !== D.documentElement; e = e.parentElement) {
        if (e.scrollHeight <= e.clientHeight + 1) continue;
        var ov = W.getComputedStyle(e).overflowY;
        if (ov === 'auto' || ov === 'scroll') out.push(e);
      }
      return out;
    }
    function measure() {
      order.forEach(function (id) { var I = insts[id]; if (I && I.scroll) I.units.forEach(function (u) { u.dt = docTop(u.el); u.sc = scrollers(u.el); }); });
    }
    /* An animation whose elements did not exist yet (content rendered by the page's own scripts
       after load) is built as soon as they appear. Without this the exported file skips them,
       while the editor, where you add the animation after the page has settled, shows them. */
    function late() {
      var built = false;
      order.forEach(function (id) {
        var I = insts[id];
        if (!I || I.units.length || I.m.enabled === false || reduce || (I.tries || 0) > 3 || !find(I.m).length) return;
        var j = I.j, n = (I.tries || 0) + 1;
        destroy(I);
        I = insts[id] = build(I.m); I.j = j; I.tries = n; built = true;
        if (held[id] != null) api.seek(id, held[id]);
      });
      if (built) { measure(); kick(); }
    }
    function tick() {
      rafId = 0;
      var vh = W.innerHeight, sy = W.scrollY, again = false, sh = D.documentElement.scrollHeight;
      if (sh !== lastSH) { lastSH = sh; measure(); }
      order.forEach(function (id) {
        var I = insts[id];
        if (!I) return;
        if (I.frame && I.frame()) again = true;
        if (!I.scroll || held[id] != null) return;
        var m = I.m, s = m.scroll || {}, st = (s.start == null ? 85 : s.start) / 100 * vh, en = (s.end == null ? 30 : s.end) / 100 * vh, batch = [];
        I.units.forEach(function (u) {
          var top = u.dt - sy;
          if (u.sc) for (var q = 0; q < u.sc.length; q++) top -= u.sc[q].scrollTop;
          if (m.trigger === 'inview') {
            if (!u.on && top < st) { u.on = true; batch.push(u); }
            else if (u.on && s.once === false && top > vh) { u.on = false; seekU(u, 0); }
          } else {
            var p = clamp((st - top) / Math.max(1, st - en)), sm = Math.min(0.97, s.smooth || 0);
            if (u.p < 0 || !sm) u.p = p; else u.p += (p - u.p) * (1 - sm);
            if (Math.abs(p - u.p) > 0.0004) again = true; else u.p = p;
            if (u.lp !== u.p) { u.lp = u.p; seekU(u, u.p * u.total); }
          }
        });
        batch.forEach(function (u, k) { startU(I, u, k); });
      });
      if (again) kick();
    }
    function kick() { if (!rafId) rafId = requestAnimationFrame(tick); }
    function globals() {
      if (bound || opt.preview) return;
      bound = true;
      W.addEventListener('scroll', kick, { passive: true });
      D.addEventListener('scroll', kick, { passive: true, capture: true });
      W.addEventListener('resize', function () { measure(); kick(); });
      W.addEventListener('load', function () { late(); measure(); kick(); });
      if (W.MutationObserver && D.documentElement) {
        var lateT = 0;
        new MutationObserver(function () { clearTimeout(lateT); lateT = setTimeout(late, 120); }).observe(D.documentElement, { childList: true, subtree: true });
      }
    }

    /* ---------- pointer driven: tilt, magnetic, parallax ---------- */
    function mouse(I, els) {
      var m = I.m, o = m.mouse || {}, mode = o.mode || 'tilt', sm = o.smooth == null ? 0.86 : o.smooth, live = [];
      els.forEach(function (el) {
        var u = { el: el, anims: [], total: 1000, x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, r: null }, fx, fy, a = o.max == null ? 12 : o.max, d = o.dist == null ? 24 : o.dist;
        if (mode === 'tilt') { var P = 'perspective(' + (m.persp || 800) + 'px) '; fx = [P + 'rotateY(' + -a + 'deg)', P + 'rotateY(' + a + 'deg)']; fy = ['rotateX(' + a + 'deg)', 'rotateX(' + -a + 'deg)']; }
        else { fx = ['translateX(' + -d + 'px)', 'translateX(' + d + 'px)']; fy = ['translateY(' + -d + 'px)', 'translateY(' + d + 'px)']; }
        var T = { duration: 1000, fill: 'both', easing: 'linear' };
        anim(el, { transform: fx }, T, true, u.anims); anim(el, { transform: fy }, T, true, u.anims);
        u.set = function (p) { u.tx = u.ty = u.x = u.y = p; paint(); };
        function paint() { if (u.anims[0]) u.anims[0].currentTime = u.x * 1000; if (u.anims[1]) u.anims[1].currentTime = u.y * 1000; }
        u.paint = paint; paint();
        u.run = function () { var t0 = performance.now(); u.demo = function () { var t = (performance.now() - t0) / 1600; if (t > 1) { u.demo = null; u.tx = u.ty = 0.5; return; } u.tx = 0.5 + 0.5 * Math.cos(t * 6.283); u.ty = 0.5 + 0.5 * Math.sin(t * 6.283); }; kick(); };
        if (!opt.preview) {
          if (mode === 'parallax') listen(I, W, 'pointermove', function (e) { u.tx = e.clientX / W.innerWidth; u.ty = e.clientY / W.innerHeight; kick(); }, { passive: true });
          else {
            listen(I, el, 'pointerenter', function () { u.r = el.getBoundingClientRect(); });
            listen(I, el, 'pointermove', function (e) { var r = u.r || (u.r = el.getBoundingClientRect()); u.tx = clamp((e.clientX - r.left) / r.width); u.ty = clamp((e.clientY - r.top) / r.height); kick(); }, { passive: true });
            listen(I, el, 'pointerleave', function () { u.tx = u.ty = 0.5; u.r = null; kick(); });
          }
        }
        live.push(u); I.units.push(u);
      });
      I.frame = function () {
        var busy = false;
        live.forEach(function (u) {
          if (u.demo) { u.demo(); busy = true; }
          if (held[m.id] != null) return;
          u.x += (u.tx - u.x) * (1 - sm); u.y += (u.ty - u.y) * (1 - sm);
          if (Math.abs(u.tx - u.x) + Math.abs(u.ty - u.y) > 0.001) busy = true; else { u.x = u.tx; u.y = u.ty; }
          u.paint();
        });
        return busy;
      };
      if (opt.preview) I.tick = function () { if (I.frame()) requestAnimationFrame(I.tick); };
      return I;
    }

    function marquee(I, els) {
      var m = I.m;
      els.forEach(function (el) {
        var kids = [].slice.call(el.childNodes), track = D.createElement('div'), g1 = D.createElement('div'), gap = getComputedStyle(el).columnGap, po = el.style.overflow;
        if (!gap || gap === 'normal') gap = '0px';
        track.className = 'mx-track'; track.style.cssText = 'display:flex;width:max-content;will-change:transform';
        g1.style.cssText = 'display:flex;flex:none;align-items:inherit;gap:' + gap + ';padding-right:' + gap;
        kids.forEach(function (k) { g1.appendChild(k); });
        var g2 = g1.cloneNode(true); g2.setAttribute('aria-hidden', 'true');
        track.appendChild(g1); track.appendChild(g2); el.appendChild(track); el.style.overflow = 'hidden';
        var a = track.animate({ transform: ['translateX(0)', 'translateX(-50%)'] }, { duration: Math.max(1, (m.dur || 14) * 1000), iterations: Infinity, easing: 'linear', direction: m.reverse ? 'reverse' : 'normal' });
        a._d = 0;
        var u = { el: el, anims: [a], total: (m.dur || 14) * 1000 };
        u.run = function () { a.currentTime = 0; a.play(); };
        I.units.push(u);
        I.undo.push(function () { kids.forEach(function (k) { el.appendChild(k); }); track.remove(); el.style.overflow = po; });
      });
      return I;
    }

    function counter(I, els) {
      var m = I.m, dur = (m.dur || 1.6) * 1000;
      els.forEach(function (el) {
        var txt = el.textContent, mm = /-?[\d,]*\.?\d+/.exec(txt);
        if (!mm) return;
        var end = parseFloat(mm[0].replace(/,/g, '')), dec = (mm[0].split('.')[1] || '').length, comma = mm[0].indexOf(',') >= 0, pre = txt.slice(0, mm.index), suf = txt.slice(mm.index + mm[0].length), start = m.fromN || 0;
        var u = { el: el, anims: [], total: dur, on: false, p: -1 };
        u.set = function (p) {
          var v = (start + (end - start) * (1 - Math.pow(1 - p, 4))).toFixed(dec);
          if (comma) v = v.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
          el.textContent = pre + v + suf;
        };
        u.run = function () { var t0 = performance.now(); (function step() { var p = clamp((performance.now() - t0) / dur); u.set(p); if (p < 1 && insts[m.id] === I) requestAnimationFrame(step); })(); };
        I.units.push(u);
        I.undo.push(function () { el.textContent = txt; });
      });
      if (!opt.preview) { if (m.trigger === 'load') I.units.forEach(function (u) { u.run(); }); else { I.scroll = true; I.units.forEach(function (u) { u.set(0); }); } }
      return I;
    }

    function destroy(I) {
      I.units.forEach(function (u) { u.anims.forEach(function (a) { try { a.cancel(); } catch (e) {} }); });
      I.undo.reverse().forEach(function (fn) { try { fn(); } catch (e) {} });
    }

    /* ---------- public ---------- */
    var api = {
      sync: function (list) {
        var seen = {};
        list = list || [];
        list.forEach(function (m) {
          seen[m.id] = 1;
          var j = JSON.stringify(m), I = insts[m.id];
          if (I && I.j === j) return;
          if (I) destroy(I);
          I = insts[m.id] = build(m); I.j = j;
          if (held[m.id] != null) api.seek(m.id, held[m.id]);
        });
        Object.keys(insts).forEach(function (id) { if (!seen[id]) { destroy(insts[id]); delete insts[id]; delete held[id]; } });
        order = list.map(function (m) { return m.id; });
        globals(); measure(); kick();
      },
      seek: function (id, p) { held[id] = p; var I = insts[id]; if (I) I.units.forEach(function (u) { seekU(u, p * u.total); }); },
      play: function (id) {
        delete held[id];
        var I = insts[id]; if (!I) return;
        I.units.forEach(function (u, i) { u.on = true; startU(I, u, i); });
        if (I.tick) I.tick(); else kick();
      },
      release: function (id) {
        delete held[id];
        var I = insts[id]; if (!I) return;
        var tr = I.m.trigger;
        I.units.forEach(function (u, i) {
          u.on = false; u.p = -1; u.lp = null;
          if (I.m.kind === 'mouse') u.set(0.5);
          else if (I.m.kind === 'marquee' || tr === 'loop') startU(I, u, i);
          else if (tr === 'load') { u.on = true; seekU(u, u.total); }
          else seekU(u, 0);
        });
        kick();
      },
      css: function (snips) {
        /* :not(#mx) matches everything and adds the weight of an id, so a design edit made on
           the canvas wins over the page's own rules without resorting to !important, which
           would also switch off any animation of that property */
        function strong(sel) { return /::|\(.*,/.test(sel) ? sel : sel.split(',').map(function (p) { return p.trim() + ':not(#mx)'; }).join(', '); }
        var text = (snips || []).map(function (s) { return !s.css || !s.css.trim() ? '' : s.sel ? strong(s.sel) + ' {\n' + s.css + '\n}' : s.css; }).filter(Boolean).join('\n');
        var el = D.getElementById('mx-css');
        if (!el) { if (!text) return; el = D.createElement('style'); el.id = 'mx-css'; D.head.appendChild(el); }
        if (el.textContent !== text) el.textContent = text;
      },
      total: function (id) { var I = insts[id]; return I && I.units[0] ? I.units[0].total : 0; }
    };

    function init() {
      api.css(data.snips);
      api.sync(data.motions);
      (data.snips || []).forEach(function (s) {
        if (!s.js || !s.js.trim()) return;
        try {
          var fn = new Function('el', s.js), els = s.sel ? scope.querySelectorAll(s.sel) : [D.body];
          [].forEach.call(els, function (el) { fn.call(el, el); });
        } catch (e) { if (W.console) console.error('Custom code (' + (s.sel || 'page') + '): ' + e.message); }
      });
    }
    if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', init); else init();
    return api;
  };
})(window);
