/* Motion Studio: design.
   Changes how an element looks, as opposed to how it moves: layout, size, spacing, type, fill,
   border and effects, plus adding, duplicating and deleting elements.

   Every edit is stored as plain CSS declarations attached to the element's selector, the same
   store the Code tab's "CSS for this element" box uses. So a design edit is visible as code,
   travels through undo and export like everything else, and applies live without a reload. */
(function (root) {
  'use strict';
  var MS = root.MS, h = MS.h, U = MS.ui, SB = MS.sandbox;
  var all = false, where = 'after', hs = {};

  /* ---------- declarations in a block of CSS text ---------- */
  function rx(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function getD(css, prop) {
    var m = new RegExp('(?:^|[;\\n])\\s*' + rx(prop) + '\\s*:\\s*([^;\\n]+)', 'i').exec(css || '');
    return m ? m[1].trim() : null;
  }
  function setD(css, prop, val) {
    css = css || '';
    var re = new RegExp('(^|[;\\n])([ \\t]*)' + rx(prop) + '\\s*:[^;\\n]*;?', 'i');
    if (re.test(css)) return (val == null ? css.replace(re, '$1') : css.replace(re, function (_, a, b) { return a + b + prop + ': ' + val + ';'; })).replace(/\n{2,}/g, '\n').replace(/^\n/, '');
    if (val == null) return css;
    return css + (css && !/\n$/.test(css) ? '\n' : '') + prop + ': ' + val + ';';
  }

  function target() { var el = MS.sel.el; return !el ? '' : all && el.grp ? el.grp.sel : el.sel; }
  function snip(make) {
    var f = MS.cur, sel = target(), s = f.snips.find(function (x) { return x.sel === sel; });
    if (!s && make) { s = { id: MS.uid('c'), sel: sel, css: '', js: '' }; f.snips.push(s); }
    return s;
  }
  function declared(prop) { var s = snip(); return s ? getD(s.css, prop) : null; }
  function computed(key) { var el = MS.sel.el; return el && el.st && el.st[key] != null ? el.st[key] : ''; }
  function put(prop, val) {
    var s = snip(true);
    s.css = setD(s.css, prop, val);
    SB.sync();
    MS.emit('change', { kind: 'design' });
  }
  function again() { MS.emit('change', { kind: 'design' }); }

  /* ---------- controls ---------- */
  function px(prop, key, o) {
    o = o || {};
    var d = declared(prop), v = parseFloat(d != null ? d : computed(key)), unit = o.unit == null ? 'px' : o.unit;
    return U.num({ label: o.label, value: isNaN(v) ? o.def || 0 : v, step: o.step || 1, min: o.min, max: o.max, unit: unit, cls: d != null ? 'set' : '', aria: o.aria || prop, title: o.title,
      set: function (val) { if (o.before) o.before(); put(prop, val + unit); } });
  }
  function hex(c) {
    c = String(c || '');
    var m = /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/.exec(c);
    if (m) return '#' + [m[1], m[2], m[3]].map(function (n) { return ('0' + (+n).toString(16)).slice(-2); }).join('');
    if (/^#[0-9a-f]{6}$/i.test(c)) return c;
    if (/^#[0-9a-f]{3}$/i.test(c)) return '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3];
    return '#000000';
  }
  function clear(c) { return c === 'transparent' || /rgba\([^)]*,\s*0(\.0+)?\s*\)/.test(String(c || '')); }
  function color(prop, key, aria) {
    var d = declared(prop), v = d != null ? d : computed(key), txt;
    var sw = h('input.tok-c', { type: 'color', value: hex(v), 'aria-label': aria,
      oninput: function () { MS.busy = sw; txt.value = sw.value; put(prop, sw.value); },
      onchange: function () { MS.busy = null; MS.commit(); MS.emit('idle'); } });
    txt = U.text(clear(v) ? 'transparent' : d != null ? d : hex(v), function (val) { put(prop, val.trim() || null); }, 'colour', aria + ' as text');
    return [sw, txt];
  }
  function pick(prop, key, opts, aria) {
    var d = declared(prop), v = d != null ? d : computed(key);
    return U.select(opts, v, function (val) { put(prop, val); MS.commit(); }, aria);
  }
  function four(prop, keys, aria) {
    return ['top', 'right', 'bottom', 'left'].map(function (side, i) {
      return px(prop + '-' + side, keys[i], { label: side[0].toUpperCase(), aria: aria + ' ' + side });
    });
  }

  /* ---------- the element in the source ---------- */
  function srcEl() { var el = MS.sel.el; return el && el.i >= 0 ? MS.cur.model.html.els[el.i] : null; }
  function closeAt(e) {
    if (!e || e.end <= e.openEnd) return -1;
    var c = MS.cur.source.lastIndexOf('</', e.end - 1);
    return c >= e.openEnd ? c : -1;
  }
  function decode(s) { return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&'); }

  var KIT = [
    { k: 'Heading', tag: 'h2', html: '<h2 class="{c}">New heading</h2>', css: '' },
    { k: 'Text', tag: 'p', html: '<p class="{c}">New paragraph. Select it to change the words, the type and the spacing.</p>', css: '' },
    { k: 'Button', tag: 'btn', html: '<a class="{c}" href="#">Button</a>', css: 'display: inline-block;\npadding: 14px 26px;\nborder-radius: 999px;\nbackground-color: #111827;\ncolor: #ffffff;\nfont-weight: 600;\ntext-decoration: none;' },
    { k: 'Box', tag: 'box', html: '<div class="{c}"></div>', css: 'width: 160px;\nheight: 160px;\nborder-radius: 20px;\nbackground-color: #2b59ff;' },
    { k: 'Image frame', tag: 'img', html: '<div class="{c}" role="img" aria-label="Image placeholder"></div>', css: 'aspect-ratio: 16 / 10;\nborder-radius: 16px;\nbackground-color: #d5dae2;' },
    { k: 'Section', tag: 'sec', html: '<section class="{c}">\n  <h2>New section</h2>\n  <p>Describe this section.</p>\n</section>', css: 'padding: 96px 6vw;' }
  ];
  function insert(kit) {
    var f = MS.cur, e = srcEl(), cls = 'ms-' + kit.tag + '-' + MS.uid('').slice(0, 4), at, c = closeAt(e);
    if (e) at = where === 'inside' && c >= 0 ? c : e.end;
    else at = f.model.html.bodyClose >= 0 ? f.model.html.bodyClose : f.source.length;
    if (kit.css) f.snips.push({ id: MS.uid('c'), sel: '.' + cls, css: kit.css, js: '' });
    MS.src.replace(at, at, '\n' + kit.html.replace('{c}', cls) + '\n');
    MS.commit();
    MS.toast(kit.k + ' added ' + (e ? (where === 'inside' && c >= 0 ? 'inside' : 'after') + ' the selected element' : 'at the end of the page') + '. Click it on the canvas to style it.');
  }

  /* ---------- the panel ---------- */
  function pane() {
    var el = MS.sel.el, p = h('div.pane');
    if (!el || !el.st) {
      p.appendChild(h('div.target.none', null, MS.icon('pen', 16), h('span', { text: 'Click an element on the canvas to change how it looks: layout, size, spacing, type, colours, corners and shadows. Drag its edges on the canvas to resize it.' })));
      p.appendChild(U.sec('Add an element', true, adder(false)));
      return p;
    }
    var s = snip(), sim = el.grp, e = srcEl(), c = closeAt(e), disp = declared('display') || computed('display'), flex = /flex/.test(disp), grid = /grid/.test(disp);
    p.appendChild(h('div.target', null, h('span.tag.kind', { text: el.kind }), h('b', { text: el.label }), h('code', { text: target() }),
      sim ? U.toggle('Style all ' + sim.n + ' similar elements together', all, function (v) { all = v; again(); }) : null));

    if (c >= 0 && el.kids === 0 && MS.cur.source.slice(e.openEnd, c).indexOf('<') < 0) {
      p.appendChild(U.sec('Text', true, U.text(decode(MS.cur.source.slice(e.openEnd, c).trim()), function (v) {
        var cur = srcEl(), cc = closeAt(cur);
        if (cc >= 0) MS.src.replace(cur.openEnd, cc, MS.esc(v));
      }, 'Text', 'Text of this element')));
    }

    p.appendChild(U.sec('Layout', true,
      U.row('Display', U.seg([{ k: 'block', label: 'Block' }, { k: 'flex', label: 'Flex' }, { k: 'grid', label: 'Grid' }, { k: 'none', label: 'Hide' }], flex ? 'flex' : grid ? 'grid' : disp === 'none' ? 'none' : /block|list-item|table|flow/.test(disp) ? 'block' : '', function (v) { put('display', v); MS.commit(); })),
      flex ? U.row('Direction', U.seg([{ k: 'row', label: 'Row' }, { k: 'column', label: 'Column' }], /column/.test(declared('flex-direction') || computed('flexDirection')) ? 'column' : 'row', function (v) { put('flex-direction', v); MS.commit(); })) : null,
      flex ? U.row('Distribute', pick('justify-content', 'justifyContent', [{ k: 'normal', label: 'Default' }, { k: 'flex-start', label: 'Start' }, { k: 'center', label: 'Centre' }, { k: 'flex-end', label: 'End' }, { k: 'space-between', label: 'Space between' }, { k: 'space-around', label: 'Space around' }], 'Distribute along the direction')) : null,
      flex || grid ? U.row('Align', pick('align-items', 'alignItems', [{ k: 'normal', label: 'Default' }, { k: 'stretch', label: 'Stretch' }, { k: 'flex-start', label: 'Start' }, { k: 'center', label: 'Centre' }, { k: 'flex-end', label: 'End' }], 'Align across the direction')) : null,
      flex || grid ? U.row('Gap', px('gap', 'gap', { min: 0, max: 400 })) : null));

    p.appendChild(U.sec('Size', true,
      U.row('Width', px('width', 'width', { min: 0, max: 4000 })), U.row('Height', px('height', 'height', { min: 0, max: 4000 })),
      h('div.btns', null, U.btn('Back to automatic size', 'reload', function () { put('width', null); put('height', null); MS.commit(); }, 'tiny', 'Remove the width and height you set'))));

    p.appendChild(U.sec('Spacing', true,
      h('div.sub', { text: 'Padding (inside)' }), h('div.four', null, four('padding', ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft'], 'Padding')),
      h('div.sub', { text: 'Margin (outside)' }), h('div.four', null, four('margin', ['marginTop', 'marginRight', 'marginBottom', 'marginLeft'], 'Margin'))));

    if (el.text) p.appendChild(U.sec('Type', true,
      U.row('Size', px('font-size', 'fontSize', { min: 4, max: 400 })),
      U.row('Weight', pick('font-weight', 'fontWeight', ['100', '200', '300', '400', '500', '600', '700', '800', '900'], 'Font weight')),
      U.row('Line height', px('line-height', 'lineHeight', { min: 0, max: 600, def: Math.round(parseFloat(computed('fontSize')) * 1.2) || 20 })),
      U.row('Letter space', px('letter-spacing', 'letterSpacing', { step: 0.1, min: -20, max: 100 })),
      U.row('Align', U.seg([{ k: 'left', label: 'Left' }, { k: 'center', label: 'Centre' }, { k: 'right', label: 'Right' }], /center/.test(declared('text-align') || computed('textAlign')) ? 'center' : /right|end/.test(declared('text-align') || computed('textAlign')) ? 'right' : 'left', function (v) { put('text-align', v); MS.commit(); })),
      U.row('Colour', color('color', 'color', 'Text colour'))));

    p.appendChild(U.sec('Fill and border', true,
      U.row('Background', color('background-color', 'backgroundColor', 'Background colour')),
      U.row('Corners', px('border-radius', 'borderTopLeftRadius', { min: 0, max: 1000 })),
      U.row('Border', px('border-width', 'borderTopWidth', { min: 0, max: 60, before: function () { if (!declared('border-style') && /none|hidden/.test(computed('borderTopStyle'))) put('border-style', 'solid'); } })),
      U.row('Border colour', color('border-color', 'borderTopColor', 'Border colour'))));

    var SH = [{ k: 'none', label: 'None' }, { k: '0 6px 18px rgba(0, 0, 0, 0.12)', label: 'Soft' }, { k: '0 18px 40px rgba(0, 0, 0, 0.18)', label: 'Lifted' }, { k: '0 40px 80px rgba(0, 0, 0, 0.3)', label: 'Deep' }, { k: '0 0 0 4px rgba(90, 184, 255, 0.45)', label: 'Ring' }];
    var shNow = declared('box-shadow') || 'none';
    p.appendChild(U.sec('Effects', true,
      U.row('Opacity', px('opacity', 'opacity', { step: 0.01, min: 0, max: 1, unit: '', def: 1 })),
      U.row('Shadow', U.select(SH, SH.some(function (x) { return x.k === shNow; }) ? shNow : 'none', function (v) { put('box-shadow', v === 'none' && !declared('box-shadow') ? null : v); MS.commit(); }, 'Shadow'))));

    p.appendChild(U.sec('Element', true,
      h('div.btns', null,
        U.btn('Duplicate', 'dup', function () { var cur = srcEl(); if (!cur) return; MS.src.replace(cur.end, cur.end, '\n' + MS.cur.source.slice(cur.start, cur.end)); MS.commit(); MS.toast('Duplicated'); }, '', 'Place a copy right after this element'),
        U.btn('Delete', 'trash', function () {
          var cur = srcEl(); if (!cur || el.tag === 'body') return;
          MS.sel.el = null; MS.src.replace(cur.start, cur.end, ''); MS.commit(); MS.emit('select'); MS.toast('Element deleted. Undo brings it back.');
        }, '', 'Remove this element from the page'),
        s && s.css.trim() ? U.btn('Reset design', 'undo', function () { snip(true).css = ''; SB.sync(); MS.commit(); again(); MS.toast('Design edits removed from ' + target()); }, '', 'Remove every design edit made to this element') : null)));

    p.appendChild(U.sec('Add an element', false, adder(true)));
    return p;
  }
  function adder(has) {
    return [
      has ? U.row('Place it', U.seg([{ k: 'after', label: 'After this' }, { k: 'inside', label: 'Inside this' }], where, function (v) { where = v; })) : h('p.dim.pad', { text: 'With nothing selected, new elements go at the end of the page.' }),
      h('div.kit', null, KIT.map(function (k) { return h('button.chip.add', { type: 'button', text: '+ ' + k.k, onclick: function () { insert(k); } }); }))
    ];
  }

  /* ---------- canvas handles: drag the edges to resize, the corner dot to round ---------- */
  function at(el, x, y) { el.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)'; }
  function lay() {
    var r = SB.info.sel, el = MS.sel.el, k;
    var on = MS.ltab === 'design' && SB.mode === 'select' && SB.ready && el && el.st && r && (r[2] || r[3]) && MS.sel.multi.length < 2 && el.tag !== 'body';
    for (k in hs) hs[k].style.display = on ? '' : 'none';
    if (!on) return;
    var x = SB.left + r[0] * SB.scale, y = r[1] * SB.scale, w = r[2] * SB.scale, hh = r[3] * SB.scale;
    var rad = Math.min(parseFloat(declared('border-radius') || computed('borderTopLeftRadius')) || 0, Math.min(r[2], r[3]) / 2) * SB.scale;
    at(hs.e, x + w, y + hh / 2); at(hs.s, x + w / 2, y + hh); at(hs.se, x + w, y + hh);
    at(hs.r, x + Math.max(12, rad), y + Math.max(12, rad));
    hs.size.textContent = Math.round(r[2]) + ' × ' + Math.round(r[3]);
    at(hs.size, x + w / 2, y + hh + 14);
  }
  function sizer(el, ax) {
    U.drag(el, function () {
      var r = SB.info.sel; if (!r) return false;
      return { w: parseFloat(declared('width')) || parseFloat(computed('width')) || r[2], h: parseFloat(declared('height')) || parseFloat(computed('height')) || r[3] };
    }, function (dx, dy, e, c) {
      var w = Math.max(8, Math.round(c.w + dx / SB.scale)), hh = Math.max(8, Math.round(c.h + dy / SB.scale));
      if (e.shiftKey && ax === 'se') hh = Math.round(w * c.h / Math.max(1, c.w));
      if (ax !== 's') put('width', w + 'px');
      if (ax !== 'e') put('height', hh + 'px');
    });
  }

  MS.design = {
    pane: pane,
    init: function (ov) {
      hs.e = h('button.ds-h.e', { type: 'button', title: 'Drag to change the width', 'aria-label': 'Resize width' });
      hs.s = h('button.ds-h.s', { type: 'button', title: 'Drag to change the height', 'aria-label': 'Resize height' });
      hs.se = h('button.ds-h.se', { type: 'button', title: 'Drag to resize. Hold Shift to keep the proportions.', 'aria-label': 'Resize width and height' });
      hs.r = h('button.ds-h.rad', { type: 'button', title: 'Drag to round the corners', 'aria-label': 'Corner radius' });
      hs.size = h('div.ds-size');
      sizer(hs.e, 'e'); sizer(hs.s, 's'); sizer(hs.se, 'se');
      U.drag(hs.r, function () { return { v: parseFloat(declared('border-radius') || computed('borderTopLeftRadius')) || 0 }; }, function (dx, dy, e, c) {
        put('border-radius', Math.max(0, Math.round(c.v + (dx + dy) / 2 / SB.scale)) + 'px');
      });
      Object.keys(hs).forEach(function (k) { hs[k].style.display = 'none'; ov.appendChild(hs[k]); });
      MS.on('frame mode vp ltab select change loaded multi', MS.raf(lay));
    }
  };
})(window);
