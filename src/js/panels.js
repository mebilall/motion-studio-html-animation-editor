/* Motion Studio: left panel. Four views of the open file:
   Animations (everything found in the file plus everything added), Add (the preset library),
   Gallery (animations you cloned to reuse) and Code (element source and custom CSS/JS). */
(function (root) {
  'use strict';
  var MS = root.MS, h = MS.h, U = MS.ui, SB = MS.sandbox;
  var host, body, tabsEl, tab = 'layers', q = '', cat = 'Reveal', gk = 'All', dirty = false;
  var TABS = [{ k: 'layers', label: 'Motions', icon: 'layers', hint: 'Every animation in this file' }, { k: 'add', label: 'Add', icon: 'plus', hint: 'Add an animation from the presets' }, { k: 'gallery', label: 'Library', icon: 'clone', hint: 'Animations you cloned, filed by type' },
    { k: 'design', label: 'Design', icon: 'pen', hint: 'Change how the selected element looks' }, { k: 'code', label: 'Code', icon: 'code', hint: 'Element source and custom code' }];
  /* library sections, in the order they are shown */
  var LCATS = ['Linked', 'Text', 'Scroll', 'Hover', 'Click', 'Mouse move', 'Page load', 'Loop', 'Custom event', 'Popover', 'Modal'];
  /* Where a cloned animation is filed. Text wins over the trigger, so a heading reveal lands
     under Text whether it plays on scroll or on load; everything else is filed by what starts it. */
  function libCat(g) {
    if (g.group) return 'Linked';
    var m = g.m;
    if ((m.split && m.split !== 'none') || m.kind === 'counter' || g.kind === 'Heading' || g.kind === 'Text') return 'Text';
    return { scroll: 'Scroll', hover: 'Hover', click: 'Click', mousemove: 'Mouse move', load: 'Page load', loop: 'Loop', event: 'Custom event', popover: 'Popover', modal: 'Modal' }[MS.famOf(m)] || 'Page load';
  }
  var GROUPS = [['cssanim', 'CSS animations'], ['trans', 'CSS transitions'], ['gsap', 'GSAP'], ['motion', 'Motion'], ['waapi', 'Web Animations'], ['anime', 'anime.js'], ['framer', 'Framer Motion'], ['const', 'Script values'], ['config', 'Script settings']];

  function refOf(key) { return key.indexOf('m:') === 0 ? { t: 'm', id: key.slice(2) } : { t: 's', key: key }; }
  function area(value, o) {
    o = o || {};
    var t = h('textarea.code', { spellcheck: 'false', rows: o.rows || 6, placeholder: o.ph || '', 'aria-label': o.aria || 'Code', readonly: o.readonly });
    t.value = value || '';
    t.addEventListener('focus', function () { MS.busy = t; });
    t.addEventListener('blur', function () { MS.busy = null; if (o.blur) o.blur(t.value); MS.emit('idle'); });
    t.addEventListener('input', function () { if (o.input) o.input(t.value); });
    t.addEventListener('keydown', function (e) {
      e.stopPropagation();
      if (e.key === 'Tab' && !o.readonly) { e.preventDefault(); t.setRangeText('  ', t.selectionStart, t.selectionEnd, 'end'); if (o.input) o.input(t.value); }
    });
    return t;
  }
  MS.codeArea = area;

  /* ---------- page outline: the sections you can jump to ---------- */
  function nameOf(e) {
    var t = MS.cur.source.slice(e.start, e.openEnd), id = /\sid\s*=\s*["']?([^"'\s>]+)/i.exec(t), cl = /\sclass\s*=\s*["']([^"']*)["']/i.exec(t);
    return e.tag + (id ? '#' + id[1] : cl && cl[1].trim() ? '.' + cl[1].trim().split(/\s+/)[0] : '');
  }
  function sections() {
    var html = MS.cur.model.html, rootI = html.body ? html.body.i : -1, out = [];
    var SK = /^(script|style|link|meta|noscript|template|br|title|base|head|html)$/;
    function kids(i) { return html.els.filter(function (e) { return e.parent === i && !SK.test(e.tag); }); }
    var top = kids(rootI);
    top.forEach(function (e) {
      out.push({ e: e, d: 0 });
      if (/^(main|div)$/.test(e.tag) && top.length <= 4) kids(e.i).slice(0, 16).forEach(function (k) { out.push({ e: k, d: 1 }); });
    });
    return out.slice(0, 48);
  }
  function outline() {
    var el = MS.sel.el, list = h('div.outline');
    sections().forEach(function (s) {
      list.appendChild(h('button' + (el && el.i === s.e.i ? '.on' : '') + (s.d ? '.sub' : ''), { type: 'button', text: nameOf(s.e), title: 'Select this section on the canvas', onclick: function () { SB.post('sel', { i: s.e.i, reveal: true }); } }));
    });
    return list.children.length ? list : h('p.dim.pad', { text: 'This file has no sections yet.' });
  }
  function target() {
    var el = MS.sel.el, many = MS.sel.multi;
    if (many.length > 1) return h('div.target', null, h('span.tag.added', { text: 'Linked' }), h('b', { text: many.length + ' elements selected' }),
      h('span.dim', { text: 'The animation you pick is applied to all of them as one sequence, in the order you clicked.' }));
    if (!el) return h('div.target.none', null, MS.icon('cursor', 16), h('span', { text: 'Click an element on the canvas, or choose a section below. The animation you pick is added to it.' }));
    return h('div.target', null, h('span.tag.kind', { text: el.kind }), h('b', { text: el.label }), h('code', { text: el.sel }),
      el.grp ? h('span.dim', { text: el.grp.n + ' similar elements can share it' }) : null);
  }

  /* ---------- Animations ---------- */
  function layers() {
    var f = MS.cur, pane = h('div.pane'), list = h('div.lay-list');
    var search = h('input.in.search', { type: 'search', placeholder: 'Filter animations', 'aria-label': 'Filter animations' });
    search.value = q;
    search.addEventListener('focus', function () { MS.busy = search; });
    search.addEventListener('blur', function () { MS.busy = null; MS.emit('idle'); });
    search.addEventListener('input', function () { q = search.value.toLowerCase(); fill(); });
    search.addEventListener('keydown', function (e) { e.stopPropagation(); });
    function row(key, cls, title, sub, acts) {
      if (q && (title + ' ' + sub).toLowerCase().indexOf(q) < 0) return null;
      var n = SB.counts[key], cur = MS.keyOf(MS.sel.item) === key;
      return h('div.lay' + (cur ? '.on' : ''), null,
        h('button.lay-b', { type: 'button', title: title + ' \u00b7 ' + sub, 'aria-current': cur ? 'true' : null, onclick: function () { MS.selectItem(refOf(key)); } },
          h('i.dot.' + cls), h('span.lay-t', { text: title }), h('span.lay-s', { text: sub })),
        n > 0 ? h('span.lay-n', { text: n, title: n + (n === 1 ? ' element' : ' elements') + ' on the page' }) : n === 0 ? h('span.lay-n.zero', { text: '0', title: 'No element matches right now' }) : null, acts);
    }
    function group(title, rows, open) {
      rows = rows.filter(Boolean);
      if (!rows.length) return;
      list.appendChild(U.sec(title + '  ' + rows.length, open !== false, rows));
    }
    function fill() {
      MS.clear(list);
      group('Added in the editor', f.motions.map(function (m) {
        return row('m:' + m.id, 'added', m.name || 'Motion', MS.describe(m) + (m.enabled === false ? ' \u00b7 off' : ''),
          h('button.x', { type: 'button', title: 'Delete', 'aria-label': 'Delete ' + (m.name || 'motion'), onclick: function () { MS.removeMotion(m.id); } }, MS.icon('trash', 12)));
      }));
      GROUPS.forEach(function (g) {
        group(g[1], f.model.items.filter(function (it) { return it.type === g[0]; }).map(function (it) {
          return row(it.key, it.type, it.type === 'cssanim' ? it.name : it.label || it.sel || it.method, it.type === 'cssanim' || it.type === 'trans' ? it.sel : MS.typeName(it) + (it.chain ? ' in timeline' : ''));
        }), g[0] !== 'const' && g[0] !== 'config');
      });
      if (!list.children.length) list.appendChild(h('p.dim.pad', { text: q ? 'Nothing matches the filter.' : 'No animations were found in this file. Pick an element on the canvas and add one from the Add tab.' }));
    }
    fill();
    pane.appendChild(search); pane.appendChild(list);

    var notes = (f.deps && f.deps.notes) || [], logs = SB.logs || [];
    if (notes.length || logs.length) {
      var sb = h('div.sbx');
      notes.forEach(function (n) { sb.appendChild(h('p' + (n.warn ? '.warn' : ''), null, h('b', { text: n.n }), ' ' + n.why)); });
      logs.forEach(function (l) { sb.appendChild(h('p.' + (l.lv === 'error' ? 'err' : 'warn'), { text: l.msg })); });
      pane.appendChild(U.sec('Sandbox  ' + (notes.length + logs.length), logs.length > 0, h('p.dim.pad', { text: 'The page runs in an isolated frame. Missing libraries are resolved for you.' }), sb));
    }
    return pane;
  }

  /* ---------- preview cards (presets and gallery share them) ---------- */
  function card(name, m, kind, text, tipText, onclick, extra) {
    var box = h('div.pv'), api = null;
    box.appendChild(MS.thumb(kind, text));
    var el = h('div.card', null, h('button.card-b', { type: 'button', title: tipText || name, onclick: onclick }, box, h('span.card-n', { text: name })), extra);
    el.addEventListener('pointerenter', function () { if (!api) api = MS.previewIn(box, m); api.play(); });
    el.addEventListener('pointerleave', function () { if (api) api.stop(); });
    return el;
  }
  function applyTo(m0) {
    var el = MS.sel.el, many = MS.sel.multi;
    if (many.length > 1) { var n = many.length; MS.link.create(m0); MS.toast('Linked animation added to ' + n + ' elements'); return; }
    if (Array.isArray(m0)) { MS.toast('This is a linked sequence. Shift+click the elements it should play on, then apply it.'); return; }
    if (!el || !el.sel) { MS.toast('Click an element on the canvas first'); return; }
    var m = JSON.parse(JSON.stringify(m0));
    delete m.id; m.sel = el.sel; m.one = el.sel; m.forKind = el.kind;
    if (el.grp) m.grp = el.grp.sel; else delete m.grp;
    if (m.kind === 'counter' && !/\d/.test(el.text || '')) MS.toast('Count up needs a number in the element\u2019s text');
    MS.addMotion(m);
  }
  MS.applyTo = applyTo;

  /* ---------- Add ---------- */
  function add() {
    var pane = h('div.pane'), el = MS.sel.el;
    pane.appendChild(target());
    var chips = h('div.chips.cats');
    MS.CATS.forEach(function (c) { chips.appendChild(h('button.chip' + (c === cat ? '.on' : ''), { type: 'button', text: c, 'aria-pressed': String(c === cat), onclick: function () { cat = c; render(); } })); });
    pane.appendChild(chips);
    var grid = h('div.grid');
    MS.PRESETS.filter(function (p) { return p.cat === cat; }).forEach(function (p) {
      var kind = p.text ? 'Heading' : p.m.scope === 'children' ? 'Card' : p.m.kind === 'counter' ? 'Heading' : p.cat === '3D' ? 'Image' : p.cat === 'Hover' || p.cat === 'Click' ? 'Button' : p.cat === 'Events' ? 'Card' : 'Shape';
      grid.appendChild(card(p.name, p.m, kind, p.text, p.tip || p.name, function () { applyTo(p.m); }));
    });
    pane.appendChild(grid);
    pane.appendChild(h('div.btns', null,
      U.btn('Blank A to B', 'plus', function () { applyTo({ name: 'Custom', trigger: 'load', from: { opacity: 0, y: 30 }, to: { opacity: 1, y: 0 }, dur: 0.8, ease: 'cubic-bezier(0.16, 1, 0.3, 1)' }); }, '', 'Start from an empty from/to animation'),
      U.btn('Blank keyframes', 'plus', function () { applyTo({ name: 'Keyframes', trigger: 'load', dur: 1.2, ease: 'ease-in-out', keys: [{ o: 0, css: { transform: 'translateY(0px) scale(1)', opacity: '1' } }, { o: 0.5, css: { transform: 'translateY(-24px) scale(1.04)', opacity: '1' } }, { o: 1, css: { transform: 'translateY(0px) scale(1)', opacity: '1' } }] }); }, '', 'Start from a three-stop keyframe animation')));
    pane.appendChild(U.sec('Sections on this page', !el, outline()));
    return pane;
  }

  /* ---------- Gallery ---------- */
  var GMAP = { x: 'x', y: 'y', z: 'z', scale: 'scale', scaleX: 'scaleX', scaleY: 'scaleY', rotation: 'rotate', rotate: 'rotate', rotationX: 'rotateX', rotateX: 'rotateX', rotationY: 'rotateY', rotateY: 'rotateY', skewX: 'skewX', skewY: 'skewY', opacity: 'opacity', autoAlpha: 'opacity', xPercent: 'x', yPercent: 'y' };
  function cssEase(g) {
    var e = MS.EASES.find(function (x) { return x.g === g; });
    if (e) return e.v;
    var p = MS.easePoints(g);
    return p && p.bz ? 'cubic-bezier(' + p.bz.join(', ') + ')' : 'ease';
  }
  function gState(node, m) {
    var s = {};
    node.e.forEach(function (e) {
      if (!e.key || !e.val) return;
      var k = GMAP[e.key], v = e.val;
      if (k) {
        if (v.k === 'num') { s[k] = v.v; if (e.key === 'xPercent') m.xu = '%'; if (e.key === 'yPercent') m.yu = '%'; }
        else if (v.k === 'str' && /^-?[\d.]+%$/.test(v.v) && (k === 'x' || k === 'y')) { s[k] = parseFloat(v.v); m[k + 'u'] = '%'; }
        else if (v.k === 'str' && /^-?[\d.]+(px|deg)?$/.test(v.v)) s[k] = parseFloat(v.v);
      }
      else if (e.key === 'duration' && v.k === 'num') m.dur = v.v;
      else if (e.key === 'delay' && v.k === 'num') m.delay = v.v;
      else if (e.key === 'ease' && v.k === 'str') m.ease = cssEase(v.v);
      else if (e.key === 'stagger' && v.k === 'num') m.stagger = { each: v.v, from: 'start' };
      else if (e.key === 'stagger' && v.k === 'obj') { var ea = MS.js.get(v, ['each']) || MS.js.get(v, ['amount']), fr = MS.js.get(v, ['from']); m.stagger = { each: ea && ea.k === 'num' ? ea.v : 0.08, from: fr && fr.k === 'str' && /^(start|end|center|edges|random)$/.test(fr.v) ? fr.v : 'start' }; }
      else if (e.key === 'repeat' && v.k === 'num' && v.v !== 0) { m.trigger = 'loop'; if (v.v > 0) m.repeat = v.v + 1; }
      else if (e.key === 'yoyo') m.alt = v.k === 'bool' ? v.v : true;
      else if (e.key === 'scrollTrigger') { var sc = v.k === 'obj' && MS.js.get(v, ['scrub']); m.trigger = sc ? 'scrub' : 'inview'; m.scroll = sc ? { start: 90, end: 30 } : { start: 85, once: true }; }
      else if (e.key === 'transformOrigin' && v.k === 'str') m.origin = v.v;
      else if (e.key === 'transformPerspective' && v.k === 'num') m.persp = v.v;
    });
    return s;
  }
  function fromItem(it) {
    var m, A = MS.cssAnim;
    if (it.type === 'cssanim') {
      if (!it.kf || !it.kf.stops.length) return null;
      var iter = A.get(it, 'iter') || '1', dir = A.get(it, 'dir') || 'normal';
      m = { name: it.name, trigger: iter === 'infinite' || parseFloat(iter) > 1 ? 'loop' : 'load', dur: A.get(it, 'dur') || 1, delay: A.get(it, 'delay') || 0, ease: A.get(it, 'ease') || 'ease', alt: /alternate/.test(dir),
        keys: it.kf.stops.map(function (s) { var css = {}; s.decls.forEach(function (d) { css[d.prop] = d.value; }); return { o: s.o, css: css }; }) };
      if (parseFloat(iter) > 1) m.repeat = parseFloat(iter);
      return m;
    }
    if (it.type === 'trans') {
      var rules = MS.cur.model.css.rules, list = MS.css.parseTrans(it.rule.decls.find(function (d) { return d.prop === 'transition'; }).value);
      var base = MS.css.query(it.sel).split(',')[0].trim(), leaf = base.split(/[\s>+~]+/).pop(), st = rules.find(function (r) { return r !== it.rule && /:hover/.test(r.sel) && MS.css.query(r.sel).split(',').some(function (x) { return x.trim().split(/[\s>+~]+/).pop() === leaf; }); });
      if (!st) return null;
      var REST = { transform: 'none', opacity: '1', filter: 'none', 'letter-spacing': '0em' }, css = {};
      st.decls.forEach(function (d) {
        var rest = it.rule.decls.find(function (x) { return x.prop === d.prop; }), rv = rest ? rest.value : REST[d.prop];
        if (rv != null && d.prop !== 'transition') css[d.prop] = [rv, d.value];
      });
      if (!Object.keys(css).length) return null;
      return { name: base + ' hover', trigger: 'hover', dur: list[0].dur || 0.3, delay: list[0].delay || 0, ease: list[0].ease || 'ease', from: {}, to: {}, css: css };
    }
    if (it.type === 'gsap' && !it.tl && !it.st && it.vars.length) {
      m = { name: (it.label || 'GSAP') + ' ' + it.method, trigger: 'load', dur: 0.5, ease: cssEase('power1.out'), from: {}, to: {} };
      if (it.method === 'fromTo' && it.vars.length > 1) { m.from = gState(it.vars[0].node, m); m.to = gState(it.vars[1].node, m); }
      else if (it.method === 'from') m.from = gState(it.vars[0].node, m);
      else m.to = gState(it.vars[it.vars.length - 1].node, m);
      if (m.trigger === 'loop' && m.alt == null) m.alt = false;
      if (!Object.keys(m.from).length && !Object.keys(m.to).length) return null;
      return m;
    }
    return null;
  }
  var G = (MS.gallery = {
    list: function () { return MS.store.get('ms.gallery', []) || []; },
    save: function (l) { MS.store.set('ms.gallery', l); MS.emit('gallery'); },
    /* One click on Clone: the animation is copied, stripped of everything tied to this page,
       and filed under the section that matches what it is. A linked sequence is kept whole. */
    add: function (ref) {
      var m, src = 'Editor', el = MS.sel.el, group = null;
      function clone(x) { return JSON.parse(JSON.stringify(x)); }
      function strip(x) { ['id', 'sel', 'one', 'grp', 'enabled', 'link', 'trig'].forEach(function (k) { delete x[k]; }); return x; }
      if (ref.t === 'm') {
        var mm = MS.motion(ref.id);
        m = mm ? clone(mm) : null;
        if (mm && mm.link) group = MS.link.members(mm.link).map(clone).map(strip);
      } else { var it = MS.item(ref.key); m = it ? fromItem(it) : null; src = it ? MS.typeName(it) : ''; }
      if (!m) { MS.toast('This animation has nothing visual to clone'); return; }
      strip(m);
      var kind = m.forKind || (el && (el.hits || []).indexOf(MS.keyOf(ref)) >= 0 ? el.kind : 'Element'), l = G.list();
      var g = { id: MS.uid('g'), name: m.name || 'Animation', kind: kind, src: src, text: kind === 'Heading' || !!(m.split && m.split !== 'none'), m: m };
      if (group && group.length > 1) { g.group = group; g.m = group[0]; g.name = (m.name || 'Sequence').replace(/\s+\d+$/, '') + ' sequence'; g.src = group.length + ' linked'; g.kind = 'Sequence'; g.text = false; }
      g.cat = libCat(g);
      l.unshift(g);
      G.save(l);
      MS.toast('Cloned to your library under ' + g.cat);
      gk = g.cat;
      setTab('gallery');
    }
  });
  function gallery() {
    var pane = h('div.pane'), list = G.list();
    list.forEach(function (g) { if (!g.cat) g.cat = libCat(g); });
    var cats = LCATS.filter(function (c) { return list.some(function (g) { return g.cat === c; }); });
    if (gk !== 'All' && cats.indexOf(gk) < 0) gk = 'All';
    pane.appendChild(target());
    if (!list.length) {
      pane.appendChild(h('div.empty.small', null, h('h2', { text: 'Your library is empty' }),
        h('p', { text: 'Select any animation, one you added or one that came with the file, and press Clone. It is filed here automatically: text reveals under Text, scroll animations under Scroll, hovers under Hover, linked sequences under Linked, and so on. From here it applies to any element in any file.' })));
      return pane;
    }
    var chips = h('div.chips.cats');
    ['All'].concat(cats).forEach(function (k) {
      var n = k === 'All' ? list.length : list.filter(function (g) { return g.cat === k; }).length;
      chips.appendChild(h('button.chip' + (k === gk ? '.on' : ''), { type: 'button', text: k + ' ' + n, 'aria-pressed': String(k === gk), onclick: function () { gk = k; render(); } }));
    });
    pane.appendChild(chips);
    (gk === 'All' ? cats : [gk]).forEach(function (c) {
      var grid = h('div.grid'), mine = list.filter(function (g) { return g.cat === c; });
      mine.forEach(function (g) {
        grid.appendChild(card(g.name, g.m, g.group ? 'Card' : g.kind, g.text, g.group ? 'Shift+click ' + g.group.length + ' elements, then click to apply the sequence' : 'Apply to the selected element', function () { applyTo(g.group || g.m); },
          h('div.card-f', null, h('span.tag.kind', { text: g.kind }), h('span.dim', { text: g.src }),
            h('button.x', { type: 'button', title: 'Remove from the library', 'aria-label': 'Remove ' + g.name, onclick: function () { G.save(G.list().filter(function (x) { return x.id !== g.id; })); } }, MS.icon('trash', 12)))));
      });
      pane.appendChild(U.sec(c + '  ' + mine.length, true, grid));
    });
    if (!MS.store.persistent) pane.appendChild(h('p.dim.note', { text: 'This browser is blocking storage for this page, so the library only lasts until the tab closes. Use Copy library to keep it.' }));
    pane.appendChild(h('div.btns', null,
      U.btn('Copy library', 'copy', function () { MS.copy(JSON.stringify(G.list())); MS.toast('Library copied as JSON'); }, '', 'Copy the whole library as JSON to move it to another browser'),
      U.btn('Import', 'file', function () {
        var ta = area('', { rows: 8, ph: 'Paste library JSON here', aria: 'Library JSON' }), close = MS.modal('Import a library', [h('p.dim', { text: 'Paste JSON copied from another Motion Studio library.' }), ta], [
          U.btn('Import', 'check', function () {
            try { var arr = JSON.parse(ta.value); if (!Array.isArray(arr)) throw 0; G.save(arr.filter(function (x) { return x && x.m; }).concat(G.list())); close(); }
            catch (e) { MS.toast('That is not library JSON'); }
          }, 'primary')]);
      }, '', 'Paste library JSON')));
    return pane;
  }

  /* ---------- Code ---------- */
  function snip(sel, make) {
    var f = MS.cur, s = f.snips.find(function (x) { return x.sel === sel; });
    if (!s && make) { s = { id: MS.uid('c'), sel: sel, css: '', js: '' }; f.snips.push(s); }
    return s;
  }
  function custom(sel, label, hintCss, hintJs) {
    var s = snip(sel), js0 = s ? s.js : '';
    return [
      h('div.sub', { text: 'CSS for ' + label }),
      area(s ? s.css : '', { rows: 5, ph: hintCss, aria: 'Custom CSS for ' + label, input: function (v) { snip(sel, true).css = v; SB.sync(); }, blur: function () { MS.commit(); } }),
      h('div.sub', { text: 'JavaScript for ' + label }),
      area(js0, { rows: 5, ph: hintJs, aria: 'Custom JavaScript for ' + label, input: function (v) { snip(sel, true).js = v; }, blur: function (v) { MS.commit(); if (v !== js0) { js0 = v; SB.reload(); } } })
    ];
  }
  function code() {
    var f = MS.cur, el = MS.sel.el, pane = h('div.pane');
    var e = el && el.i >= 0 ? f.model.html.els[el.i] : null;
    if (e && e.end > e.start) {
      var ta = area(f.source.slice(e.start, e.end), { rows: 10, aria: 'HTML of the selected element' });
      pane.appendChild(U.sec('Element code', true,
        h('p.dim.pad', null, 'The exact source of ', h('code', { text: el.label }), '. Copy it to your code editor, change it there, paste it back and apply.'),
        ta,
        h('div.btns', null,
          U.btn('Copy', 'copy', function () { MS.copy(ta.value); MS.toast('Element code copied'); }),
          U.btn('Paste', 'file', function () {
            try { navigator.clipboard.readText().then(function (t) { if (t) { ta.value = t; MS.toast('Pasted. Press Apply to use it.'); } }, function () { ta.focus(); ta.select(); MS.toast('Press Ctrl+V to paste'); }); }
            catch (x) { ta.focus(); ta.select(); MS.toast('Press Ctrl+V to paste'); }
          }, '', 'Replace the box with the clipboard'),
          U.btn('Apply', 'check', function () {
            var cur = MS.cur.model.html.els[el.i];
            if (!cur) return;
            if (MS.cur.source.slice(cur.start, cur.end) === ta.value) { MS.toast('Nothing changed'); return; }
            MS.src.replace(cur.start, cur.end, ta.value); MS.commit(); MS.toast('Element code replaced');
          }, 'primary', 'Replace this element in the file with the code above'))));
      pane.appendChild(U.sec('Custom code for this element', true,
        h('p.dim.pad', null, 'Kept with the file and exported with it. Targets ', h('code', { text: el.sel }), '.'),
        custom(el.sel, el.label, 'Declarations only, for example:\nmix-blend-mode: difference;\nwill-change: transform;', 'Runs once for each match. The element is `el`.\nel.addEventListener("click", function () { el.classList.toggle("open"); });')));
    } else pane.appendChild(h('div.target.none', null, MS.icon('cursor', 16), h('span', { text: 'Click an element on the canvas to see its code, replace it with code from your editor, or attach custom CSS and JavaScript to it.' })));

    pane.appendChild(U.sec('Custom code for the whole page', !e, custom('', 'the page', 'Full CSS rules, for example:\n.card:hover { filter: saturate(1.4); }', 'Runs once after the page loads.')));
    var used = f.snips.filter(function (s) { return (s.css && s.css.trim()) || (s.js && s.js.trim()); });
    if (used.length) pane.appendChild(U.sec('Custom code in this file  ' + used.length, true, h('div.outline', null, used.map(function (s) {
      return h('button', { type: 'button', text: s.sel || 'Whole page', title: 'Go to this element', onclick: function () { if (s.sel) SB.post('sel', { q: s.sel, reveal: true }); } });
    }))));
    pane.appendChild(h('div.btns', null, U.btn('Edit the whole file', 'file', function () { MS.dialogs.source(); }, '', 'Open the full HTML source of this file')));
    return pane;
  }

  /* ---------- shell ---------- */
  function render() {
    if (!body) return;
    dirty = false;
    var top = body.scrollTop;
    [].forEach.call(tabsEl.children, function (b) { b.classList.toggle('on', b.dataset.k === tab); b.setAttribute('aria-selected', String(b.dataset.k === tab)); });
    MS.clear(body);
    if (!MS.cur) return;
    body.appendChild(tab === 'add' ? add() : tab === 'gallery' ? gallery() : tab === 'design' ? MS.design.pane() : tab === 'code' ? code() : layers());
    body.scrollTop = top;
  }
  var soon = MS.raf(function () { if (MS.busy && body.contains(MS.busy)) { dirty = true; return; } render(); });
  function setTab(k) {
    if (TABS.every(function (t) { return t.k !== k; })) return;
    tab = k; MS.ltab = k; body.scrollTop = 0; render();
    document.getElementById('app').classList.add('show-left');
    MS.emit('ltab');
  }
  MS.ltab = tab;
  MS.panels = {
    init: function (el) {
      host = el;
      tabsEl = h('div.ltabs', { role: 'tablist', 'aria-label': 'Library' });
      TABS.forEach(function (t) { tabsEl.appendChild(h('button', { type: 'button', role: 'tab', 'data-k': t.k, title: t.hint || t.label, onclick: function () { setTab(t.k); } }, MS.icon(t.icon, 15), h('span', { text: t.label }))); });
      body = h('div.lbody', { role: 'tabpanel' });
      host.appendChild(tabsEl); host.appendChild(body);
      MS.on('left tab', setTab);
      MS.on('cat', function (c) { if (MS.CATS.indexOf(c) >= 0) cat = c; });
      MS.on('select loaded counts logs files gallery multi', soon);
      MS.on('change', function (d) { if (tab === 'layers' || (d && d.kind !== 'motion')) soon(); });
      MS.on('idle', function () { if (dirty) soon(); });
      render();
    },
    tab: setTab
  };
})(window);
