/* Motion Studio: source model.
   The HTML text is the single source of truth. These scanners map every animation in it to
   exact character ranges, so an edit is a literal text replacement and the export is always
   exactly what the editor is showing. */
(function (root) {
  'use strict';
  var MS = root.MS;

  /* ================= HTML ================= */
  var VOID = /^(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/;
  var RAW = /^(script|style|textarea|title)$/;
  var ENDS_P = /^(address|article|aside|blockquote|div|dl|fieldset|footer|form|h[1-6]|header|hr|main|nav|ol|p|pre|section|table|ul)$/;

  function attr(open, name) {
    var m = new RegExp('\\s' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i').exec(open);
    return m ? (m[1] != null ? m[1] : m[2] != null ? m[2] : m[3]) : null;
  }
  function implied(top, tag) {
    var t = top.tag;
    return (t === 'p' && ENDS_P.test(tag)) || (t === 'li' && tag === 'li') || (t === 'option' && tag === 'option') ||
      ((t === 'td' || t === 'th') && /^(td|th|tr)$/.test(tag)) || (t === 'tr' && tag === 'tr') || ((t === 'dt' || t === 'dd') && /^(dt|dd)$/.test(tag));
  }

  MS.scanHTML = function (src) {
    var n = src.length, i = 0, els = [], stack = [], styles = [], scripts = [];
    var out = { els: els, styles: styles, scripts: scripts, headOpen: -1, htmlOpen: -1, bodyClose: -1, body: null, doctype: 0 };
    while (i < n) {
      var lt = src.indexOf('<', i);
      if (lt < 0) break;
      var c = src.charCodeAt(lt + 1), g, k;
      if (c === 33 || c === 63) {
        if (src.startsWith('<!--', lt)) { g = src.indexOf('-->', lt + 4); i = g < 0 ? n : g + 3; }
        else { g = src.indexOf('>', lt); i = g < 0 ? n : g + 1; if (/^<!doctype/i.test(src.slice(lt, lt + 9))) out.doctype = i; }
        continue;
      }
      if (c === 47) {
        g = src.indexOf('>', lt);
        if (g < 0) break;
        var nm = src.slice(lt + 2, g).trim().toLowerCase();
        for (k = stack.length - 1; k >= 0; k--) if (stack[k].tag === nm) break;
        if (k >= 0) { while (stack.length > k + 1) stack.pop().end = lt; stack.pop().end = g + 1; }
        if (nm === 'body') out.bodyClose = lt;
        i = g + 1; continue;
      }
      var m = /^[a-zA-Z][\w:-]*/.exec(src.substr(lt + 1, 48));
      if (!m) { i = lt + 1; continue; }
      var tag = m[0].toLowerCase(), j = lt + 1 + m[0].length;
      while (j < n) {
        var ch = src[j];
        if (ch === '"' || ch === "'") { var q = src.indexOf(ch, j + 1); j = q < 0 ? n : q + 1; continue; }
        if (ch === '>') break;
        j++;
      }
      var openEnd = Math.min(n, j + 1), self = src[j - 1] === '/';
      while (stack.length && implied(stack[stack.length - 1], tag)) stack.pop().end = lt;
      var el = { i: els.length, tag: tag, start: lt, nameEnd: lt + 1 + m[0].length, openEnd: openEnd, end: -1, depth: stack.length, parent: stack.length ? stack[stack.length - 1].i : -1 };
      els.push(el);
      if (tag === 'body') out.body = el;
      else if (tag === 'head') out.headOpen = openEnd;
      else if (tag === 'html') out.htmlOpen = openEnd;
      var foreign = tag === 'svg' || tag === 'math' || stack.some(function (s) { return s.tag === 'svg' || s.tag === 'math'; });
      if (VOID.test(tag) || (self && foreign)) { el.end = openEnd; i = openEnd; continue; }
      if (RAW.test(tag)) {
        var re = new RegExp('</' + tag + '\\s*>', 'ig'); re.lastIndex = openEnd;
        var cm = re.exec(src), cs = cm ? cm.index : n, open = src.slice(lt, openEnd);
        el.end = cm ? cm.index + cm[0].length : n;
        if (tag === 'style') styles.push({ i: styles.length, el: el.i, start: openEnd, end: cs, nameEnd: el.nameEnd });
        if (tag === 'script') {
          var sv = attr(open, 'src'), sr = null;
          if (sv != null) { var at = open.indexOf(sv, open.search(/\ssrc\s*=/i)); sr = [lt + at, lt + at + sv.length]; }
          scripts.push({ el: el.i, tagStart: lt, start: openEnd, end: cs, tagEnd: el.end, type: (attr(open, 'type') || '').toLowerCase(), src: sv, srcRange: sr });
        }
        i = el.end; continue;
      }
      stack.push(el); i = openEnd;
    }
    while (stack.length) stack.pop().end = n;
    return out;
  };

  /* ================= CSS ================= */
  function cssSkip(s, i) {
    var c = s[i];
    if (c === '"' || c === "'") { for (i++; i < s.length; i++) { if (s[i] === '\\') i++; else if (s[i] === c) return i + 1; } return i; }
    if (c === '/' && s[i + 1] === '*') { var e = s.indexOf('*/', i + 2); return e < 0 ? s.length : e + 2; }
    return i;
  }
  function cssClose(s, i, end) {
    for (var d = 0; i < end; i++) {
      var c = s[i];
      if (c === '{') d++;
      else if (c === '}') { if (--d === 0) return i; }
      else if (c === '"' || c === "'" || c === '/') { var k = cssSkip(s, i); if (k > i) i = k - 1; }
    }
    return end;
  }
  function cssWs(s, i, end) {
    for (;;) {
      while (i < end && /\s/.test(s[i])) i++;
      if (s[i] === '/' && s[i + 1] === '*') i = cssSkip(s, i); else return i;
    }
  }
  function decls(s, a, b) {
    var out = [], i = a, st, depth, c;
    while (i < b) {
      i = cssWs(s, i, b);
      if (i >= b) break;
      st = i; depth = 0;
      var nested = false;
      for (; i < b; i++) {
        c = s[i];
        if (c === '(') depth++; else if (c === ')') depth--;
        else if (c === '"' || c === "'" || (c === '/' && s[i + 1] === '*')) { i = cssSkip(s, i) - 1; }
        else if (c === '{') { i = cssClose(s, i, b); nested = true; break; }
        else if (c === ';' && depth <= 0) break;
      }
      if (!nested) {
        var text = s.slice(st, i), col = text.indexOf(':');
        if (col > 0) {
          var vs = st + col + 1, ve = i;
          while (vs < ve && /\s/.test(s[vs])) vs++;
          while (ve > vs && /\s/.test(s[ve - 1])) ve--;
          out.push({ prop: text.slice(0, col).trim().toLowerCase(), value: s.slice(vs, ve), a: st, b: i, va: vs, vb: ve });
        }
      }
      i++;
    }
    return out;
  }
  function cssBlock(s, i, end, out, media, style) {
    while (i < end) {
      i = cssWs(s, i, end);
      if (i >= end || s[i] === '}') { i++; continue; }
      var st = i, j = i, c;
      for (; j < end; j++) {
        c = s[j];
        if (c === '{' || c === ';') break;
        if (c === '"' || c === "'" || (c === '/' && s[j + 1] === '*')) j = cssSkip(s, j) - 1;
      }
      if (j >= end) break;
      if (s[j] === ';') { i = j + 1; continue; }
      var pre = s.slice(st, j).trim(), close = cssClose(s, j, end);
      if (/^@(-webkit-)?keyframes\b/i.test(pre)) {
        var kf = { name: pre.replace(/^@\S+\s+/, '').replace(/["']/g, ''), a: st, b: close + 1, style: style, stops: [] };
        var p = j + 1;
        while (p < close) {
          p = cssWs(s, p, close);
          var ob = s.indexOf('{', p);
          if (ob < 0 || ob >= close) break;
          var cb = cssClose(s, ob, close + 1), ds = decls(s, ob + 1, cb);
          s.slice(p, ob).split(',').forEach(function (t) {
            t = t.trim().toLowerCase();
            var o = t === 'from' ? 0 : t === 'to' ? 1 : parseFloat(t) / 100;
            if (!isNaN(o)) kf.stops.push({ o: o, decls: ds.map(function (d) { return { prop: d.prop, value: d.value }; }) });
          });
          p = cb + 1;
        }
        kf.stops.sort(function (x, y) { return x.o - y.o; });
        out.keyframes.push(kf);
      } else if (/^@(media|supports|layer|container|scope)\b/i.test(pre)) {
        cssBlock(s, j + 1, close, out, pre, style);
      } else if (pre[0] !== '@') {
        out.rules.push({ sel: pre.replace(/\s+/g, ' '), a: st, bodyA: j + 1, bodyB: close, decls: decls(s, j + 1, close), media: media || '', style: style });
      }
      i = close + 1;
    }
  }

  function splitTop(str, sep) {
    var out = [], d = 0, cur = '', i, c;
    for (i = 0; i < str.length; i++) {
      c = str[i];
      if (c === '(') d++; else if (c === ')') d--;
      if (d === 0 && (sep === ' ' ? /\s/.test(c) : c === sep)) { if (cur.trim()) out.push(cur.trim()); cur = ''; } else cur += c;
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }
  var TIME = /^-?(\d+\.?\d*|\.\d+)(ms|s)$/i, EASE = /^(ease|linear|ease-in|ease-out|ease-in-out|step-start|step-end|cubic-bezier\(.*\)|steps\(.*\)|linear\(.*\))$/i;
  function secs(t) { var v = parseFloat(t); return /ms$/i.test(t) ? v / 1000 : v; }
  MS.css = {
    splitTop: splitTop,
    secs: secs,
    time: function (v) { return MS.fmt(v, 3) + 's'; },
    /* animation shorthand: first list entry is editable, the rest is kept verbatim */
    parseAnim: function (value) {
      var list = splitTop(value, ','), p = { dur: null, delay: null, ease: null, iter: null, dir: null, fill: null, state: null, name: null, rest: list.slice(1) };
      splitTop(list[0] || '', ' ').forEach(function (t) {
        if (TIME.test(t)) { if (p.dur == null) p.dur = secs(t); else p.delay = secs(t); }
        else if (EASE.test(t)) p.ease = t;
        else if (/^(infinite|\d+\.?\d*)$/.test(t)) p.iter = t;
        else if (/^(normal|reverse|alternate|alternate-reverse)$/.test(t) && p.dir == null) p.dir = t;
        else if (/^(none|forwards|backwards|both)$/.test(t) && p.fill == null) p.fill = t;
        else if (/^(running|paused)$/.test(t)) p.state = t;
        else p.name = t;
      });
      return p;
    },
    fmtAnim: function (p) {
      var o = [p.name];
      o.push(MS.css.time(p.dur == null ? 0 : p.dur));
      if (p.ease) o.push(p.ease);
      if (p.delay != null) o.push(MS.css.time(p.delay));
      if (p.iter) o.push(p.iter);
      if (p.dir) o.push(p.dir);
      if (p.fill) o.push(p.fill);
      if (p.state) o.push(p.state);
      return [o.filter(Boolean).join(' ')].concat(p.rest || []).join(', ');
    },
    parseTrans: function (value) {
      return splitTop(value, ',').map(function (seg) {
        var t = { prop: 'all', dur: 0, ease: '', delay: null };
        splitTop(seg, ' ').forEach(function (x) {
          if (TIME.test(x)) { if (!t.hasDur) { t.dur = secs(x); t.hasDur = 1; } else t.delay = secs(x); }
          else if (EASE.test(x)) t.ease = x;
          else t.prop = x;
        });
        return t;
      });
    },
    fmtTrans: function (list) {
      return list.map(function (t) { return [t.prop, MS.css.time(t.dur), t.ease, t.delay != null ? MS.css.time(t.delay) : ''].filter(Boolean).join(' '); }).join(', ');
    },
    fmtKF: function (name, stops) {
      return '@keyframes ' + name + ' {\n' + stops.map(function (s) {
        return '  ' + MS.fmt(s.o * 100, 2) + '% { ' + s.decls.map(function (d) { return d.prop + ': ' + d.value + ';'; }).join(' ') + ' }';
      }).join('\n') + '\n}';
    },
    /* selector the page can be queried with: drop state pseudo-classes and pseudo-elements */
    query: function (sel) {
      return splitTop(sel, ',').map(function (s) {
        return s.replace(/::?(before|after|first-line|first-letter|placeholder|selection|marker|backdrop)\b/gi, '')
          .replace(/:(hover|focus|focus-visible|focus-within|active|visited|checked|disabled|target)\b/gi, '').trim() || '*';
      }).join(', ');
    }
  };

  /* ================= JS ================= */
  var J = (MS.js = {});
  function regexStart(s, i) {
    var k = i - 1;
    while (k >= 0 && /\s/.test(s[k])) k--;
    if (k < 0) return true;
    if (/[(,=:[!&|?{};+\-*%<>~^]/.test(s[k])) return true;
    return /(?:^|[^\w$])(return|typeof|case|in|of|void|delete)$/.test(s.slice(Math.max(0, k - 9), k + 1));
  }
  J.skip = function (s, i) {
    var c = s[i], n = s.length, e;
    if (c === '"' || c === "'") { for (i++; i < n; i++) { if (s[i] === '\\') i++; else if (s[i] === c) return i + 1; else if (s[i] === '\n') return i; } return n; }
    if (c === '`') { for (i++; i < n; i++) { if (s[i] === '\\') i++; else if (s[i] === '`') return i + 1; else if (s[i] === '$' && s[i + 1] === '{') i = J.close(s, i + 1); } return n; }
    if (c === '/') {
      if (s[i + 1] === '/') { e = s.indexOf('\n', i); return e < 0 ? n : e; }
      if (s[i + 1] === '*') { e = s.indexOf('*/', i + 2); return e < 0 ? n : e + 2; }
      if (regexStart(s, i)) {
        var cls = false;
        for (e = i + 1; e < n; e++) {
          if (s[e] === '\\') e++; else if (s[e] === '\n') return i;
          else if (s[e] === '[') cls = true; else if (s[e] === ']') cls = false;
          else if (s[e] === '/' && !cls) return e + 1;
        }
      }
    }
    return i;
  };
  J.close = function (s, i) {
    for (var d = 0, n = s.length, k; i < n; i++) {
      var c = s[i];
      if (c === '(' || c === '[' || c === '{') d++;
      else if (c === ')' || c === ']' || c === '}') { if (--d === 0) return i; }
      else if (c === '"' || c === "'" || c === '`' || c === '/') { k = J.skip(s, i); if (k > i) i = k - 1; }
    }
    return n - 1;
  };
  function trim(s, a, b) {
    for (;;) {
      while (a < b && /\s/.test(s[a])) a++;
      if (s[a] === '/' && (s[a + 1] === '/' || s[a + 1] === '*')) { var k = J.skip(s, a); if (k > a && k <= b) { a = k; continue; } }
      break;
    }
    while (b > a && /\s/.test(s[b - 1])) b--;
    return [a, b];
  }
  J.split = function (s, a, b) {
    var out = [], st = a, i = a, c, k;
    for (; i < b; i++) {
      c = s[i];
      if (c === '(' || c === '[' || c === '{') i = J.close(s, i);
      else if (c === '"' || c === "'" || c === '`' || c === '/') { k = J.skip(s, i); if (k > i) i = k - 1; }
      else if (c === ',') { out.push(trim(s, st, i)); st = i + 1; }
    }
    var last = trim(s, st, Math.min(b, s.length));
    if (last[1] > last[0]) out.push(last);
    return out;
  };
  J.node = function (s, a, b) {
    var t = s.slice(a, b), nd = { a: a, b: b, k: 'expr', t: t };
    if (/^-?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(t)) { nd.k = 'num'; nd.v = parseFloat(t); }
    else if ((t[0] === '"' || t[0] === "'") && J.skip(s, a) === b) { nd.k = 'str'; nd.q = t[0]; nd.v = t.slice(1, -1); }
    else if (t === 'true' || t === 'false') { nd.k = 'bool'; nd.v = t === 'true'; }
    else if (t[0] === '{' && J.close(s, a) === b - 1) { nd.k = 'obj'; nd.e = J.entries(s, a, b); }
    else if (t[0] === '[' && J.close(s, a) === b - 1) { nd.k = 'arr'; nd.e = J.split(s, a + 1, b - 1).map(function (r) { return J.node(s, r[0], r[1]); }); }
    return nd;
  };
  J.entries = function (s, a, b) {
    return J.split(s, a + 1, b - 1).map(function (r) {
      var m = /^(?:([A-Za-z_$][\w$]*)|"([^"]*)"|'([^']*)')\s*:\s*/.exec(s.slice(r[0], Math.min(r[1], r[0] + 160)));
      if (!m) return { a: r[0], b: r[1], key: null };
      return { a: r[0], b: r[1], key: m[1] || m[2] || m[3], val: J.node(s, r[0] + m[0].length, r[1]) };
    });
  };
  J.get = function (node, path) {
    for (var i = 0; node && i < path.length; i++) {
      if (node.k === 'obj') { var e = node.e.find(function (x) { return x.key === path[i]; }); node = e ? e.val : null; }
      else if (node.k === 'arr') node = node.e[path[i]];
      else node = null;
    }
    return node;
  };

  var GKEYS = /^(x|y|z|xPercent|yPercent|rotation|rotate|rotationX|rotationY|rotateX|rotateY|scale|scaleX|scaleY|skewX|skewY|opacity|autoAlpha|duration|delay|ease|stagger|scrollTrigger|repeat|yoyo|width|height|clipPath|filter|color|backgroundColor|transformOrigin|top|left|borderRadius|strokeDashoffset|drawSVG|letterSpacing)$/;
  var RX = {
    gsap: /gsap\s*\.\s*(to|from|fromTo|set|timeline)\s*\(/y,
    st: /ScrollTrigger\s*\.\s*create\s*\(/y,
    chain: /\.\s*(to|from|fromTo|set)\s*\(/y,
    waapi: /\.\s*animate\s*\(/y,
    fn: /(animate|anime)\s*\(/y,
    cst: /const\s+([A-Za-z_$][\w$]*)\s*=\s*/y,
    fm: /(initial|animate|exit|whileHover|whileTap|whileInView|whileFocus|whileDrag|transition|variants)\s*(?::\s*|=\s*\{\s*)(?=\{)/y
  };
  function at(rx, s, i) { rx.lastIndex = i; return rx.exec(s); }
  function label(nd) { return !nd ? '' : nd.k === 'str' ? nd.v : nd.t.replace(/\s+/g, ' ').slice(0, 42); }
  function hasKnown(nd) { return nd && nd.k === 'obj' && nd.e.some(function (e) { return e.key && GKEYS.test(e.key); }); }

  function scanJS(s, a, b, items, ctx) {
    var i = a, c, m, prevId = false;
    function call(open) { var close = J.close(s, open); return { close: close, args: J.split(s, open + 1, close).map(function (r) { return J.node(s, r[0], r[1]); }) }; }
    function push(it) { it.ord = items.length; items.push(it); }
    for (; i < b; i++) {
      c = s[i];
      if (c === '"' || c === "'" || c === '`' || c === '/') { var k = J.skip(s, i); if (k > i) { i = k - 1; prevId = false; continue; } }
      var idStart = /[A-Za-z_$]/.test(c) && !prevId;
      prevId = /[\w$]/.test(c);
      if (idStart) {
        if (c === 'g' && (m = at(RX.gsap, s, i))) {
          var open = i + m[0].length - 1, cl = call(open), isTl = m[1] === 'timeline';
          var vars = cl.args.map(function (nd, ai) { return { ai: ai, node: nd }; }).filter(function (v) { return v.node.k === 'obj' && (isTl || v.ai > 0); });
          if (vars.length || !isTl) push({ type: 'gsap', method: m[1], a: i, b: cl.close + 1, target: isTl ? null : cl.args[0], vars: vars, tl: isTl });
          i = open; prevId = false; continue;
        }
        if (c === 'S' && (m = at(RX.st, s, i))) {
          var o2 = i + m[0].length - 1, c2 = call(o2);
          if (c2.args[0] && c2.args[0].k === 'obj') push({ type: 'gsap', method: 'ScrollTrigger', a: i, b: c2.close + 1, target: J.get(c2.args[0], ['trigger']), vars: [{ ai: 0, node: c2.args[0] }], st: true });
          i = o2; prevId = false; continue;
        }
        if ((c === 'a') && s[i - 1] !== '.' && (m = at(RX.fn, s, i)) && !/function\s*$/.test(s.slice(Math.max(a, i - 12), i))) {
          var o3 = i + m[0].length - 1, c3 = call(o3), an = m[1] === 'anime';
          if (an ? (c3.args[0] && c3.args[0].k === 'obj') : (c3.args.length >= 2 && c3.args[1].k === 'obj'))
            push({ type: an ? 'anime' : 'motion', method: m[1], a: i, b: c3.close + 1, target: an ? J.get(c3.args[0], ['targets']) : c3.args[0], vars: c3.args.map(function (nd, ai) { return { ai: ai, node: nd }; }).filter(function (v) { return v.node.k === 'obj'; }) });
          i = o3; prevId = false; continue;
        }
        if (c === 'c' && (m = at(RX.cst, s, i))) {
          var vs = i + m[0].length, nm = /^-?(\d+\.?\d*|\.\d+)(?=\s*[;,\n\r]|\s*$)/.exec(s.substr(vs, 24));
          if (nm) push({ type: 'const', name: m[1], a: vs, b: vs + nm[0].length, node: J.node(s, vs, vs + nm[0].length) });
          else if (s[vs] === '{' && (/^[A-Z][A-Z0-9_]*$/.test(m[1]) || /config|settings|options|params|opts/i.test(m[1]))) {
            var nd = J.node(s, vs, J.close(s, vs) + 1);
            if (nd.k === 'obj' && nd.e.some(function (e) { return e.val && (e.val.k === 'num' || e.val.k === 'str'); })) push({ type: 'config', name: m[1], a: vs, b: nd.b, vars: [{ ai: 0, node: nd }] });
          }
        }
        if (ctx.framer && (m = at(RX.fm, s, i)) && !/[\w$.]/.test(s[i - 1] || '')) {
          var bs = i + m[0].length, fn = J.node(s, bs, J.close(s, bs) + 1);
          if (fn.k === 'obj' && fn.e.length) push({ type: 'framer', method: m[1], a: i, b: fn.b, vars: [{ ai: 0, node: fn }] });
        }
      } else if (c === '.') {
        if (ctx.gsap && (m = at(RX.chain, s, i))) {
          var o4 = i + m[0].length - 1, c4 = call(o4), need = m[1] === 'fromTo' ? 2 : 1;
          if (c4.args.length > need && hasKnown(c4.args[need]))
            push({ type: 'gsap', method: m[1], a: i + 1, b: c4.close + 1, target: c4.args[0], chain: true, vars: c4.args.map(function (nd, ai) { return { ai: ai, node: nd }; }).filter(function (v) { return v.node.k === 'obj' && v.ai > 0; }) });
          i = o4; prevId = false; continue;
        }
        if ((m = at(RX.waapi, s, i))) {
          var o5 = i + m[0].length - 1, c5 = call(o5), recv = /([\w$]+)\s*$/.exec(s.slice(Math.max(a, i - 30), i)), isM = recv && /^motion$/i.test(recv[1]);
          var ok = isM ? c5.args.length >= 2 && c5.args[1].k === 'obj' : c5.args[0] && (c5.args[0].k === 'obj' || c5.args[0].k === 'arr');
          if (ok) {
            var vv = [];
            c5.args.forEach(function (nd, ai) {
              if (nd.k === 'obj') vv.push({ ai: ai, node: nd });
              else if (nd.k === 'arr') nd.e.forEach(function (x, xi) { if (x.k === 'obj') vv.push({ ai: ai, sub: xi, node: x }); });
            });
            push({ type: isM ? 'motion' : 'waapi', method: 'animate', a: i + 1, b: c5.close + 1, target: isM ? c5.args[0] : { k: 'expr', t: recv ? recv[1] : 'element' }, vars: vv, opt: c5.args[1] && c5.args[1].k === 'num' ? c5.args[1] : null });
          }
          i = o5; prevId = false; continue;
        }
      }
    }
  }

  /* ================= whole file ================= */
  MS.scan = function (src) {
    var html = MS.scanHTML(src), css = { rules: [], keyframes: [] }, items = [], counts = {};
    html.styles.forEach(function (st) { cssBlock(src, st.start, st.end, css, '', st.i); });
    var ctx = { gsap: /\bgsap\b/.test(src), framer: /framer-motion|motion\/react|\bmotion\.(div|span|section|h[1-6]|p|a|button|img|li|ul|svg|path|article|main|header|footer|nav)\b/.test(src) };
    var sItems = [];
    html.scripts.forEach(function (sc) {
      if (sc.src != null && sc.end - sc.start < 3) return;
      if (/json|importmap|template|x-shader|glsl/.test(sc.type)) return;
      scanJS(src, sc.start, sc.end, sItems, ctx);
    });
    css.rules.forEach(function (r) {
      var an = r.decls.find(function (d) { return d.prop === 'animation' || d.prop === 'animation-name'; });
      if (an) {
        var p = an.prop === 'animation' ? MS.css.parseAnim(an.value) : { name: an.value.split(',')[0].trim() };
        if (p.name && p.name !== 'none') items.push({ type: 'cssanim', rule: r, sel: r.sel, q: MS.css.query(r.sel), name: p.name, kf: css.keyframes.find(function (k) { return k.name === p.name; }) });
      }
      if (r.decls.some(function (d) { return d.prop === 'transition' && !/^(none|inherit|initial|unset)$/.test(d.value); })) items.push({ type: 'trans', rule: r, sel: r.sel, q: MS.css.query(r.sel) });
    });
    sItems.forEach(function (it) {
      if (it.target && it.target.k === 'str' && /^[\w.#\[*:>]/.test(it.target.v)) it.q = it.target.v;
      it.label = it.type === 'const' ? it.name : it.type === 'config' ? it.name : it.type === 'framer' ? it.method : label(it.target) || it.method;
      items.push(it);
    });
    items.forEach(function (it) {
      var n = (counts[it.type] = (counts[it.type] || 0) + 1) - 1;
      it.key = it.type + ':' + n;
      if (it.vars) it.vars.forEach(function (v) { v.id = it.key + '/' + v.ai + (v.sub != null ? '.' + v.sub : ''); });
    });
    return { html: html, css: css, items: items };
  };

  /* ================= edits ================= */
  var S = (MS.src = {});
  function styleAt(f, pos) { return f.model.html.styles.find(function (s) { return pos >= s.start && pos <= s.end; }); }
  S.replace = function (a, b, text, how) {
    var f = MS.cur;
    f.source = f.source.slice(0, a) + text + f.source.slice(b);
    MS.rescan(f);
    how = how || {};
    if (how.css) {
      var st = styleAt(f, a);
      if (st) MS.sandbox.post('css', { idx: st.i, text: f.source.slice(st.start, st.end), restart: how.restart || '' }); else MS.sandbox.reloadSoon();
    } else if (how.gsap) MS.sandbox.gsap(how.gsap);
    else if (!how.silent) MS.sandbox.reloadSoon();
    MS.emit('change', { kind: 'source', quiet: how.quiet });
  };
  function lit(v) { return typeof v === 'string' ? JSON.stringify(v) : String(v); }
  function live(it, v, path, value, del) {
    if (it.type !== 'gsap' || it.tl) return null;
    if (!del && typeof value !== 'number' && typeof value !== 'string' && typeof value !== 'boolean') return null;
    return { id: v.id, path: path, value: value, del: !!del, st: !!it.st };
  }
  /* set, add or remove one entry of an object-literal argument; value is a JS value or {raw:'text'} */
  S.setVar = function (key, vi, path, value) {
    var it = MS.item(key); if (!it) return;
    var v = it.vars[vi], nd = J.get(v.node, path), raw = value && value.raw != null, text = raw ? value.raw : lit(value);
    if (nd) {
      if (nd.k === 'str' && typeof value === 'string') text = nd.q + value.replace(/\\/g, '\\\\').split(nd.q).join('\\' + nd.q) + nd.q;
      S.replace(nd.a, nd.b, text, { gsap: raw ? null : live(it, v, path, value) });
    } else {
      var parent = J.get(v.node, path.slice(0, -1));
      if (!parent || parent.k !== 'obj') return;
      var src = MS.cur.source, last = parent.e[parent.e.length - 1], name = path[path.length - 1];
      if (!/^[A-Za-z_$][\w$]*$/.test(name)) name = JSON.stringify(name);
      if (last) S.replace(last.b, last.b, ', ' + name + ': ' + text, { gsap: raw ? null : live(it, v, path, value) });
      else S.replace(parent.a + 1, parent.b - 1, ' ' + name + ': ' + text + ' ', { gsap: raw ? null : live(it, v, path, value) });
      void src;
    }
  };
  S.delVar = function (key, vi, path) {
    var it = MS.item(key); if (!it) return;
    var v = it.vars[vi], parent = J.get(v.node, path.slice(0, -1)), src = MS.cur.source;
    if (!parent || parent.k !== 'obj') return;
    var idx = parent.e.findIndex(function (e) { return e.key === path[path.length - 1]; });
    if (idx < 0) return;
    var e = parent.e[idx], a = e.a, b = e.b;
    if (parent.e[idx + 1]) b = parent.e[idx + 1].a; else if (idx > 0) a = parent.e[idx - 1].b; else { var cm = /^\s*,/.exec(src.slice(b, b + 20)); if (cm) b += cm[0].length; }
    S.replace(a, b, '', { gsap: live(it, v, path, 0, true) });
  };
  S.setNode = function (nd, value) { S.replace(nd.a, nd.b, typeof value === 'object' ? value.raw : lit(value)); };

  S.setDecl = function (rule, prop, value, how) {
    var d = rule.decls.find(function (x) { return x.prop === prop; });
    how = how || { css: true, restart: MS.css.query(rule.sel) };
    if (d) { if (value == null) S.replace(d.a, MS.cur.source[d.b] === ';' ? d.b + 1 : d.b, '', how); else S.replace(d.va, d.vb, value, how); }
    else if (value != null) {
      var src = MS.cur.source, body = src.slice(rule.bodyA, rule.bodyB), end = rule.bodyA + body.replace(/\s+$/, '').length;
      var semi = !body.trim() || /[;{]$/.test(body.trim()) ? '' : ';';
      S.replace(end, end, semi + ' ' + prop + ': ' + value + ';', how);
    }
  };
  S.writeKF = function (kf, stops, sel) {
    stops = stops.slice().sort(function (x, y) { return x.o - y.o; });
    S.replace(kf.a, kf.b, MS.css.fmtKF(kf.name, stops), { css: true, restart: sel || '' });
  };

  /* ================= transform strings ================= */
  var T = (MS.tf = {});
  T.parse = function (str) {
    var out = [], re = /([a-zA-Z0-9]+)\(([^)]*)\)/g, m;
    while ((m = re.exec(str || ''))) out.push({ fn: m[1], args: m[2].split(',').map(function (x) { x = x.trim(); var n = /^(-?(?:\d+\.?\d*|\.\d+))([a-z%]*)$/i.exec(x); return n ? { v: parseFloat(n[1]), u: n[2] } : { raw: x }; }) });
    return out;
  };
  T.str = function (list) { return list.map(function (f) { return f.fn + '(' + f.args.map(function (x) { return x.raw != null ? x.raw : MS.fmt(x.v) + x.u; }).join(', ') + ')'; }).join(' '); };
  var CH = {
    x: [['translateX', 0], ['translate', 0], ['translate3d', 0]], y: [['translateY', 0], ['translate', 1], ['translate3d', 1]],
    rotate: [['rotate', 0], ['rotateZ', 0]], rotateX: [['rotateX', 0]], rotateY: [['rotateY', 0]], scale: [['scale', 0], ['scale3d', 0]]
  };
  T.find = function (list, ch) {
    var opts = CH[ch] || [], i, k;
    for (i = 0; i < list.length; i++) for (k = 0; k < opts.length; k++) if (list[i].fn === opts[k][0]) {
      var arg = list[i].args[opts[k][1]];
      if (!arg && ch === 'y' && list[i].fn === 'translate') { arg = { v: 0, u: 'px' }; list[i].args[1] = arg; }
      if (arg && arg.raw == null) return { f: list[i], arg: arg };
    }
    return null;
  };
  T.get = function (str, ch) { var r = T.find(T.parse(str), ch); return r ? { v: r.arg.v, u: r.arg.u } : null; };
  T.set = function (str, ch, v) {
    var list = T.parse(str), r = T.find(list, ch);
    if (r) {
      if (ch === 'scale' && r.f.args[1] && r.f.args[1].v === r.arg.v) r.f.args[1].v = v;
      r.arg.v = v;
    } else {
      var f = ch === 'x' ? { fn: 'translateX', args: [{ v: v, u: 'px' }] } : ch === 'y' ? { fn: 'translateY', args: [{ v: v, u: 'px' }] } :
        ch === 'scale' ? { fn: 'scale', args: [{ v: v, u: '' }] } : { fn: ch, args: [{ v: v, u: 'deg' }] };
      if (ch === 'x' || ch === 'y') list.unshift(f); else if (ch === 'scale') list.push(f);
      else { var si = list.findIndex(function (x) { return /^scale/.test(x.fn); }); list.splice(si < 0 ? list.length : si, 0, f); }
    }
    return T.str(list);
  };
})(window);
