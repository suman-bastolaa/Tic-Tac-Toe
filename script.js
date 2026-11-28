(() => {
  'use strict';

  /* ---------- config ---------- */
  const S = 90; // cubie size in px
  document.documentElement.style.setProperty('--s', S + 'px');

  // CSS coordinates: x right, y DOWN, z toward the viewer
  const FACES = {
    U: { n: [0, -1, 0], color: '#ffd500' },
    D: { n: [0, 1, 0],  color: '#ffffff' },
    F: { n: [0, 0, 1],  color: '#009b48' },
    B: { n: [0, 0, -1], color: '#0046ad' },
    R: { n: [1, 0, 0],  color: '#ff5800' },
    L: { n: [-1, 0, 0], color: '#b71234' }
  };
  // [axis index, layer, direction of a clockwise turn in degrees/90]
  const MOVES = { R: [0, 1, 1], L: [0, -1, -1], U: [1, -1, -1], D: [1, 1, 1], F: [2, 1, 1], B: [2, -1, -1] };
  // which model face is in front/right/etc. depending on how the view is turned
  const YAW = [{}, { F: 'L', R: 'F', B: 'R', L: 'B' }, { F: 'B', R: 'L', B: 'F', L: 'R' }, { F: 'R', R: 'B', B: 'L', L: 'F' }];

  const cubeEl = document.getElementById('cube');
  const viewport = document.getElementById('viewport');
  const timerEl = document.getElementById('timer');
  const statusEl = document.getElementById('status');
  const cubies = [];
  const DEFAULT_VIEW = { rx: -25, ry: -35 };
  const view = { ...DEFAULT_VIEW };
  let busy = false;
  let drag = null;

  /* ---------- math helpers ---------- */
  function mul(A, B) {
    const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) C[i][j] += A[i][k] * B[k][j];
    return C;
  }
  function apply(M, v) {
    return [0, 1, 2].map(i => M[i][0] * v[0] + M[i][1] * v[1] + M[i][2] * v[2]);
  }
  function rotMat(axis, q) { // q = number of quarter turns
    const m = ((q % 4) + 4) % 4;
    const c = [1, 0, -1, 0][m], s = [0, 1, 0, -1][m];
    if (axis === 0) return [[1, 0, 0], [0, c, -s], [0, s, c]];
    if (axis === 1) return [[c, 0, s], [0, 1, 0], [-s, 0, c]];
    return [[c, -s, 0], [s, c, 0], [0, 0, 1]];
  }

  /* ---------- building + rendering ---------- */
  function render(c, axis = null, angle = 0) {
    const R = c.rot, p = c.pos;
    const m = `matrix3d(${R[0][0]},${R[1][0]},${R[2][0]},0,${R[0][1]},${R[1][1]},${R[2][1]},0,${R[0][2]},${R[1][2]},${R[2][2]},0,${p[0] * S},${p[1] * S},${p[2] * S},1)`;
    const pre = axis === null ? '' : `rotate3d(${axis === 0 ? 1 : 0},${axis === 1 ? 1 : 0},${axis === 2 ? 1 : 0},${angle}deg) `;
    c.el.style.transform = pre + m;
  }

  function buildCube() {
    cubeEl.innerHTML = '';
    cubies.length = 0;
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
      const el = document.createElement('div');
      el.className = 'cubie';
      const c = { el, pos: [x, y, z], rot: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], stickers: [] };
      for (const [name, f] of Object.entries(FACES)) {
        const fe = document.createElement('div');
        fe.className = 'face f-' + name;
        const outer = (f.n[0] && f.n[0] === x) || (f.n[1] && f.n[1] === y) || (f.n[2] && f.n[2] === z);
        if (outer) {
          fe.classList.add('sticker');
          fe.style.backgroundColor = f.color;
          fe.cubie = c;
          fe.n0 = f.n;
          c.stickers.push({ n0: f.n, color: f.color });
        }
        el.appendChild(fe);
      }
      cubeEl.appendChild(el);
      cubies.push(c);
      render(c);
    }
  }

  function applyView() {
    cubeEl.style.transform = `rotateX(${view.rx}deg) rotateY(${view.ry}deg)`;
  }

  /* ---------- layer turning ---------- */
  const layerCubies = (axis, layer) => cubies.filter(c => c.pos[axis] === layer);
  const setAngle = (list, axis, angle) => list.forEach(c => render(c, axis, angle));

  function commit(axis, layer, q) {
    const list = layerCubies(axis, layer);
    if (q % 4 !== 0) {
      const R = rotMat(axis, q);
      for (const c of list) {
        c.pos = apply(R, c.pos).map(Math.round);
        c.rot = mul(R, c.rot);
      }
    }
    list.forEach(c => render(c));
  }

  function animateLayer(axis, layer, from, to, ms) {
    return new Promise(resolve => {
      const list = layerCubies(axis, layer);
      const t0 = performance.now();
      function step(now) {
        const t = Math.min(1, (now - t0) / ms);
        const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        setAngle(list, axis, from + (to - from) * e);
        if (t < 1) requestAnimationFrame(step);
        else { commit(axis, layer, Math.round(to / 90)); resolve(); }
      }
      requestAnimationFrame(step);
    });
  }

  async function doMove(token, { ms = 220, relative = false } = {}) {
    let face = token[0];
    const mod = token.slice(1);
    if (relative) {
      const s = ((Math.round(view.ry / 90) % 4) + 4) % 4;
      if (YAW[s][face]) face = YAW[s][face];
    }
    const [axis, layer, dir] = MOVES[face];
    const q = mod === "'" ? -dir : mod === '2' ? 2 : dir;
    await animateLayer(axis, layer, 0, q * 90, ms);
  }

  async function playAlg(str, opts) {
    if (busy) return;
    busy = true;
    for (const t of str.trim().split(/\s+/)) await doMove(t, opts);
    busy = false;
  }

  /* ---------- solved check + timer ---------- */
  function isSolved() {
    const seen = {};
    for (const c of cubies) for (const s of c.stickers) {
      const key = apply(c.rot, s.n0).map(Math.round).join(',');
      if (seen[key] === undefined) seen[key] = s.color;
      else if (seen[key] !== s.color) return false;
    }
    return true;
  }

  let running = false, t0 = 0, timerId = null;
  const fmt = ms => {
    const m = Math.floor(ms / 60000), s = Math.floor((ms % 60000) / 1000), cs = Math.floor((ms % 1000) / 10);
    return `${m}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
  };
  const tick = () => { timerEl.textContent = fmt(performance.now() - t0); };
  function startTimer() {
    running = true;
    t0 = performance.now();
    timerId = setInterval(tick, 31);
    document.body.classList.remove('solved');
    statusEl.textContent = 'Solving... no pressure. (Okay, a little pressure.)';
  }
  function stopTimer() {
    running = false;
    clearInterval(timerId);
    tick();
  }
  function resetTimer() {
    running = false;
    clearInterval(timerId);
    timerEl.textContent = '0:00.00';
    document.body.classList.remove('solved');
  }

  function afterUserMove() {
    if (!running && !isSolved()) startTimer();
    if (running && isSolved()) {
      stopTimer();
      document.body.classList.add('solved');
      statusEl.textContent = `🎉 Solved in ${timerEl.textContent}! Your future self is proud of you.`;
    }
  }

  /* ---------- scramble / reset ---------- */
  async function scramble() {
    if (busy) return;
    resetTimer();
    const faces = 'UDFBRL';
    let last = '';
    const moves = [];
    for (let i = 0; i < 22; i++) {
      let f;
      do { f = faces[Math.floor(Math.random() * 6)]; } while (f === last);
      last = f;
      moves.push(f + ['', "'", '2'][Math.floor(Math.random() * 3)]);
    }
    statusEl.textContent = 'Scrambling... enjoy the last moment of peace 😈';
    await playAlg(moves.join(' '), { ms: 110 });
    statusEl.textContent = 'Scrambled. Timer starts on your first move.';
  }

  function resetCube() {
    if (busy) return;
    buildCube();
    resetTimer();
    statusEl.textContent = 'Fresh and solved. Suspiciously perfect.';
  }

  /* ---------- mouse / touch input ---------- */
  function project(v) { // screen direction of a model-space vector under the current view
    const a = view.ry * Math.PI / 180, b = view.rx * Math.PI / 180;
    const x = v[0] * Math.cos(a) + v[2] * Math.sin(a);
    const z = -v[0] * Math.sin(a) + v[2] * Math.cos(a);
    const y = v[1] * Math.cos(b) - z * Math.sin(b);
    return [x, y];
  }

  function startLayerDrag(dx, dy) {
    const st = drag.sticker, c = st.cubie;
    const n = apply(c.rot, st.n0).map(Math.round); // world normal of the grabbed sticker
    let best = null;
    for (let i = 0; i < 3; i++) {
      if (n[i] !== 0) continue;
      const e = [0, 0, 0]; e[i] = 1;
      const p = project(e), len = Math.hypot(p[0], p[1]);
      if (len < 0.15) continue;
      const u = [p[0] / len, p[1] / len];
      const score = Math.abs(u[0] * dx + u[1] * dy);
      if (!best || score > best.score) best = { e, u, score };
    }
    if (!best) { drag.mode = 'view'; return; }
    const e = best.e;
    const r = [n[1] * e[2] - n[2] * e[1], n[2] * e[0] - n[0] * e[2], n[0] * e[1] - n[1] * e[0]]; // n x e
    const axis = r.findIndex(v => v !== 0);
    Object.assign(drag, {
      mode: 'layer', axis, sgn: r[axis], u: best.u,
      layer: c.pos[axis], list: layerCubies(axis, c.pos[axis]), angle: 0
    });
  }

  viewport.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    drag = { sx: e.clientX, sy: e.clientY, lx: e.clientX, ly: e.clientY, mode: 'view', sticker: null };
    const t = e.target;
    if (!busy && t.classList && t.classList.contains('sticker')) { drag.mode = 'pending'; drag.sticker = t; }
    viewport.setPointerCapture(e.pointerId);
  });

  window.addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if (drag.mode === 'pending') {
      if (Math.hypot(dx, dy) < 8) return;
      startLayerDrag(dx, dy);
    }
    if (drag.mode === 'layer') {
      const m = drag.u[0] * dx + drag.u[1] * dy;
      drag.angle = drag.sgn * m * 0.6;
      setAngle(drag.list, drag.axis, drag.angle);
    } else if (drag.mode === 'view') {
      view.ry += (e.clientX - drag.lx) * 0.4;
      view.rx = Math.max(-89, Math.min(89, view.rx - (e.clientY - drag.ly) * 0.4));
      applyView();
    }
    drag.lx = e.clientX;
    drag.ly = e.clientY;
  });

  async function endDrag() {
    if (!drag) return;
    const d = drag;
    drag = null;
    if (d.mode !== 'layer') return;
    busy = true;
    const q = Math.round(d.angle / 90);
    await animateLayer(d.axis, d.layer, d.angle, q * 90, 140);
    busy = false;
    if (q % 4 !== 0) afterUserMove();
  }
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);

  /* ---------- buttons ---------- */
  document.getElementById('scrambleBtn').addEventListener('click', scramble);
  document.getElementById('resetBtn').addEventListener('click', resetCube);
  document.getElementById('viewBtn').addEventListener('click', () => { Object.assign(view, DEFAULT_VIEW); applyView(); });
  document.querySelectorAll('.alg').forEach(b =>
    b.addEventListener('click', () => playAlg(b.dataset.alg, { ms: 260, relative: true }))
  );

  /* ---------- go ---------- */
  buildCube();
  applyView();
})();