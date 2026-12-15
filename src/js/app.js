/* Motion Studio: application shell. Top bar, file tabs, open/paste/drop, export, dialogs,
   keyboard, and the rule that clicking an element brings up its animation. */
(function (root) {
  'use strict';
  var MS = root.MS, h = MS.h, U = MS.ui, SB = MS.sandbox, $ = MS.$;
  var tabsEl, undoB, redoB, reloadB, openMenu = null;

  MS.BLANK = '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>Untitled</title>\n<style>\n  body { margin: 0; min-height: 100vh; display: grid; place-items: center; font-family: system-ui, sans-serif; background: #f3f4f6; color: #111827; }\n  .box { width: 220px; height: 220px; border-radius: 24px; background: #2b59ff; }\n  h1 { font-size: 48px; margin: 0 0 24px; }\n</style>\n</head>\n<body>\n  <main>\n    <h1>Animate me</h1>\n    <div class="box"></div>\n  </main>\n</body>\n</html>\n';
  MS.DEMO = "__DEMO__";

  /* ---------- small UI helpers ---------- */
  function closeMenu() { if (openMenu) { openMenu.remove(); openMenu = null; document.removeEventListener('pointerdown', outside, true); root.removeEventListener('blur', closeMenu); } }
  function outside(e) { if (openMenu && !openMenu.contains(e.target)) closeMenu(); }
  function menu(btn, items) {
    if (openMenu) { closeMenu(); return; }
    var r = btn.getBoundingClientRect(), m = h('div.menu', { role: 'menu' });
    items.forEach(function (it) {
      if (!it) return;
      m.appendChild(h('button', { type: 'button', role: 'menuitem', onclick: function () { closeMenu(); it.fn(); } }, MS.icon(it.icon, 14), h('span', { text: it.label }), it.hint ? h('small', { text: it.hint }) : null));
    });
    document.body.appendChild(m);
    m.style.left = Math.max(8, Math.min(r.left, root.innerWidth - m.offsetWidth - 8)) + 'px'; m.style.top = r.bottom + 6 + 'px';
    openMenu = m;
    setTimeout(function () { document.addEventListener('pointerdown', outside, true); root.addEventListener('blur', closeMenu); }, 0);
  }
  MS.modal = function (title, content, actions) {
    var m = $('#modal'), prev = document.activeElement;
    function close() { m.hidden = true; MS.clear(m); MS.busy = null; if (prev && prev.focus) prev.focus(); }
    MS.clear(m); m.hidden = false;
    var box = h('div.modal-box', { role: 'dialog', 'aria-modal': 'true', 'aria-label': title, tabindex: '-1' },
      h('header', null, h('h2', { text: title }), U.btn('', 'x', close, 'ghost.sq', 'Close')), h('div.modal-body', null, content), h('footer', null, actions));
    box.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
    m.appendChild(box);
    m.onpointerdown = function (e) { if (e.target === m) close(); };
    box.focus();
    return close;
  };

  /* ---------- files ---------- */
  function readFiles(list) {
    var files = [].filter.call(list || [], function (f) { return /\.(html?|xhtml|svg|txt)$/i.test(f.name) || /html|text/.test(f.type); });
    if (!files.length) { MS.toast('Drop or choose .html files'); return; }
    Promise.all(files.map(function (f) { return f.text().then(function (t) { return { name: f.name, text: t }; }); })).then(function (all) {
      var last = null;
      all.forEach(function (x) { last = MS.addFile(x.name, x.text, true); });
      if (last) MS.openFile(last.id);
      MS.toast(all.length === 1 ? 'Opened ' + all[0].name : 'Opened ' + all.length + ' files');
    }, function () { MS.toast('Could not read that file'); });
  }
  function pasteDlg() {
    var name = h('input.in', { type: 'text', value: 'section-' + (MS.files.length + 1) + '.html', 'aria-label': 'File name', spellcheck: 'false' });
    var ta = MS.codeArea('', { rows: 14, ph: 'Paste a whole HTML file, or just one section with its <style> and <script>.', aria: 'HTML to open' });
    name.addEventListener('keydown', function (e) { e.stopPropagation(); });
    var close = MS.modal('New file from code', [U.row('Name', name), ta], [
      U.btn('Open', 'check', function () {
        if (!ta.value.trim()) { MS.toast('Paste some HTML first'); return; }
        MS.addFile(name.value.trim() || 'untitled.html', ta.value); close();
      }, 'primary')]);
    ta.focus();
  }
  function uniq(name) {
    var base = name.replace(/\.html?$/i, ''), n = name, i = 2;
    while (MS.files.some(function (f) { return f.name === n; })) n = base + '-' + i++ + '.html';
    return n;
  }
  function tabs() {
    MS.clear(tabsEl);
    MS.files.forEach(function (f) {
      var on = f === MS.cur, label = h('span.tab-n', { text: f.name });
      var b = h('button.tab-b', { type: 'button', role: 'tab', 'aria-selected': String(on), title: f.name + (on ? '. Double-click to rename.' : ''), onclick: function () { if (!on) MS.openFile(f.id); } },
        MS.icon('file', 13), label, f.hpos > 0 ? h('i.tab-d', { title: 'Edited' }) : null);
      b.addEventListener('dblclick', function () {
        var inp = h('input.in.tab-in', { type: 'text', value: f.name, 'aria-label': 'File name', spellcheck: 'false' });
        function done(ok) { if (ok && inp.value.trim()) f.name = inp.value.trim(); MS.busy = null; MS.save(); tabs(); }
        inp.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.isComposing || e.keyCode === 229) return; if (e.key === 'Enter') done(true); else if (e.key === 'Escape') done(false); });
        inp.addEventListener('blur', function () { done(true); });
        inp.addEventListener('click', function (e) { e.stopPropagation(); });
        b.replaceChild(inp, label); MS.busy = inp; inp.focus(); inp.select();
      });
      tabsEl.appendChild(h('div.tab' + (on ? '.on' : ''), null, b,
        h('button.tab-x', { type: 'button', title: 'Close ' + f.name, 'aria-label': 'Close ' + f.name, onclick: function () { MS.closeFile(f.id); } }, MS.icon('x', 11))));
    });
    var on = tabsEl.querySelector('.tab.on');
    if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  /* ---------- export ---------- */
  function kb(t) { return (new Blob([t]).size / 1024).toFixed(1) + ' KB'; }
  function exportDlg() {
    var f = MS.cur; if (!f) return;
    var deps = MS.store.get('ms.deps', true) !== false, force = MS.store.get('ms.force', false) === true;
    var still = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
    var ta = MS.codeArea('', { rows: 12, readonly: true, aria: 'Exported HTML' }), info = h('p.dim');
    function fill() {
      var t = SB.exportText(f, { deps: deps, force: force }), snips = f.snips.filter(function (s) { return (s.css && s.css.trim()) || (s.js && s.js.trim()); }).length;
      ta.value = t;
      info.textContent = f.name + '  \u00b7  ' + kb(t) + '  \u00b7  ' + f.motions.length + ' added ' + (f.motions.length === 1 ? 'animation' : 'animations') + (snips ? '  \u00b7  ' + snips + ' design and code ' + (snips === 1 ? 'block' : 'blocks') : '') + '. Everything you added travels inside the file, and edits to the file\u2019s own CSS and JavaScript are already written into the code below.';
    }
    fill();
    MS.modal('Export ' + f.name, [info,
      /* the usual reason an export looks dead on the machine it was made on */
      still ? h('p.note.warn', { text: 'This computer has \u201creduce motion\u201d switched on (Windows: Settings, Accessibility, Visual effects, Animation effects. Mac: Accessibility, Display, Reduce motion). Exported pages respect that setting, so on this computer they stay still unless you turn on the last option below. The editor canvas always plays them, which is why the two can look different.' }) : null,
      U.toggle('Add libraries the page uses but never loads', deps, function (v) { deps = v; MS.store.set('ms.deps', v); fill(); }),
      U.toggle('Play animations even for visitors who ask for reduced motion', force, function (v) { force = v; MS.store.set('ms.force', v); fill(); }, 'Off respects the visitor\u2019s system setting, which is kinder to people who get motion sick. On always animates.'),
      ta], [
      U.btn('Test export', 'eye', function () { testDlg(f, ta.value); }, '', 'Run the exported file on its own, with none of the editor attached'),
      U.btn('Copy code', 'copy', function () { MS.copy(ta.value); MS.toast('Code copied'); }),
      MS.files.length > 1 ? U.btn('All files (.zip)', 'download', function () {
        MS.download('motion-studio-export.zip', MS.zip(MS.files.map(function (x) { return { name: x.name, text: SB.exportText(x, { deps: deps, force: force }) }; })), 'application/zip');
      }) : null,
      U.btn('Download .html', 'download', function () { MS.download(/\.html?$/i.test(f.name) ? f.name : f.name + '.html', ta.value); }, 'primary')]);
  }
  /* The exported text, loaded into a bare sandboxed frame. Nothing from the editor is in there,
     so if an animation plays here it plays in the downloaded file. */
  function testDlg(f, text) {
    var fr = h('iframe.exp-frame', { title: 'The exported page running on its own', sandbox: 'allow-scripts allow-forms allow-pointer-lock' });
    fr.srcdoc = text;
    MS.modal('Exported ' + f.name + ', running on its own', [
      h('p.dim', { text: 'This is the file you download, with no editor attached. Scroll, hover and click it like a visitor.' }), fr], [
      U.btn('Replay', 'reload', function () { fr.srcdoc = text; }, '', 'Load the exported page again from the top'),
      U.btn('Back to export', 'download', exportDlg, 'primary')]);
    var box = $('#modal .modal-box'); if (box) box.classList.add('wide');
  }
  MS.dialogs = {
    export: exportDlg,
    source: function () {
      var f = MS.cur; if (!f) return;
      var ta = MS.codeArea(f.source, { rows: 20, aria: 'Full HTML source' });
      var close = MS.modal('Source of ' + f.name, [h('p.dim', { text: 'The whole file. Animations added in the editor are stored separately and stay attached.' }), ta], [
        U.btn('Copy', 'copy', function () { MS.copy(ta.value); MS.toast('Source copied'); }),
        U.btn('Apply', 'check', function () {
          if (ta.value !== MS.cur.source) { MS.src.replace(0, MS.cur.source.length, ta.value); MS.commit(); MS.toast('Source replaced'); }
          close();
        }, 'primary')]);
    }
  };

  /* ---------- top bar ---------- */
  function top() {
    var el = $('#top');
    tabsEl = h('div.tabs', { role: 'tablist', 'aria-label': 'Open files' });
    var fileIn = $('#fileIn');
    fileIn.addEventListener('change', function () { readFiles(fileIn.files); fileIn.value = ''; });
    var addB = U.btn('', 'plus', function () {
      menu(addB, [
        { icon: 'file', label: 'Open HTML files', hint: 'one or many', fn: function () { fileIn.click(); } },
        { icon: 'code', label: 'New from pasted code', fn: pasteDlg },
        { icon: 'grid', label: 'Blank page', fn: function () { MS.addFile(uniq('blank.html'), MS.BLANK); } },
        { icon: 'spark', label: 'Demo page', hint: 'CSS + GSAP', fn: function () { MS.addFile(uniq('demo.html'), MS.DEMO); } }
      ]);
    }, 'ghost.sq', 'Open or create a file');
    undoB = U.btn('', 'undo', function () { MS.undo(-1); }, 'ghost.sq', 'Undo (Ctrl+Z)');
    redoB = U.btn('', 'redo', function () { MS.undo(1); }, 'ghost.sq', 'Redo (Ctrl+Shift+Z)');
    reloadB = U.btn('', 'reload', function () { SB.reload(); }, 'ghost.sq', 'Restart the page');
    /* canvas size: real device widths, each a visible button, plus any width you type or scrub */
    var SIZES = [{ k: 'desktop', label: 'Desktop', icon: 'desktop', w: 1440 }, { k: 'tablet', label: 'Tablet', icon: 'tablet', w: 820 }, { k: 'phone', label: 'Phone', icon: 'phone', w: 390 }, { k: 'fit', label: 'Fit the canvas', icon: 'fit', w: 0 }];
    var vp = h('div.seg.vpseg', { role: 'group', 'aria-label': 'Canvas size' });
    SIZES.forEach(function (s) {
      vp.appendChild(h('button', { type: 'button', 'data-k': s.k, title: s.w ? s.label + ': the page is laid out ' + s.w + 'px wide and zoomed to fit' : 'Fit: the page is laid out as wide as the canvas', onclick: function () { SB.setVP(s.k); } },
        MS.icon(s.icon, 14), h('span', { text: s.w ? String(s.w) : 'Fit' })));
    });
    var vpw = U.num({ label: 'W', value: 1440, step: 10, min: 240, max: 3840, unit: 'px', cls: 'vpw', aria: 'Canvas width in pixels', title: 'Any width: drag to scrub or click to type', set: function (v) { SB.setVP('custom', Math.round(v)); } });
    function vpPaint() {
      [].forEach.call(vp.children, function (b) { var on = b.dataset.k === SB.vp; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
      var fr = SB.frame || $('#stage iframe.frame'), w = fr ? parseFloat(fr.style.width) : 0;
      if (w && !(MS.busy && vpw.contains(MS.busy))) vpw.setValue(Math.round(w));
    }
    MS.on('vp loaded', vpPaint);
    vpPaint();
    el.appendChild(h('div.brand', { title: 'Motion Studio' }, h('i.logo', null, h('i'), h('i')), h('b', { text: 'Motion Studio' })));
    el.appendChild(U.btn('', 'panel', function () { var a = $('#app'); a.classList.toggle('show-left'); a.classList.remove('show-right'); }, 'ghost.sq.only-s', 'Library'));
    el.appendChild(tabsEl); el.appendChild(addB); el.appendChild(h('span.grow'));
    el.appendChild(U.seg([{ k: 'select', label: 'Edit', icon: 'cursor', hint: 'Edit: click elements to select them and drag their handles' }, { k: 'interact', label: 'Use', icon: 'hand', hint: 'Use: hover, click and scroll the page like a visitor' }], SB.mode, function (k) { SB.setMode(k); }, 'mode'));
    el.appendChild(vp); el.appendChild(vpw); el.appendChild(h('span.dim', { id: 'zoom', title: 'Preview zoom' }));
    el.appendChild(undoB); el.appendChild(redoB); el.appendChild(reloadB);
    el.appendChild(U.btn('', 'play', function () { if (MS.sel.item) SB.play(); else SB.reload(); }, 'ghost.sq', 'Play the selected animation (Space)'));
    el.appendChild(U.btn('', 'sliders', function () { var a = $('#app'); a.classList.toggle('show-right'); a.classList.remove('show-left'); }, 'ghost.sq.only-s', 'Inspector'));
    el.appendChild(U.btn('Export', 'download', exportDlg, 'primary', 'Export this file (Ctrl+S)'));
  }
  function history() {
    var f = MS.cur;
    undoB.disabled = !f || f.hpos <= 0; redoB.disabled = !f || f.hpos >= f.hist.length - 1;
    tabs();
  }

  /* ---------- keyboard ---------- */
  function key(e, fromFrame) {
    var k = e.key, mod = e.ctrl;
    if (mod && /^z$/i.test(k)) { MS.undo(e.shift ? 1 : -1); return true; }
    if (mod && /^y$/i.test(k)) { MS.undo(1); return true; }
    if (mod && /^s$/i.test(k)) { exportDlg(); return true; }
    if (mod && /^d$/i.test(k)) {
      var c = MS.current();
      if (c && c.t === 'm') { var copy = JSON.parse(JSON.stringify(c.m)); copy.name = (c.m.name || 'Motion') + ' copy'; MS.addMotion(copy); }
      return true;
    }
    if (mod) return false;
    if (k === ' ') { if (MS.sel.item) SB.play(); return true; }
    if (k === 'Escape') {
      if (openMenu) closeMenu();
      else if (MS.sel.multi.length > 1) SB.post('multi', { sels: [] });
      else if (MS.sel.item) MS.selectItem(null, true);
      else if (MS.sel.el) { MS.sel.el = null; SB.post('sel', { quiet: true }); MS.emit('select'); }
      return true;
    }
    if (k === 'Delete' || k === 'Backspace') { var cur = MS.current(); if (cur && cur.t === 'm') { MS.removeMotion(cur.m.id); return true; } }
    return false;
  }

  function boot() {
    top();
    MS.gizmos.init($('#overlay'));
    MS.design.init($('#overlay'));
    MS.panels.init($('#left'));
    MS.inspector.init($('#inspector'));
    MS.timeline.init($('#timeline'));

    MS.on('files', tabs);
    MS.on('history', history);
    MS.on('reloading', function () { reloadB.classList.add('spin'); });
    MS.on('loaded', function () { reloadB.classList.remove('spin'); });
    MS.on('key', function (d) { key(d, true); });
    /* several elements selected: the inspector switches from one animation to the sequence builder */
    MS.on('multi', function () { if (MS.sel.multi.length > 1 && MS.sel.item) MS.selectItem(null, true); });
    /* Clicking an element on the canvas opens its trigger tools: every way it can be animated
       (click, hover, mouse move, load, scroll, event, popover, modal), with what already runs
       under each. You choose the trigger first, then the animation. An animation that is already
       open stays open when you click the element it belongs to. */
    MS.on('picked', function (info) {
      if (!info) return;
      var hits = info.hits || [], cur = MS.keyOf(MS.sel.item);
      if (cur && hits.indexOf(cur) >= 0) return;
      if (MS.sel.item) MS.selectItem(null, true);
      $('#app').classList.remove('show-left');
    });

    document.addEventListener('keydown', function (e) {
      var t = e.target, tag = (t.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || t.isContentEditable) return;
      if (!$('#modal').hidden) return;
      if (e.key === ' ' && tag === 'button') return;
      if (key({ key: e.key, ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey })) e.preventDefault();
    });

    var depth = 0, drop = $('#drop');
    function hasFiles(e) { return e.dataTransfer && [].indexOf.call(e.dataTransfer.types || [], 'Files') >= 0; }
    root.addEventListener('dragenter', function (e) { if (!hasFiles(e)) return; depth++; drop.hidden = false; e.preventDefault(); });
    root.addEventListener('dragover', function (e) { if (hasFiles(e)) e.preventDefault(); });
    root.addEventListener('dragleave', function () { depth = Math.max(0, depth - 1); if (!depth) drop.hidden = true; });
    root.addEventListener('drop', function (e) { depth = 0; drop.hidden = true; if (!hasFiles(e)) return; e.preventDefault(); readFiles(e.dataTransfer.files); });

    if (root.ResizeObserver) new ResizeObserver(function () { SB.layout(); }).observe($('#stage'));

    var saved = MS.store.get('ms.project', null);
    if (saved && saved.files && saved.files.length) {
      saved.files.forEach(function (f) { MS.addFile(f.name, f.text, true); });
      MS.openFile(MS.files[Math.min(saved.active || 0, MS.files.length - 1)].id);
    } else MS.addFile('demo.html', MS.DEMO);
    history();
    SB.layout();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})(window);
