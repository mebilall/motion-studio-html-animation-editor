/* Motion Studio: timeline. One row per animation in the file. Drag a bar to move its delay,
   drag its right edge to change its duration, scrub the ruler to hold the selected animation
   at any moment. */
(function (root) {
  'use strict';
  var MS = root.MS, h = MS.h, U = MS.ui, SB = MS.sandbox;
  var host, rowsEl, scaleEl, ph, readout, countEl, span = 2, dirty = false, run = 0;
  var NICE = [1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 30, 45, 60];

  function rows() {
    var f = MS.cur, out = [];
    if (!f) return out;
    f.motions.forEach(function (m) { out.push({ ref: { t: 'm', id: m.id }, key: 'm:' + m.id, label: m.name || 'Motion', cls: 'added', sub: MS.describe(m), off: m.enabled === false, link: m.link || '', why: m.trigger === 'scrub' ? 'follows scroll' : m.kind === 'mouse' || m.trigger === 'mousemove' ? 'follows the pointer' : '' }); });
    f.model.items.forEach(function (it) {
      if (it.type === 'const' || it.type === 'config') return;
      out.push({ ref: { t: 's', key: it.key }, key: it.key, label: it.type === 'cssanim' ? it.name : it.label || it.sel || it.method, cls: it.type, sub: MS.typeName(it), why: it.tl ? 'timeline settings' : it.st ? 'scroll range' : 'edit in the inspector' });
    });
    out.forEach(function (r) {
      try { r.time = MS.timeOf(r.ref); } catch (e) { r.time = null; }
      if (r.time) { r.d = Math.max(0, r.time.delay() || 0); r.u = Math.max(0, r.time.dur() || 0); r.x = r.time.extra() || 0; }
    });
    return out;
  }
  function pct(t) { return t / span * 100; }
  function snap(v, e) { var s = e && e.altKey ? 0.01 : 0.05; return Math.max(0, +(Math.round(v / s) * s).toFixed(3)); }
  function setPH(t) { ph.style.left = MS.clamp(pct(t), 0, 100) + '%'; readout.textContent = t.toFixed(2) + 's'; }
  function pick(r) { if (MS.keyOf(MS.sel.item) !== r.key) MS.selectItem(r.ref); }

  function scrub(t) {
    cancelAnimationFrame(run);
    t = MS.clamp(t, 0, span);
    setPH(t);
    var c = MS.current();
    if (!c) return;
    var tm = MS.timeOf(MS.sel.item), p;
    if (!tm) p = t / span;
    else {
      var d = tm.delay() || 0, u = tm.dur() || 0.001;
      p = c.t === 'm' ? t / (d + u + tm.extra()) : (t - d) / u;
    }
    SB.pose(MS.clamp(p, 0, 1));
    MS.emit('frame');
  }

  function render() {
    dirty = false;
    var list = rows(), cur = MS.keyOf(MS.sel.item), top = rowsEl.scrollTop, mx = 0, i, onRow = null;
    list.forEach(function (r) { if (r.time) mx = Math.max(mx, Math.min(60, r.d + r.u + r.x)); });
    span = mx ? NICE.find(function (n) { return n >= mx * 1.06; }) || 60 : 2;
    countEl.textContent = list.length ? list.length + (list.length === 1 ? ' animation' : ' animations') : '';

    MS.clear(scaleEl);
    var step = span <= 3 ? 0.5 : span <= 12 ? 1 : span <= 30 ? 5 : 10;
    for (i = 0; i < span - 0.001; i += step) scaleEl.appendChild(h('span', { style: { left: pct(i) + '%' }, text: (i % 1 ? i.toFixed(1) : i) + 's' }));
    scaleEl.appendChild(ph);

    MS.clear(rowsEl);
    if (!list.length) rowsEl.appendChild(h('p.dim.pad', { text: 'No animations yet. Pick an element on the canvas and add one.' }));
    list.forEach(function (r) {
      var track = h('div.tl-track'), bar, lab;
      if (r.time) {
        lab = h('span', { text: MS.fmt(r.u, 2) + 's' });
        bar = h('div.tl-bar.' + r.cls, { style: { left: pct(r.d) + '%', width: Math.max(0.6, pct(r.u)) + '%' }, title: 'Drag to change the delay. Drag the right edge to change the duration. Hold Alt for fine steps.' }, lab);
        var grip = h('i.tl-grip', { title: 'Drag to change the duration' });
        bar.appendChild(grip);
        U.drag(bar, function () { var t = MS.timeOf(r.ref); return t ? { d: Math.max(0, t.delay() || 0), w: Math.max(1, track.clientWidth) } : false; }, function (dx, dy, e, c) {
          var t = MS.timeOf(r.ref);
          if (!t) return;
          var v = snap(c.d + dx / c.w * span, e);
          if (v !== c.l) { c.l = v; t.setDelay(v); bar.style.left = pct(v) + '%'; readout.textContent = 'delay ' + v.toFixed(2) + 's'; }
        }, function () { pick(r); });
        U.drag(grip, function () { var t = MS.timeOf(r.ref); return t ? { u: t.dur() || 0, w: Math.max(1, track.clientWidth) } : false; }, function (dx, dy, e, c) {
          var t = MS.timeOf(r.ref);
          if (!t) return;
          var v = Math.max(0.05, snap(c.u + dx / c.w * span, e));
          if (v !== c.l) { c.l = v; t.setDur(v); bar.style.width = pct(v) + '%'; lab.textContent = MS.fmt(v, 2) + 's'; readout.textContent = 'duration ' + v.toFixed(2) + 's'; }
        }, function () { pick(r); });
        track.appendChild(bar);
        if (r.x) track.appendChild(h('i.tl-tail', { style: { left: pct(r.d + r.u) + '%', width: pct(r.x) + '%' }, title: 'Stagger' }));
      } else track.appendChild(h('div.tl-bar.none', { style: { left: '0', width: '100%' } }, h('span', { text: r.why || 'no fixed timing' })));
      var curLink = cur.indexOf('m:') === 0 && MS.motion(cur.slice(2)) ? MS.motion(cur.slice(2)).link : '';
      var row = h('div.tl-row' + (r.key === cur ? '.on' : '') + (r.off ? '.muted' : '') + (r.link ? '.linked' : '') + (r.link && r.link === curLink ? '.mate' : ''), null,
        h('button.tl-name', { type: 'button', title: r.label + ' \u00b7 ' + r.sub, onclick: function () { pick(r); } }, h('i.dot.' + r.cls), h('span', { text: r.label })), track);
      if (r.key === cur) onRow = row;
      rowsEl.appendChild(row);
    });
    rowsEl.scrollTop = top;
    if (onRow && (onRow.offsetTop < rowsEl.scrollTop || onRow.offsetTop + onRow.offsetHeight > rowsEl.scrollTop + rowsEl.clientHeight)) rowsEl.scrollTop = Math.max(0, onRow.offsetTop - 24);
  }
  var soon = MS.raf(function () { if (MS.busy && host.contains(MS.busy)) { dirty = true; return; } render(); });

  MS.timeline = {
    init: function (el) {
      host = el;
      readout = h('span.tl-time', { text: '0.00s' }); countEl = h('span.dim');
      ph = h('i.tl-ph');
      scaleEl = h('div.tl-scale', { title: 'Drag to scrub the selected animation' });
      rowsEl = h('div.tl-rows');
      host.appendChild(h('div.tl-head', null,
        U.btn('', 'play', function () { SB.play(); }, 'ghost.sq', 'Play the selected animation (Space)'),
        h('b', { text: 'Timeline' }), readout, countEl, h('span.grow'),
        h('span.dim.tl-hint', { text: 'Drag bars to retime. Scrub the ruler to preview.' }),
        U.btn('', 'chev', function () { host.classList.toggle('shut'); MS.store.set('ms.tl', !host.classList.contains('shut')); setTimeout(SB.layout, 0); }, 'ghost.sq.tl-fold', 'Show or hide the timeline')));
      host.appendChild(h('div.tl-ruler', null, h('span.tl-pad'), scaleEl));
      host.appendChild(rowsEl);
      if (MS.store.get('ms.tl', true) === false) host.classList.add('shut');
      U.drag(scaleEl, function (e) {
        var r = scaleEl.getBoundingClientRect(), x = e.clientX - r.left;
        scrub(x / r.width * span);
        return { x: x, w: Math.max(1, r.width) };
      }, function (dx, dy, e, c) { scrub((c.x + dx) / c.w * span); });
      MS.on('select change loaded files', soon);
      MS.on('idle', function () { if (dirty) soon(); });
      MS.on('played', function () {
        cancelAnimationFrame(run);
        var tm = MS.sel.item ? MS.timeOf(MS.sel.item) : null, total = Math.min(60, tm ? (tm.delay() || 0) + (tm.dur() || 0) + (tm.extra() || 0) : span), t0 = performance.now();
        (function tick() { var t = (performance.now() - t0) / 1000; setPH(Math.min(t, total)); if (t < total) run = requestAnimationFrame(tick); })();
      });
      render();
    }
  };
})(window);
