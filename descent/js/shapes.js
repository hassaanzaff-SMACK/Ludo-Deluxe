/* Particle formations.
   Every generator fills a Float32Array of vec4 (x, y, z, v): position plus a
   0..1 "value" that the shader looks up in the section's colour map.
   Points are drawn in random order, so rendering only the first N of them
   still shows the whole shape at a lower density. */
window.Descent = window.Descent || {};
{
  const R = Math.random, TAU = Math.PI * 2;
  const gauss = () => Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(TAU * R());
  const pick = a => a[(R() * a.length) | 0];
  const lerp = (a, b, t) => a + (b - a) * t;

  /* The loss surface. Shared by the particles and by the optimiser demo. */
  const loss = (x, z) =>
    0.075 * (x * x + z * z)
    - 1.75 * Math.exp(-((x - 1.7) ** 2 + (z + 0.9) ** 2) / 1.3)
    - 1.0 * Math.exp(-((x + 1.8) ** 2 + (z - 1.1) ** 2) / 0.9)
    + 0.16 * Math.sin(2.1 * x) * Math.cos(1.9 * z) + 0.9;

  /* Network topology used by the "network" shape. */
  const layers = [5, 8, 8, 6, 3].map((n, i) =>
    Array.from({ length: n }, (_, k) => {
      const ring = n > 5, a = (k / n) * TAU + i * 0.4;
      return [-3.7 + i * 1.85, ring ? Math.cos(a) * 1.75 : (k - (n - 1) / 2) * 0.85, ring ? Math.sin(a) * 1.75 : 0];
    }));

  const shapes = {
    /* phase, angle, thickness; the shader turns these into a spiral funnel */
    funnel() {
      const arm = (R() * 5) | 0, loose = R() < 0.35;
      return [R(), loose ? R() * TAU : (arm / 5) * TAU + gauss() * 0.16, gauss() * 0.5, R()];
    },

    noise() {
      const r = 3.3 * Math.cbrt(R()), u = R() * 2 - 1, a = R() * TAU, s = Math.sqrt(1 - u * u);
      return [r * s * Math.cos(a), r * u, r * s * Math.sin(a), R()];
    },

    network() {
      if (R() < 0.3) {
        const n = pick(pick(layers)), u = R() * 2 - 1, a = R() * TAU, s = Math.sqrt(1 - u * u), r = 0.17;
        return [n[0] + r * s * Math.cos(a), n[1] + r * u, n[2] + r * s * Math.sin(a), 0.75 + R() * 0.25];
      }
      const l = (R() * (layers.length - 1)) | 0, a = pick(layers[l]), b = pick(layers[l + 1]), t = R(), j = 0.012;
      return [lerp(a[0], b[0], t) + gauss() * j, lerp(a[1], b[1], t) + gauss() * j, lerp(a[2], b[2], t) + gauss() * j, 0.15 + R() * 0.35];
    },

    /* the classic two-spirals dataset, drawn as a pair of ribbons */
    spirals() {
      const c = R() < 0.5 ? 0 : 1, t = Math.sqrt(R()), a = t * TAU * 1.6 + c * Math.PI, r = 0.25 + t * 3.4;
      return [r * Math.cos(a) + gauss() * 0.1, gauss() * 0.12 + (c ? 0.35 : -0.35) * (1 - t), r * Math.sin(a) + gauss() * 0.1, c ? 0.9 + R() * 0.1 : R() * 0.12];
    },

    terrain() {
      let x, z;
      if (R() < 0.45) {                       // lattice lines
        const g = 0.25, u = R() * 8 - 4, s = Math.round((R() * 8 - 4) / g) * g;
        [x, z] = R() < 0.5 ? [u, s] : [s, u];
      } else { x = R() * 8 - 4; z = R() * 8 - 4; }
      const y = loss(x, z);
      return [x, y - 1, z, Math.min(1, Math.max(0, 1 - (y + 0.65) / 2.6))];
    },

    /* feature maps that shrink as they get deeper, joined by receptive fields */
    conv() {
      const maps = [[16, 0.2], [12, 0.2], [8, 0.2], [4, 0.24], [1, 0.4]], X = i => -3.2 + i * 1.6;
      if (R() < 0.16) {
        const i = (R() * 4) | 0, [n, s] = maps[i], h = n * s * 0.5, t = R(), cy = pick([-1, 1]), cz = pick([-1, 1]);
        const k = maps[i + 1][0] * maps[i + 1][1] * 0.5;
        return [lerp(X(i), X(i + 1), t), lerp(h, k, t) * cy, lerp(h, k, t) * cz, 0.1];
      }
      const i = pick([0, 0, 0, 0, 1, 1, 1, 2, 2, 3, 4]), [n, s] = maps[i];
      const a = (R() * n) | 0, b = (R() * n) | 0, f = 0.8;
      const on = i === 0 ? Math.hypot(a - 7.5, b - 7.5) : ((a * 7 + b * 13 + i * 5) % 9);
      const v = i === 0 ? (on > 3.6 && on < 6 ? 0.95 : 0.28) : 0.3 + on / 13;
      return [X(i), (a - n / 2 + 0.5 + (R() - 0.5) * f) * s, (b - n / 2 + 0.5 + (R() - 0.5) * f) * s, v];
    },

    /* one cell unrolled through time, with a line of memory through the middle */
    recurrent() {
      if (R() < 0.18) return [R() * 8.4 - 4.2, gauss() * 0.035, gauss() * 0.035, 1];
      const t = R(), a = t * TAU * 9, r = 1.35 + 0.35 * Math.sin(t * TAU * 1.5);
      const w = gauss() * 0.05;
      return [-4.2 + t * 8.4 + w, Math.cos(a) * r + w, Math.sin(a) * r + gauss() * 0.05, 0.1 + 0.6 * t];
    },

    /* every token attends to every token: arcs fanned round one axis */
    attention() {
      const n = 11, X = i => -3.6 + (i * 7.2) / (n - 1), i = (R() * n) | 0;
      if (R() < 0.16) {
        const u = R() * 2 - 1, a = R() * TAU, s = Math.sqrt(1 - u * u);
        return [X(i) + 0.12 * s * Math.cos(a), 0.12 * u, 0.12 * s * Math.sin(a), 1];
      }
      let j = (R() * n) | 0; if (j === i) j = (i + 3) % n;
      const t = R() * Math.PI, rad = Math.abs(X(j) - X(i)) / 2, m = (X(i) + X(j)) / 2;
      const fan = ((i * 5 + j * 3) % 12) / 12 * TAU, y = Math.sin(t) * rad * 0.85;
      return [m + Math.cos(t) * rad, y * Math.cos(fan) + gauss() * 0.01, y * Math.sin(fan) + gauss() * 0.01, 0.08 + ((i * 7 + j * 11) % 10) / 13];
    },

    /* a flower, which the shader keeps dissolving into noise and recovering */
    diffusion() {
      if (R() < 0.14) {
        const u = R(), a = R() * TAU, r = 0.42 * Math.sqrt(u);
        return [r * Math.cos(a), r * Math.sin(a), 0.75 - r * r, 1];
      }
      const ring = pick([0, 0, 0, 1, 1, 2]), n = [8, 7, 5][ring], len = [3.1, 2.2, 1.35][ring];
      const k = (R() * n) | 0, t = Math.sqrt(R()), w = (R() + R() - 1);
      const base = ((k + ring * 0.5) / n) * TAU, half = Math.sin(Math.PI * Math.pow(t, 0.8)) * 0.42 * (len / 3.1) * 1.9;
      const r = t * len, side = w * half;
      const z = ring * 0.4 + Math.sin(t * 2.4) * (0.35 + ring * 0.35) - side * side * 0.8;
      return [Math.cos(base) * r - Math.sin(base) * side, Math.sin(base) * r + Math.cos(base) * side, z, 0.15 + 0.65 * (1 - t) + Math.abs(w) * 0.12];
    },

    /* square frames receding down z: layers stacked on layers */
    tunnel() {
      const s = R() * 4, e = s | 0, u = (s - e) * 2 - 1, h = 2.5, rail = R() < 0.25;
      const p = rail ? pick([-1, 1]) : u;
      const xy = [[p, 1], [1, p], [p, -1], [-1, p]][e];
      return [xy[0] * h + gauss() * 0.015, xy[1] * h + gauss() * 0.015, rail ? R() : ((R() * 16) | 0) / 16 + gauss() * 0.0006, R()];
    },

    theta: null                                // sampled from type, see below
  };

  /* θ*, the converged weights: sample filled pixels of the glyphs */
  const glyphSampler = () => {
    const c = document.createElement('canvas'), w = (c.width = 420), h = (c.height = 300), g = c.getContext('2d', { willReadFrequently: true });
    g.font = 'italic 300px "STIX Two Text","Times New Roman",serif';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
    g.fillText('θ', w * 0.42, h * 0.54);
    g.font = '190px "STIX Two Text","Times New Roman",serif';
    g.fillText('*', w * 0.74, h * 0.42);
    const d = g.getImageData(0, 0, w, h).data, at = (x, y) => d[(y * w + x) * 4 + 3] > 120, fill = [], edge = [];
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (at(x, y)) {
      fill.push([x, y]);
      if (!at(x - 1, y) || !at(x + 1, y) || !at(x, y - 1) || !at(x, y + 1)) edge.push([x, y]);
    }
    if (!fill.length) return shapes.noise;
    return () => {
      const rim = R() < 0.45, [x, y] = pick(rim ? edge : fill), s = 0.0185;
      return [(x - w / 2 + R()) * s, (h / 2 - y + R()) * s, (R() - 0.5) * 0.75, rim ? 0.85 + R() * 0.15 : R() * 0.55];
    };
  };

  Descent.loss = loss;
  Descent.shapeNames = Object.keys(shapes);
  Descent.buildShape = (name, count) => {
    const f = name === 'theta' ? glyphSampler() : shapes[name], out = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) out.set(f(), i * 4);
    return out;
  };
}
