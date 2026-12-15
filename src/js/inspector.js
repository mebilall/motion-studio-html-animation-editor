/* Motion Studio: inspector. Builds the visual controls for whatever is selected:
   an editor motion, a CSS animation or transition, a GSAP/Motion/WAAPI call, or a script value. */
(function (root) {
  'use strict';
  var MS = root.MS, h = MS.h, U = MS.ui, J = MS.js, S = MS.src;
  var host, shut = {}, dirty = false;
  var preview = MS.debounce(function () { MS.sandbox.play(); }, 380);

  function sec(title) {
    var args = [title, !shut[title]].concat([].slice.call(arguments, 1)), s = U.sec.apply(null, args);
    s.firstChild.addEventListener('click', function () { shut[title] = s.classList.contains('shut'); });
    return s;
  }
  function typeName(it) {
    return { cssanim: 'CSS animation', trans: 'CSS transition', gsap: it.tl ? 'GSAP timeline' : it.st ? 'ScrollTrigger' : 'GSAP ' + it.method, motion: 'Motion', waapi: 'Web Animations', anime: 'anime.js', framer: 'Framer Motion', const: 'Script value', config: 'Script settings' }[it.type] || it.type;
  }
  MS.typeName = typeName;

  function head(title, sub, tag, actions) {
    return h('div.ihead', null, h('div.ih-top', null, h('span.tag.' + tag, { text: tag === 'added' ? 'Added' : 'In file' }), h('span.ih-sub', { text: sub })), h('div.ih-row', null, h('h2', { text: title, title: title }), h('div.ih-acts', null, actions)));
  }

  /* ================= nothing / element only ================= */
  var fam = '', mk = { style: 'Fade up', trig: 'inview', step: 0.12, lead: 'parent' };
  /* the preset category that matches each trigger family */
  var CAT = { click: 'Click', hover: 'Hover', mousemove: 'Mouse', load: 'Reveal', scroll: 'Scroll', event: 'Events', popover: 'Events', modal: 'Events', loop: 'Loop' };
  function refOfKey(key) { return key.indexOf('m:') === 0 ? { t: 'm', id: key.slice(2) } : { t: 's', key: key }; }
  function famOfKey(key) {
    var r = refOfKey(key), m = r.t === 'm' ? MS.motion(r.id) : null, it = r.t === 's' ? MS.item(r.key) : null;
    return m ? MS.famOf(m) : it ? MS.famOfItem(it) : '';
  }
  function setTrig(x, k) {
    x.trigger = k;
    if ((k === 'inview' || k === 'scrub') && !x.scroll) x.scroll = k === 'scrub' ? { start: 90, end: 30 } : { start: 88, once: true };
    if (k === 'mousemove' && !x.move) x.move = { axis: 'x', area: 'page', smooth: 0.85 };
    if (k === 'event' && !x.event) x.event = { name: 'ms:play', mode: 'play' };
  }
  function empty() {
    var el = MS.sel.el, f = MS.cur;
    if (MS.sel.multi.length > 1) { multiUI(); return; }
    if (!el) {
      host.appendChild(h('div.empty', null, h('div.empty-art', null, h('i.from'), h('i.line'), h('i.to')),
        h('h2', { text: 'Pick something to animate' }),
        h('p', { text: 'Click any element on the canvas. Its animations show up here with handles you can drag, or choose one from the list on the left.' }),
        h('p.dim', { text: f ? f.model.items.length + ' animations found in this file, ' + f.motions.length + ' added in the editor.' : '' })));
      return;
    }
    var hits = (el.hits || []).concat(el.near || []), count = {};
    hits.forEach(function (key) { var k = famOfKey(key); if (k) count[k] = (count[k] || 0) + 1; });
    host.appendChild(h('div.ihead', null, h('div.ih-top', null, h('span.tag.kind', { text: el.kind }), h('span.ih-sub', { text: el.sel })),
      h('div.ih-row', null, h('h2', { text: el.label }), h('div.ih-acts', null,
        U.btn('', 'pen', function () { MS.emit('left', 'design'); }, 'ghost.sq', 'Edit this element\u2019s design'),
        U.btn('', 'code', function () { MS.emit('tab', 'code'); }, 'ghost.sq', 'Edit this element\u2019s code')))));
    host.appendChild(h('div.crumbs', null, (el.path || []).map(function (p, i, a) {
      return [h('button', { type: 'button', text: p.l, class: i === a.length - 1 ? 'on' : '', onclick: function () { MS.sandbox.post('sel', { i: p.i }); } }), i < a.length - 1 ? h('span', { text: '/' }) : null];
    })));

    /* one tool per trigger: what runs on this element when, and a way to add to it */
    var board = h('div.trigs.board');
    MS.FAMILIES.forEach(function (F) {
      board.appendChild(h('button' + (fam === F.k ? '.on' : ''), { type: 'button', 'aria-pressed': String(fam === F.k),
        title: (count[F.k] ? count[F.k] + (count[F.k] === 1 ? ' animation runs' : ' animations run') : 'Nothing runs') + ' on ' + F.label.toLowerCase() + ' here. Click to see or add.',
        onclick: function () { fam = fam === F.k ? '' : F.k; render(); } },
        MS.icon(F.icon, 16), h('span', { text: F.label }), count[F.k] ? h('b.n', { text: count[F.k] }) : null));
    });
    host.appendChild(sec('Animate on', h('p.dim.pad', { text: 'Each trigger is its own tool. Choose one to see what it runs on this element, then edit or add a start and end pose.' }), board));

    var F = MS.FAMILIES.find(function (x) { return x.k === fam; }), list = h('div.hitlist');
    hits.forEach(function (key) {
      if (F && famOfKey(key) !== F.k) return;
      var ref = refOfKey(key), m = ref.t === 'm' ? MS.motion(ref.id) : null, it = ref.t === 's' ? MS.item(ref.key) : null;
      if (!m && !it) return;
      var near = (el.near || []).indexOf(key) >= 0, fk = MS.FAMILIES.find(function (x) { return x.k === famOfKey(key); });
      list.appendChild(h('button.hit', { type: 'button', onclick: function () { MS.selectItem(ref, !near); } },
        h('i.dot.' + (m ? 'added' : it.type)), h('span.hit-t', { text: m ? m.name || 'Motion' : it.type === 'cssanim' ? it.name : it.label || it.sel }),
        h('span.hit-s', { text: (F || !fk ? '' : fk.label + ' · ') + (m ? MS.describe(m) : typeName(it)) + (near ? ' · nearby' : '') }), MS.icon('chev', 12)));
    });
    var adds = F ? F.add.map(function (k) {
      var t = MS.trigger(k);
      return U.btn('Add ' + (F.add.length > 1 ? t.label.toLowerCase() : 'From → To'), 'plus', function () { MS.applyTo(MS.blank(k)); }, 'primary', 'Add a ' + t.label.toLowerCase() + ' animation with a start (From) and an end (To) pose you can drag on the canvas');
    }) : null;
    host.appendChild(sec(F ? F.label + ' animations' : 'All animations on this element',
      list.children.length ? list : h('p.dim.pad', { text: F ? 'Nothing runs on ' + F.label.toLowerCase() + ' here yet.' : 'Nothing animates this element yet.' }),
      adds ? h('div.btns', null, adds, U.btn('Presets', 'grid', function () { MS.emit('cat', CAT[F.k] || 'Reveal'); MS.emit('left', 'add'); }, '', 'Browse ready-made ' + F.label.toLowerCase() + ' animations')) : null));
    if (!F) host.appendChild(h('div.cta', null, U.btn('Add animation', 'plus', function () { MS.emit('left', 'add'); }, 'primary'),
      h('p.dim', { text: 'Pick a trigger above for a blank From → To, or browse the presets. Shift+click several elements on the canvas to animate them as one linked sequence.' })));
  }

  /* ================= several elements: build one linked sequence ================= */
  function multiUI() {
    var els = MS.sel.multi, rows = h('div.hitlist');
    els.forEach(function (e, i) { rows.appendChild(h('div.hit', null, h('b.ord', { text: i + 1 }), h('span.hit-t', { text: e.label }), h('span.hit-s', { text: e.kind }))); });
    host.appendChild(h('div.ihead', null, h('div.ih-top', null, h('span.tag.added', { text: 'Linked' }), h('span.ih-sub', { text: 'Shift+click adds or removes an element' })),
      h('div.ih-row', null, h('h2', { text: els.length + ' elements selected' }), h('div.ih-acts', null, U.btn('', 'x', function () { MS.sandbox.post('multi', { sels: [] }); }, 'ghost.sq', 'Clear the selection (Esc)')))));
    host.appendChild(sec('Play order', rows, h('p.dim.pad', { text: 'They animate in the order you clicked them. Each gets its own animation, so afterwards every element can have a different From and To.' })));
    var chips = h('div.chips');
    ['Fade up', 'Blur in', 'Scale in', 'Curtain up', 'Wipe right', 'Slide from left', 'Rotate in', 'Flip in X', 'Depth push'].forEach(function (n) {
      chips.appendChild(h('button.chip' + (mk.style === n ? '.on' : ''), { type: 'button', text: n, 'aria-pressed': String(mk.style === n), onclick: function () { mk.style = n; render(); } }));
    });
    host.appendChild(sec('Motion', chips, h('p.dim.pad', { text: 'Or click any preset in Add or Library: it is applied to all of them as one sequence.' })));
    var trig = h('div.trigs');
    MS.TRIGGERS.forEach(function (t) {
      if (t.k === 'loop') return;
      trig.appendChild(h('button', { type: 'button', class: mk.trig === t.k ? 'on' : '', title: t.hint, 'aria-pressed': String(mk.trig === t.k), onclick: function () { mk.trig = t.k; render(); } }, MS.icon(t.icon, 16), h('span', { text: t.label })));
    });
    host.appendChild(sec('Trigger', trig));
    host.appendChild(sec('Sequence',
      U.row('Step', U.num({ value: mk.step, step: 0.01, min: 0, max: 5, unit: 's', title: 'Delay between one element and the next', set: function (v) { mk.step = v; } })),
      MS.link.SHARED.test(mk.trig) ? U.row('Started by', U.seg([{ k: 'parent', label: 'Shared parent' }, { k: 'first', label: 'First' }, { k: 'self', label: 'Each itself' }], mk.lead, function (v) { mk.lead = v; }, 'wide')) : null,
      MS.link.SHARED.test(mk.trig) && MS.sel.common ? h('p.dim.pad', null, 'Shared parent: ', h('code', { text: MS.sel.common })) : null));
    host.appendChild(h('div.cta', null, U.btn('Create linked animation', 'link', function () {
      var p = MS.PRESETS.find(function (x) { return x.name === mk.style; }), m = JSON.parse(JSON.stringify(p.m)), b = MS.blank(mk.trig);
      m.trigger = mk.trig; delete m.scroll;
      ['scroll', 'move', 'event'].forEach(function (k) { if (b[k]) m[k] = b[k]; });
      if (mk.trig === 'scrub' || mk.trig === 'mousemove') m.ease = 'linear';
      MS.link.create(m, { step: mk.step, lead: mk.lead });
      MS.toast('Linked animation created. Select any member to shape its own From and To.');
    }, 'primary')));
  }

  /* ================= editor motions ================= */
  function managed(m) {
    var id = m.id, ch = MS.chan();
    function P(fn, struct) { MS.patchMotion(id, fn); if (struct) { MS.commit(); render(); } }
    function pose(st) { MS.sel.state = st; MS.sandbox.pose(st === 'from' ? 0 : 1); MS.emit('state'); }

    host.appendChild(head(m.name || 'Motion', MS.describe(m), 'added', [
      U.btn('', 'play', function () { MS.sandbox.play(); }, 'ghost.sq', 'Play (Space)'),
      U.btn('', 'clone', function () { MS.gallery.add({ t: 'm', id: id }); }, 'ghost.sq', 'Clone to library'),
      U.btn('', 'dup', function () { var c = JSON.parse(JSON.stringify(m)); c.name = (m.name || 'Motion') + ' copy'; MS.addMotion(c); }, 'ghost.sq', 'Duplicate'),
      U.btn('', m.enabled === false ? 'eyeOff' : 'eye', function () { P(function (x) { x.enabled = x.enabled === false; }, true); }, 'ghost.sq', m.enabled === false ? 'Enable' : 'Disable'),
      U.btn('', 'trash', function () { MS.removeMotion(id); }, 'ghost.sq', 'Delete (Del)')
    ]));

    /* target */
    var el = MS.sel.el, scopes = [{ k: 'one', label: 'This element' }];
    if (m.grp) scopes.push({ k: 'all', label: 'All similar' });
    scopes.push({ k: 'children', label: 'Its children' });
    var cnt = MS.sandbox.counts['m:' + id];

    /* the two things asked for most: keep this animation, and give it to every element like this one */
    var grp = m.grp || (el && el.grp && (el.hits || []).indexOf('m:' + id) >= 0 ? el.grp.sel : ''), isAll = !!grp && m.sel === grp;
    host.appendChild(h('div.quick', null,
      U.btn('Clone to library', 'clone', function () { MS.gallery.add({ t: 'm', id: id }); }, '', 'Store this animation in your library, filed automatically by its type'),
      grp && m.scope !== 'children' && !m.link ? U.btn(isAll ? 'Only this element' : 'Apply to all similar' + (el && el.grp ? ' (' + el.grp.n + ')' : ''), 'dup', function () {
        P(function (x) { x.grp = grp; if (isAll) x.sel = x.one || x.sel; else { x.one = x.one || x.sel; x.sel = grp; } }, true);
        MS.toast(isAll ? 'Now animates only this element' : 'Now animates every element matching ' + grp);
      }, isAll ? '' : 'primary', isAll ? 'Go back to animating just the one element' : 'Give this animation to every element matching ' + grp) : null));

    host.appendChild(sec('Target',
      U.seg(scopes, m.scope === 'children' ? 'children' : m.grp && m.sel === m.grp ? 'all' : 'one', function (k) {
        P(function (x) { x.scope = k === 'children' ? 'children' : 'one'; if (k === 'all') x.sel = x.grp; else if (x.one) x.sel = x.one; }, true);
      }, 'wide'),
      U.row('Selector', U.text(m.sel, function (v) { P(function (x) { x.sel = v; x.one = v; }); }, '.class or #id', 'CSS selector')),
      !m.link && !m.kind && MS.link.SHARED.test(m.trigger) ? U.row('Started by', U.text(m.trig || '', function (v) { P(function (x) { if (v.trim()) x.trig = v.trim(); else delete x.trig; }); }, 'the element itself', 'Selector of another element that starts this animation, such as a parent card')) : null,
      h('p.dim.pad', { text: cnt == null ? '' : cnt < 0 ? 'This selector is not valid CSS.' : cnt === 0 ? 'No element matches this selector right now.' : cnt + (cnt === 1 ? ' element' : ' elements') + ' matched' + (el && m.grp && m.sel !== m.grp ? '' : '') })));

    if (m.kind === 'mouse') return mouseUI(m, P);
    if (m.kind === 'marquee') { host.appendChild(sec('Marquee', U.row('Loop time', U.num({ value: m.dur || 16, step: 0.5, min: 1, max: 120, unit: 's', set: function (v) { P(function (x) { x.dur = v; }); } })), U.toggle('Reverse direction', !!m.reverse, function (v) { P(function (x) { x.reverse = v; }); MS.commit(); }))); return; }

    /* trigger */
    var trig = h('div.trigs');
    MS.TRIGGERS.forEach(function (t) {
      if (m.kind === 'counter' && !/load|inview/.test(t.k)) return;
      trig.appendChild(h('button', { type: 'button', class: m.trigger === t.k ? 'on' : '', title: t.hint, 'aria-pressed': String(m.trigger === t.k), onclick: function () {
        /* a linked sequence shares its trigger, so the change goes to every member */
        if (m.link) { MS.link.setAll(m.link, function (x) { setTrig(x, t.k); }); MS.commit(); render(); }
        else P(function (x) { setTrig(x, t.k); }, true);
        preview();
      } }, MS.icon(t.icon, 16), h('span', { text: t.label })));
    });
    host.appendChild(sec('Trigger', trig));
    trigUI(m, P);
    if (m.link) linkUI(m);

    if (m.kind === 'counter') {
      host.appendChild(sec('Count', U.row('Start from', U.num({ value: m.fromN || 0, step: 1, set: function (v) { P(function (x) { x.fromN = v; }); preview(); } })),
        U.row('Duration', U.num({ value: m.dur || 1.8, step: 0.05, min: 0.1, max: 20, unit: 's', set: function (v) { P(function (x) { x.dur = v; }); preview(); } }))));
      if (ch.scroll) scrollUI(m, P, ch);
      return;
    }
    if (m.keys) { keysUI(m, P); timing(m, P); if (ch.scroll) scrollUI(m, P, ch); return; }

    /* from -> to */
    var keys = {}, k;
    for (k in m.from || {}) keys[k] = 1;
    for (k in m.to || {}) keys[k] = 1;
    var table = h('div.ab'), st = MS.sel.state;
    table.appendChild(h('div.ab-head', null, h('span'), h('button.ab-s.from' + (st === 'from' ? '.on' : ''), { type: 'button', text: 'From', title: 'Show the start pose on the canvas', onclick: function () { pose('from'); render(); } }),
      h('span.ab-arrow', { text: '\u2192' }), h('button.ab-s.to' + (st === 'to' ? '.on' : ''), { type: 'button', text: 'To', title: 'Show the end pose on the canvas', onclick: function () { pose('to'); render(); } }), h('span')));
    MS.PROPS.forEach(function (p) {
      if (!keys[p.k]) return;
      function field(side) {
        var v = (m[side] || {})[p.k], unit = p.k === 'x' ? m.xu || 'px' : p.k === 'y' ? m.yu || 'px' : p.unit;
        return U.num({ value: v == null ? p.def : v, step: p.step, min: p.min, max: p.max, unit: unit, cls: side, aria: p.label + ' ' + side, focus: function () { if (MS.sel.state !== side) pose(side); },
          set: function (val) { MS.sel.state = side; P(function (x) { (x[side] = x[side] || {})[p.k] = val; }); MS.sandbox.pose(side === 'from' ? 0 : 1); } });
      }
      var lab = h('span.ab-l', { text: p.label });
      if (p.k === 'x' || p.k === 'y') lab = h('button.ab-l.unit', { type: 'button', title: 'Switch between pixels and percent of the element\u2019s own size', text: p.label, onclick: function () {
        P(function (x) { var key = p.k + 'u'; x[key] = (x[key] || 'px') === 'px' ? '%' : 'px'; }, true);
      } });
      table.appendChild(h('div.ab-row', null, lab, field('from'), h('span.ab-arrow', { text: '\u2192' }), field('to'),
        h('button.x', { type: 'button', title: 'Stop animating ' + p.label, 'aria-label': 'Remove ' + p.label, onclick: function () { P(function (x) { if (x.from) delete x.from[p.k]; if (x.to) delete x.to[p.k]; }, true); } }, MS.icon('x', 12))));
    });
    var adds = h('div.chips');
    MS.PROPS.forEach(function (p) {
      if (keys[p.k]) return;
      adds.appendChild(h('button.chip.add', { type: 'button', text: '+ ' + p.label, onclick: function () {
        P(function (x) { x.from = x.from || {}; x.to = x.to || {}; x.from[p.k] = p.clip ? 100 : p.k === 'opacity' ? 0 : p.def; x.to[p.k] = p.def; }, true);
      } }));
    });
    var has3d = keys.rotateX || keys.rotateY || keys.z || m.persp, hasClip = keys.clipT || keys.clipR || keys.clipB || keys.clipL;
    host.appendChild(sec('Animate', table, adds.children.length ? adds : null));

    /* 3D */
    function sget() { var s = m[MS.sel.state] || {}; return { rx: s.rotateX || 0, ry: s.rotateY || 0, rz: s.rotate || 0, z: s.z || 0, p: m.persp || 800 }; }
    var pad = U.pad3d(sget, function (key, v, live) { var side = MS.sel.state; P(function (x) { (x[side] = x[side] || {})[key] = v; var o = side === 'from' ? 'to' : 'from'; x[o] = x[o] || {}; if (x[o][key] == null) x[o][key] = 0; }); MS.sandbox.pose(side === 'from' ? 0 : 1); if (!live) render(); });
    var s3 = sec('3D space',
      h('p.dim.pad', { text: 'Orbit the card to set the ' + (st === 'from' ? 'start' : 'end') + ' pose in 3D.' }), pad,
      U.row('Perspective', U.num({ value: m.persp || 0, step: 10, min: 0, max: 3000, unit: 'px', title: 'Lower values exaggerate depth. 0 turns perspective off.', set: function (v) { P(function (x) { if (v) x.persp = v; else delete x.persp; }); pad.refresh(); } })),
      U.row('Pivot', U.origin(m.origin, function (v) { P(function (x) { x.origin = v; }); preview(); })));
    if (!has3d && shut['3D space'] == null) s3.classList.add('shut');
    host.appendChild(s3);

    if (hasClip) host.appendChild(sec('Clip window', h('p.dim.pad', { text: 'Pull the edges to set how much is hidden at the ' + (st === 'from' ? 'start' : 'end') + '.' }),
      U.clip(function () { var s = m[MS.sel.state] || {}; return { clipT: s.clipT || 0, clipR: s.clipR || 0, clipB: s.clipB || 0, clipL: s.clipL || 0 }; },
        function (key, v) { var side = MS.sel.state; P(function (x) { (x[side] = x[side] || {})[key] = v; var o = side === 'from' ? 'to' : 'from'; x[o] = x[o] || {}; if (x[o][key] == null) x[o][key] = 0; }); MS.sandbox.pose(side === 'from' ? 0 : 1); })));

    timing(m, P);

    /* sequence */
    var sp = m.split || 'none', stg = m.stagger || { each: 0, from: 'start' };
    host.appendChild(sec('Sequence',
      U.row('Split text', U.seg([{ k: 'none', label: 'Off' }, { k: 'chars', label: 'Letters' }, { k: 'words', label: 'Words' }, { k: 'lines', label: 'Lines' }], sp, function (v) {
        P(function (x) { x.split = v; if (v !== 'none' && !(x.stagger && x.stagger.each)) x.stagger = { each: v === 'chars' ? 0.03 : v === 'words' ? 0.06 : 0.12, from: 'start' }; }, true); preview();
      })),
      sp !== 'none' ? U.toggle('Mask each piece (rise out of a hidden box)', !!m.mask, function (v) { P(function (x) { x.mask = v; }); MS.commit(); preview(); }) : null,
      U.row('Stagger', U.num({ value: stg.each || 0, step: 0.005, dec: 3, min: 0, max: 2, unit: 's', title: 'Delay between each piece or element', set: function (v) { P(function (x) { x.stagger = x.stagger || { from: 'start' }; x.stagger.each = v; }); preview(); } })),
      U.row('Order', U.seg([{ k: 'start', label: 'First' }, { k: 'end', label: 'Last' }, { k: 'center', label: 'Center' }, { k: 'edges', label: 'Edges' }, { k: 'random', label: 'Random' }], stg.from || 'start', function (v) {
        P(function (x) { x.stagger = x.stagger || { each: 0.05 }; x.stagger.from = v; }, true); preview();
      })),
      U.staggerViz(stg.from || 'start')));

    if (ch && ch.scroll) scrollUI(m, P, ch);

    /* advanced */
    var extra = h('div.kv');
    Object.keys(m.css || {}).forEach(function (prop) {
      extra.appendChild(h('div.kv-row', null, h('code', { text: prop }),
        U.text(m.css[prop][0], function (v) { P(function (x) { x.css[prop][0] = v; }); }, 'from', prop + ' from'), U.text(m.css[prop][1], function (v) { P(function (x) { x.css[prop][1] = v; }); }, 'to', prop + ' to'),
        h('button.x', { type: 'button', 'aria-label': 'Remove ' + prop, onclick: function () { P(function (x) { delete x.css[prop]; }, true); } }, MS.icon('x', 12))));
    });
    var np = U.select(['Any CSS property\u2026', 'color', 'background-color', 'border-radius', 'letter-spacing', 'width', 'height', 'box-shadow', 'filter', 'stroke-dashoffset', 'font-variation-settings'], 'Any CSS property\u2026', function (v) {
      if (v.indexOf('Any') === 0) return;
      var d = { color: ['#ffffff', '#ffb224'], 'background-color': ['#1a1e25', '#5ab8ff'], 'border-radius': ['0px', '40px'], 'letter-spacing': ['0em', '0.2em'], width: ['0%', '100%'], height: ['0px', '200px'], 'box-shadow': ['0 0 0 rgba(0,0,0,0)', '0 30px 60px rgba(0,0,0,0.35)'], filter: ['saturate(0)', 'saturate(1)'], 'stroke-dashoffset': ['100', '0'], 'font-variation-settings': ['"wght" 300', '"wght" 800'] }[v];
      P(function (x) { x.css = x.css || {}; x.css[v] = d; }, true);
    }, 'Add a CSS property');
    var adv = sec('More', U.row('Name', U.text(m.name, function (v) { P(function (x) { x.name = v; }); }, 'Name', 'Animation name')), extra, U.row('Add property', np));
    if (shut.More == null && !Object.keys(m.css || {}).length) adv.classList.add('shut');
    host.appendChild(adv);
  }

  /* ---------- options that belong to one trigger ---------- */
  function trigUI(m, P) {
    var id = m.id, SBX = MS.sandbox;
    function free() { SBX.unpose({ t: 'm', id: id }); MS.emit('state'); }
    if (m.trigger === 'mousemove') {
      var o = m.move || {}, axis = o.axis || 'x';
      var setV = function (k, v, struct) { P(function (x) { (x.move = x.move || {})[k] = v; }, struct); };
      host.appendChild(sec('Mouse move',
        h('p.dim.pad', { text: 'The pointer is the playhead. One end of its travel shows the From pose, the other end shows the To pose.' }),
        U.row('Follows', U.seg([{ k: 'x', label: 'Left–right' }, { k: 'y', label: 'Up–down' }, { k: 'near', label: 'Nearness' }], axis, function (v) { setV('axis', v, true); })),
        axis === 'near' ? U.row('Reach', U.num({ value: o.radius || 300, step: 10, min: 20, max: 2000, unit: 'px', title: 'How close the pointer has to come before the animation starts', set: function (v) { setV('radius', v); } }))
          : U.row('Measured on', U.seg([{ k: 'page', label: 'Whole page' }, { k: 'element', label: 'The element' }], o.area === 'element' ? 'element' : 'page', function (v) { setV('area', v, true); })),
        U.row('Smoothing', U.num({ value: o.smooth == null ? 0.85 : o.smooth, step: 0.01, min: 0, max: 0.97, title: 'Higher values trail further behind the pointer', set: function (v) { setV('smooth', v); } })),
        h('div.btns', null, U.btn('Try it on the canvas', 'hand', function () { free(); SBX.setMode('interact'); MS.toast('Move the pointer over the page. Switch back to Edit to keep editing.'); }, '', 'Switch the canvas to Use so the pointer drives the page'))));
    } else if (m.trigger === 'event') {
      var ev = m.event || {}, name = ev.name || 'ms:play', code = 'window.dispatchEvent(new CustomEvent("' + name + '"));';
      var setE = function (k, v, struct) { P(function (x) { (x.event = x.event || {})[k] = v; }, struct); };
      host.appendChild(sec('Custom event',
        h('p.dim.pad', { text: 'Plays whenever the page dispatches this event, from any script and on any element.' }),
        U.row('Event name', U.text(name, function (v) { setE('name', v.trim() || 'ms:play'); render(); }, 'ms:play', 'Event name')),
        U.row('Each time', U.seg([{ k: 'play', label: 'Play again' }, { k: 'toggle', label: 'Toggle' }], ev.mode === 'toggle' ? 'toggle' : 'play', function (v) { setE('mode', v, true); })),
        U.row('Reverse on', U.text(ev.off || '', function (v) { setE('off', v.trim()); }, 'optional second event', 'Event that plays it backwards')),
        h('div.btns', null,
          U.btn('Fire event', 'event', function () { free(); SBX.fire(name); MS.emit('played'); }, 'primary', 'Dispatch the event on the canvas page'),
          U.btn('Copy code', 'copy', function () { MS.copy(code); MS.toast('Code copied'); }, '', 'Copy the line that fires this event')),
        h('code.snip', { text: code })));
    } else if (m.trigger === 'popover' || m.trigger === 'modal') {
      var ov = m.over || {}, pop = m.trigger === 'popover';
      var setO = function (k, v) { P(function (x) { (x.over = x.over || {})[k] = v; }); };
      host.appendChild(sec(pop ? 'Popover toggle' : 'Modal toggle',
        h('p.dim.pad', { text: pop ? 'Plays when the popover or details element this belongs to opens, and reverses when it closes.' : 'Plays when the dialog or modal this belongs to opens, and reverses when it closes.' }),
        U.row(pop ? 'Popover' : 'Modal', U.text(ov.src || '', function (v) { setO('src', v.trim()); }, 'found automatically', 'Selector of the ' + (pop ? 'popover' : 'modal') + ', if it is not an ancestor')),
        U.row('Open class', U.text(ov.cls || '', function (v) { setO('cls', v.trim().replace(/^\./, '')); }, 'optional, e.g. is-open', 'Class that marks it as open, for hand-built ones')),
        h('div.btns', null, U.btn('Open / close on canvas', pop ? 'popover' : 'modal', function () { free(); SBX.overlay(MS.motion(id)); }, 'primary', 'Toggle it on the canvas to see the animation run'))));
    }
  }

  /* ---------- the sequence a linked animation belongs to ---------- */
  function linkUI(m) {
    var gid = m.link, L = MS.link, list = L.members(gid), rows = h('div.hitlist');
    list.forEach(function (x, i) {
      rows.appendChild(h('button.hit' + (x.id === m.id ? '.on' : ''), { type: 'button', title: 'Edit this member\u2019s own From and To', onclick: function () { MS.selectItem({ t: 'm', id: x.id }); } },
        h('b.ord', { text: i + 1 }), h('span.hit-t', { text: x.name || 'Motion' }), h('span.hit-s', { text: x.sel + ' · starts at ' + MS.fmt(x.delay || 0, 2) + 's' })));
    });
    host.appendChild(sec('Linked sequence',
      h('p.dim.pad', { text: list.length + ' animations play as one. Each keeps its own From and To; the trigger and the timing between them are shared.' }),
      rows,
      U.row('Step', U.num({ value: L.step(gid), step: 0.01, min: 0, max: 5, unit: 's', title: 'Delay between one element and the next', set: function (v) { L.setStep(gid, v); } })),
      L.SHARED.test(m.trigger) ? U.row('Started by', U.text(m.trig || '', function (v) { L.setAll(gid, function (x) { if (v.trim()) x.trig = v.trim(); else delete x.trig; }); }, 'each element itself', 'Selector of the one element that starts the whole sequence')) : null,
      h('div.btns', null,
        U.btn('Play sequence', 'play', function () { L.play(gid); }, 'primary', 'Play every member together'),
        U.btn('Reverse order', 'loop', function () { L.reverse(gid); }, '', 'Last element first'),
        U.btn('Unlink', 'x', function () { L.unlink(gid); MS.toast('Unlinked. The animations stay, each on its own.'); }, '', 'Keep the animations but stop treating them as one sequence'))));
  }

  function timing(m, P) {
    var rows = [];
    if (m.trigger !== 'scrub' && m.trigger !== 'mousemove') {
      rows.push(U.row('Duration', U.num({ value: m.dur == null ? 0.8 : m.dur, step: 0.05, min: 0.05, max: 30, unit: 's', set: function (v) { P(function (x) { x.dur = v; }); preview(); } })));
      rows.push(U.row('Delay', U.num({ value: m.delay || 0, step: 0.05, min: 0, max: 30, unit: 's', set: function (v) { P(function (x) { x.delay = v; }); preview(); } })));
    }
    if (m.trigger === 'loop') {
      rows.push(U.toggle('Back and forth', m.alt !== false, function (v) { P(function (x) { x.alt = v; }); MS.commit(); }));
      rows.push(U.row('Repeats', U.num({ value: m.repeat || 0, step: 1, min: 0, max: 99, title: '0 repeats forever', set: function (v) { P(function (x) { x.repeat = v; }); } })));
    }
    var ez = U.ease(m.ease || 'ease', function (v, live) { P(function (x) { x.ease = v; }); if (!live) preview(); });
    host.appendChild(sec('Timing', rows, h('div.sub', { text: 'Easing' }), ez));
  }
  function scrollUI(m, P, ch) {
    var s = m.scroll || {};
    host.appendChild(sec('Scroll position',
      h('p.dim.pad', { text: ch.scroll.single ? 'Plays when the top of the element crosses the line. Drag the line here or on the canvas.' : 'Progress runs from the start line to the end line as the element\u2019s top edge travels up the viewport.' }),
      U.scrollRange(ch.scroll.get, function (k, v) { ch.scroll.set(k, v); }, ch.scroll.single),
      m.trigger === 'inview' ? U.toggle('Replay every time it re-enters', s.once === false, function (v) { P(function (x) { x.scroll = x.scroll || {}; x.scroll.once = !v; }); MS.commit(); }) : null,
      m.trigger === 'scrub' ? U.row('Smoothing', U.num({ value: s.smooth || 0, step: 0.01, min: 0, max: 0.97, title: 'Adds inertia so the motion trails the scroll', set: function (v) { P(function (x) { x.scroll = x.scroll || {}; x.scroll.smooth = v; }); } })) : null));
  }
  function mouseUI(m, P) {
    var o = m.mouse || {};
    function setM(k, v) { P(function (x) { x.mouse = x.mouse || {}; x.mouse[k] = v; }); }
    host.appendChild(sec('Pointer motion',
      U.seg([{ k: 'tilt', label: 'Tilt 3D' }, { k: 'magnetic', label: 'Magnetic' }, { k: 'parallax', label: 'Parallax' }], o.mode || 'tilt', function (v) { setM('mode', v); MS.commit(); render(); preview(); }, 'wide'),
      (o.mode || 'tilt') === 'tilt' ? U.row('Max angle', U.num({ value: o.max == null ? 12 : o.max, step: 1, min: 0, max: 60, unit: '°', set: function (v) { setM('max', v); preview(); } })) :
        U.row('Distance', U.num({ value: o.dist == null ? 24 : o.dist, step: 1, min: 0, max: 300, unit: 'px', set: function (v) { setM('dist', v); preview(); } })),
      (o.mode || 'tilt') === 'tilt' ? U.row('Perspective', U.num({ value: m.persp || 800, step: 10, min: 100, max: 3000, unit: 'px', set: function (v) { P(function (x) { x.persp = v; }); preview(); } })) : null,
      U.row('Smoothing', U.num({ value: o.smooth == null ? 0.86 : o.smooth, step: 0.01, min: 0, max: 0.98, title: 'Higher values feel heavier', set: function (v) { setM('smooth', v); } })),
      h('p.dim.pad', { text: 'Switch the canvas to Interact and move the pointer over the element to feel it, or press Play for a demo sweep.' })));
  }

  /* ================= keyframes (CSS @keyframes and cloned keyframe motions) ================= */
  var KPROPS = ['transform', 'opacity', 'filter', 'clip-path', 'color', 'background-color', 'letter-spacing', 'border-radius', 'box-shadow'];
  var KDEF = { transform: 'translateY(0px)', opacity: '1', filter: 'blur(0px)', 'clip-path': 'inset(0% 0% 0% 0%)', color: '#ffffff', 'background-color': '#222730', 'letter-spacing': '0em', 'border-radius': '0px', 'box-shadow': '0 0 0 rgba(0,0,0,0)' };
  function kfEditor(stops, write, poseAt) {
    var cur = Math.min(MS.sel.stop, stops.length - 1), s = stops[cur], box = h('div');
    box.appendChild(U.kf({ stops: stops, sel: cur,
      select: function (i) { MS.sel.stop = i; poseAt(stops[i].o); MS.emit('state'); render(); },
      move: function (i, o) { write(function (list) { list[i].o = o; return list[i]; }); },
      add: function (o) {
        write(function (list) {
          var prev = list.filter(function (x) { return x.o <= o; }).pop() || list[0], n = { o: o, decls: prev ? prev.decls.map(function (d) { return { prop: d.prop, value: d.value }; }) : [] };
          list.push(n); return n;
        });
        MS.commit(); render();
      } }));
    if (!s) return box;
    box.appendChild(h('div.kf-cur', null, h('span', { text: 'Keyframe at ' }), U.num({ value: Math.round(s.o * 100), step: 1, min: 0, max: 100, unit: '%', set: function (v) { write(function (list) { list[cur].o = v / 100; return list[cur]; }); } }),
      stops.length > 2 ? U.btn('', 'trash', function () { write(function (list) { list.splice(cur, 1); }); MS.sel.stop = Math.max(0, cur - 1); MS.commit(); render(); }, 'ghost.sq', 'Delete this keyframe') : null));
    s.decls.forEach(function (d, di) {
      box.appendChild(h('div.decl', null, h('code', { text: d.prop }),
        U.tokens(d.value, function (v) { write(function (list) { list[cur].decls[di].value = v; }); }, { frac: /opacity|scale/.test(d.prop + d.value), aria: d.prop, focus: function () { poseAt(s.o); } }),
        h('button.x', { type: 'button', 'aria-label': 'Remove ' + d.prop, onclick: function () { write(function (list) { list[cur].decls.splice(di, 1); }); MS.commit(); render(); } }, MS.icon('x', 12))));
    });
    var free = KPROPS.filter(function (p) { return !s.decls.some(function (d) { return d.prop === p; }); });
    box.appendChild(U.row('Add property', U.select(['Choose\u2026'].concat(free), 'Choose\u2026', function (v) {
      if (v === 'Choose\u2026') return;
      write(function (list) { list[cur].decls.push({ prop: v, value: KDEF[v] }); }); MS.commit(); render();
    }, 'Add a property to this keyframe')));
    return box;
  }
  function keysUI(m, P) {
    var stops = m.keys.map(function (k) { return { o: k.o, decls: Object.keys(k.css).map(function (p) { return { prop: p, value: k.css[p] }; }) }; });
    host.appendChild(sec('Keyframes', kfEditor(stops, function (fn) {
      var mark = fn(stops);
      stops.sort(function (a, b) { return a.o - b.o; });
      if (mark) MS.sel.stop = Math.max(0, stops.indexOf(mark));
      P(function (x) { x.keys = stops.map(function (s) { var css = {}; s.decls.forEach(function (d) { css[d.prop] = d.value; }); return { o: s.o, css: css }; }); });
      if (MS.sandbox.posed != null) MS.sandbox.pose(stops[Math.min(MS.sel.stop, stops.length - 1)].o);
    }, function (o) { MS.sandbox.pose(o); })));
  }

  /* ================= CSS animation ================= */
  function cssAnimUI(it) {
    var key = it.key, A = MS.cssAnim;
    function set(part, v, struct) { A.set(key, part, v); if (struct) { MS.commit(); render(); } }
    host.appendChild(head(it.name, it.sel, 'file', [
      U.btn('', 'play', function () { MS.sandbox.play(); }, 'ghost.sq', 'Replay (Space)'),
      U.btn('', 'clone', function () { MS.gallery.add({ t: 's', key: key }); }, 'ghost.sq', 'Clone to library')]));
    var iter = A.get(it, 'iter') || '1';
    host.appendChild(sec('Timing',
      U.row('Duration', U.num({ value: A.get(it, 'dur') || 0, step: 0.05, min: 0, max: 60, unit: 's', set: function (v) { set('dur', v); } })),
      U.row('Delay', U.num({ value: A.get(it, 'delay') || 0, step: 0.05, min: -10, max: 60, unit: 's', set: function (v) { set('delay', v); } })),
      U.row('Repeat', U.seg([{ k: '1', label: 'Once' }, { k: '2', label: '2\u00d7' }, { k: '3', label: '3\u00d7' }, { k: 'infinite', label: 'Forever' }], iter, function (v) { set('iter', v, true); })),
      U.row('Direction', U.select([{ k: 'normal', label: 'Forward' }, { k: 'reverse', label: 'Reverse' }, { k: 'alternate', label: 'Back and forth' }, { k: 'alternate-reverse', label: 'Back and forth, reversed' }], A.get(it, 'dir') || 'normal', function (v) { set('dir', v, true); }, 'Direction')),
      U.row('Hold', U.select([{ k: 'none', label: 'Nothing' }, { k: 'forwards', label: 'End pose' }, { k: 'backwards', label: 'Start pose' }, { k: 'both', label: 'Both' }], A.get(it, 'fill') || 'none', function (v) { set('fill', v, true); }, 'Fill mode')),
      h('div.sub', { text: 'Easing' }), U.ease(A.get(it, 'ease') || 'ease', function (v, live) { set('ease', v); })));
    if (it.kf) {
      host.appendChild(sec('Keyframes', kfEditor(MS.kfStops(it.kf), function (fn) { MS.kfWrite(key, fn); }, function (o) { MS.sandbox.pose(o); })));
    } else host.appendChild(h('p.dim.pad', { text: 'The @keyframes block "' + it.name + '" is not defined in this file.' }));
  }

  /* ================= CSS transition ================= */
  function transUI(it) {
    var key = it.key, d = it.rule.decls.find(function (x) { return x.prop === 'transition'; }), list = MS.css.parseTrans(d.value), css = MS.cur.model.css;
    function write(fn) { var x = MS.item(key), dd = x.rule.decls.find(function (q) { return q.prop === 'transition'; }), l = MS.css.parseTrans(dd.value); fn(l); S.setDecl(x.rule, 'transition', MS.css.fmtTrans(l), { css: true }); }
    host.appendChild(head(it.sel, 'Runs when a state changes (hover, class toggle)', 'file', [
      U.btn('', 'play', function () { MS.sandbox.play(); }, 'ghost.sq', 'Play the transition (Space)'),
      U.btn('', 'clone', function () { MS.gallery.add({ t: 's', key: key }); }, 'ghost.sq', 'Clone to library')]));
    list.forEach(function (t, i) {
      var s = sec('Transition: ' + t.prop,
        U.row('Duration', U.num({ value: t.dur, step: 0.05, min: 0, max: 20, unit: 's', set: function (v) { write(function (l) { l[i].dur = v; }); } })),
        U.row('Delay', U.num({ value: t.delay || 0, step: 0.05, min: 0, max: 20, unit: 's', set: function (v) { write(function (l) { l[i].delay = v; }); } })),
        h('div.sub', { text: 'Easing' }), U.ease(t.ease || 'ease', function (v) { write(function (l) { l[i].ease = v; }); }));
      host.appendChild(s);
    });
    /* the states this transition moves between: rest values and every rule that extends the selector */
    var props = list.map(function (t) { return t.prop; }), all = props.indexOf('all') >= 0;
    var VIS = /^(transform|opacity|filter|clip-path|color|background|background-color|box-shadow|border-color|scale|translate|rotate|letter-spacing|width|height|border-radius)$/;
    function rows(rule, ri) {
      var out = [];
      rule.decls.forEach(function (dc) {
        if (!(all ? VIS.test(dc.prop) : props.indexOf(dc.prop) >= 0 || VIS.test(dc.prop))) return;
        out.push(h('div.decl', null, h('code', { text: dc.prop }), U.tokens(dc.value, function (v) { S.setDecl(MS.cur.model.css.rules[ri], dc.prop, v, { css: true }); }, { frac: /opacity|scale/.test(dc.prop + dc.value), aria: dc.prop })));
      });
      return out;
    }
    /* a transition's From is its resting rule, its To is the state rule it moves to */
    var states = MS.transStates(it), rest = rows(it.rule, css.rules.indexOf(it.rule));
    var s0 = sec('From · at rest', rest.length ? rest : h('p.dim.pad', { text: 'No animated values are set at rest.' + (states.length ? ' Drag the amber A handle on the canvas to give it a starting offset.' : '') }));
    s0.classList.add('side-from'); host.appendChild(s0);
    states.forEach(function (st, n) {
      var rr = rows(st.rule, st.ri), s1 = sec((n ? 'Also · ' : 'To · ') + st.rule.sel, rr.length ? rr : h('p.dim.pad', { text: 'No animated values are set in this state.' }));
      if (!n) s1.classList.add('side-to');
      host.appendChild(s1);
    });
    if (!states.length) host.appendChild(h('p.dim.pad.gap', { text: 'No state rule (such as :hover or .is-open) was found for this selector, so there is no end pose to edit yet. Add one in the Code tab.' }));
  }

  /* ================= JS calls: GSAP, Motion, WAAPI, anime, Framer, settings ================= */
  var GADD = ['x', 'y', 'xPercent', 'yPercent', 'scale', 'rotation', 'rotationX', 'rotationY', 'opacity', 'autoAlpha', 'skewX', 'skewY', 'duration', 'delay', 'ease', 'stagger', 'repeat', 'yoyo', 'transformOrigin', 'transformPerspective', 'scrollTrigger'];
  var GDEF = { scale: 1, opacity: 1, autoAlpha: 1, duration: 1, ease: 'power3.out', stagger: 0.08, repeat: -1, yoyo: true, transformOrigin: '50% 50%', transformPerspective: 800, xPercent: 0, yPercent: 0 };
  function stepFor(k, v) { return /duration|delay|stagger|repeatDelay/i.test(k) ? 0.05 : /opacity|alpha|scale|progress|amount|strength|damping|stiffness|lerp|ease|friction/i.test(k) || (Math.abs(v) < 1 && v % 1 !== 0) ? 0.01 : 1; }
  function entryUI(it, vi, path, e, box) {
    var nd = e.val, k = e.key, full = path.concat([k]), ctl;
    if (!nd) return;
    function set(v) { S.setVar(it.key, vi, full, v); }
    if (nd.k === 'obj') {
      var sub = h('div.nest', null, h('div.nest-h', null, h('code', { text: k === 'startAt' ? 'startAt · the From pose' : k }), h('button.x', { type: 'button', 'aria-label': 'Remove ' + k, onclick: function () { S.delVar(it.key, vi, full); MS.commit(); render(); } }, MS.icon('x', 12))));
      nd.e.forEach(function (x) { if (x.key) entryUI(it, vi, full, x, sub); });
      box.appendChild(sub); return;
    }
    if (nd.k === 'num') ctl = U.num({ value: nd.v, step: stepFor(k, nd.v), dec: (nd.t.split('.')[1] || '').length, aria: k, set: set });
    else if (nd.k === 'bool') ctl = U.toggle('', nd.v, function (v) { set(v); MS.commit(); });
    else if (nd.k === 'str' && k === 'ease' && it.type === 'gsap') {
      var ez = U.ease(nd.v, function (v) { set(v); }, { gsap: true });
      box.appendChild(h('div.decl.col', null, h('code', { text: k }), ez)); return;
    }
    else if (nd.k === 'str') ctl = U.tokens(nd.v, function (v) { set(v); }, { aria: k });
    else if (nd.k === 'arr' && nd.e.every(function (x) { return x.k === 'num'; })) {
      ctl = h('span.tokens', null, nd.e.map(function (x, xi) { return U.num({ value: x.v, step: stepFor(k, x.v), cls: 'tok', aria: k + ' ' + xi, set: function (v) { var c = J.get(MS.item(it.key).vars[vi].node, full); if (c && c.e[xi]) S.setNode(c.e[xi], v); } }); }));
    }
    else ctl = U.text(nd.t, function (v) { set({ raw: v }); }, 'expression', k);
    box.appendChild(h('div.decl', null, h('code', { text: k }), ctl,
      h('button.x', { type: 'button', 'aria-label': 'Remove ' + k, onclick: function () { S.delVar(it.key, vi, full); MS.commit(); render(); } }, MS.icon('x', 12))));
  }
  function varTitle(it, v, i) {
    if (it.type === 'gsap') return it.tl ? 'Timeline options' : it.st ? 'ScrollTrigger' : it.method === 'fromTo' ? (i === 0 ? 'From' : 'To') : it.method === 'from' ? 'From (start values)' : it.method === 'set' ? 'Set' : 'To (end values)';
    if (it.type === 'motion') return v.ai === 1 ? 'Keyframes' : 'Options';
    if (it.type === 'waapi') return v.sub != null ? 'Keyframe ' + (v.sub + 1) : v.ai === 0 ? 'Keyframes' : 'Options';
    if (it.type === 'framer') return it.method;
    return 'Values';
  }
  function callUI(it) {
    var acts = [];
    if (it.type === 'gsap' && !it.tl) acts.push(U.btn('', 'play', function () { MS.sandbox.play(); }, 'ghost.sq', 'Replay (Space)'));
    if (it.type === 'gsap' && !it.tl && !it.st) acts.push(U.btn('', 'clone', function () { MS.gallery.add({ t: 's', key: it.key }); }, 'ghost.sq', 'Clone to library'));
    host.appendChild(head(it.label || it.method, typeName(it) + (it.chain ? ' · in a timeline' : ''), 'file', acts));
    var ch = MS.chan();
    /* gsap.to() names only an end and gsap.from() only a start: offer the missing pose */
    if (it.type === 'gsap' && !it.tl && !it.st && (it.method === 'to' || it.method === 'from')) {
      var isTo = it.method === 'to', can = isTo || MS.gsapSplit(it.key, true), has = isTo && MS.js.get(it.vars[0].node, ['startAt']);
      if (!has) host.appendChild(h('div.posecta', null,
        h('p.dim', { text: isTo ? 'This tween only says where it ends. Add a From pose, or drag the amber A handle on the canvas, to choose where it starts.'
          : can ? 'This tween only says where it starts. Add a To pose, or drag the blue B handle on the canvas, to choose where it ends. The call becomes gsap.fromTo(), with the same motion.'
            : 'This tween only says where it starts, and mixes in values the editor cannot split into a start and an end. Edit them below.' }),
        can ? U.btn(isTo ? 'Add a From pose' : 'Add a To pose', 'plus', function () {
          var c = MS.chan(), st = isTo ? 'from' : 'to';
          if (!c) return;
          c.set(st, 'x', c.get(st, 'x') || 0); MS.commit(); MS.sel.state = st; render();
        }, 'primary') : null));
    }
    it.vars.forEach(function (v, i) {
      var box = h('div');
      v.node.e.forEach(function (e) { if (e.key) entryUI(it, i, [], e, box); });
      if (it.type === 'gsap') box.appendChild(U.row('Add property', U.select(['Choose\u2026'].concat(GADD.filter(function (k) { return !v.node.e.some(function (e) { return e.key === k; }); })), 'Choose\u2026', function (k) {
        if (k === 'Choose\u2026') return;
        var val = k === 'scrollTrigger' ? { raw: '{ trigger: ' + (it.target ? it.target.t : '"body"') + ', start: "top 85%" }' } : GDEF[k] != null ? GDEF[k] : 0;
        S.setVar(it.key, i, [k], val); MS.commit(); render();
      }, 'Add a property')));
      var title = varTitle(it, v, i), s = sec(title, box);
      if (ch && ch.mode === 'ab' && it.method === 'fromTo') s.classList.add(i === 0 ? 'side-from' : 'side-to');
      host.appendChild(s);
    });
    if (it.opt) host.appendChild(sec('Duration', U.row('Milliseconds', U.num({ value: it.opt.v, step: 10, min: 0, set: function (v) { S.setNode(MS.item(it.key).opt, v); } }))));
    if (ch && ch.scroll) host.appendChild(sec('Scroll position', h('p.dim.pad', { text: 'Drag the lines here or on the canvas to move where the scroll animation starts and ends.' }), U.scrollRange(ch.scroll.get, function (k, v) { ch.scroll.set(k, v); }, ch.scroll.single)));
    if (it.type !== 'gsap') host.appendChild(h('p.dim.pad', { text: 'Values in this call are edited in the source. The canvas refreshes in the background after each change and keeps your scroll position.' }));
  }
  function constUI(it) {
    host.appendChild(head(it.name, 'A number the page\u2019s own script animates with', 'file', []));
    host.appendChild(sec('Value', h('div.bignum', null, U.num({ value: it.node.v, step: stepFor(it.name, it.node.v), dec: (it.node.t.split('.')[1] || '').length, aria: it.name, set: function (v) { S.setNode(MS.item(it.key).node, v); } })),
      h('p.dim.pad', { text: 'Drag to tune it. Constants like damping, speed and lerp factors shape hand-written motion loops.' })));
  }

  /* the other animations that share the picked element, one click away */
  function also() {
    var el = MS.sel.el, cur = MS.keyOf(MS.sel.item);
    if (!el) return;
    host.appendChild(h('button.back', { type: 'button', title: 'Back to every trigger on this element', onclick: function () { MS.selectItem(null, true); } }, MS.icon('chev', 12), h('span', { text: 'All triggers on ' + el.label })));
    if ((el.hits || []).indexOf(cur) < 0) return;
    var chips = [];
    el.hits.forEach(function (key) {
      if (key === cur) return;
      var ref = key.indexOf('m:') === 0 ? { t: 'm', id: key.slice(2) } : { t: 's', key: key }, m = ref.t === 'm' ? MS.motion(ref.id) : null, it = ref.t === 's' ? MS.item(ref.key) : null;
      if (!m && !it) return;
      chips.push(h('button.chip', { type: 'button', title: m ? MS.describe(m) : typeName(it), text: m ? m.name || 'Motion' : it.type === 'cssanim' ? it.name : typeName(it), onclick: function () { MS.selectItem(ref, true); } }));
    });
    if (chips.length) host.appendChild(h('div.also', null, h('span', { text: 'Also on this element' }), h('div.chips', null, chips)));
  }

  /* ================= render ================= */
  function render() {
    if (!host) return;
    dirty = false;
    var top = host.scrollTop, c = MS.current();
    MS.clear(host);
    if (!MS.cur) return;
    if (c) also();
    if (!c) empty();
    else if (c.t === 'm') managed(c.m);
    else if (c.it.type === 'cssanim') cssAnimUI(c.it);
    else if (c.it.type === 'trans') transUI(c.it);
    else if (c.it.type === 'const') constUI(c.it);
    else callUI(c.it);
    host.scrollTop = top;
  }
  var soon = MS.raf(function () { if (MS.busy && host.contains(MS.busy)) { dirty = true; return; } render(); });
  MS.inspector = {
    init: function (el) {
      host = el;
      MS.on('select change loaded counts state', soon);
      MS.on('idle', function () { if (dirty) soon(); });
      render();
    },
    render: render
  };
})(window);
