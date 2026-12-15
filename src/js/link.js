/* Motion Studio: linked animations.
   Shift+click several elements and they are animated as one sequence: one animation per element,
   so each keeps its own From and To, tied together by a shared group id, a shared trigger element
   and a step between their start times. This is how the layered reveals on award sites are built:
   an image unmasks, a heading rises, a rule draws, all from a single scroll or hover. */
(function (root) {
  'use strict';
  var MS = root.MS, SB = MS.sandbox;
  /* triggers that can be started by one element on behalf of the whole group */
  var SHARED = /^(hover|click|inview|scrub|mousemove|popover|modal)$/;

  function members(gid) { return MS.cur && gid ? MS.cur.motions.filter(function (m) { return m.link === gid; }) : []; }
  function refresh() { SB.sync(); MS.emit('change', { kind: 'all' }); }

  var L = (MS.link = {
    SHARED: SHARED,
    members: members,
    step: function (gid) { var l = members(gid); return l.length > 1 ? Math.max(0, +((l[1].delay || 0) - (l[0].delay || 0)).toFixed(3)) : 0; },
    setStep: function (gid, v) {
      var l = members(gid), base = l.length ? l[0].delay || 0 : 0;
      l.forEach(function (m, i) { m.delay = +(base + i * v).toFixed(3); });
      refresh();
    },
    setAll: function (gid, fn) { members(gid).forEach(fn); refresh(); },
    reverse: function (gid) {
      var l = members(gid), d = l.map(function (m) { return m.delay || 0; }).reverse();
      l.forEach(function (m, i) { m.delay = d[i]; });
      refresh(); MS.commit();
    },
    unlink: function (gid) { members(gid).forEach(function (m) { delete m.link; }); refresh(); MS.commit(); },
    play: function (gid) { members(gid).forEach(function (m) { SB.post('play', { id: m.id }); }); MS.emit('played'); },

    /* One animation per selected element, in the order they were clicked.
       m0 is a single motion used for every element, or an array (a sequence cloned to the
       library) whose members are dealt out in order. */
    create: function (m0, o) {
      var els = MS.sel.multi, f = MS.cur;
      if (!f || els.length < 2) return null;
      o = o || {};
      var list = Array.isArray(m0) ? m0 : null, gid = MS.uid('g'), step = o.step == null ? 0.12 : o.step, first = null;
      var lead = o.lead === 'first' ? els[0].sel : o.lead === 'self' ? '' : MS.sel.common && MS.sel.common !== 'body' ? MS.sel.common : els[0].sel;
      els.forEach(function (el, i) {
        var src = list ? list[i % list.length] : m0, m = JSON.parse(JSON.stringify(src));
        ['grp', 'enabled'].forEach(function (k) { delete m[k]; });
        m.id = MS.uid('m'); m.sel = el.sel; m.one = el.sel; m.forKind = el.kind; m.link = gid;
        m.name = list ? src.name || 'Motion' : (src.name || 'Motion') + ' ' + (i + 1);
        if (!list) m.delay = +((src.delay || 0) + i * step).toFixed(3);
        if (lead && SHARED.test(m.trigger) && !m.kind) m.trig = lead; else delete m.trig;
        f.motions.push(m);
        if (!first) first = m;
      });
      MS.sel.multi = []; MS.sel.common = '';
      SB.post('multi', { sels: [] });
      SB.sync();
      MS.selectItem({ t: 'm', id: first.id });
      MS.emit('change', { kind: 'all' });
      MS.commit();
      setTimeout(function () { L.play(gid); }, 80);
      return gid;
    }
  });
})(window);
