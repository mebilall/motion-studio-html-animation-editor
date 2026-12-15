/* Motion Studio: channels.
   One small interface over every kind of animation (editor motion, CSS keyframes, GSAP tween),
   so the canvas handles, the timeline and the inspector can all read and write position,
   rotation, scale, timing and scroll range without caring where the value lives in the file. */
(function (root) {
  'use strict';
  var MS = root.MS, J = MS.js, T = MS.tf, S = MS.src;

  function scrollPct(str) {
    if (typeof str !== 'string') return null;
    var m = /^\s*\S+\s+(-?\d+\.?\d*)%\s*$/.exec(str);
    if (m) return parseFloat(m[1]);
    m = /^\s*\S+\s+(top|center|bottom)\s*$/.exec(str);
    return m ? { top: 0, center: 50, bottom: 100 }[m[1]] : null;
  }

  function managed(id) {
    function M() { return MS.motion(id); }
    var m = M();
    if (!m || m.kind) return timeOnly(id);
    if (m.keys) return keysChan(id);
    return {
      mode: 'ab', states: ['from', 'to'], opacity: true,
      active: function () { return MS.sel.state; },
      activate: function (s) { MS.sel.state = s; MS.sandbox.pose(s === 'from' ? 0 : 1); MS.emit('state'); },
      get: function (st, ch) { var s = M()[st] || {}; return s[ch] == null ? null : s[ch]; },
      unit: function (st, ch) { var mm = M(); return ch === 'x' ? mm.xu || 'px' : ch === 'y' ? mm.yu || 'px' : ''; },
      set: function (st, ch, v) { MS.patchMotion(id, function (mm) { (mm[st] = mm[st] || {})[ch] = v; }); },
      p: function (st) { return st === 'from' ? 0 : 1; },
      time: m.trigger === 'scrub' ? null : time(id),
      scroll: m.trigger === 'inview' || m.trigger === 'scrub' ? {
        single: m.trigger === 'inview',
        get: function () { var s = M().scroll || {}; return { start: s.start == null ? 85 : s.start, end: s.end == null ? 30 : s.end }; },
        set: function (k, v) { MS.patchMotion(id, function (mm) { (mm.scroll = mm.scroll || {})[k] = v; }); }
      } : null
    };
  }
  function time(id) {
    return {
      dur: function () { var m = MS.motion(id); return m.dur == null ? 0.8 : m.dur; }, delay: function () { return MS.motion(id).delay || 0; },
      extra: function () { var m = MS.motion(id); return m.stagger && m.stagger.each ? m.stagger.each * 6 : 0; },
      setDur: function (v) { MS.patchMotion(id, function (m) { m.dur = v; }); }, setDelay: function (v) { MS.patchMotion(id, function (m) { m.delay = v; }); }
    };
  }
  function timeOnly(id) {
    var m = MS.motion(id);
    return { mode: 'none', states: [], time: m && (m.kind === 'marquee' || m.kind === 'counter') ? time(id) : null, scroll: m && m.kind === 'counter' && m.trigger !== 'load' ? {
      single: true, get: function () { var s = MS.motion(id).scroll || {}; return { start: s.start == null ? 85 : s.start, end: 0 }; },
      set: function (k, v) { MS.patchMotion(id, function (mm) { (mm.scroll = mm.scroll || {})[k] = v; }); } } : null };
  }

  /* shared by CSS @keyframes and cloned keyframe motions */
  function stopsChan(o) {
    return {
      mode: 'stops', states: o.stops().map(function (s, i) { return i; }),
      stops: o.stops,
      active: function () { return Math.min(MS.sel.stop, o.stops().length - 1); },
      activate: function (i) { MS.sel.stop = i; var s = o.stops()[i]; if (s) MS.sandbox.pose(s.o); MS.emit('state'); },
      get: function (i, ch) { var s = o.stops()[i]; if (!s) return null; var r = T.get(o.tf(s), ch); return r ? r.v : null; },
      unit: function (i, ch) { var s = o.stops()[i], r = s && T.get(o.tf(s), ch); return r && r.u ? r.u : 'px'; },
      set: function (i, ch, v) { o.setTf(i, T.set(o.tf(o.stops()[i]), ch, v)); },
      p: function (i) { var s = o.stops()[i]; return s ? s.o : 0; },
      time: o.time, scroll: null
    };
  }
  function keysChan(id) {
    return stopsChan({
      stops: function () { return MS.motion(id).keys; },
      tf: function (s) { return s.css.transform || ''; },
      setTf: function (i, v) { MS.patchMotion(id, function (m) { m.keys[i].css.transform = v; }); },
      time: time(id)
    });
  }

  var LONG = { dur: 'animation-duration', delay: 'animation-delay', ease: 'animation-timing-function', iter: 'animation-iteration-count', dir: 'animation-direction', fill: 'animation-fill-mode' };
  MS.cssAnim = {
    get: function (it, part) {
      var lh = it.rule.decls.find(function (d) { return d.prop === LONG[part]; });
      if (lh) return part === 'dur' || part === 'delay' ? MS.css.secs(lh.value) : lh.value;
      var sh = it.rule.decls.find(function (d) { return d.prop === 'animation'; });
      return sh ? MS.css.parseAnim(sh.value)[part] : null;
    },
    set: function (key, part, v) {
      var it = MS.item(key); if (!it) return;
      var how = { css: true, restart: it.q };
      var lh = it.rule.decls.find(function (d) { return d.prop === LONG[part]; }), sh = it.rule.decls.find(function (d) { return d.prop === 'animation'; });
      var text = part === 'dur' || part === 'delay' ? MS.css.time(v) : v;
      if (lh || !sh) S.setDecl(it.rule, LONG[part], text, how);
      else { var p = MS.css.parseAnim(sh.value); p[part] = v; S.setDecl(it.rule, 'animation', MS.css.fmtAnim(p), how); }
    }
  };
  MS.kfStops = function (kf) { return kf.stops.map(function (s) { return { o: s.o, decls: s.decls.map(function (d) { return { prop: d.prop, value: d.value }; }) }; }); };
  MS.kfWrite = function (key, fn) {
    var it = MS.item(key); if (!it || !it.kf) return;
    var stops = MS.kfStops(it.kf), mark = fn(stops);
    stops.sort(function (a, b) { return a.o - b.o; });
    if (mark) MS.sel.stop = Math.max(0, stops.indexOf(mark));
    S.writeKF(it.kf, stops, MS.sandbox.posed != null ? '' : it.q);
    if (MS.sandbox.posed != null) MS.sandbox.pose(MS.sandbox.posed);
  };
  function cssChan(key) {
    function IT() { return MS.item(key); }
    var it = IT();
    var t = {
      dur: function () { return MS.cssAnim.get(IT(), 'dur') || 0; }, delay: function () { return MS.cssAnim.get(IT(), 'delay') || 0; }, extra: function () { return 0; },
      setDur: function (v) { MS.cssAnim.set(key, 'dur', v); }, setDelay: function (v) { MS.cssAnim.set(key, 'delay', v); }
    };
    if (!it.kf) return { mode: 'none', states: [], time: t, scroll: null };
    return stopsChan({
      stops: function () { var x = IT(); return x && x.kf ? x.kf.stops : []; },
      tf: function (s) { var d = s.decls.find(function (x) { return x.prop === 'transform'; }); return d ? d.value : ''; },
      setTf: function (i, v) {
        MS.kfWrite(key, function (stops) {
          var s = stops[i], d = s.decls.find(function (x) { return x.prop === 'transform'; });
          if (d) d.value = v; else s.decls.push({ prop: 'transform', value: v });
          MS.sandbox.posed = s.o;
        });
      },
      time: t
    });
  }
  /* the rules a transition moves to: the same element in a state such as :hover or .open */
  MS.transStates = function (it) {
    var css = MS.cur.model.css, base = MS.css.query(it.sel).split(',')[0].trim(), leaf = base.split(/[\s>+~]+/).pop(), out = [];
    css.rules.forEach(function (r, ri) {
      if (r === it.rule || r.sel.indexOf(leaf) < 0 || r.sel === it.sel) return;
      if (!/:hover|:focus|:active|\.is-|\.active|\.open|\.on\b|\.in-view|\.visible|\.show|\[data-|\[aria-|:checked/.test(r.sel)) return;
      out.push({ rule: r, ri: ri });
    });
    return out;
  };
  /* a transition runs from its resting rule (From) to its state rule (To) */
  function transChan(key) {
    function IT() { return MS.item(key); }
    function list() { var it = IT(), d = it.rule.decls.find(function (x) { return x.prop === 'transition'; }); return MS.css.parseTrans(d.value); }
    function write(fn) { var it = IT(), l = list(); fn(l); S.setDecl(it.rule, 'transition', MS.css.fmtTrans(l), { css: true }); }
    function rule(st) { var it = IT(); if (!it) return null; if (st === 'from') return it.rule; var s = MS.transStates(it)[0]; return s ? s.rule : null; }
    function tf(st) { var r = rule(st), d = r && r.decls.find(function (x) { return x.prop === 'transform'; }); return d && d.value !== 'none' ? d.value : ''; }
    var two = !!rule('to');
    return {
      mode: two ? 'ab' : 'none', states: two ? ['from', 'to'] : [], scroll: null,
      active: function () { return MS.sel.state; },
      activate: function (s) { MS.sel.state = s; MS.sandbox.pose(s === 'from' ? 0 : 1); MS.emit('state'); },
      get: function (st, ch) { var r = T.get(tf(st), ch); return r ? r.v : null; },
      unit: function (st, ch) { var r = T.get(tf(st), ch); return r && r.u ? r.u : 'px'; },
      set: function (st, ch, v) { var r = rule(st); if (r) S.setDecl(r, 'transform', T.set(tf(st), ch, v), { css: true }); },
      p: function (st) { return st === 'from' ? 0 : 1; },
      time: {
        dur: function () { return list()[0].dur; }, delay: function () { return list()[0].delay || 0; }, extra: function () { return 0; },
        setDur: function (v) { write(function (l) { l[0].dur = v; }); }, setDelay: function (v) { write(function (l) { l[0].delay = v; }); }
      }
    };
  }

  var GK = { x: ['x'], y: ['y'], rotate: ['rotation', 'rotate'], scale: ['scale'], rotateX: ['rotationX', 'rotateX'], rotateY: ['rotationY', 'rotateY'], opacity: ['opacity', 'autoAlpha'] };
  /* where each animated property rests when nothing is animating it */
  var REST = { x: 0, y: 0, z: 0, xPercent: 0, yPercent: 0, rotation: 0, rotate: 0, rotationX: 0, rotationY: 0, rotateX: 0, rotateY: 0, skewX: 0, skewY: 0, scale: 1, scaleX: 1, scaleY: 1, opacity: 1, autoAlpha: 1 };
  var BOTH = /^(transformOrigin|transformPerspective|force3D)$/;
  var CTRL = /^(duration|delay|ease|stagger|repeat|repeatDelay|yoyo|yoyoEase|scrollTrigger|paused|overwrite|immediateRender|lazy|id|data|inherit|on[A-Z]\w*)$/;
  /* gsap.from() names only the start; the end is wherever the element already is. To let the
     end pose be dragged as well, the call is rewritten as fromTo(): animated values stay in the
     first object, timing and callbacks move to the second, and each animated property gets its
     resting value there. Same motion, both ends now editable. `dry` only checks it can be done. */
  function splitFrom(key, dry) {
    var it = MS.item(key), src = MS.cur.source;
    if (!it || it.method !== 'from' || it.vars.length !== 1 || it.vars[0].ai !== 1) return false;
    var nd = it.vars[0].node, A = [], B = [], ok = true;
    nd.e.forEach(function (e) {
      var text = src.slice(e.a, e.b);
      if (!e.key || !e.val) ok = false;
      else if (e.key in REST) { if (e.val.k !== 'num') ok = false; A.push(text); B.push(e.key + ': ' + REST[e.key]); }
      else if (BOTH.test(e.key)) { A.push(text); B.push(text); }
      else if (CTRL.test(e.key)) B.push(text);
      else ok = false;
    });
    var head = src.slice(it.a, nd.a), mm = /^((?:\s*gsap\s*\.)?\s*)from(?=\s*\()/.exec(head);
    if (!ok || !mm || !A.length) return false;
    if (dry) return true;
    S.replace(it.a, nd.b, mm[1] + 'fromTo' + head.slice(mm[0].length) + '{ ' + A.join(', ') + ' }, { ' + B.join(', ') + ' }');
    return true;
  }
  function gsapChan(key) {
    function IT() { return MS.item(key); }
    var it = IT(), n = it.vars.length;
    if (!n) return null;
    /* which object literal holds a pose right now. A gsap.to() keeps its start in `startAt`;
       a gsap.from() has no place for its end until it is split (slot returns null). */
    function slot(st) {
      var x = IT(); if (!x || !x.vars.length) return null;
      if (x.method === 'fromTo' && x.vars.length >= 2) return { vi: st === 'from' ? 0 : 1, pre: [] };
      if (x.method === 'from') return st === 'from' ? { vi: 0, pre: [] } : null;
      if (x.method === 'to') return { vi: 0, pre: st === 'from' ? ['startAt'] : [] };
      return st === 'to' ? { vi: 0, pre: [] } : null;
    }
    function node(st, ch) {
      var s = slot(st), x = IT(); if (!s || !x.vars[s.vi]) return null;
      for (var k = 0; k < GK[ch].length; k++) { var nd = J.get(x.vars[s.vi].node, s.pre.concat([GK[ch][k]])); if (nd) return { nd: nd, name: GK[ch][k] }; }
      return null;
    }
    var last = n - 1, states = it.tl || it.st ? [] : it.method === 'set' ? ['to'] : ['from', 'to'];
    function num(name, d) { var x = IT(), nd = x && x.vars[last] && J.get(x.vars[last].node, [name]); return nd && nd.k === 'num' ? nd.v : d; }
    function stNode() { var x = IT(); if (!x) return null; return x.st ? x.vars[0].node : J.get(x.vars[last].node, ['scrollTrigger']); }
    var sn = stNode(), sStart = sn && sn.k === 'obj' ? J.get(sn, ['start']) : null, sEnd = sn && sn.k === 'obj' ? J.get(sn, ['end']) : null;
    var sp = sStart && sStart.k === 'str' ? scrollPct(sStart.v) : null, ep = sEnd && sEnd.k === 'str' ? scrollPct(sEnd.v) : null;
    return {
      mode: states.length ? 'ab' : 'none', states: states, opacity: true,
      active: function () { return states.indexOf(MS.sel.state) >= 0 ? MS.sel.state : states[0]; },
      activate: function (s) { MS.sel.state = s; MS.sandbox.pose(this.p(s)); MS.emit('state'); },
      get: function (st, ch) { var r = node(st, ch); return r && r.nd.k === 'num' ? r.nd.v : null; },
      locked: function (st, ch) { var r = node(st, ch); return (!!r && r.nd.k !== 'num') || (!slot(st) && !splitFrom(key, true)); },
      unit: function () { return 'px'; },
      set: function (st, ch, v) {
        var s = slot(st);
        if (!s) {
          if (!splitFrom(key)) { MS.toast('This tween mixes in values the editor cannot split. Edit it in the inspector.'); return; }
          MS.toast('Rewrote gsap.from() as gsap.fromTo() so the end pose can be edited');
          s = slot(st);
          if (!s) return;
        }
        var x = IT(), r = node(st, ch), name = r ? r.name : GK[ch][0];
        if (s.pre.length && !J.get(x.vars[s.vi].node, s.pre)) S.setVar(key, s.vi, s.pre, { raw: '{ ' + name + ': ' + v + ' }' });
        else S.setVar(key, s.vi, s.pre.concat([name]), v);
      },
      p: function (st) { return st === 'from' ? 0 : 1; },
      time: it.tl || it.st ? null : {
        dur: function () { return num('duration', 0.5); }, delay: function () { return num('delay', 0); },
        extra: function () { var s = num('stagger', 0); return s * 6; },
        setDur: function (v) { S.setVar(key, last, ['duration'], v); }, setDelay: function (v) { S.setVar(key, last, ['delay'], v); }
      },
      scroll: sp != null ? {
        single: ep == null,
        get: function () {
          var s = stNode(), a = s && J.get(s, ['start']), b = s && J.get(s, ['end']);
          return { start: a && scrollPct(a.v) != null ? scrollPct(a.v) : 100, end: b && scrollPct(b.v) != null ? scrollPct(b.v) : 0 };
        },
        set: function (k, v) {
          var x = IT(), s = stNode(), nd = s && J.get(s, [k]); if (!nd) return;
          var word = (/^\s*(\S+)/.exec(nd.v) || [0, 'top'])[1];
          S.setVar(key, x.st ? 0 : last, x.st ? [k] : ['scrollTrigger', k], word + ' ' + v + '%');
        }
      } : null
    };
  }

  MS.gsapSplit = splitFrom;
  MS.chan = function () {
    var c = MS.current();
    if (!c) return null;
    if (c.t === 'm') return managed(c.m.id);
    var it = c.it;
    if (it.type === 'cssanim') return cssChan(it.key);
    if (it.type === 'trans') return transChan(it.key);
    if (it.type === 'gsap') return gsapChan(it.key);
    return null;
  };
  /* timing for any animation by reference, used by the timeline rows */
  MS.timeOf = function (ref) {
    var c;
    if (ref.t === 'm') c = managed(ref.id);
    else { var it = MS.item(ref.key); if (!it) return null; c = it.type === 'cssanim' ? cssChan(it.key) : it.type === 'trans' ? transChan(it.key) : it.type === 'gsap' ? gsapChan(it.key) : null; }
    return c && c.time ? c.time : null;
  };
})(window);
