/* Motion Studio: vocabulary. Animatable properties, easing curves, triggers and the preset library. */
(function (root) {
  'use strict';
  var MS = root.MS;

  MS.PROPS = [
    { k: 'x', label: 'Move X', unit: 'px', step: 1, def: 0, g: 'Move' },
    { k: 'y', label: 'Move Y', unit: 'px', step: 1, def: 0, g: 'Move' },
    { k: 'scale', label: 'Scale', unit: '', step: 0.01, def: 1, min: 0, max: 4, g: 'Move' },
    { k: 'rotate', label: 'Rotate', unit: '°', step: 1, def: 0, g: 'Move' },
    { k: 'opacity', label: 'Opacity', unit: '', step: 0.01, def: 1, min: 0, max: 1, g: 'Look' },
    { k: 'blur', label: 'Blur', unit: 'px', step: 0.5, def: 0, min: 0, max: 80, g: 'Look' },
    { k: 'rotateX', label: 'Tilt X', unit: '°', step: 1, def: 0, g: '3D', d3: true },
    { k: 'rotateY', label: 'Tilt Y', unit: '°', step: 1, def: 0, g: '3D', d3: true },
    { k: 'z', label: 'Depth Z', unit: 'px', step: 1, def: 0, g: '3D', d3: true },
    { k: 'skewX', label: 'Skew X', unit: '°', step: 1, def: 0, g: 'Move' },
    { k: 'skewY', label: 'Skew Y', unit: '°', step: 1, def: 0, g: 'Move' },
    { k: 'scaleX', label: 'Stretch X', unit: '', step: 0.01, def: 1, min: 0, max: 4, g: 'Move' },
    { k: 'scaleY', label: 'Stretch Y', unit: '', step: 0.01, def: 1, min: 0, max: 4, g: 'Move' },
    { k: 'clipT', label: 'Clip top', unit: '%', step: 1, def: 0, min: 0, max: 100, g: 'Clip', clip: true },
    { k: 'clipR', label: 'Clip right', unit: '%', step: 1, def: 0, min: 0, max: 100, g: 'Clip', clip: true },
    { k: 'clipB', label: 'Clip bottom', unit: '%', step: 1, def: 0, min: 0, max: 100, g: 'Clip', clip: true },
    { k: 'clipL', label: 'Clip left', unit: '%', step: 1, def: 0, min: 0, max: 100, g: 'Clip', clip: true }
  ];
  MS.prop = function (k) { return MS.PROPS.find(function (p) { return p.k === k; }); };

  MS.TRIGGERS = [
    { k: 'click', fam: 'click', label: 'Click', icon: 'click', hint: 'Toggles forward and back on click' },
    { k: 'hover', fam: 'hover', label: 'Hover', icon: 'cursor', hint: 'Plays on pointer enter, reverses on leave' },
    { k: 'mousemove', fam: 'mousemove', label: 'Mouse move', icon: 'move', hint: 'The pointer position drives the animation from start to end' },
    { k: 'load', fam: 'load', label: 'Page load', icon: 'bolt', hint: 'Plays once when the page opens' },
    { k: 'inview', fam: 'scroll', label: 'Scroll into view', icon: 'view', hint: 'Plays when the element scrolls into the viewport' },
    { k: 'scrub', fam: 'scroll', label: 'Scroll scrub', icon: 'scroll', hint: 'Progress is tied to the scroll position' },
    { k: 'event', fam: 'event', label: 'Custom event', icon: 'event', hint: 'Plays when your code dispatches a named event' },
    { k: 'popover', fam: 'popover', label: 'Popover toggle', icon: 'popover', hint: 'Plays when a popover or details element opens, reverses when it closes' },
    { k: 'modal', fam: 'modal', label: 'Modal toggle', icon: 'modal', hint: 'Plays when a dialog or modal opens, reverses when it closes' },
    { k: 'loop', fam: 'loop', label: 'Loop', icon: 'loop', hint: 'Repeats forever' }
  ];
  /* The trigger families shown as separate tools for the selected element. Scroll covers both
     "into view" and "scrub", so the list reads the way the trigger is described, not implemented. */
  MS.FAMILIES = [
    { k: 'click', label: 'Click', icon: 'click', add: ['click'] },
    { k: 'hover', label: 'Hover', icon: 'cursor', add: ['hover'] },
    { k: 'mousemove', label: 'Mouse move', icon: 'move', add: ['mousemove'] },
    { k: 'load', label: 'Page load', icon: 'bolt', add: ['load'] },
    { k: 'scroll', label: 'Scroll', icon: 'scroll', add: ['inview', 'scrub'] },
    { k: 'event', label: 'Custom event', icon: 'event', add: ['event'] },
    { k: 'popover', label: 'Popover toggle', icon: 'popover', add: ['popover'] },
    { k: 'modal', label: 'Modal toggle', icon: 'modal', add: ['modal'] },
    { k: 'loop', label: 'Loop', icon: 'loop', add: ['loop'] }
  ];
  MS.trigger = function (k) { return MS.TRIGGERS.find(function (t) { return t.k === k; }); };
  MS.famOf = function (m) {
    if (m.kind === 'mouse') return 'mousemove';
    if (m.kind === 'marquee') return 'loop';
    var t = MS.trigger(m.trigger || 'load');
    return t ? t.fam : 'load';
  };
  /* best guess at what starts an animation that was already in the file */
  MS.famOfItem = function (it) {
    if (it.type === 'trans') return 'hover';
    if (it.type === 'cssanim') return /infinite/.test(MS.cssAnim.get(it, 'iter') || '') ? 'loop' : 'load';
    if (it.type === 'framer') return /hover/i.test(it.method) ? 'hover' : /tap/i.test(it.method) ? 'click' : /inview/i.test(it.method) ? 'scroll' : 'load';
    if (it.type === 'gsap') {
      if (it.st || (it.vars || []).some(function (v) { return MS.js.get(v.node, ['scrollTrigger']); })) return 'scroll';
      var rep = it.vars && it.vars.length ? MS.js.get(it.vars[it.vars.length - 1].node, ['repeat']) : null;
      if (rep && rep.k === 'num' && rep.v < 0) return 'loop';
    }
    if (it.a != null && MS.cur) {
      var back = MS.cur.source.slice(Math.max(0, it.a - 500), it.a), re = /addEventListener\(\s*["'](\w+)["']/g, m, ev = null, at = 0;
      while ((m = re.exec(back))) { ev = m[1]; at = m.index; }
      if (ev && (back.slice(at).match(/\{/g) || []).length > (back.slice(at).match(/\}/g) || []).length) {
        if (/^(click|pointerdown|mousedown|touchstart)$/.test(ev)) return 'click';
        if (/^(mouseenter|mouseleave|mouseover|mouseout|pointerenter|pointerleave)$/.test(ev)) return 'hover';
        if (/^(mousemove|pointermove)$/.test(ev)) return 'mousemove';
        if (ev === 'scroll') return 'scroll';
        if (/toggle$/.test(ev)) return 'popover';
        if (!/^(load|DOMContentLoaded|resize)$/.test(ev)) return 'event';
      }
    }
    return 'load';
  };
  /* an empty start-to-end animation for a trigger, ready to be dragged into shape */
  MS.blank = function (k) {
    var t = MS.trigger(k) || MS.trigger('load'), out = 'cubic-bezier(0.16, 1, 0.3, 1)';
    var m = { name: t.label, trigger: t.k, from: { opacity: 0, y: 30 }, to: { opacity: 1, y: 0 }, dur: 0.8, ease: out };
    if (k === 'inview') m.scroll = { start: 88, once: true };
    else if (k === 'scrub') { m.from = { y: 60 }; m.to = { y: -60 }; m.ease = 'linear'; m.dur = 1; m.scroll = { start: 100, end: 0 }; }
    else if (k === 'hover') { m.from = { y: 0, scale: 1 }; m.to = { y: -6, scale: 1.04 }; m.dur = 0.4; }
    else if (k === 'click') { m.from = { scale: 1 }; m.to = { scale: 0.94 }; m.dur = 0.3; }
    else if (k === 'mousemove') { m.from = { x: -30, y: 0 }; m.to = { x: 30, y: 0 }; m.ease = 'linear'; m.dur = 1; m.move = { axis: 'x', area: 'page', smooth: 0.85 }; }
    else if (k === 'loop') { m.from = { y: -8 }; m.to = { y: 8 }; m.dur = 2; m.ease = 'cubic-bezier(0.37, 0, 0.63, 1)'; m.alt = true; }
    else if (k === 'event') m.event = { name: 'ms:play', mode: 'play' };
    else if (k === 'popover' || k === 'modal') { m.from = { opacity: 0, y: 16, scale: 0.96 }; m.to = { opacity: 1, y: 0, scale: 1 }; m.dur = 0.45; }
    return m;
  };

  function bz(a, b, c, d) { return 'cubic-bezier(' + [a, b, c, d].join(', ') + ')'; }
  function linear(fn, n) { var pts = []; for (var i = 0; i <= n; i++) pts.push(MS.fmt(fn(i / n), 3)); return 'linear(' + pts.join(', ') + ')'; }
  function spring(t) { return 1 - Math.exp(-6.5 * t) * Math.cos(13 * t); }
  function elastic(t) { return t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (2 * Math.PI / 3)) + 1; }
  function bounce(t) { var n = 7.5625, d = 2.75; return t < 1 / d ? n * t * t : t < 2 / d ? n * (t -= 1.5 / d) * t + 0.75 : t < 2.5 / d ? n * (t -= 2.25 / d) * t + 0.9375 : n * (t -= 2.625 / d) * t + 0.984375; }
  MS.EASES = [
    { n: 'Expo out', v: bz(0.16, 1, 0.3, 1), g: 'expo.out' }, { n: 'Quint out', v: bz(0.22, 1, 0.36, 1), g: 'power4.out' }, { n: 'Quart out', v: bz(0.25, 1, 0.5, 1), g: 'power3.out' },
    { n: 'Cubic out', v: bz(0.33, 1, 0.68, 1), g: 'power2.out' }, { n: 'Circ out', v: bz(0, 0.55, 0.45, 1), g: 'circ.out' }, { n: 'Expo in-out', v: bz(0.87, 0, 0.13, 1), g: 'expo.inOut' },
    { n: 'Quart in-out', v: bz(0.76, 0, 0.24, 1), g: 'power3.inOut' }, { n: 'Cubic in-out', v: bz(0.65, 0, 0.35, 1), g: 'power2.inOut' }, { n: 'Sine in-out', v: bz(0.37, 0, 0.63, 1), g: 'sine.inOut' },
    { n: 'Back out', v: bz(0.34, 1.56, 0.64, 1), g: 'back.out' }, { n: 'Back in-out', v: bz(0.68, -0.6, 0.32, 1.6), g: 'back.inOut' }, { n: 'Anticipate', v: bz(0.36, 0, 0.66, -0.56), g: 'back.in' },
    { n: 'Expo in', v: bz(0.7, 0, 0.84, 0), g: 'expo.in' }, { n: 'Linear', v: 'linear', g: 'none' },
    { n: 'Spring', v: linear(spring, 40), g: 'elastic.out(1, 0.5)' }, { n: 'Elastic', v: linear(elastic, 40), g: 'elastic.out' }, { n: 'Bounce', v: linear(bounce, 36), g: 'bounce.out' }
  ];
  MS.GSAP_EASES = ['none', 'power1.out', 'power1.in', 'power1.inOut', 'power2.out', 'power2.in', 'power2.inOut', 'power3.out', 'power3.in', 'power3.inOut', 'power4.out', 'power4.in', 'power4.inOut',
    'expo.out', 'expo.in', 'expo.inOut', 'circ.out', 'circ.in', 'circ.inOut', 'sine.out', 'sine.in', 'sine.inOut', 'back.out', 'back.in', 'back.inOut', 'elastic.out', 'elastic.in', 'elastic.inOut', 'bounce.out', 'bounce.in', 'bounce.inOut', 'steps(8)'];
  /* numeric control points for any easing string, or sampled points for linear() */
  MS.easePoints = function (v) {
    v = String(v || 'ease').trim();
    var named = { ease: [0.25, 0.1, 0.25, 1], 'ease-in': [0.42, 0, 1, 1], 'ease-out': [0, 0, 0.58, 1], 'ease-in-out': [0.42, 0, 0.58, 1], linear: [0, 0, 1, 1] };
    if (named[v]) return { bz: named[v] };
    var m = /^cubic-bezier\(([^)]+)\)$/.exec(v);
    if (m) { var p = m[1].split(',').map(parseFloat); if (p.length === 4 && !p.some(isNaN)) return { bz: p }; }
    m = /^linear\(([^)]+)\)$/.exec(v);
    if (m) return { pts: m[1].split(',').map(function (x) { return parseFloat(x); }) };
    var g = MS.EASES.find(function (e) { return e.g === v || e.g === v.replace(/\(.*\)$/, ''); });
    if (g) return MS.easePoints(g.v);
    if (/^power1|^sine/.test(v)) return { bz: /inOut/.test(v) ? [0.45, 0, 0.55, 1] : /\.in$/.test(v) ? [0.5, 0, 1, 0.9] : [0.25, 0.6, 0.5, 1] };
    if (/^power|^expo|^circ/.test(v)) return { bz: /inOut/.test(v) ? [0.76, 0, 0.24, 1] : /\.in$/.test(v) ? [0.7, 0, 0.84, 0] : [0.22, 1, 0.36, 1] };
    return null;
  };

  var E = { expo: bz(0.16, 1, 0.3, 1), quint: bz(0.22, 1, 0.36, 1), quart: bz(0.25, 1, 0.5, 1), io: bz(0.76, 0, 0.24, 1), sine: bz(0.37, 0, 0.63, 1), back: bz(0.34, 1.56, 0.64, 1) };
  function P(cat, name, m, tip) { m.name = name; return { cat: cat, name: name, m: m, tip: tip || '', text: !!(m.split && m.split !== 'none') }; }
  var IV = { start: 88, once: true };
  MS.PRESETS = [
    P('Reveal', 'Fade up', { trigger: 'inview', from: { y: 48, opacity: 0 }, to: { y: 0, opacity: 1 }, dur: 0.9, ease: E.expo, scroll: IV }),
    P('Reveal', 'Fade in', { trigger: 'inview', from: { opacity: 0 }, to: { opacity: 1 }, dur: 0.8, ease: E.quart, scroll: IV }),
    P('Reveal', 'Blur in', { trigger: 'inview', from: { opacity: 0, blur: 18, scale: 1.04 }, to: { opacity: 1, blur: 0, scale: 1 }, dur: 1.1, ease: E.expo, scroll: IV }),
    P('Reveal', 'Scale in', { trigger: 'inview', from: { scale: 0.82, opacity: 0 }, to: { scale: 1, opacity: 1 }, dur: 0.9, ease: E.expo, scroll: IV }),
    P('Reveal', 'Curtain up', { trigger: 'inview', from: { clipT: 100 }, to: { clipT: 0 }, dur: 1.1, ease: E.io, scroll: IV }, 'Clip-path wipe from the bottom edge'),
    P('Reveal', 'Wipe right', { trigger: 'inview', from: { clipR: 100 }, to: { clipR: 0 }, dur: 1.1, ease: E.io, scroll: IV }),
    P('Reveal', 'Iris open', { trigger: 'inview', from: { clipT: 50, clipR: 50, clipB: 50, clipL: 50 }, to: { clipT: 0, clipR: 0, clipB: 0, clipL: 0 }, dur: 1.2, ease: E.io, scroll: IV }),
    P('Reveal', 'Slide from left', { trigger: 'inview', from: { x: -80, opacity: 0 }, to: { x: 0, opacity: 1 }, dur: 0.9, ease: E.expo, scroll: IV }),
    P('Reveal', 'Rotate in', { trigger: 'inview', from: { rotate: -8, y: 60, opacity: 0 }, to: { rotate: 0, y: 0, opacity: 1 }, dur: 1, ease: E.expo, origin: '0% 100%', scroll: IV }),
    P('Reveal', 'Stagger children', { trigger: 'inview', scope: 'children', from: { y: 36, opacity: 0 }, to: { y: 0, opacity: 1 }, dur: 0.8, ease: E.expo, stagger: { each: 0.08, from: 'start' }, scroll: IV }, 'Animates each child of the selected container in sequence'),

    P('Text', 'Chars rise', { trigger: 'inview', split: 'chars', mask: true, from: { y: 110 }, to: { y: 0 }, yu: '%', dur: 0.9, ease: E.expo, stagger: { each: 0.025, from: 'start' }, scroll: IV }, 'Each letter rises out of a mask'),
    P('Text', 'Words rise', { trigger: 'inview', split: 'words', mask: true, from: { y: 110 }, to: { y: 0 }, yu: '%', dur: 1, ease: E.expo, stagger: { each: 0.06, from: 'start' }, scroll: IV }),
    P('Text', 'Lines reveal', { trigger: 'inview', split: 'lines', mask: true, from: { y: 110 }, to: { y: 0 }, yu: '%', dur: 1.1, ease: E.expo, stagger: { each: 0.12, from: 'start' }, scroll: IV }, 'Line by line, the classic editorial reveal'),
    P('Text', 'Chars flip 3D', { trigger: 'inview', split: 'chars', from: { rotateX: -90, opacity: 0, y: 20 }, to: { rotateX: 0, opacity: 1, y: 0 }, persp: 600, origin: '50% 100%', dur: 0.8, ease: E.back, stagger: { each: 0.03, from: 'start' }, scroll: IV }),
    P('Text', 'Letter blur', { trigger: 'inview', split: 'chars', from: { opacity: 0, blur: 12 }, to: { opacity: 1, blur: 0 }, dur: 0.9, ease: E.quart, stagger: { each: 0.03, from: 'random' }, scroll: IV }),
    P('Text', 'Words fade', { trigger: 'inview', split: 'words', from: { opacity: 0.12 }, to: { opacity: 1 }, dur: 0.6, ease: 'linear', stagger: { each: 0.05, from: 'start' }, scroll: IV }),
    P('Text', 'Scroll read', { trigger: 'scrub', split: 'words', from: { opacity: 0.15 }, to: { opacity: 1 }, dur: 0.4, ease: 'linear', stagger: { each: 0.25, from: 'start' }, scroll: { start: 80, end: 35 } }, 'Words light up as you scroll past'),
    P('Text', 'Center out', { trigger: 'inview', split: 'chars', mask: true, from: { y: 110 }, to: { y: 0 }, yu: '%', dur: 0.9, ease: E.expo, stagger: { each: 0.035, from: 'center' }, scroll: IV }),

    P('Scroll', 'Parallax', { trigger: 'scrub', from: { y: 80 }, to: { y: -80 }, dur: 1, ease: 'linear', scroll: { start: 100, end: 0 } }, 'Drifts against the scroll direction'),
    P('Scroll', 'Scale on scroll', { trigger: 'scrub', from: { scale: 0.8 }, to: { scale: 1 }, dur: 1, ease: 'linear', scroll: { start: 100, end: 40 } }),
    P('Scroll', 'Zoom through', { trigger: 'scrub', from: { scale: 1 }, to: { scale: 1.35 }, dur: 1, ease: 'linear', scroll: { start: 60, end: -20 } }),
    P('Scroll', 'Rotate on scroll', { trigger: 'scrub', from: { rotate: -12 }, to: { rotate: 12 }, dur: 1, ease: 'linear', scroll: { start: 100, end: 0 } }),
    P('Scroll', 'Horizontal drift', { trigger: 'scrub', from: { x: -120 }, to: { x: 120 }, dur: 1, ease: 'linear', scroll: { start: 100, end: 0 } }),
    P('Scroll', 'Clip expand', { trigger: 'scrub', from: { clipL: 18, clipR: 18, clipT: 12, clipB: 12 }, to: { clipL: 0, clipR: 0, clipT: 0, clipB: 0 }, dur: 1, ease: 'linear', scroll: { start: 95, end: 35 } }, 'A frame that opens to full bleed'),
    P('Scroll', 'Fade out on exit', { trigger: 'scrub', from: { opacity: 1, y: 0 }, to: { opacity: 0, y: -60 }, dur: 1, ease: 'linear', scroll: { start: 20, end: -10 } }),
    P('Scroll', 'Smooth lag', { trigger: 'scrub', from: { y: 120 }, to: { y: -120 }, dur: 1, ease: 'linear', scroll: { start: 100, end: 0, smooth: 0.9 } }, 'Parallax with inertia'),

    P('3D', 'Flip in X', { trigger: 'inview', from: { rotateX: -80, opacity: 0, y: 40 }, to: { rotateX: 0, opacity: 1, y: 0 }, persp: 900, origin: '50% 100%', dur: 1.1, ease: E.expo, scroll: IV }),
    P('3D', 'Flip in Y', { trigger: 'inview', from: { rotateY: 75, opacity: 0 }, to: { rotateY: 0, opacity: 1 }, persp: 900, dur: 1.1, ease: E.expo, scroll: IV }),
    P('3D', 'Door swing', { trigger: 'inview', from: { rotateY: -100, opacity: 0 }, to: { rotateY: 0, opacity: 1 }, persp: 1000, origin: '0% 50%', dur: 1.2, ease: E.expo, scroll: IV }),
    P('3D', 'Fold up on scroll', { trigger: 'scrub', from: { rotateX: 55, scale: 0.86, opacity: 0.4 }, to: { rotateX: 0, scale: 1, opacity: 1 }, persp: 1100, origin: '50% 100%', dur: 1, ease: 'linear', scroll: { start: 100, end: 45 } }),
    P('3D', 'Depth push', { trigger: 'inview', from: { z: -400, opacity: 0 }, to: { z: 0, opacity: 1 }, persp: 800, dur: 1.2, ease: E.expo, scroll: IV }),
    P('3D', 'Tilt with pointer', { kind: 'mouse', trigger: 'hover', mouse: { mode: 'tilt', max: 14, smooth: 0.86 }, persp: 800 }, 'The element leans toward the cursor'),
    P('3D', 'Orbit loop', { trigger: 'loop', from: { rotateY: -24, rotateX: 8 }, to: { rotateY: 24, rotateX: -8 }, persp: 900, dur: 3.2, ease: E.sine, alt: true }),
    P('3D', 'Card flip', { trigger: 'click', from: { rotateY: 0 }, to: { rotateY: 180 }, persp: 1000, dur: 0.9, ease: E.io }),

    P('Hover', 'Lift', { trigger: 'hover', from: { y: 0, scale: 1 }, to: { y: -8, scale: 1.02 }, dur: 0.45, ease: E.expo }),
    P('Hover', 'Grow', { trigger: 'hover', from: { scale: 1 }, to: { scale: 1.08 }, dur: 0.5, ease: E.back }),
    P('Hover', 'Magnetic', { kind: 'mouse', trigger: 'hover', mouse: { mode: 'magnetic', dist: 18, smooth: 0.82 } }, 'Pulls toward the cursor, springs back on leave'),
    P('Hover', 'Skew', { trigger: 'hover', from: { skewX: 0 }, to: { skewX: -8 }, dur: 0.4, ease: E.expo }),
    P('Hover', 'Dim', { trigger: 'hover', from: { opacity: 1 }, to: { opacity: 0.55 }, dur: 0.3, ease: E.quart }),
    P('Hover', 'Pointer parallax', { kind: 'mouse', trigger: 'hover', mouse: { mode: 'parallax', dist: 30, smooth: 0.9 } }, 'Shifts with the cursor anywhere on the page'),

    P('Loop', 'Float', { trigger: 'loop', from: { y: -10 }, to: { y: 10 }, dur: 2.4, ease: E.sine, alt: true }),
    P('Loop', 'Spin', { trigger: 'loop', from: { rotate: 0 }, to: { rotate: 360 }, dur: 8, ease: 'linear', alt: false }),
    P('Loop', 'Pulse', { trigger: 'loop', from: { scale: 1, opacity: 1 }, to: { scale: 1.08, opacity: 0.7 }, dur: 1.2, ease: E.sine, alt: true }),
    P('Loop', 'Wiggle', { trigger: 'loop', from: { rotate: -4 }, to: { rotate: 4 }, dur: 0.5, ease: E.sine, alt: true }),
    P('Loop', 'Marquee', { kind: 'marquee', trigger: 'loop', dur: 16 }, 'Endless horizontal ticker made from the element\u2019s children'),

    P('Click', 'Pop', { trigger: 'click', from: { scale: 1 }, to: { scale: 0.92 }, dur: 0.25, ease: E.back }),
    P('Click', 'Toggle rotate', { trigger: 'click', from: { rotate: 0 }, to: { rotate: 45 }, dur: 0.5, ease: E.io }),
    P('Click', 'Expand clip', { trigger: 'click', from: { clipB: 70 }, to: { clipB: 0 }, dur: 0.8, ease: E.io }),

    P('Mouse', 'Follow X', { trigger: 'mousemove', from: { x: -40 }, to: { x: 40 }, dur: 1, ease: 'linear', move: { axis: 'x', area: 'page', smooth: 0.88 } }, 'Slides left and right with the pointer'),
    P('Mouse', 'Follow Y', { trigger: 'mousemove', from: { y: -30 }, to: { y: 30 }, dur: 1, ease: 'linear', move: { axis: 'y', area: 'page', smooth: 0.88 } }, 'Slides up and down with the pointer'),
    P('Mouse', 'Proximity grow', { trigger: 'mousemove', from: { scale: 1 }, to: { scale: 1.25 }, dur: 1, ease: 'linear', move: { axis: 'near', radius: 260, smooth: 0.8 } }, 'Grows as the pointer gets closer'),
    P('Mouse', 'Proximity reveal', { trigger: 'mousemove', from: { opacity: 0.25, blur: 6 }, to: { opacity: 1, blur: 0 }, dur: 1, ease: 'linear', move: { axis: 'near', radius: 320, smooth: 0.8 } }, 'Sharpens as the pointer gets closer'),
    P('Mouse', 'Scrub across', { trigger: 'mousemove', from: { clipR: 100 }, to: { clipR: 0 }, dur: 1, ease: 'linear', move: { axis: 'x', area: 'element', smooth: 0.6 } }, 'Wipes open as the pointer crosses the element'),
    P('Mouse', 'Turn with pointer', { trigger: 'mousemove', from: { rotateY: -28 }, to: { rotateY: 28 }, persp: 900, dur: 1, ease: 'linear', move: { axis: 'x', area: 'page', smooth: 0.9 } }),

    P('Events', 'Popover pop', { trigger: 'popover', from: { opacity: 0, y: 12, scale: 0.94 }, to: { opacity: 1, y: 0, scale: 1 }, dur: 0.35, ease: E.back, origin: '50% 0%' }, 'Plays when the popover opens'),
    P('Events', 'Modal rise', { trigger: 'modal', from: { opacity: 0, y: 40, scale: 0.96 }, to: { opacity: 1, y: 0, scale: 1 }, dur: 0.55, ease: E.expo }, 'Plays when the dialog opens'),
    P('Events', 'Modal curtain', { trigger: 'modal', from: { clipB: 100 }, to: { clipB: 0 }, dur: 0.7, ease: E.io }, 'Unrolls the dialog from the top'),
    P('Events', 'On event: pulse', { trigger: 'event', event: { name: 'ms:play', mode: 'play' }, from: { scale: 1 }, to: { scale: 1.12 }, dur: 0.35, ease: E.back }, 'Plays each time the page dispatches the event'),
    P('Events', 'On event: toggle', { trigger: 'event', event: { name: 'ms:toggle', mode: 'toggle' }, from: { opacity: 0, y: 24 }, to: { opacity: 1, y: 0 }, dur: 0.6, ease: E.expo }, 'Forward on one event, back on the next'),

    P('Special', 'Count up', { kind: 'counter', trigger: 'inview', dur: 1.8, fromN: 0, scroll: IV }, 'Counts from zero to the number in the element'),
    P('Special', 'Draw stroke', { trigger: 'inview', draw: true, dur: 1.6, ease: E.io, scroll: IV }, 'Draws an SVG path, line or circle outline')
  ];
  MS.CATS = ['Reveal', 'Text', 'Scroll', '3D', 'Hover', 'Mouse', 'Click', 'Events', 'Loop', 'Special'];

  MS.describe = function (m) {
    var tail = m.link ? ' · linked' : '';
    if (m.kind === 'mouse') return 'Pointer ' + ((m.mouse && m.mouse.mode) || 'tilt') + tail;
    if (m.kind === 'marquee') return 'Marquee loop';
    if (m.kind === 'counter') return 'Count up';
    var t = MS.TRIGGERS.find(function (x) { return x.k === m.trigger; });
    return (t ? t.label : 'Load') + (m.trigger === 'event' && m.event && m.event.name ? ' “' + m.event.name + '”' : '') + (m.split && m.split !== 'none' ? ' · ' + m.split : '') + (m.scope === 'children' ? ' · children' : '') + tail;
  };

  /* a stand-in element for previews, shaped like the kind of element the motion was made for */
  MS.thumb = function (kind, text) {
    var h = MS.h, k = text ? 'Heading' : kind || 'Shape', inner;
    if (k === 'Heading') inner = h('span.t-head', { text: 'Motion' });
    else if (k === 'Text' || k === 'Link' || k === 'List item') inner = h('span.t-text', null, h('i'), h('i'), h('i'));
    else if (k === 'Button' || k === 'Form') inner = h('span.t-btn', { text: 'Button' });
    else if (k === 'Image' || k === 'Video' || k === 'Canvas') inner = h('span.t-img');
    else if (k === 'Card' || k === 'Section' || k === 'Container' || k === 'List' || k === 'Navigation') inner = h('span.t-card', null, h('i'), h('i'), h('i'));
    else if (k === 'Icon' || k === 'SVG path') inner = h('span.t-icon');
    else inner = h('span.t-box');
    inner.classList.add('t');
    return inner;
  };
  /* run a motion inside a preview box with the real runtime */
  MS.previewIn = function (box, m) {
    var mm = JSON.parse(JSON.stringify(m)), api;
    mm.id = 'p'; mm.sel = mm.scope === 'children' || mm.kind === 'marquee' ? '.t' : '.t';
    if (mm.scope === 'children' && !box.querySelector('.t i')) mm.scope = 'one';
    if (mm.kind === 'marquee') return { play: function () {}, stop: function () {} };
    try { api = MS.MXRuntime({ motions: [mm], snips: [] }, { root: box, preview: true }); } catch (e) { return { play: function () {}, stop: function () {} }; }
    var rest = /^(hover|click|loop|mousemove|event)$/.test(mm.trigger) || mm.kind ? 0 : 1;
    api.seek('p', rest);
    return { play: function () { api.play('p'); }, stop: function () { api.seek('p', rest); }, off: function () { api.sync([]); } };
  };
})(window);
