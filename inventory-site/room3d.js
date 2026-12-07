/* "Look around": a read-only 3D model of a room, built from its room file (the shell: windows, doors, built-ins that are not storage).
 * Everything that is storage comes from the room file's positions.
 * Only loaded when somebody opens the tab; three.js is fetched then and not before.
 *
 * Room3D.has(shell)           -> true when a room file has a shell
 *   ctx.shell = the room file's shell: { windows, doors, counters, extras, views }
 * Room3D.show(host, ctx)      -> { setSelected(code), destroy() }
 *   ctx = { room, dims: {w, d} metres, tops: [places on the map], elevOf(l): [from floor %, height %], colourOf(l): '#hex',
 *           info(l): [title, subtitle], rootOf(l): the top-level thing a block belongs to (hover, tap and the tooltip work on that), onPick(code), selected: code, wallH: metres }
 */
(function () {
  'use strict';
  const SRC = ['https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.min.js', 'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js'];
  const SRI = { 0: 'sha384-CI3ELBVUz9XQO+97x6nwMDPosPR5XvsxW2ua7N1Xeygeh1IxtgqtCkGfQY9WWdHu', 1: 'sha384-wagZhIFgY4hD+7awjQjR4e2E294y6J2HSnd8eTNc15ZubTeQeVRZwhQJ+W6hnBsf' };   // the scripts must be byte-for-byte these
  let loading = null;
  function loadLibs() {
    if (window.THREE && window.THREE.OrbitControls) return Promise.resolve();
    if (loading) return loading;
    function one(src, i) { return new Promise(function (ok, no) { const s = document.createElement('script'); s.src = src; s.integrity = SRI[i]; s.crossOrigin = 'anonymous'; s.onload = ok; s.onerror = function () { no(new Error('Could not load ' + src)); }; document.head.appendChild(s); }); }
    loading = one(SRC[0], 0).then(function () { return one(SRC[1], 1); }).catch(function (e) { loading = null; throw e; });
    return loading;
  }
  // A room has a 3D model when its room file has a shell (the walls' windows and doors, counters, extras, camera views).
  function has(shell) { return !!(shell && typeof shell === 'object'); }
  function viewsOf(scn, W, D) {
    if (scn.views && Object.keys(scn.views).length) return scn.views;
    return { aerial: { label: 'Aerial', pos: [-W * 0.35, W * 0.65, D * 1.5], at: [W / 2, 0.6, D / 2] }, top: { label: 'Top-down', pos: [W / 2, Math.max(W, D) * 1.6, D / 2 + 0.02], at: [W / 2, 0, D / 2] } };
  }

  function show(host, ctx) {
    const scn = ctx.shell || {};
    let dead = false, api = { setSelected: function () {}, destroy: function () { dead = true; } };
    host.innerHTML = '<div class="r3-load">Loading the 3D model…</div>';
    loadLibs().then(function () { if (!dead) build(); }).catch(function () { host.innerHTML = '<div class="r3-load">The 3D library could not be loaded. Check your connection and reopen this tab.</div>'; });
    function build() {
      const THREE = window.THREE, W = ctx.dims.w, D = ctx.dims.d, H = ctx.wallH || 2.7;
      host.innerHTML = '<div class="r3-bar"></div><div class="r3-stage"><div class="r3-tip" hidden></div></div>';
      const bar = host.firstChild, stage = host.children[1], tip = stage.firstChild;
      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      stage.insertBefore(renderer.domElement, stage.firstChild);
      const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(42, 1, 0.1, 80);
      // pinch zooms (a finger pinch, or a trackpad pinch which arrives as ctrl + wheel); a plain scroll wheel does nothing here and scrolls the page instead
      renderer.domElement.addEventListener('wheel', function (ev) { if (!ev.ctrlKey) ev.stopImmediatePropagation(); }, { passive: true });
      renderer.domElement.setAttribute('role', 'img'); renderer.domElement.setAttribute('aria-label', '3D model of ' + (ctx.room || 'the room') + '. Everything in it is also listed below.'); renderer.domElement.tabIndex = -1;
      // Touch: one finger scrolls the page (it never moves the model); two fingers pinch to zoom and drag to turn the model.
      // These listeners come first and keep OrbitControls' own touch handling from ever seeing a touch.
      (function () {
        const el = renderer.domElement; let pin = null;
        const pos = function (ev) { const a = ev.touches[0], b = ev.touches[1]; return { d: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)), x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 }; };
        el.addEventListener('touchstart', function (ev) { ev.stopImmediatePropagation(); if (ev.touches.length >= 2) { pin = pos(ev); camGoal = null; goal = null; } else pin = null; }, { passive: true });
        el.addEventListener('touchmove', function (ev) {
          ev.stopImmediatePropagation();
          if (ev.touches.length < 2 || !pin) return;   // a single finger: let the page scroll
          ev.preventDefault();
          const p = pos(ev), h = Math.max(1, el.clientHeight), off = camera.position.clone().sub(controls.target), sph = new THREE.Spherical().setFromVector3(off);
          sph.theta -= 2 * Math.PI * (p.x - pin.x) / h;
          sph.phi = Math.min(controls.maxPolarAngle, Math.max(0.05, sph.phi - 2 * Math.PI * (p.y - pin.y) / h));
          sph.radius = Math.min(controls.maxDistance, Math.max(controls.minDistance, sph.radius * pin.d / p.d));
          off.setFromSpherical(sph); camera.position.copy(controls.target).add(off); controls.update(); pin = p;
        }, { passive: false });
        const end = function (ev) { ev.stopImmediatePropagation(); pin = ev.touches.length >= 2 ? pos(ev) : null; };
        el.addEventListener('touchend', end, { passive: true }); el.addEventListener('touchcancel', end, { passive: true });
      })();
      const controls = new THREE.OrbitControls(camera, renderer.domElement);
      controls.enableZoom = true; controls.zoomSpeed = 0.9; controls.enableDamping = !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); controls.dampingFactor = 0.09; controls.maxPolarAngle = Math.PI / 2 - 0.02; controls.minDistance = 1.2; controls.maxDistance = 24;
      scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8a96, 0.85));
      const sun = new THREE.DirectionalLight(0xffffff, 0.65); sun.position.set(-W * 0.4, 9, D * 0.5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
      const sc = sun.shadow.camera; sc.left = -W * 0.9; sc.right = W * 0.9; sc.top = D * 1.2; sc.bottom = -D * 1.2; sc.near = 1; sc.far = 32; sun.shadow.bias = -0.0006;
      sun.target.position.set(W / 2, 0, D / 2); scene.add(sun, sun.target);

      const mats = {};
      function mat(c, o) { const k = c + (o ? JSON.stringify(o) : ''); return mats[k] || (mats[k] = new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.8, metalness: 0 }, o || {}))); }
      function box(r, y, m) { const me = new THREE.Mesh(new THREE.BoxGeometry(r[2] - r[0], y[1] - y[0], r[3] - r[1]), m); me.position.set((r[0] + r[2]) / 2, (y[0] + y[1]) / 2, (r[1] + r[3]) / 2); me.castShadow = true; me.receiveShadow = true; return me; }
      function woodTex() {
        const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
        g.fillStyle = '#b89a78'; g.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 90; i++) { g.strokeStyle = 'rgba(' + (i % 2 ? '110,80,50' : '230,205,170') + ',' + (0.08 + Math.random() * 0.12) + ')'; g.lineWidth = 1 + Math.random() * 2; const x = Math.random() * 256; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (Math.random() - 0.5) * 10, 256); g.stroke(); }
        const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
      }
      const woodMap = woodTex(), LINE = new THREE.LineBasicMaterial({ color: 0x3b2f2a, transparent: true, opacity: 0.55 });
      function edges(me) { me.add(new THREE.LineSegments(new THREE.EdgesGeometry(me.geometry), LINE)); }
      function seams(g, r, y, face, n) {
        const along = (face === 'W' || face === 'E') ? r[3] - r[1] : r[2] - r[0], gm = mat('#7d7480');
        for (let i = 1; i < n; i++) {
          const f = i / n, t = 0.006, u = along * f;
          const rr = face === 'N' ? [r[0] + u - t, r[1] - 0.004, r[0] + u + t, r[1] + 0.004] : face === 'S' ? [r[0] + u - t, r[3] - 0.004, r[0] + u + t, r[3] + 0.004] :
                     face === 'W' ? [r[0] - 0.004, r[1] + u - t, r[0] + 0.004, r[1] + u + t] : [r[2] - 0.004, r[1] + u - t, r[2] + 0.004, r[1] + u + t];
          const s = box(rr, [y[0] + 0.01, y[1] - 0.01], gm); s.castShadow = false; g.add(s);
        }
      }

      function slots(g, r, y, face, n) {   // vent slots on each door: 5 dark horizontal slits (shell.cabinets[code] = { doors, vent })
        const along = (face === 'W' || face === 'E') ? r[3] - r[1] : r[2] - r[0], sm = mat('#3b3740'), dw = along / n, hh = y[1] - y[0];
        for (let i = 0; i < n; i++) for (let k = 0; k < 5; k++) {
          const a = i * dw + dw * 0.14, b = (i + 1) * dw - dw * 0.14, z = y[0] + hh * (0.14 + k * 0.14);
          const rr = face === 'N' ? [r[0] + a, r[1] - 0.006, r[0] + b, r[1] + 0.006] : face === 'S' ? [r[0] + a, r[3] - 0.006, r[0] + b, r[3] + 0.006] :
                     face === 'W' ? [r[0] - 0.006, r[1] + a, r[0] + 0.006, r[1] + b] : [r[2] - 0.006, r[1] + a, r[2] + 0.006, r[1] + b];
          const sl = box(rr, [z, z + 0.014], sm); sl.castShadow = false; g.add(sl);
        }
      }

      const nt = scn.notch || null;   // { x0, x1, z0, z1 } metres: a corner of the rectangle that is not part of the room (an L-shaped room)
      // ---- what the map holds ----
      const groups = [];
      const tops = ctx.tops.filter(function (l) { return l.map; });
      tops.forEach(function (l) {
        const m = l.map, r = [m[0] * W / 100, m[1] * D / 100, (m[0] + m[2]) * W / 100, (m[1] + m[3]) * D / 100];
        const nm = l.name || '', ic = ctx.icon(l), ev = ctx.elevOf(l), explicit = !(ev[0] === 0 && ev[1] === 100);
        let y = [ev[0] * H / 100, (ev[0] + ev[1]) * H / 100];
        const g = new THREE.Group(), mains = [], w = r[2] - r[0], d = r[3] - r[1], cx = (r[0] + r[2]) / 2, cz = (r[1] + r[3]) / 2;
        function main(me, nat) { g.add(me); mains.push(me); me.userData.nat = nat; }
        const owner = ctx.colourOf(l) || '#cfc7cf';
        let kind = 'cab';
        if (/\b(pillar|column)\b/i.test(nm)) kind = 'pillar';
        else if (/hammock/i.test(nm)) kind = 'hammock';
        else if (/white ?board/i.test(nm)) kind = 'wboard';
        else if (/bean ?bag/i.test(nm)) kind = 'beanbag';
        else if (/\bpouf\b|ottoman/i.test(nm)) kind = 'pouf';
        else if (/stretcher|\bcots?\b|camp bed/i.test(nm)) kind = 'cot';
        else if (/\bflat\b|futon/i.test(nm)) kind = 'bed';
        else if (/\bchairs?\b|\bstools?\b/i.test(nm) && ic !== 'sofa') kind = 'chair';
        else if (/ping[- ]?pong|table tennis table/i.test(nm)) kind = 'pingpong';
        else if (ic === 'sofa') kind = /l[- ]?shaped|corner sofa|chaise/i.test(nm) ? 'lsofa' : 'sofa'; else if (ic === 'fridge') kind = 'fridge'; else if (ic === 'tv') kind = 'tv';
        else if (ic === 'shelf') kind = 'shelf';
        else if (ic === 'game') kind = /pool|billiard/i.test(nm) ? 'pool' : 'foos';
        else if (/cue/i.test(nm)) kind = 'rack';
        else if (/counter ?top|worktop/i.test(nm)) kind = 'top';
        else if (ic === 'table' || /\btable\b|\bdesk\b/i.test(nm)) kind = 'table';
        else if (!l.stack && !explicit && ic !== 'cabinet' && ic !== 'locker') kind = 'block';
        if (!explicit) {   // nothing recorded about height: a sensible one for what it is
          const def = { pillar: [0, H], sofa: [0, 0.85], lsofa: [0, 0.85], hammock: [0, 0.95], fridge: [0, 1.8], tv: [1.2, 1.9], shelf: [0, 1.5], pool: [0, 0.8], foos: [0, 0.9], pingpong: [0, 0.76], rack: [0, 1.0], top: [0.87, 0.91], table: [0, 0.75], cab: [0, 0.87], block: [0, 0.6], beanbag: [0, 0.6], pouf: [0, 0.42], chair: [0, 0.92], wboard: [0.9, 1.9], cot: [0, 0.22], bed: [0, 0.42] }[kind];
          y = def.slice();
        }
        const h = y[1] - y[0];
        let face = 'N'; {
          const dl = []; if (nt) {   // an L-shaped room: the inner walls of the cut-out corner count too, and come first
            const e = 0.01;
            if (nt.x1 >= W - e && nt.x0 > e && (nt.x0 - r[2]) > -0.05) dl.push(['W', (nt.x0 - r[2]) / W * 100]);
            if (nt.x0 <= e && nt.x1 < W - e && (r[0] - nt.x1) > -0.05) dl.push(['E', (r[0] - nt.x1) / W * 100]);
            if (nt.z1 >= D - e && nt.z0 > e && (nt.z0 - r[3]) > -0.05) dl.push(['N', (nt.z0 - r[3]) / D * 100]);
            if (nt.z0 <= e && nt.z1 < D - e && (r[1] - nt.z1) > -0.05) dl.push(['S', (r[1] - nt.z1) / D * 100]);
          }
          dl.push(['E', m[0]], ['W', 100 - (m[0] + m[2])], ['S', m[1]], ['N', 100 - (m[1] + m[3])]);
          let best = dl[0]; dl.forEach(function (c) { if (c[1] < best[1] - 1e-9) best = c; }); face = best[0];
        }
        if (kind === 'cab') {
          const wood = l.stack && ((l.map[0] + l.map[2]) >= 99 || scn.wood), glass = /glass/i.test(nm);   // scn.wood: a room whose whole cabinet wall is wood (Fleming)
          if (wood) {
            const me = box(r, y, glass ? mat('#9fb4bf', { transparent: true, opacity: 0.45, roughness: 0.15 }) : new THREE.MeshStandardMaterial({ map: woodMap.clone(), roughness: 0.75 }));
            if (!glass) { me.material.map.needsUpdate = true; me.material.map.repeat.set(1, Math.max(1, h / 1.1)); }
            g.add(me); if (!glass) { mains.push(me); me.userData.nat = 'wood'; } edges(me);
            if (glass) { [0.25, 0.55, 0.85, 1.15].forEach(function (k) { const b = box([r[0] + 0.02, r[1] + 0.03, r[2] - 0.02, r[3] - 0.03], [y[0] + k - 0.01, y[0] + k + 0.01], mat('#d9d2c8')); b.castShadow = false; g.add(b); }); }
          } else {
            const me2 = box(r, y, mat('#c9c6ca')); main(me2, '#c9c6ca'); edges(me2); { const cfg = (scn.cabinets || {})[l.code] || {}, fc = cfg.face || face, len = (fc === 'W' || fc === 'E' ? d : w), nd = cfg.doors || Math.max(len < 0.7 ? 1 : 2, Math.round(len / 0.6));   // cfg.face: the wall it stands against, when a corner makes it ambiguous
              seams(g, r, y, fc, nd); if (cfg.vent) slots(g, r, y, fc, nd);
              (cfg.more || []).forEach(function (q) { const b = box([q[0] * W / 100, q[1] * D / 100, (q[0] + q[2]) * W / 100, (q[1] + q[3]) * D / 100], y, mat('#c9c6ca')); main(b, '#c9c6ca'); edges(b); }); }   // cfg.more: extra rectangles [x%, y%, w%, d%] in the same piece, so one fixture can be L-shaped
          }
        } else if (kind === 'top') {
          const tp = box(r, y, mat('#fbfbfb', { roughness: 0.45 })); main(tp, '#fbfbfb');
          const bs = box([r[0] + 0.55, r[1] + 0.25, r[0] + 1.5, r[1] + 0.8], [y[1] - 0.004, y[1] + 0.004], mat('#6d7077', { metalness: 0.5, roughness: 0.4 })); bs.castShadow = false; g.add(bs);
          const tap = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.28, 8), mat('#c9ccd2', { metalness: 0.8, roughness: 0.25 })); tap.position.set(r[0] + 1.0, y[1] + 0.14, r[1] + 0.1); g.add(tap);
        } else if (kind === 'sofa' || kind === 'lsofa') {
          // The back sits against the nearest wall (within 0.6 m), else the north side as before; "facing east" etc. in the name overrides.
          const fm = /facing (north|east|south|west)/i.exec(nm);
          let bk = 'N';
          if (fm) bk = { north: 'S', east: 'W', south: 'N', west: 'E' }[fm[1].toLowerCase()];
          else { const dw = [['W', r[0]], ['E', W - r[2]], ['N', r[1]], ['S', D - r[3]]]; let bw = dw[2]; dw.forEach(function (c) { if (c[1] < bw[1] - 1e-9) bw = c; }); if (bw[1] <= 0.6) bk = bw[0]; else if (d > w * 1.2) bk = (r[0] + r[2]) / 2 > W / 2 ? 'W' : 'E'; }
          const ns = bk === 'N' || bk === 'S', L = ns ? w : d, Dp = ns ? d : w;
          function lr(a0, a1, b0, b1) {   // a runs along the back, b out from it
            return bk === 'N' ? [r[0] + a0, r[1] + b0, r[0] + a1, r[1] + b1] : bk === 'S' ? [r[0] + a0, r[3] - b1, r[0] + a1, r[3] - b0] :
                   bk === 'W' ? [r[0] + b0, r[1] + a0, r[0] + b1, r[1] + a1] : [r[2] - b1, r[1] + a0, r[2] - b0, r[1] + a1];
          }
          const leather = (/leather/i.test(nm) || (kind === 'sofa' && /black (couch|sofa)/i.test(nm))), fabric = kind === 'lsofa' || /fabric|dark/i.test(nm);
          const maroon = /maroon|burgundy/i.test(nm), sage = /sofa bed|sage/i.test(nm), cream = /cream|ivory/i.test(nm), brown = /brown/i.test(nm), pal = brown ? { fr: '#3a2218', arm: '#42281c', cu: '#4d3023' } : cream ? { fr: '#e9e2d2', arm: '#efe9db', cu: '#f4efe3' } : maroon ? { fr: '#3b2026', arm: '#43252c', cu: '#4f2c34' } : sage ? { fr: '#9db0ae', arm: '#a8bbb9', cu: '#b6c7c5' } : leather ? { fr: '#1b1b1e', arm: '#212125', cu: '#2b2b30' } : fabric ? { fr: '#2d2e33', arm: '#35363c', cu: '#3f4047' } : { fr: '#5d5e66', arm: '#686972', cu: '#76777f' };
          const mo = (leather || maroon || cream) ? { roughness: 0.32, metalness: 0.05 } : { roughness: 0.9 };
          function part(rc, a, b, col) { const me = box(rc, [y[0] + a, y[0] + b], mat(col, mo)); main(me, col); return me; }
          const top = Math.min(0.85, y[1] - y[0]), am = Math.min(0.15, L * 0.12), seatD = kind === 'lsofa' ? Math.min(0.95, Dp * 0.55) : Dp;
          const chW = kind === 'lsofa' ? Math.min(0.95, L * 0.42) : 0, chMax = (bk === 'N' || bk === 'E') !== /chaise (on the )?right|right[- ]?chaise/i.test(nm);   // the chaise is on the sitter's left unless the name says right
          const c0 = chMax ? L - chW : 0, c1 = chMax ? L : chW;
          part(lr(0, L, 0, seatD), 0.06, 0.3, pal.fr);                                     // base
          if (chW) part(lr(c0, c1, seatD, Dp), 0.06, 0.3, pal.fr);                            // chaise base
          part(lr(0, L, 0, 0.2), 0.3, top, pal.fr);                                         // back frame
          if (!chW) { part(lr(0, am, 0, seatD), 0.3, 0.62, pal.arm); part(lr(L - am, L, 0, seatD), 0.3, 0.62, pal.arm); }   // arms (a chaise sofa has one, at the far end)
          else part(lr(chMax ? 0 : L - am, chMax ? am : L, 0, seatD), 0.3, 0.62, pal.arm);
          const s0 = (chW && !chMax) ? chW : am, s1 = (chW && chMax) ? L - chW : L - am, run = s1 - s0, n = Math.max(1, Math.round(run / 0.7)), cw = run / n;
          for (let q = 0; q < n; q++) {
            const u0 = s0 + q * cw + 0.006, u1 = s0 + (q + 1) * cw - 0.006;
            part(lr(u0, u1, 0.2, seatD), 0.3, 0.45, pal.cu);                                   // seat cushion
            part(lr(u0, u1, 0.17, 0.36), 0.45, top - 0.03, pal.cu);                            // back cushion
          }
          if (chW) { part(lr(c0 + 0.006, c1 - 0.006, seatD, Dp), 0.3, 0.45, pal.cu); part(lr(c0 + 0.006, c1 - 0.006, 0.2, seatD), 0.3, 0.45, pal.cu); part(lr(c0 + 0.006, c1 - 0.006, 0.17, 0.36), 0.45, top - 0.03, pal.cu); }
        } else if (kind === 'beanbag') {
          const bc = /black/i.test(nm) ? '#2a2a2e' : /red|crimson/i.test(nm) ? '#a3122f' : /teal|turquoise/i.test(nm) ? '#1f9a93' : /grey|gray/i.test(nm) ? '#6b6b70' : /orange/i.test(nm) ? '#d9661f' : /brown/i.test(nm) ? '#5a3a2a' : /blue/i.test(nm) ? '#4f6f94' : '#d6cdb8';
          const rx = w / 2, rz = d / 2, hh = Math.max(0.4, Math.min(0.7, Math.min(w, d) * 0.62));
          const bag = new THREE.Mesh(new THREE.SphereGeometry(1, 30, 20), mat(bc, { roughness: 0.62 }));
          bag.scale.set(rx, hh * 0.62, rz); bag.position.set(cx, hh * 0.38, cz); bag.castShadow = true; bag.receiveShadow = true; main(bag, bc);
          const lobe = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), mat(bc, { roughness: 0.62 }));   // the slumped top
          lobe.scale.set(rx * 0.55, hh * 0.3, rz * 0.5); lobe.position.set(cx - rx * 0.18, hh * 0.76, cz + rz * 0.12); lobe.castShadow = true; main(lobe, bc);
        } else if (kind === 'bed') {
          // a sofa bed folded flat (or a futon): four low legs, a frame and a flat tufted mattress
          const bc = /black/i.test(nm) ? '#2a2a2e' : /beige|cream/i.test(nm) ? '#cfc6b4' : '#6d6e75', FR = '#18181b';
          [[0.04, 0.04], [r[2] - r[0] - 0.08, 0.04], [0.04, r[3] - r[1] - 0.08], [r[2] - r[0] - 0.08, r[3] - r[1] - 0.08]].forEach(function (o) { main(box([r[0] + o[0], r[1] + o[1], r[0] + o[0] + 0.04, r[1] + o[1] + 0.04], [0, 0.16], mat(FR)), FR); });
          main(box([r[0] + 0.01, r[1] + 0.01, r[2] - 0.01, r[3] - 0.01], [0.16, 0.24], mat(FR, { roughness: 0.7 })), FR);
          main(box([r[0] + 0.02, r[1] + 0.02, r[2] - 0.02, r[3] - 0.02], [0.24, 0.4], mat(bc, { roughness: 0.92 })), bc);
          const wd = r[2] - r[0], dp = r[3] - r[1], nx = Math.max(2, Math.round(wd / 0.6)), nz = Math.max(1, Math.round(dp / 0.6));
          for (let i = 1; i < nx; i++) main(box([r[0] + 0.02 + (wd - 0.04) * i / nx - 0.004, r[1] + 0.02, r[0] + 0.02 + (wd - 0.04) * i / nx + 0.004, r[3] - 0.02], [0.395, 0.405], mat('#000000', { transparent: true, opacity: 0.3 })), bc);   // tufting seams
          for (let j = 1; j < nz; j++) main(box([r[0] + 0.02, r[1] + 0.02 + (dp - 0.04) * j / nz - 0.004, r[2] - 0.02, r[1] + 0.02 + (dp - 0.04) * j / nz + 0.004], [0.395, 0.405], mat('#000000', { transparent: true, opacity: 0.3 })), bc);
        } else if (kind === 'cot') {
          // folding camp cot: a taut fabric sheet on a low black frame with a leg pair every ~0.4 m
          const cc = /black|grey|gray/i.test(nm) ? '#34353a' : '#1f7f8c', along = (r[2] - r[0]) >= (r[3] - r[1]) ? 'x' : 'z', FR = '#18181b';
          main(box([r[0] + 0.01, r[1] + 0.01, r[2] - 0.01, r[3] - 0.01], [0.17, 0.195], mat(cc, { roughness: 0.95 })), cc);
          if (along === 'z') {
            main(box([r[0] + 0.01, r[1] + 0.01, r[0] + 0.04, r[3] - 0.01], [0.15, 0.17], mat(FR)), FR); main(box([r[2] - 0.04, r[1] + 0.01, r[2] - 0.01, r[3] - 0.01], [0.15, 0.17], mat(FR)), FR);
            const n = Math.max(2, Math.round((r[3] - r[1]) / 0.4));
            for (let i = 0; i < n; i++) { const zz = r[1] + 0.08 + (r[3] - r[1] - 0.16) * i / (n - 1); main(box([r[0] + 0.03, zz - 0.015, r[0] + 0.06, zz + 0.015], [0, 0.17], mat(FR)), FR); main(box([r[2] - 0.06, zz - 0.015, r[2] - 0.03, zz + 0.015], [0, 0.17], mat(FR)), FR); }
          } else {
            main(box([r[0] + 0.01, r[1] + 0.01, r[2] - 0.01, r[1] + 0.04], [0.15, 0.17], mat(FR)), FR); main(box([r[0] + 0.01, r[3] - 0.04, r[2] - 0.01, r[3] - 0.01], [0.15, 0.17], mat(FR)), FR);
            const n = Math.max(2, Math.round((r[2] - r[0]) / 0.4));
            for (let i = 0; i < n; i++) { const xx = r[0] + 0.08 + (r[2] - r[0] - 0.16) * i / (n - 1); main(box([xx - 0.015, r[1] + 0.03, xx + 0.015, r[1] + 0.06], [0, 0.17], mat(FR)), FR); main(box([xx - 0.015, r[3] - 0.06, xx + 0.015, r[3] - 0.03], [0, 0.17], mat(FR)), FR); }
          }
        } else if (kind === 'pouf') {
          const pc = /red/i.test(nm) ? '#a63d3d' : /green/i.test(nm) ? '#3f8a47' : /grey|gray/i.test(nm) ? '#7b7d84' : '#51708f';
          main(box([r[0] + 0.01, r[1] + 0.01, r[2] - 0.01, r[3] - 0.01], [0, 0.37], mat(pc, { roughness: 0.95 })), pc);
          main(box([r[0] + 0.03, r[1] + 0.03, r[2] - 0.03, r[3] - 0.03], [0.37, 0.41], mat(pc, { roughness: 0.95 })), pc);
          const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.012, 10), mat('#000000', { transparent: true, opacity: 0.25 }));   // top button
          btn.position.set(cx, 0.415, cz); g.add(btn);
        } else if (kind === 'chair') {
          // faces the nearest table; the back stands on the far side
          let tb = null, bd = 1e9;
          tops.forEach(function (o) { if (o === l || !o.map || !/\btable\b|\bdesk\b/i.test(o.name || '')) return; const tx = (o.map[0] + o.map[2] / 2) * W / 100, tz = (o.map[1] + o.map[3] / 2) * D / 100, dd = Math.hypot(tx - cx, tz - cz); if (dd < bd) { bd = dd; tb = [tx, tz]; } });
          let bk = 'N'; if (tb) { const dx = tb[0] - cx, dz = tb[1] - cz; bk = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'W' : 'E') : (dz > 0 ? 'N' : 'S'); }
          const s2 = Math.min(w, d, 0.5), q = [cx - s2 / 2, cz - s2 / 2, cx + s2 / 2, cz + s2 / 2], wd = /wood|oak|birch/i.test(nm), fc = wd ? '#c99a62' : /navy/i.test(nm) ? '#1f2a44' : /grey|gray/i.test(nm) ? '#4a4a50' : '#26221f', sc = wd ? '#d8b07a' : /navy/i.test(nm) ? '#2a3a5c' : /grey|gray/i.test(nm) ? '#5a5a62' : '#2e2d31';
          const cp = function (a0, a1, b0, b1, y0, y1, col) {   // a along the back, b out from it
            const rc = bk === 'N' ? [q[0] + a0, q[1] + b0, q[0] + a1, q[1] + b1] : bk === 'S' ? [q[0] + a0, q[3] - b1, q[0] + a1, q[3] - b0] : bk === 'W' ? [q[0] + b0, q[1] + a0, q[0] + b1, q[1] + a1] : [q[2] - b1, q[1] + a0, q[2] - b0, q[1] + a1];
            main(box(rc, [y0, y1], mat(col, { roughness: 0.6 })), col);
          };
          const lg = 0.035;
          cp(0, s2, 0, s2, 0.43, 0.465, sc);                                           // seat
          cp(0, s2, 0, s2, 0.40, 0.43, fc);                                            // seat frame
          [[0, 0], [s2 - lg, 0], [0, s2 - lg], [s2 - lg, s2 - lg]].forEach(function (c2) { cp(c2[0], c2[0] + lg, c2[1], c2[1] + lg, 0, 0.40, fc); });
          cp(0, lg, 0, lg, 0.465, 0.93, fc); cp(s2 - lg, s2, 0, lg, 0.465, 0.93, fc);  // back posts
          [0.53, 0.65, 0.77, 0.89].forEach(function (yy) { cp(lg, s2 - lg, 0.004, 0.024, yy - 0.025, yy + 0.025, fc); });   // slats
        } else if (kind === 'wboard') {
          const nrm = { N: [0, 1], S: [0, -1], W: [1, 0], E: [-1, 0] }[face], along = (face === 'N' || face === 'S');
          const ext = function (rr, k) { return [rr[0] - (nrm[0] < 0 ? k : 0), rr[1] - (nrm[1] < 0 ? k : 0), rr[2] + (nrm[0] > 0 ? k : 0), rr[3] + (nrm[1] > 0 ? k : 0)]; };
          main(box(r, y, mat('#d9e5e1', { roughness: 0.16, metalness: 0.05 })), '#d9e5e1');
          const fm = mat('#8f949c', { metalness: 0.65, roughness: 0.35 }), ft = 0.028, fr = ext(r, 0.02);
          g.add(box(fr, [y[1] - ft, y[1]], fm)); g.add(box(fr, [y[0], y[0] + ft], fm));
          g.add(box(along ? [fr[0], fr[1], fr[0] + ft, fr[3]] : [fr[0], fr[1], fr[2], fr[1] + ft], y, fm));
          g.add(box(along ? [fr[2] - ft, fr[1], fr[2], fr[3]] : [fr[0], fr[3] - ft, fr[2], fr[3]], y, fm));
          g.add(box(ext(r, 0.075), [y[0] - 0.012, y[0] + 0.012], fm));                                  // marker tray
          const mk = [['#1c1c20', 0.18], ['#2b4fb5', 0.28], ['#b22b2b', 0.38]];
          mk.forEach(function (m2) { const u = m2[1], tr = ext(r, 0.07); const rc = along ? [r[0] + u, tr[1] + (nrm[1] < 0 ? 0.01 : 0.04), r[0] + u + 0.12, tr[1] + (nrm[1] < 0 ? 0.04 : 0.07)] : [tr[0] + (nrm[0] < 0 ? 0.01 : 0.04), r[1] + u, tr[0] + (nrm[0] < 0 ? 0.04 : 0.07), r[1] + u + 0.12]; if (u + 0.12 < (along ? w : d)) { const me = box(rc, [y[0] + 0.012, y[0] + 0.03], mat(m2[0])); me.castShadow = false; g.add(me); } });
        } else if (kind === 'hammock') {
          const ax = w >= d, Lh = ax ? w : d, Sh = ax ? d : w, cc = ax ? cz : cx, c0 = ax ? r[0] : r[1];
          function hp(u0, u1, v0, v1, a, b, col) { const rc = ax ? [c0 + u0, cc + v0, c0 + u1, cc + v1] : [cc + v0, c0 + u0, cc + v1, c0 + u1]; const me = box(rc, [a, b], mat(col, { roughness: 0.8 })); main(me, col); return me; }
          const wc = Math.min(0.7, Sh * 0.8) / 2;
          hp(0.02, 0.07, -Sh / 2 + 0.02, Sh / 2 - 0.02, 0, 0.04, '#e6e3dc');                     // end feet
          hp(Lh - 0.07, Lh - 0.02, -Sh / 2 + 0.02, Sh / 2 - 0.02, 0, 0.04, '#e6e3dc');
          hp(0.02, 0.07, -0.025, 0.025, 0, 0.95, '#e6e3dc'); hp(Lh - 0.07, Lh - 0.02, -0.025, 0.025, 0, 0.95, '#e6e3dc');   // end posts
          hp(0.07, Lh - 0.07, -0.015, 0.015, 0.04, 0.06, '#e6e3dc');                              // base rail
          const nseg = 10;
          for (let q = 0; q < nseg; q++) {
            const t = (q + 0.5) / nseg, sag = 4 * t * (1 - t), yc = 0.92 - 0.5 * sag, u0 = 0.07 + (Lh - 0.14) * q / nseg, u1 = 0.07 + (Lh - 0.14) * (q + 1) / nseg + 0.01;
            hp(u0, u1, -wc, wc, yc - 0.025, yc + 0.02, '#d8cdb6');
          }
          hp(0.14, 0.5, -wc * 0.7, wc * 0.7, 0.62, 0.7, '#8c8c93');                               // pillow
        } else if (kind === 'pillar' || kind === 'block') { { const bc = kind === 'pillar' ? '#ece8e2' : /white ?board/i.test(nm) ? '#c4d6d0' : /stretcher|cot\b/i.test(nm) ? '#1f7f8c' : '#e0dbd3'; main(box(r, y, mat(bc)), bc); } }
        else if (kind === 'shelf') {
          const wood = /brown|wood|birch/i.test(nm) || (scn.wood && /shelf unit/i.test(nm)), col = wood ? '#d9bf8f' : '#e6e4e0', rows = wood ? 4 : (h > 1.8 ? 6 : 5), t = 0.018, mt = mat(col), cols = wood ? 4 : (Math.max(w, d) > 0.9 ? 3 : 1);   // a wide white unit is three columns of compartments, like the house shelves
          // the back panel sits against the nearest wall; the front stays open so the compartments show
          const dws = [['W', r[0]], ['E', W - r[2]], ['N', r[1]], ['S', D - r[3]]]; let bs = dws[2]; dws.forEach(function (c) { if (c[1] < bs[1] - 1e-9) bs = c; });
          const ns = bs[0] === 'N' || bs[0] === 'S', bk = bs[0], tk = t * 1.5;
          const backR = bk === 'N' ? [r[0], r[1], r[2], r[1] + 0.012] : bk === 'S' ? [r[0], r[3] - 0.012, r[2], r[3]] : bk === 'W' ? [r[0], r[1], r[0] + 0.012, r[3]] : [r[2] - 0.012, r[1], r[2], r[3]];
          const ends = ns ? [[r[0], r[1], r[0] + tk, r[3]], [r[2] - tk, r[1], r[2], r[3]]] : [[r[0], r[1], r[2], r[1] + tk], [r[0], r[3] - tk, r[2], r[3]]];
          [ends[0], ends[1]].map(function (e) { return box(e, y, mt); }).concat([box(r, [y[1] - tk, y[1]], mt), box(r, [y[0], y[0] + tk], mt), box(backR, y, mat('#cfcbc4'))]).forEach(function (f) { main(f, col); });
          for (let k = 1; k < rows; k++) { const yy = y[0] + h * k / rows; main(box(r, [yy - t / 2, yy + t / 2], mt), col); }
          for (let j2 = 1; j2 < cols; j2++) {
            if (ns) { const xx = r[0] + w * j2 / cols; main(box([xx - t / 2, r[1], xx + t / 2, r[3]], y, mt), col); }
            else { const zz = r[1] + d * j2 / cols; main(box([r[0], zz - t / 2, r[2], zz + t / 2], y, mt), col); }
          }
        } else if (kind === 'fridge') {
          main(box(r, y, mat('#26262a', { metalness: 0.4, roughness: 0.45 })), '#26262a');
        } else if (kind === 'rack') {
          const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.06, 16), mat('#4a2a1a')); cyl.position.set(cx, 0.03, cz); cyl.castShadow = true; main(cyl, '#4a2a1a');
          for (let q = 0; q < 5; q++) { const cue = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.014, 1.45, 6), mat('#a77a4d')), a = q * 1.25; cue.position.set(cx + Math.cos(a) * 0.07, 0.76, cz + Math.sin(a) * 0.07); cue.rotation.z = Math.cos(a) * 0.05; cue.rotation.x = Math.sin(a) * 0.05; g.add(cue); }
        } else if (kind === 'pool' || kind === 'foos') {
          const bodyC = kind === 'pool' ? '#c9ccd2' : '#1f1f23', fieldC = kind === 'pool' ? '#2f78b8' : '#2f8a45';
          main(box(r, [y[0] + 0.3, y[1] - 0.04], mat(bodyC, { metalness: 0.3, roughness: 0.5 })), bodyC);
          main(box([r[0] + 0.08, r[1] + 0.08, r[2] - 0.08, r[3] - 0.08], [y[1] - 0.042, y[1] - 0.02], mat(fieldC)), fieldC);
          [[r[0] + 0.1, r[1] + 0.1], [r[2] - 0.1, r[1] + 0.1], [r[0] + 0.1, r[3] - 0.1], [r[2] - 0.1, r[3] - 0.1]].forEach(function (p) { const lg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.32, 10), mat('#b9bcc2')); lg.position.set(p[0], 0.16, p[1]); lg.castShadow = true; g.add(lg); });
          if (kind === 'foos') for (let k = 0; k < 6; k++) { const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, w + 0.5, 6), mat('#cfd2d6', { metalness: 0.8, roughness: 0.3 })); rod.rotation.z = Math.PI / 2; rod.position.set(cx, y[1] + 0.02, r[1] + 0.1 + k * (d - 0.2) / 5); g.add(rod); }
        } else if (kind === 'pingpong') {
          const th = Math.min(0.78, y[1]), long = w >= d, blue = '#1c4e8c';
          main(box(r, [th - 0.04, th], mat(blue, { roughness: 0.55 })), blue);
          const ln = mat('#f4f4f4', { roughness: 0.6 }), e = 0.012, y0 = th + 0.001;
          if (long) {
            [[r[0], r[1], r[2], r[1] + 0.02], [r[0], r[3] - 0.02, r[2], r[3]], [r[0], r[1], r[0] + 0.02, r[3]], [r[2] - 0.02, r[1], r[2], r[3]], [r[0], cz - 0.005, r[2], cz + 0.005]].forEach(function (q) { g.add(box(q, [th, y0 + e], ln)); });
            g.add(box([cx - 0.01, r[1] - 0.08, cx + 0.01, r[3] + 0.08], [th, th + 0.15], mat('#e9e9ea', { transparent: true, opacity: 0.7 })));
            [[r[0] + 0.15, r[1] + 0.1], [r[2] - 0.15, r[1] + 0.1], [r[0] + 0.15, r[3] - 0.1], [r[2] - 0.15, r[3] - 0.1]].forEach(function (p) { g.add(box([p[0] - 0.03, p[1] - 0.03, p[0] + 0.03, p[1] + 0.03], [0, th - 0.04], mat('#2a2a2e'))); });
          } else {
            [[r[0], r[1], r[2], r[1] + 0.02], [r[0], r[3] - 0.02, r[2], r[3]], [r[0], r[1], r[0] + 0.02, r[3]], [r[2] - 0.02, r[1], r[2], r[3]], [cx - 0.005, r[1], cx + 0.005, r[3]]].forEach(function (q) { g.add(box(q, [th, y0 + e], ln)); });
            g.add(box([r[0] - 0.08, cz - 0.01, r[2] + 0.08, cz + 0.01], [th, th + 0.15], mat('#e9e9ea', { transparent: true, opacity: 0.7 })));
            [[r[0] + 0.1, r[1] + 0.15], [r[2] - 0.1, r[1] + 0.15], [r[0] + 0.1, r[3] - 0.15], [r[2] - 0.1, r[3] - 0.15]].forEach(function (p) { g.add(box([p[0] - 0.03, p[1] - 0.03, p[0] + 0.03, p[1] + 0.03], [0, th - 0.04], mat('#2a2a2e'))); });
          }
        } else if (kind === 'table') {
          const blk = /black/i.test(nm), dark = !blk && /brown/i.test(nm), oak = !dark && !blk && /oak|wood/i.test(nm), topC = blk ? '#1f1d1d' : dark ? '#9a5f33' : oak ? '#bb8c58' : '#f6f4f1', legC = blk ? '#141414' : dark ? '#1c1c20' : oak ? '#a87a49' : '#d8d4d0';
          const th = Math.max(0.3, Math.min(0.75, y[1])), tt = oak || dark || blk ? 0.04 : 0.03, lg = oak ? 0.06 : 0.05;
          main(box(r, [th - tt, th], mat(topC, { roughness: oak ? 0.6 : 0.5 })), topC);
          [[r[0] + lg / 2 + 0.02, r[1] + lg / 2 + 0.02], [r[2] - lg / 2 - 0.02, r[1] + lg / 2 + 0.02], [r[0] + lg / 2 + 0.02, r[3] - lg / 2 - 0.02], [r[2] - lg / 2 - 0.02, r[3] - lg / 2 - 0.02]].forEach(function (p) { g.add(box([p[0] - lg / 2, p[1] - lg / 2, p[0] + lg / 2, p[1] + lg / 2], [0, th - tt], mat(legC))); });
          { const ap = th < 0.6 ? 0.05 : 0.07; g.add(box([r[0] + lg + 0.02, r[1] + lg + 0.02, r[2] - lg - 0.02, r[3] - lg - 0.02], [th - tt - ap, th - tt], mat(legC))); }   // apron under the top
          if ((oak || /coffee/i.test(nm)) && th < 0.6) main(box([r[0] + 0.05, r[1] + 0.05, r[2] - 0.05, r[3] - 0.05], [0.1, 0.125], mat(topC, { roughness: 0.6 })), topC);   // lower shelf of a coffee table
        } else if (kind === 'tv') { main(box(r, y, mat('#0d0d10', { roughness: 0.3 })), '#0d0d10'); }
        g.userData.loc = l; g.userData.owner = owner; scene.add(g); groups.push({ g: g, l: l, root: (ctx.rootOf ? ctx.rootOf(l) : l) || l, mains: mains, owner: owner, r: r });
      });
      (scn.counters || []).forEach(function (c) { const b = box([c.x0, c.z0, c.x1, c.z1], [c.y, c.y + 0.03], mat('#fbfbfb', { roughness: 0.45 })); scene.add(b); });
      (scn.extras || []).forEach(function (x) { const g = new THREE.Group(); g.add(box([x.x0, x.z0, x.x1, x.z1], [x.y0, x.y1], mat(x.c, { roughness: 0.3 }))); if (!x.s) g.userData.extra = x.n; scene.add(g); });   // s: pure scenery, like a window: nothing to show when tapped

      // ---- floor and walls ----
      function floorPts() {
        if (!nt) return null; const e = 0.01, tE = nt.x1 >= W - e, tW = nt.x0 <= e, tN = nt.z0 <= e, tS = nt.z1 >= D - e;
        if (tE && tS) return [[0, 0], [W, 0], [W, nt.z0], [nt.x0, nt.z0], [nt.x0, D], [0, D]];
        if (tE && tN) return [[0, 0], [nt.x0, 0], [nt.x0, nt.z1], [W, nt.z1], [W, D], [0, D]];
        if (tW && tS) return [[0, 0], [W, 0], [W, D], [nt.x1, D], [nt.x1, nt.z0], [0, nt.z0]];
        if (tW && tN) return [[nt.x1, 0], [W, 0], [W, D], [0, D], [0, nt.z1], [nt.x1, nt.z1]];
        return null;
      }
      const fpts = floorPts();
      let floor;
      if (fpts) { const sh = new THREE.Shape(); fpts.forEach(function (q, k) { if (k) sh.lineTo(q[0], q[1]); else sh.moveTo(q[0], q[1]); }); sh.closePath(); floor = new THREE.Mesh(new THREE.ShapeGeometry(sh), mat('#4b4e57', { roughness: 0.95, side: THREE.DoubleSide })); floor.rotation.x = Math.PI / 2; }
      else { floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), mat('#4b4e57', { roughness: 0.95 })); floor.rotation.x = -Math.PI / 2; floor.position.set(W / 2, 0, D / 2); }
      floor.receiveShadow = true; scene.add(floor);
      const wallMat = mat('#e9e5dc', { roughness: 1 }), glassMat = mat('#a9c7dd', { transparent: true, opacity: 0.32, roughness: 0.1, metalness: 0.1 }), frameMat = mat('#1d1d22', { roughness: 0.5 });
      const wallGroups = [];
      function wall(axis, fixed, outward, opens, range, side, touch) {   // axis 'x': runs along x at z = fixed;  axis 'z': runs along z at x = fixed
        const g = new THREE.Group(), L = axis === 'x' ? W : D, thick = 0.12, lo = range ? range[0] : 0, hi = range ? range[1] : L;
        function slab(u0, u1, y0, y1, m) {
          const r = axis === 'x' ? [u0, fixed + (outward > 0 ? 0 : -thick), u1, fixed + (outward > 0 ? thick : 0)] : [fixed + (outward > 0 ? 0 : -thick), u0, fixed + (outward > 0 ? thick : 0), u1];
          const me = box(r, [y0, y1], m); g.add(me); return me;
        }
        const cuts = [lo, hi]; opens.forEach(function (o) { cuts.push(o[0], o[1]); }); cuts.sort(function (a, b) { return a - b; });
        for (let i = 0; i < cuts.length - 1; i++) {
          const a = cuts[i], b = cuts[i + 1]; if (b - a < 0.001) continue;
          const op = opens.filter(function (o) { return o[0] <= a + 1e-6 && o[1] >= b - 1e-6; })[0];
          if (op && op[5]) continue;   // not part of the room (the cut-out corner)
          if (!op) slab(a, b, 0, H, wallMat);
          else {
            if (op[2] > 0) slab(a, b, 0, op[2], frameMat);
            if (op[3] < H) slab(a, b, op[3], H, wallMat);
            const gl = slab(a, b, op[2], op[3], glassMat); gl.castShadow = false; gl.scale.set(axis === 'x' ? 1 : 0.15, 1, axis === 'x' ? 0.15 : 1);
          }
        }
        opens.forEach(function (o) {
          if (o[5]) return;
          const n = Math.max(1, Math.round((o[1] - o[0]) / 1.6));
          for (let k = 0; k <= n; k++) { const u = o[0] + (o[1] - o[0]) * k / n, t = 0.035, rr = axis === 'x' ? [u - t, fixed - 0.01, u + t, fixed + 0.01] : [fixed - 0.01, u - t, fixed + 0.01, u + t]; const mu = box(rr, [o[2], o[3]], frameMat); mu.castShadow = false; g.add(mu); }
        });
        const mid = (lo + hi) / 2;
        scene.add(g); wallGroups.push({ side: side, touch: touch, g: g, c: axis === 'x' ? new THREE.Vector3(mid, 1, fixed) : new THREE.Vector3(fixed, 1, mid), n: axis === 'x' ? new THREE.Vector3(0, 0, outward) : new THREE.Vector3(outward, 0, 0) });
      }
      const TT = 0.2;   // furniture this close to a wall that is hidden goes with it
      function voids(side) {
        if (!nt) return []; const e = 0.01;
        if (side === 'N' && nt.z0 <= e) return [[nt.x0, nt.x1, 0, 0, false, true]];
        if (side === 'S' && nt.z1 >= D - e) return [[nt.x0, nt.x1, 0, 0, false, true]];
        if (side === 'W' && nt.x0 <= e) return [[nt.z0, nt.z1, 0, 0, false, true]];
        if (side === 'E' && nt.x1 >= W - e) return [[nt.z0, nt.z1, 0, 0, false, true]];
        return [];
      }
      function opens(side) { return (((scn.windows || {})[side] || []).map(function (w) { return [w[0], w[1], 0.5, 2.65, true]; })).concat(((scn.doors || {})[side] || []).map(function (w) { return [w[0], w[1], 0, 2.2, false]; })).concat(voids(side)); }
      wall('x', 0, -1, opens('N'), null, 'N', function (r) { return r[1] <= TT; }); wall('z', 0, -1, opens('W'), null, 'W', function (r) { return r[0] <= TT; });
      wall('x', D, 1, opens('S'), null, 'S', function (r) { return r[3] >= D - TT; }); wall('z', W, 1, opens('E'), null, 'E', function (r) { return r[2] >= W - TT; });
      if (nt) {   // the inner walls of the cut-out corner; "windows": { x: [...], z: [...] } on the notch puts glass in them
        const e = 0.01, nw = nt.windows || {}, gl = function (a) { return (a || []).map(function (w) { return [w[0], w[1], 0.5, 2.65, true]; }); };
        if (nt.x1 >= W - e && nt.x0 > e) wall('z', nt.x0, 1, gl(nw.z), [nt.z0, nt.z1], 'n1', function (r) { return r[2] >= nt.x0 - TT && r[2] <= nt.x0 + TT && r[3] > nt.z0 && r[1] < nt.z1; });
        if (nt.x0 <= e && nt.x1 < W - e) wall('z', nt.x1, -1, gl(nw.z), [nt.z0, nt.z1], 'n2', function (r) { return r[0] >= nt.x1 - TT && r[0] <= nt.x1 + TT && r[3] > nt.z0 && r[1] < nt.z1; });
        if (nt.z1 >= D - e && nt.z0 > e) wall('x', nt.z0, 1, gl(nw.x), [nt.x0, nt.x1], 'n3', function (r) { return r[3] >= nt.z0 - TT && r[3] <= nt.z0 + TT && r[2] > nt.x0 && r[0] < nt.x1; });
        if (nt.z0 <= e && nt.z1 < D - e) wall('x', nt.z1, -1, gl(nw.x), [nt.x0, nt.x1], 'n4', function (r) { return r[1] >= nt.z1 - TT && r[1] <= nt.z1 + TT && r[2] > nt.x0 && r[0] < nt.x1; });
      }

      // ---- bar: camera, colour, walls ----
      const views = viewsOf(scn, W, D), vk = Object.keys(views);
      bar.innerHTML = ''; bar.hidden = true; bar.style.display = 'none';   // no buttons: the camera is the aerial view, walls in front are always hidden
      // natural colours until you hover (owner colour) or tap (owner colour, stronger)
      let hoverCode = '', selSet = new Set();   // selSet: the codes lit up (a picked column lights all its shelves)
      let pulseMeshes = [];   // the lit-up meshes: they glow in and out so a selection is easy to spot, even on a white (communal) cupboard
      function paint() {
        pulseMeshes = [];
        groups.forEach(function (o) {
          const hot = !!o.l.code && ((!!hoverCode && o.root.code === hoverCode) || selSet.has(o.l.code)), sel = !!o.l.code && selSet.has(o.l.code);
          o.g.traverse(function (c) {
            if (!c.isMesh || !c.material) return;
            if (!c.userData.own) { c.material = c.material.clone(); c.userData.own = true; c.userData.map0 = c.material.map; c.userData.col0 = c.material.color.getHex(); }
            const isMain = o.mains.indexOf(c) > -1;
            if (isMain && hot) { c.material.map = null; const oc = new THREE.Color(o.owner); c.material.color.set(sel && (oc.r + oc.g + oc.b) / 3 > 0.92 ? 0xb0adb3 : o.owner); }   // a white (communal) pick starts a shade darker so the white pulse shows; hovering one turns it white
            else if (isMain) { c.material.map = c.userData.map0; c.material.color.setHex(c.userData.nat === 'wood' ? 0xffffff : parseInt(String(c.userData.nat).slice(1), 16)); }
            if (c.material.emissive) { if (sel) { c.material.emissive.set(0xffffff); pulseMeshes.push(c); } else c.material.emissive.set(0x000000); c.material.emissiveIntensity = sel ? 0.4 : 0; }
            c.material.needsUpdate = true;
          });
        });
      }
      function setSelected(code) { selSet = new Set(Array.isArray(code) ? code : (code ? [code] : [])); paint(); }

      // ---- camera ----
      let goal = null, camGoal = null;
      camera.position.fromArray(views.aerial.pos); controls.target.fromArray(views.aerial.at);
      controls.addEventListener('start', function () { camGoal = null; goal = null; });

      // ---- hover and tap ----
      const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
      let downAt = null;
      function pick(ev) {
        const rc = renderer.domElement.getBoundingClientRect(); mouse.set(((ev.clientX - rc.left) / rc.width) * 2 - 1, -((ev.clientY - rc.top) / rc.height) * 2 + 1); ray.setFromCamera(mouse, camera);
        const objs = [];
        scene.children.forEach(function (ch) { if (ch.isGroup && ch.visible) ch.traverse(function (c) { if (c.isMesh) objs.push(c); }); });   // storage, extras and any wall still showing
        const hit = ray.intersectObjects(objs, false)[0]; if (!hit) return null;
        let o = hit.object; while (o && !o.userData.loc && !o.userData.extra) o = o.parent;
        return o ? o.userData : null;   // a wall or window: nothing to show
      }
      renderer.domElement.addEventListener('pointermove', function (ev) {
        const u = pick(ev), rc = stage.getBoundingClientRect();
        const ru = (u && u.loc) ? (ctx.rootOf ? ctx.rootOf(u.loc) : u.loc) || u.loc : null, hc = ru ? ru.code : '';
        if (hc !== hoverCode) { hoverCode = hc; paint(); }
        if (!u) { tip.hidden = true; renderer.domElement.style.cursor = ''; return; }
        const info = u.loc ? ctx.info(ru) : [u.extra, 'Not in the inventory'];
        tip.innerHTML = '<b></b><span></span>'; tip.firstChild.textContent = info[0]; tip.lastChild.textContent = info[1]; tip.hidden = false; renderer.domElement.style.cursor = u.loc ? 'pointer' : '';
        tip.style.left = Math.min(ev.clientX - rc.left, rc.width - 220) + 'px'; tip.style.top = (ev.clientY - rc.top) + 'px';
      });
      renderer.domElement.addEventListener('pointerleave', function () { tip.hidden = true; if (hoverCode) { hoverCode = ''; paint(); } });
      renderer.domElement.addEventListener('pointerdown', function (ev) { downAt = [ev.clientX, ev.clientY]; });
      renderer.domElement.addEventListener('pointerup', function (ev) { if (downAt && Math.hypot(ev.clientX - downAt[0], ev.clientY - downAt[1]) < 5) { const u = pick(ev); if (u && u.loc) ctx.onPick((ctx.rootOf ? ctx.rootOf(u.loc) : u.loc).code); } });

      // ---- loop ----
      function resize() { const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
      const ro = new ResizeObserver(resize); ro.observe(stage); resize();
      const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      let raf = 0;
      function frame() {
        if (dead) return; raf = requestAnimationFrame(frame);
        if (goal) { const k = reduce ? 1 : 0.09; controls.target.lerp(goal, k); if (camGoal) camera.position.lerp(camGoal, k); if (controls.target.distanceTo(goal) < 0.01 && (!camGoal || camera.position.distanceTo(camGoal) < 0.02)) { goal = null; camGoal = null; } }
        if (pulseMeshes.length) { const k = reduce ? 0.5 : 0.5 + 0.5 * Math.sin(performance.now() / 260); pulseMeshes.forEach(function (c) { c.material.emissiveIntensity = 0.05 + 0.85 * k; }); }
        controls.update(); renderer.render(scene, camera);
      }
      setSelected(ctx.selected); frame();
      // turn the camera to where the selection is best seen: from the far side of the room, looking across at it, raised so it clears the furniture
      function focus(codes) {
        const want = new Set(codes || []), hit = groups.filter(function (o) { return want.has(o.l.code); });
        if (!hit.length) { goal = new THREE.Vector3().fromArray(views.aerial.at); camGoal = new THREE.Vector3().fromArray(views.aerial.pos); return; }
        let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
        hit.forEach(function (o) { x0 = Math.min(x0, o.r[0]); z0 = Math.min(z0, o.r[1]); x1 = Math.max(x1, o.r[2]); z1 = Math.max(z1, o.r[3]); });
        const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, spread = Math.max(x1 - x0, z1 - z0);
        let dx = W / 2 - cx, dz = D / 2 - cz; const len = Math.hypot(dx, dz);
        if (len < 0.4) { const a = views.aerial.pos; dx = a[0] - cx; dz = a[2] - cz; const l2 = Math.hypot(dx, dz) || 1; dx /= l2; dz /= l2; } else { dx /= len; dz /= len; }
        const dist = Math.min(Math.max(W, D) * 1.3, Math.max(Math.max(W, D) * 0.95, spread * 1.6 + 2.6)), el = 0.7;   // about 35 degrees up
        const tgt = new THREE.Vector3(cx, 0.9, cz);
        goal = tgt; camGoal = new THREE.Vector3(cx + dx * dist * Math.cos(el), 0.9 + dist * Math.sin(el), cz + dz * dist * Math.cos(el));
      }
      api.focus = focus;
      api.setSelected = setSelected;
      api.destroy = function () { dead = true; cancelAnimationFrame(raf); ro.disconnect(); controls.dispose(); renderer.dispose(); scene.traverse(function (c) { if (c.geometry) c.geometry.dispose(); }); host.innerHTML = ''; };
    }
    return { setSelected: function (c) { api.setSelected(c); }, focus: function (c) { if (api.focus) api.focus(c); }, destroy: function () { api.destroy(); } };
  }
  window.Room3D = { has: has, show: show };
})();
