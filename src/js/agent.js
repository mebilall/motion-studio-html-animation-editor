/* Motion Studio: sandbox agent.
   Serialised into the preview iframe ahead of every page script. The iframe has no same-origin
   access, so this is the editor's only hands inside the page: it reports what you point at,
   tracks rectangles for the canvas handles, and applies edits live (stylesheet text, GSAP
   tween values, editor motions) so the page never has to reload for a value change. */
(function (root) {
  'use strict';
  root.MS.MXAgent = function (cfg, RT) {
    var W = window, D = document, tok = cfg.token, mode = cfg.mode || 'select';
    var cur = null, multi = [], targets = [], watch = { sels: [] }, last = '', MX = null, hov = null, hovQ = false;
    var OV = {}, REG = {}, ALL = [];

    function post(type, d) { d = d || {}; d.mx = tok; d.type = type; try { parent.postMessage(d, '*'); } catch (e) {} }

    /* a sandboxed frame has no storage or cookies: give pages a memory-backed stand-in */
    function memStore() {
      var m = {};
      return { getItem: function (k) { return k in m ? m[k] : null; }, setItem: function (k, v) { m[k] = String(v); }, removeItem: function (k) { delete m[k]; }, clear: function () { m = {}; }, key: function (i) { return Object.keys(m)[i] || null; }, get length() { return Object.keys(m).length; } };
    }
    ['localStorage', 'sessionStorage'].forEach(function (n) {
      try { W[n].getItem('x'); } catch (e) { try { Object.defineProperty(W, n, { value: memStore(), configurable: true }); } catch (e2) {} }
    });
    try { void D.cookie; } catch (e) { try { Object.defineProperty(D, 'cookie', { get: function () { return ''; }, set: function () {}, configurable: true }); } catch (e2) {} }

    W.addEventListener('error', function (e) {
      if (e.target && e.target !== W && e.target.tagName) { post('log', { lv: 'warn', msg: 'Could not load ' + (e.target.src || e.target.href || e.target.tagName.toLowerCase()) }); return; }
      post('log', { lv: 'error', msg: (e.message || 'Script error') + (e.lineno ? ' (line ' + e.lineno + ')' : '') });
    }, true);
    W.addEventListener('unhandledrejection', function (e) { post('log', { lv: 'error', msg: String((e.reason && e.reason.message) || e.reason) }); });

    /* ---------- GSAP live values ----------
       The preview copy wraps every tween's vars literal in __mxv(id, {...}). The wrapper overlays
       edited values each time the code runs (so hover handlers pick them up too) and remembers the
       object, which lets a live tween be found again and re-rendered in place. */
    function setPath(o, path, val, del) {
      for (var i = 0; i < path.length - 1; i++) { o = o[path[i]]; if (!o || typeof o !== 'object') return false; }
      if (del) delete o[path[path.length - 1]]; else o[path[path.length - 1]] = val;
      return true;
    }
    function hook() {
      var g = W.gsap;
      if (!g || g.__mx || typeof g.to !== 'function') return;
      g.__mx = 1;
      ['to', 'from', 'fromTo', 'set', 'timeline'].forEach(function (k) {
        var orig = g[k];
        g[k] = function () { var t = orig.apply(this, arguments); if (t && t.vars) { ALL.push(t); if (ALL.length > 500) ALL.splice(0, 150); } return t; };
      });
    }
    /* catch the moment the library defines window.gsap, so the very first tween is tracked too */
    (function () {
      var g0 = W.gsap;
      try { Object.defineProperty(W, 'gsap', { configurable: true, enumerable: true, get: function () { return g0; }, set: function (v) { g0 = v; try { hook(); } catch (e) {} } }); } catch (e) {}
    })();
    W.__mxv = function (id, o) {
      hook();
      if (o && typeof o === 'object') {
        (OV[id] || []).forEach(function (p) { setPath(o, p.path, p.value, p.del); });
        var r = (REG[id] = REG[id] || []); r.push(o); if (r.length > 80) r.shift();
      }
      return o;
    };
    function eachAnim(fn) {
      var seen = [];
      function visit(t) { if (seen.indexOf(t) >= 0) return; seen.push(t); fn(t); if (t.getChildren) t.getChildren(true, true, true).forEach(visit); }
      ALL.forEach(visit);
      if (W.gsap) W.gsap.globalTimeline.getChildren(true, true, true).forEach(visit);
      if (W.ScrollTrigger) W.ScrollTrigger.getAll().forEach(function (st) { if (st.animation) visit(st.animation); });
    }
    function tweensFor(ids) {
      var objs = [], out = [];
      ids.forEach(function (id) { objs = objs.concat(REG[id] || []); });
      eachAnim(function (t) { var v = t.vars; if (v && (objs.indexOf(v) >= 0 || (v.startAt && objs.indexOf(v.startAt) >= 0))) out.push(t); });
      return out;
    }
    function rootsOf(tweens) {
      var g = W.gsap, out = [];
      tweens.forEach(function (t) { while (t.parent && t.parent !== g.globalTimeline) t = t.parent; if (out.indexOf(t) < 0) out.push(t); });
      return out;
    }
    function gsapEdit(d) {
      var ov = (OV[d.id] = OV[d.id] || []), i = ov.findIndex(function (p) { return p.path.join('.') === d.path.join('.'); });
      if (i >= 0) ov.splice(i, 1);
      ov.push({ path: d.path, value: d.value, del: d.del });
      var g = W.gsap, ST = W.ScrollTrigger;
      if (!g || !REG[d.id]) return false;
      REG[d.id].forEach(function (o) { setPath(o, d.path, d.value, d.del); });
      if (d.st) {
        if (!ST || (d.path[0] !== 'start' && d.path[0] !== 'end')) return false;
        var hit = ST.getAll().filter(function (s) { return REG[d.id].indexOf(s.vars) >= 0; });
        hit.forEach(function (s) { s.refresh(); });
        return hit.length > 0;
      }
      var tw = tweensFor([d.id]);
      if (!tw.length) return true;
      var k = d.path[0];
      if (k === 'scrollTrigger') {
        if (d.path.length !== 2 || (d.path[1] !== 'start' && d.path[1] !== 'end')) return false;
        var n = 0;
        rootsOf(tw).concat(tw).forEach(function (t) { if (t.scrollTrigger) { t.scrollTrigger.refresh(); n++; } });
        return n > 0;
      }
      if (/^(repeat|yoyo|stagger|repeatDelay|paused|immediateRender|onComplete|onUpdate)$/.test(k)) return false;
      tw.forEach(function (t) { if (d.path.length === 1 && k === 'duration') t.duration(+d.value); else if (d.path.length === 1 && k === 'delay') t.delay(+d.value); });
      rootsOf(tw).forEach(function (r) {
        if (!r.revert) throw new Error('old gsap');
        r.revert({ kill: false }); r.invalidate();
        if (r.scrollTrigger) { r.scrollTrigger.refresh(); } else r.restart(true);
      });
      return true;
    }

    /* ---------- describing elements ---------- */
    function esc(s) { return W.CSS && CSS.escape ? CSS.escape(s) : String(s).replace(/[^\w-]/g, '\\$&'); }
    function clsOf(el) { return [].filter.call(el.classList || [], function (c) { return c.indexOf('mx-') !== 0; }); }
    function count(sel) { try { return D.querySelectorAll(sel).length; } catch (e) { return -1; } }
    function selOf(el) {
      if (el === D.body) return 'body';
      if (el.id && count('#' + esc(el.id)) === 1) return '#' + esc(el.id);
      var cs = clsOf(el), i, s;
      for (i = 0; i < cs.length; i++) { s = '.' + esc(cs[i]); if (count(s) === 1) return s; }
      if (cs.length > 1) { s = '.' + cs.map(esc).join('.'); if (count(s) === 1) return s; }
      var parts = [], e = el;
      while (e && e !== D.body && e.nodeType === 1) {
        if (e.id && count('#' + esc(e.id)) === 1) { parts.unshift('#' + esc(e.id)); break; }
        var t = e.tagName.toLowerCase(), c = clsOf(e), part = c.length ? t + '.' + esc(c[0]) : t, p = e.parentElement;
        if (p) { var same = [].filter.call(p.children, function (x) { return x.tagName === e.tagName; }); if (same.length > 1) part += ':nth-of-type(' + (same.indexOf(e) + 1) + ')'; }
        parts.unshift(part);
        if (count(parts.join(' > ')) === 1) break;
        e = p;
      }
      return parts.join(' > ');
    }
    function groupOf(el) {
      var cs = clsOf(el), i, n;
      for (i = 0; i < cs.length; i++) { n = count('.' + esc(cs[i])); if (n > 1) return { sel: '.' + esc(cs[i]), n: n }; }
      var p = el.parentElement;
      if (p && p !== D.documentElement) {
        var sib = [].filter.call(p.children, function (x) { return x.tagName === el.tagName; });
        if (sib.length > 1) return { sel: selOf(p) + ' > ' + el.tagName.toLowerCase(), n: sib.length };
      }
      return null;
    }
    function kindOf(el) {
      var t = el.tagName.toLowerCase(), c = (el.className && el.className.baseVal != null ? el.className.baseVal : el.className || '') + '';
      if (/^h[1-6]$/.test(t)) return 'Heading';
      if (t === 'img' || t === 'picture' || t === 'figure') return 'Image';
      if (t === 'video' || t === 'canvas' || t === 'iframe') return t === 'canvas' ? 'Canvas' : 'Video';
      if (t === 'svg' || el.ownerSVGElement) return t === 'path' || t === 'line' || t === 'circle' || t === 'polyline' ? 'SVG path' : 'Icon';
      if (t === 'button' || el.getAttribute('role') === 'button' || /\b(btn|button|cta)\b/i.test(c)) return 'Button';
      if (t === 'a') return 'Link';
      if (t === 'nav' || t === 'header') return 'Navigation';
      if (/(^|[\s_-])(card|tile)([\s_-]|$)/i.test(c) && t !== 'body') return 'Card';
      if (t === 'section' || t === 'main' || t === 'footer' || t === 'article' || t === 'body') return 'Section';
      if (t === 'ul' || t === 'ol') return 'List';
      if (t === 'li') return 'List item';
      if (t === 'input' || t === 'textarea' || t === 'form' || t === 'select' || t === 'label') return 'Form';
      if (t === 'p' || t === 'blockquote' || t === 'span' || t === 'em' || t === 'strong' || t === 'small') return 'Text';
      var txt = (el.textContent || '').trim(), media = el.querySelector('img,video,svg,canvas,picture');
      if (/card|tile|item|panel/i.test(c) || (media && txt)) return 'Card';
      if (media && !txt) return 'Image';
      if (txt && el.children.length === 0) return 'Text';
      if (!txt && !el.children.length) return 'Shape';
      return 'Container';
    }
    function lab(el) { var c = clsOf(el); return el.tagName.toLowerCase() + (el.id ? '#' + el.id : c.length ? '.' + c[0] : ''); }
    function idx(el) { var v = el.getAttribute && el.getAttribute('data-mx-i'); return v == null ? -1 : +v; }
    function matches(el, sel) { try { return el.matches(sel); } catch (e) { return false; } }
    /* the computed look of an element, for the Design panel */
    var LOOK = ['display', 'flexDirection', 'justifyContent', 'alignItems', 'gap', 'width', 'height', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'marginTop', 'marginRight', 'marginBottom', 'marginLeft',
      'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'textAlign', 'color', 'backgroundColor', 'borderTopLeftRadius', 'borderTopWidth', 'borderTopColor', 'borderTopStyle', 'opacity', 'boxShadow', 'position'];
    function look(cs) { var o = {}; LOOK.forEach(function (k) { o[k] = cs[k]; }); return o; }
    function info(el) {
      var r = el.getBoundingClientRect(), cs = getComputedStyle(el), path = [], e = el;
      while (e && e.nodeType === 1 && e !== D.documentElement) { path.unshift({ i: idx(e), l: lab(e) }); e = e.parentElement; }
      return {
        st: look(cs), pop: !!el.closest('[popover],details'), dlg: !!el.closest('dialog,[role="dialog"],[aria-modal="true"]'),
        i: idx(el), tag: el.tagName.toLowerCase(), id: el.id || '', cls: clsOf(el), sel: selOf(el), grp: groupOf(el), label: lab(el),
        text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60), kind: kindOf(el), kids: el.children.length, path: path.slice(-5),
        hits: targets.filter(function (t) { return matches(el, t.sel); }).map(function (t) { return t.key; }),
        near: targets.filter(function (t) { try { return !el.matches(t.sel) && (el.closest(t.sel) || el.querySelector(t.sel)); } catch (x) { return false; } }).map(function (t) { return t.key; }),
        anim: cs.animationName !== 'none' ? cs.animationName : '', trans: parseFloat(cs.transitionDuration) > 0, w: r.width, h: r.height
      };
    }
    function byIdx(i) { return D.querySelector('[data-mx-i="' + i + '"]'); }
    function q1(sel) { try { return D.querySelector(sel); } catch (e) { return null; } }
    function reveal(el) {
      var r = el.getBoundingClientRect();
      if (r.bottom < 40 || r.top > W.innerHeight - 40) W.scrollTo(0, Math.max(0, W.scrollY + r.top - W.innerHeight * 0.3));
    }
    function pick(el, quiet) {
      if (!el || el === D.documentElement) el = D.body;
      cur = el; post('pick', { info: info(el), quiet: !!quiet });
    }
    /* Shift+click builds an ordered set of elements that will be animated as one sequence.
       The order you click in is the order they play in. */
    function sendMulti() {
      multi = multi.filter(function (x) { return x.isConnected; });
      var c = multi[0] || null;
      multi.forEach(function (x) { while (c && !c.contains(x)) c = c.parentElement; });
      post('multi', { list: multi.map(info), common: c && multi.length > 1 ? selOf(c) : '' });
    }
    function many(el) {
      if (!el || el === D.documentElement || el === D.body) return;
      if (!multi.length && cur && cur.isConnected && cur !== D.body && cur !== el) multi.push(cur);
      var i = multi.indexOf(el);
      if (i >= 0) multi.splice(i, 1); else multi.push(el);
      cur = multi.length ? multi[multi.length - 1] : el;
      sendMulti();
      post('pick', { info: info(cur), quiet: true });
    }

    /* ---------- pointer: select mode swallows clicks, interact mode leaves the page alone ---------- */
    ['pointerdown', 'mousedown', 'mouseup', 'pointerup', 'click', 'dblclick', 'contextmenu', 'submit', 'dragstart'].forEach(function (ev) {
      W.addEventListener(ev, function (e) {
        if (mode !== 'select') {
          if (ev === 'submit') e.preventDefault();
          if (ev === 'click') {
            var a = e.target.closest && e.target.closest('a[href]');
            if (a) { var h = a.getAttribute('href'); e.preventDefault(); if (h.length > 1 && h[0] === '#') { var t = q1(h); if (t) t.scrollIntoView({ behavior: 'smooth' }); } }
          }
          return;
        }
        if (ev === 'pointerdown' && e.button === 0) {
          var el = D.elementFromPoint(e.clientX, e.clientY) || e.target;
          el = el.nodeType === 1 ? el : el.parentElement;
          if (e.shiftKey) many(el);
          else { if (multi.length) { multi = []; sendMulti(); } pick(el); }
        }
        e.preventDefault(); e.stopImmediatePropagation();
      }, { capture: true, passive: false });
    });
    W.addEventListener('pointermove', function (e) {
      if (mode !== 'select') return;
      hov = { x: e.clientX, y: e.clientY };
      if (hovQ) return;
      hovQ = true;
      requestAnimationFrame(function () {
        hovQ = false;
        var el = hov && D.elementFromPoint(hov.x, hov.y);
        post('hover', el && el !== D.documentElement && el !== D.body ? { r: rect(el), l: lab(el) } : {});
      });
    }, { capture: true, passive: true });
    D.addEventListener('pointerleave', function () { hov = null; post('hover', {}); });
    W.addEventListener('keydown', function (e) {
      var tag = (e.target.tagName || '').toLowerCase(), typing = tag === 'input' || tag === 'textarea' || e.target.isContentEditable;
      var combo = (e.ctrlKey || e.metaKey) && /^[zysd]$/i.test(e.key);
      if (combo || (mode === 'select' && !typing && /^(Delete|Backspace|Escape| )$/.test(e.key))) { e.preventDefault(); post('key', { key: e.key, ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey }); }
    }, true);

    /* ---------- rectangles for the canvas handles ---------- */
    function rd(v) { return Math.round(v * 2) / 2; }
    function rect(el) { var r = el.getBoundingClientRect(); return [rd(r.left), rd(r.top), rd(r.width), rd(r.height)]; }
    function loop() {
      requestAnimationFrame(loop);
      var f = { vw: W.innerWidth, vh: W.innerHeight, sy: rd(W.scrollY), sh: D.documentElement.scrollHeight, sel: cur && cur.isConnected ? rect(cur) : null, items: [], multi: multi.map(function (x) { return x.isConnected ? rect(x) : [0, 0, 0, 0]; }) };
      (watch.sels || []).forEach(function (s) {
        try { var els = D.querySelectorAll(s), n = Math.min(els.length, 24); for (var i = 0; i < n; i++) f.items.push(rect(els[i])); } catch (e) {}
      });
      var j = JSON.stringify(f);
      if (j !== last) { last = j; post('frame', f); }
    }

    /* ---------- CSS animations: restart and pose ---------- */
    function restart(sel) {
      var els = [];
      try { els = D.querySelectorAll(sel); } catch (e) {}
      [].forEach.call(els, function (el) { var p = el.style.animation; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = p; });
    }
    function cssAnims(name) { return D.getAnimations ? D.getAnimations().filter(function (a) { return a.animationName === name; }) : []; }

    var H = {
      mode: function (d) { mode = d.mode; D.documentElement.toggleAttribute('data-mx-select', mode === 'select'); if (mode !== 'select') post('hover', {}); },
      targets: function (d) {
        targets = d.list || [];
        var c = {};
        targets.forEach(function (t) { c[t.key] = count(t.sel); });
        post('counts', { c: c });
        if (cur && cur.isConnected) post('pick', { info: info(cur), quiet: true });
      },
      sel: function (d) {
        if (d.keep && cur && cur.isConnected && d.q && matches(cur, d.q)) { if (d.reveal) reveal(cur); return; }
        var el = d.i != null && d.i >= 0 ? byIdx(d.i) : d.q ? q1(d.q) : null;
        cur = el;
        if (el && d.reveal) reveal(el);
        post('pick', { info: el ? info(el) : null, quiet: !!d.quiet });
      },
      watch: function (d) { watch = d; },
      scroll: function (d) { W.scrollTo(0, d.y); },
      css: function (d) {
        var st = D.querySelector('style[data-mx-s="' + d.idx + '"]');
        if (!st) { post('stale'); return; }
        st.textContent = d.text;
        if (d.restart) restart(d.restart);
      },
      restart: function (d) { restart(d.sel); },
      cssPose: function (d) {
        if (d.p == null) { restart(d.sel); return; }
        var as = cssAnims(d.name);
        if (!as.length) { restart(d.sel); as = cssAnims(d.name); }
        as.forEach(function (a) { var t = a.effect.getComputedTiming(), dur = typeof t.duration === 'number' ? t.duration : 0; a.pause(); a.currentTime = (t.delay || 0) + d.p * dur * 0.9999; });
      },
      multi: function (d) {
        multi = [];
        (d.sels || []).forEach(function (s) { var e = q1(s); if (e && multi.indexOf(e) < 0) multi.push(e); });
        sendMulti();
      },
      /* test buttons for the event, popover and modal triggers */
      fire: function (d) { W.dispatchEvent(new CustomEvent(d.name, { bubbles: true, detail: { from: 'Motion Studio' } })); },
      overlay: function (d) {
        var t = q1(d.sel); if (!t) return;
        var host = d.src ? q1(d.src) : null;
        if (!host) host = t.closest(d.kind === 'popover' ? '[popover],details' : 'dialog,[role="dialog"],[aria-modal="true"]') || t;
        if (d.cls) host.classList.toggle(d.cls);
        else if (host.tagName === 'DIALOG') { if (host.open) host.close(); else if (host.showModal) host.showModal(); else host.setAttribute('open', ''); }
        else if (host.tagName === 'DETAILS') host.open = !host.open;
        else if (host.hasAttribute('popover') && host.togglePopover) host.togglePopover();
        else host.toggleAttribute('hidden');
      },
      /* hold a CSS transition in its state (hover, open, active) so its end pose can be edited */
      tpose: function (d) {
        var st = D.getElementById('mx-pose');
        if (!st) { if (!d.css) return; st = D.createElement('style'); st.id = 'mx-pose'; st.setAttribute('data-mx-ui', ''); D.head.appendChild(st); }
        if (st.textContent !== d.css) st.textContent = d.css || '';
      },
      motions: function (d) { if (MX) { MX.sync(d.list); MX.css(d.snips); } },
      seek: function (d) { if (MX) MX.seek(d.id, d.p); },
      play: function (d) { if (MX) MX.play(d.id); },
      release: function (d) { if (MX) MX.release(d.id); },
      gsap: function (d) { var ok = false; try { ok = gsapEdit(d); } catch (e) { ok = false; } if (!ok) post('stale'); },
      gPose: function (d) { rootsOf(tweensFor(d.ids)).forEach(function (r) { r.pause(); r.progress(d.p); }); },
      gResume: function (d) { rootsOf(tweensFor(d.ids)).forEach(function (r) { if (r.scrollTrigger) r.scrollTrigger.refresh(); else r.play(); }); },
      gPlay: function (d) { rootsOf(tweensFor(d.ids)).forEach(function (r) { if (r.scrollTrigger) r.scrollTrigger.refresh(); else r.restart(true); }); }
    };
    W.addEventListener('message', function (e) {
      var d = e.data;
      if (!d || d.mx !== tok) return;
      try { if (H[d.type]) H[d.type](d); } catch (err) { post('log', { lv: 'warn', msg: 'Editor: ' + err.message }); }
    });

    function ready() {
      D.documentElement.toggleAttribute('data-mx-select', mode === 'select');
      MX = RT({ motions: cfg.motions, snips: cfg.snips }, { editor: true });
      if (cfg.sy) W.scrollTo(0, cfg.sy);
      post('ready', { sh: D.documentElement.scrollHeight, title: D.title });
      loop();
    }
    if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', ready); else ready();
    W.addEventListener('load', function () { if (cfg.sy) W.scrollTo(0, cfg.sy); post('loaded'); });
  };
})(window);
