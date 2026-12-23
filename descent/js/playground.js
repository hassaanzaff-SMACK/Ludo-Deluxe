/* A real neural network, trained live in the page.
   Two inputs, two hidden tanh layers, one sigmoid output, Adam optimiser. */
window.Descent = window.Descent || {};
{
  class MLP {
    constructor(sizes) { this.sizes = sizes; this.reset(); }
    reset() {
      this.t = 0; this.L = [];
      for (let l = 1; l < this.sizes.length; l++) {
        const nin = this.sizes[l - 1], nout = this.sizes[l], n = nout * (nin + 1), s = Math.sqrt(6 / (nin + nout));
        const w = new Float64Array(n);
        for (let i = 0; i < n; i++) w[i] = (i % (nin + 1) === nin) ? 0 : (Math.random() * 2 - 1) * s * 1.4;
        this.L.push({ nin, nout, w, g: new Float64Array(n), m: new Float64Array(n), v: new Float64Array(n), a: new Float64Array(nout), d: new Float64Array(nout) });
      }
      this.x = new Float64Array(this.sizes[0]);
    }
    forward(x, y) {
      this.x[0] = x; this.x[1] = y; let inp = this.x;
      this.L.forEach((q, l) => {
        const k = q.nin + 1;
        for (let j = 0; j < q.nout; j++) {
          let s = q.w[j * k + q.nin]; for (let i = 0; i < q.nin; i++) s += q.w[j * k + i] * inp[i];
          q.a[j] = l === this.L.length - 1 ? 1 / (1 + Math.exp(-s)) : Math.tanh(s);
        }
        inp = q.a;
      });
      return inp[0];
    }
    /* accumulate gradients for one example; returns its cross-entropy loss */
    backward(x, y, target) {
      const p = this.forward(x, y), L = this.L;
      for (let l = L.length - 1; l >= 0; l--) {
        const q = L[l], inp = l ? L[l - 1].a : this.x, k = q.nin + 1, up = L[l + 1];
        for (let j = 0; j < q.nout; j++) {
          if (!up) q.d[j] = p - target;
          else { let s = 0; for (let i = 0; i < up.nout; i++) s += up.w[i * (up.nin + 1) + j] * up.d[i]; q.d[j] = s * (1 - q.a[j] * q.a[j]); }
          for (let i = 0; i < q.nin; i++) q.g[j * k + i] += q.d[j] * inp[i];
          q.g[j * k + q.nin] += q.d[j];
        }
      }
      return -Math.log(Math.max(1e-7, target ? p : 1 - p));
    }
    step(data, lr) {
      for (const q of this.L) q.g.fill(0);
      let loss = 0; for (const d of data) loss += this.backward(d[0], d[1], d[2]);
      const n = data.length, b1 = .9, b2 = .999, c1 = 1 - b1 ** ++this.t, c2 = 1 - b2 ** this.t;
      for (const q of this.L) for (let i = 0; i < q.w.length; i++) {
        const g = q.g[i] / n; q.m[i] = b1 * q.m[i] + (1 - b1) * g; q.v[i] = b2 * q.v[i] + (1 - b2) * g * g;
        q.w[i] -= lr * (q.m[i] / c1) / (Math.sqrt(q.v[i] / c2) + 1e-8);
      }
      return loss / n;
    }
  }

  const rnd = s => (Math.random() + Math.random() + Math.random() - 1.5) * s;
  const datasets = {
    spiral: n => Array.from({ length: n }, (_, i) => { const c = i % 2, t = i / n, a = t * 7.2 + c * Math.PI, r = .1 + t * .82; return [r * Math.cos(a) + rnd(.05), r * Math.sin(a) + rnd(.05), c]; }),
    moons: n => Array.from({ length: n }, (_, i) => { const c = i % 2, a = Math.random() * Math.PI; return c ? [.28 + Math.cos(a) * .55, -.18 + Math.sin(a) * .6 + rnd(.12), 1] : [-.28 + Math.cos(a) * .55, .18 - Math.sin(a) * .6 + rnd(.12), 0]; }),
    rings: n => Array.from({ length: n }, (_, i) => { const c = i % 2, a = Math.random() * 6.283, r = c ? .22 * Math.sqrt(Math.random()) + .05 : .68; return [Math.cos(a) * r + rnd(.12), Math.sin(a) * r + rnd(.12), c]; }),
    checkers: n => Array.from({ length: n }, () => { const x = Math.random() * 1.8 - .9, y = Math.random() * 1.8 - .9; return [x + Math.sign(x) * .04, y + Math.sign(y) * .04, x * y > 0 ? 1 : 0]; })
  };

  const COLD = [124, 226, 208], HOT = [255, 122, 69], DARK = [17, 9, 20];
  const G = 64;                                 // resolution of the decision map

  Descent.MLP = MLP; Descent.datasets = datasets;
  Descent.playground = root => {
    const $ = s => root.querySelector(s), map = $('#pg-map'), net = $('#pg-net'), curve = $('#pg-curve');
    const small = document.createElement('canvas'); small.width = small.height = G;
    const sg = small.getContext('2d'), img = sg.createImageData(G, G);
    let model = new MLP([2, 12, 12, 1]), data = [], hist = [], running = true, visible = false, kind = 'spiral', epoch = 0, tick = 0;
    const lr = () => 10 ** +$('#pg-lr').value;

    const load = k => { kind = k; data = datasets[k](260); restart(); root.querySelectorAll('[data-set]').forEach(b => b.setAttribute('aria-pressed', b.dataset.set === k)); };
    const restart = () => { model.reset(); hist = []; epoch = 0; tick = 0; draw(); };
    const setRun = r => { running = r; $('#pg-run').textContent = r ? 'Pause' : 'Train'; };

    const fit = c => { const d = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight; if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); } const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); return [g, w, h]; };

    function drawMap() {
      const px = img.data;
      for (let j = 0, o = 0; j < G; j++) for (let i = 0; i < G; i++, o += 4) {
        const p = model.forward(i / (G - 1) * 2 - 1, 1 - j / (G - 1) * 2), c = p > .5 ? HOT : COLD, m = Math.min(1, Math.abs(p - .5) * 2) ** 1.2 * .62;
        for (let k = 0; k < 3; k++) px[o + k] = DARK[k] + (c[k] - DARK[k]) * m; px[o + 3] = 255;
      }
      sg.putImageData(img, 0, 0);
      const [g, w, h] = fit(map); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(small, 0, 0, w, h);
      for (const [x, y, c] of data) {
        const wrong = (model.forward(x, y) > .5) !== !!c;
        g.beginPath(); g.arc((x + 1) / 2 * w, (1 - y) / 2 * h, wrong ? 4.2 : 3, 0, 7); g.fillStyle = c ? '#ffd0b0' : '#d9fff6'; g.fill();
        if (wrong) { g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.beginPath(); g.arc((x + 1) / 2 * w, (1 - y) / 2 * h, 7, 0, 7); g.stroke(); }
      }
    }
    function drawNet() {
      const [g, w, h] = fit(net), S = model.sizes, X = l => 16 + l * (w - 32) / (S.length - 1), Y = (l, i) => h / 2 + (i - (S[l] - 1) / 2) * Math.min(h / 12.5, h / S[l] * .7);
      g.globalCompositeOperation = 'lighter';
      model.L.forEach((q, l) => { for (let j = 0; j < q.nout; j++) for (let i = 0; i < q.nin; i++) {
        const v = q.w[j * (q.nin + 1) + i], a = Math.min(1, Math.abs(v) / 2.4), x0 = X(l), x1 = X(l + 1), c = (x0 + x1) / 2;
        g.strokeStyle = `rgba(${v > 0 ? HOT : COLD},${.04 + a * .6})`; g.lineWidth = .4 + a * 2;
        g.beginPath(); g.moveTo(x0, Y(l, i)); g.bezierCurveTo(c, Y(l, i), c, Y(l + 1, j), x1, Y(l + 1, j)); g.stroke();
      } });
      g.globalCompositeOperation = 'source-over';
      model.forward(probe[0], probe[1]);
      S.forEach((n, l) => { for (let i = 0; i < n; i++) { const a = l ? model.L[l - 1].a[i] : probe[i], s = l === S.length - 1 ? a * 2 - 1 : a; g.beginPath(); g.arc(X(l), Y(l, i), 5, 0, 7); g.fillStyle = '#140b18'; g.fill(); g.fillStyle = `rgba(${s > 0 ? HOT : COLD},${.25 + Math.abs(s) * .75})`; g.fill(); } });
    }
    function drawCurve() {
      const [g, w, h] = fit(curve); if (hist.length < 2) return;
      const top = Math.max(.75, ...hist), gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#7a2a5e'); gr.addColorStop(1, '#ffb27a');
      g.beginPath(); hist.forEach((v, i) => g.lineTo(i / (hist.length - 1) * (w - 8), h - 4 - v / top * (h - 10))); g.strokeStyle = gr; g.lineWidth = 2; g.lineJoin = 'round'; g.stroke();
      g.beginPath(); g.arc(w - 8, h - 4 - hist.at(-1) / top * (h - 10), 3.5, 0, 7); g.fillStyle = '#ffe2c8'; g.fill();
    }
    let probe = [.3, .4];
    function draw() {
      drawMap(); drawNet(); drawCurve();
      const right = data.filter(d => (model.forward(d[0], d[1]) > .5) === !!d[2]).length;
      $('#pg-epoch').textContent = epoch; $('#pg-loss').textContent = hist.length ? hist.at(-1).toFixed(3) : '–'; $('#pg-acc').textContent = Math.round(right / data.length * 100) + '%';
    }

    root.addEventListener('click', e => { const s = e.target.closest('[data-set]'); if (s) { load(s.dataset.set); setRun(true); } });
    $('#pg-run').onclick = () => setRun(!running);
    $('#pg-reset').onclick = () => { restart(); setRun(true); };
    const showLr = () => $('#pg-lrv').textContent = lr().toFixed(3); $('#pg-lr').oninput = showLr; showLr();
    const pos = e => { const b = map.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2]; };
    map.addEventListener('pointermove', e => { probe = pos(e); if (!running) drawNet(); });
    map.addEventListener('click', e => { const [x, y] = pos(e), c = root.querySelector('[name=pg-class]:checked').value === '1' ? 1 : 0; for (let i = 0; i < 6; i++) data.push([x + rnd(.07), y + rnd(.07), c]); draw(); });

    new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) draw(); }, { threshold: .15 }).observe($('.lab'));
    addEventListener('resize', () => visible && draw());
    load('spiral');
    const loop = () => {
      if (visible && running && !document.hidden) {
        let l; for (let i = 0; i < 2; i++) { l = model.step(data, lr()); epoch++; }
        hist.push(l); if (hist.length > 400) hist = hist.filter((_, i) => i % 2 === 0);
        if (++tick % 2 === 0) draw();
      }
      requestAnimationFrame(loop);
    };
    loop();
  };
}
