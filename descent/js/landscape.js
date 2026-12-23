/* Three optimisers racing down the particle terrain.
   They follow the numerical gradient of the same function the terrain is drawn from. */
window.Descent = window.Descent || {};
Descent.landscape = (root, stage) => {
  const $ = s => root.querySelector(s), f = Descent.loss, H = 1e-3;
  const grad = (x, z) => [(f(x + H, z) - f(x - H, z)) / (2 * H), (f(x, z + H) - f(x, z - H)) / (2 * H)];
  const lr = () => 10 ** +$('#ls-lr').value;
  const rules = {
    sgd: { color: '#7ce2d0', step(o, g, a) { return g.map(v => -a * v); } },
    momentum: { color: '#ff5fa2', step(o, g, a) { o.m = o.m.map((m, i) => .9 * m - a * .35 * g[i]); return o.m; } },
    adam: { color: '#fff0c9', step(o, g, a) { const t = ++o.t; return g.map((v, i) => { o.m[i] = .9 * o.m[i] + .1 * v; o.v[i] = .99 * o.v[i] + .01 * v * v; return -a * .6 * (o.m[i] / (1 - .9 ** t)) / (Math.sqrt(o.v[i] / (1 - .99 ** t)) + 1e-6); }); } }
  };
  const TRAIL = 700, balls = Object.entries(rules).map(([name, r]) => {
    const b = { name, r, out: $(`[data-opt=${name}] output`), bar: $(`[data-opt=${name}] i`) };
    if (stage) {
      const geo = new THREE.BufferGeometry(), c = [1, 3, 5].map(i => parseInt(r.color.slice(i, i + 2), 16) / 255);
      b.pos = new Float32Array(TRAIL * 3); geo.setAttribute('position', new THREE.BufferAttribute(b.pos, 3));
      const mat = new THREE.ShaderMaterial({
        uniforms: { uA: { value: 0 }, uC: { value: new THREE.Vector3(...c) }, uN: { value: 1 }, uS: stage.u.uSize }, transparent: true, depthTest: false, depthWrite: false,
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
        vertexShader: 'uniform float uN,uS; varying float k; void main(){ k=float(gl_VertexID)/max(1.,uN-1.); bool head=gl_VertexID>=int(uN)-1; vec4 p=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; gl_PointSize=uS*(head?11.:2.1)/-p.z; k=head?3.:.25+k*.8; }',
        fragmentShader: 'uniform vec3 uC; uniform float uA; varying float k; void main(){ float d=1.-smoothstep(0.,.5,length(gl_PointCoord-.5)); gl_FragColor=vec4(uC*d*d*k*uA,1.); }'
      });
      b.pts = new THREE.Points(geo, mat); b.pts.frustumCulled = false; stage.group.add(b.pts);
    }
    return b;
  });

  let acc = 0;
  const say = b => { const l = f(b.x, b.z); b.out.textContent = b.lost ? 'diverged' : l.toFixed(2); b.bar.style.transform = `scaleX(${b.lost ? 1 : Math.min(1, Math.max(.02, (l + .75) / 3))})`; };
  const plot = b => { if (!b.pos) return; if (b.n === TRAIL) { b.pos.copyWithin(0, 3); b.n--; } b.pos.set([b.x, f(b.x, b.z) - .93, b.z], b.n++ * 3); b.pts.geometry.setDrawRange(0, b.n); b.pts.material.uniforms.uN.value = b.n; b.pts.geometry.attributes.position.needsUpdate = true; };
  const drop = (x, z) => { for (const b of balls) { Object.assign(b, { x, z, m: [0, 0], v: [0, 0], t: 0, n: 0, lost: false, done: 0 }); plot(b); say(b); } $('#ls-note').textContent = 'Same start, same slope, three ways of using it.'; };

  const tick = dt => {
    const w = stage ? stage.weight('terrain') : 1;
    if (stage) for (const b of balls) b.pts.material.uniforms.uA.value = w;
    if (w < .3) return;
    for (acc += dt; acc > 1 / 30; acc -= 1 / 30) for (const b of balls) {
      if (b.lost || b.done > 60) continue;
      const d = b.r.step(b, grad(b.x, b.z), lr()), x0 = b.x, z0 = b.z;
      b.x += d[0]; b.z += d[1];
      if (!(Math.hypot(b.x, b.z) < 5.6)) { b.lost = true; b.x = x0; b.z = z0; }
      else for (let i = 1; i <= 4; i++) { const X = b.x, Z = b.z; b.x = x0 + (X - x0) * i / 4; b.z = z0 + (Z - z0) * i / 4; plot(b); b.x = X; b.z = Z; }
      b.done = Math.hypot(d[0], d[1]) < 4e-4 ? b.done + 1 : 0; say(b);
      if (balls.every(q => q.lost || q.done > 60)) {
        const best = balls.filter(q => !q.lost && f(q.x, q.z) < -.4).map(q => ({ sgd: 'SGD', momentum: 'Momentum', adam: 'Adam' })[q.name]);
        $('#ls-note').textContent = best.length === 3 ? 'All three reached the deep basin.' : best.length ? `${best.join(' and ')} reached the deep basin. The rest settled for less.` : 'Nobody found the deep basin. Try another starting point.';
      }
    }
  };

  /* click on the terrain: cast a ray, march it to the surface */
  root.addEventListener('click', e => {
    if (!stage || e.target.closest('.panel,a,button,input,label') || stage.weight('terrain') < .5) return;
    const ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), stage.camera);
    stage.group.updateMatrixWorld(); const inv = stage.group.matrixWorld.clone().invert(), o = ray.ray.origin.clone().applyMatrix4(inv), d = ray.ray.direction.clone().transformDirection(inv);
    for (let t = 0; t < 30; t += .03) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; if (Math.abs(x) < 4 && Math.abs(z) < 4 && y < f(x, z) - 1) return drop(x, z); }
  });
  const random = () => { const a = Math.random() * 6.283; drop(Math.cos(a) * 3.3, Math.sin(a) * 3.3); };
  $('#ls-drop').onclick = random;
  const show = () => $('#ls-lrv').textContent = lr().toFixed(3); $('#ls-lr').oninput = show; show();
  drop(-3.1, -1.6);
  return tick;
};
