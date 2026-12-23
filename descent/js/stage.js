/* The WebGL stage: one particle system behind the whole page.
   - morphs between formations as `goal` (a fractional stop index) changes
   - reacts to the pointer (push, swirl, heat) and to clicks (shockwave)
   - feeds each frame back on itself for light trails, then blurs for bloom */
window.Descent = window.Descent || {};
{
  const PARTICLE_VERT = /* glsl */`
    attribute vec4 aFrom, aTo;
    uniform float uTime, uMix, uSize, uFlow, uHeat, uVel, uSpread;
    uniform int uModeA, uModeB;
    uniform vec3 uMouse, uC0, uC1, uC2;
    uniform vec4 uShock;
    varying vec3 vCol; varying float vA;

    // cheap divergence-ish flow, used for drift and for the swirl mid-morph
    vec3 flow(vec3 p, float t){
      return vec3(sin(p.y*1.3+t)+cos(p.z*1.1-t*.7), sin(p.z*1.2+t*.9)+cos(p.x*1.4+t*.6), sin(p.x*1.1-t*.8)+cos(p.y*1.5+t))*.5;
    }

    // Each formation has its own way of being alive. g is brightness.
    vec4 live(int m, vec4 a, vec3 s, out float g){
      vec3 p = a.xyz; float v = a.w; g = 1.;
      if(m==0){                                   // funnel: spiralling to the minimum
        float life = fract(a.x + uTime*.028);
        float r = .1 + 5.6*pow(1.-life,1.3);
        float ang = a.y + uTime*.1 - 2.5*log(r+.35);
        p = vec3(cos(ang)*r, 1.5-2.3/(r+.6) + a.z*(.03+.045*r), sin(ang)*r);
        v = pow(1.-r/5.8,1.7)+.1*s.x;
        g = smoothstep(0.,.1,life)*smoothstep(1.,.95,life)*(.5+1.1*v);
      } else if(m==1){                            // noise
        p += flow(p*.7+s*3., uTime*.35)*.55;
        g = .35+.75*pow(s.y,3.)+.4*sin(uTime*2.+s.x*40.)*s.z;
      } else if(m==2){                            // network: a wave of activation or gradient
        float d = fract(uTime*.2); float front = mix(-4.6,4.6, uFlow>0.? d : 1.-d);
        float w = exp(-pow((p.x-front)*1.5,2.));
        g = .42+ (v>.7?.5:0.) + 2.4*w*abs(uFlow); v = clamp(v+w*.6*abs(uFlow),0.,1.);
      } else if(m==3){                            // two spirals
        float c=cos(uTime*.12), n=sin(uTime*.12); p.xz = mat2(c,n,-n,c)*p.xz; g=.7;
      } else if(m==4){                            // loss surface with contour lines
        float k = abs(fract(p.y*5.-uTime*.12)-.5)*2.;
        g = .5 + 1.3*smoothstep(.8,1.,k);
      } else if(m==5){                            // convolution: a window scanning the input
        float st = floor(uTime*3.), cx = (mod(st,7.)-3.)*.4, cy = (3.-mod(floor(st/7.),7.))*.4;
        float sc = clamp((p.x+3.2)/6.4,0.,1.); vec2 c = vec2(cy,cx)*(1.-sc*.9);
        vec2 q = abs(p.yz-c); float hit = step(max(q.x,q.y),mix(.32,.22,sc))*step(.2,v);
        g = .55 + 2.*hit; v = min(1.,v+hit*.5);
      } else if(m==6){                            // recurrence: one state, passed along
        float f = fract(uTime*.13)*10.-5.; float w = exp(-pow((p.x-f)*1.7,2.));
        p.yz *= 1.+w*.28; g = .45+2.2*w+(v>.98?.5:0.); v=min(1.,v+w*.4);
      } else if(m==7){                            // attention: one query lights up at a time
        float q = floor(mod(uTime*.9,11.)); float x = -3.6+q*.72;
        float w = exp(-pow((p.x-x)*1.8,2.)); g = .38+v*.5+1.7*w; v=min(1.,v+w*.4);
      } else if(m==8){                            // diffusion: noise out, picture in
        float n = smoothstep(.1,.95,.5+.5*cos(uTime*.42)); n*=n;
        p = mix(p, (s-.5)*7.*vec3(1.1,.9,.8), n*(.35+.65*s.y)); p += flow(p,uTime)*.03;
        g = .75-.3*n;
      } else if(m==9){                            // tunnel: falling through the layers
        float z = fract(p.z+uTime*.012+uVel*.0); p.z = -26.+z*36.;
        float a2 = p.z*.035+uTime*.05, c=cos(a2), n=sin(a2); p.xy = mat2(c,n,-n,c)*p.xy;
        v = z; g = smoothstep(0.,.3,z)*(.6+.8*step(.8,s.x));
      } else {                                    // theta*: converged, barely breathing
        p += flow(p*1.5,uTime*.5)*.025; g=.8;
      }
      return vec4(p,v);
    }

    void main(){
      vec3 s = position; float ga, gb;
      vec4 A = live(uModeA,aFrom,s,ga), B = live(uModeB,aTo,s,gb);
      float d = s.x*.45, m = smoothstep(d,d+.55,uMix), arc = sin(m*3.14159);
      vec4 q = mix(A,B,m); float g = mix(ga,gb,m);
      // travel along a swirl, not a straight line
      q.xyz += flow(q.xyz*.8+s*2.,uTime*.6)*arc*(.5+s.y*.9);
      float tw = arc*1.1*(s.z-.3), c=cos(tw), n=sin(tw); q.xz = mat2(c,n,-n,c)*q.xz;
      q.xyz += (s-.5)*uSpread*9.;                 // opening burst

      vec4 w = modelMatrix*vec4(q.xyz,1.); float heat = 0.;
      vec2 md = w.xy-uMouse.xy; float ml = length(md)+1e-4, f = exp(-ml*ml*1.5)*uMouse.z;
      w.xy += (md/ml*.5+vec2(-md.y,md.x)*.45)*f; w.z += f*.6; heat += f*.9;
      float age = uTime-uShock.w;
      if(age<3.){ vec3 sd = w.xyz-vec3(uShock.xy,0.); float sl=length(sd)+1e-4;
        float ring = exp(-pow((sl-age*5.)*1.5,2.))*exp(-age*1.5); w.xyz += sd/sl*ring*.9; heat += ring*1.6; }
      w.y += uVel*(s.z-.5)*1.6;

      vec4 mv = viewMatrix*w; gl_Position = projectionMatrix*mv;
      float v = clamp(q.w+heat*.5,0.,1.);
      vCol = v<.5 ? mix(uC0,uC1,v*2.) : mix(uC1,uC2,v*2.-1.);
      float bokeh = step(.988,s.y), near = smoothstep(.3,1.6,-mv.z);
      vA = (g+heat+arc*.35)*near*mix(1.,.16,bokeh)*uHeat;
      gl_PointSize = clamp(uSize*(.55+s.z*.9)*mix(1.,5.5,bokeh)/max(.3,-mv.z),1.,70.);
    }`;
  const PARTICLE_FRAG = /* glsl */`
    varying vec3 vCol; varying float vA;
    void main(){ float d = 1.-smoothstep(0.,.5,length(gl_PointCoord-.5)); gl_FragColor = vec4(vCol*d*d*vA,1.); }`;

  const QUAD = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
  const TRAIL = /* glsl */`
    varying vec2 vUv; uniform sampler2D tNew,tOld; uniform float uDecay;
    void main(){ vec2 z = .5+(vUv-.5)*.9945;
      gl_FragColor = max(texture2D(tNew,vUv), texture2D(tOld,z)*uDecay-.0006); }`;
  const BLUR = /* glsl */`
    varying vec2 vUv; uniform sampler2D tNew; uniform vec2 uDir;
    void main(){ vec4 c = texture2D(tNew,vUv)*.227;
      c += (texture2D(tNew,vUv+uDir*1.38)+texture2D(tNew,vUv-uDir*1.38))*.316;
      c += (texture2D(tNew,vUv+uDir*3.23)+texture2D(tNew,vUv-uDir*3.23))*.0703; gl_FragColor=c; }`;
  const FINAL = /* glsl */`
    varying vec2 vUv; uniform sampler2D tScene,tTrail,tBloom; uniform vec3 uBase,uGlow;
    uniform vec2 uLight,uPx; uniform float uVel,uTime,uAspect;
    float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
    void main(){
      vec2 c = vUv-.5, o = c*dot(c,c)*(.012+abs(uVel)*.05);
      vec3 s = vec3(texture2D(tScene,vUv+o).r, texture2D(tScene,vUv).g, texture2D(tScene,vUv-o).b);
      vec3 l = s + texture2D(tTrail,vUv).rgb*.34 + texture2D(tBloom,vUv).rgb*1.05;
      vec2 q = (vUv-uLight)*vec2(uAspect,1.);
      vec3 bg = uBase + uGlow*exp(-dot(q,q)*2.6)*.55;
      vec3 col = bg + (1.-exp(-l*1.35));
      col *= 1.-dot(c,c)*.75;
      col += (h(vUv*uPx+fract(uTime)*61.)-.5)*.022;
      gl_FragColor = vec4(col,1.); }`;

  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = t => t * t * (3 - 2 * t);

  class Stage {
    constructor(canvas, stops, { reduced = false } = {}) {
      this.stops = stops; this.reduced = reduced; this.canvas = canvas;
      this.goal = 0; this.at = 0; this.time = 20; this.vel = 0; this.flow = 1; this.spread = reduced ? 0 : 1; this.paused = false;
      this.mouse = { x: 0, y: 0, tx: 0, ty: 0, on: 0, ton: 0 };
      const small = Math.min(innerWidth, innerHeight) < 600 || (navigator.hardwareConcurrency || 8) <= 4;
      this.count = small ? 20000 : 56000;
      this.dprCap = small ? 1.5 : 1.75;

      const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
      r.autoClear = false;
      const float = r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float');
      this.texType = float ? THREE.HalfFloatType : THREE.UnsignedByteType;

      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 60);
      this.group = new THREE.Group(); this.scene.add(this.group);
      this.buildParticles(); this.buildPost(); this.resize();
      this.clock = performance.now(); this.slow = 0; this.frames = 0;
    }

    buildParticles() {
      const n = this.count, geo = this.geo = new THREE.BufferGeometry(), seed = new Float32Array(n * 3).map(Math.random);
      geo.setAttribute('position', new THREE.BufferAttribute(seed, 3));
      this.shapes = {};
      for (const { shape } of this.stops) this.shapes[shape] ??= new THREE.BufferAttribute(Descent.buildShape(shape, n), 4);
      const V = () => ({ value: new THREE.Vector3() }), F = (v = 0) => ({ value: v });
      this.u = { uTime: F(), uMix: F(), uSize: F(20), uFlow: F(1), uHeat: F(1), uVel: F(), uSpread: F(), uModeA: F(), uModeB: F(), uMouse: V(), uC0: V(), uC1: V(), uC2: V(), uShock: { value: new THREE.Vector4(0, 0, 0, -99) } };
      const mat = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: PARTICLE_VERT, fragmentShader: PARTICLE_FRAG, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
      this.points = new THREE.Points(geo, mat); this.points.frustumCulled = false; this.group.add(this.points);
      this.segment = -1; this.setSegment(0);
    }

    buildPost() {
      const rt = () => new THREE.WebGLRenderTarget(2, 2, { type: this.texType, depthBuffer: false });
      this.rt = { scene: rt(), t0: rt(), t1: rt(), b0: rt(), b1: rt() };
      const pass = (frag, uniforms) => new THREE.ShaderMaterial({ vertexShader: QUAD, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
      const T = () => ({ value: null });
      this.trail = pass(TRAIL, { tNew: T(), tOld: T(), uDecay: { value: .9 } });
      this.blur = pass(BLUR, { tNew: T(), uDir: { value: new THREE.Vector2() } });
      this.final = pass(FINAL, { tScene: T(), tTrail: T(), tBloom: T(), uBase: { value: new THREE.Vector3() }, uGlow: { value: new THREE.Vector3() }, uLight: { value: new THREE.Vector2(.5, .5) }, uPx: { value: new THREE.Vector2() }, uVel: { value: 0 }, uTime: { value: 0 }, uAspect: { value: 1 } });
      this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.final); this.quad.frustumCulled = false;
      this.quadScene = new THREE.Scene(); this.quadScene.add(this.quad); this.quadCam = new THREE.Camera();
    }

    resize() {
      const w = this.w = innerWidth, h = this.h = innerHeight, d = Math.min(devicePixelRatio || 1, this.dprCap);
      this.renderer.setPixelRatio(d); this.renderer.setSize(w, h, false);
      const W = Math.round(w * d), H = Math.round(h * d), s = (t, k) => t.setSize(Math.max(2, W >> k), Math.max(2, H >> k));
      s(this.rt.scene, 0); s(this.rt.t0, 1); s(this.rt.t1, 1); s(this.rt.b0, 2); s(this.rt.b1, 2);
      this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
      this.u.uSize.value = 0.027 * H;
      this.final.uniforms.uPx.value.set(W, H); this.final.uniforms.uAspect.value = w / h;
      this.fit = Math.min(1, Math.max(.46, w / h / 1.45));
      this.wide = Math.min(1, Math.max(0, (w - 760) / 320));   // 0 = stacked layout, 1 = side by side
    }

    setSegment(i) {
      if (i === this.segment) return; this.segment = i;
      const a = this.stops[i], b = this.stops[Math.min(i + 1, this.stops.length - 1)], id = s => Descent.shapeNames.indexOf(s.shape);
      // buffers are already on the GPU, so this only re-points two attributes
      this.geo.setAttribute('aFrom', this.shapes[a.shape]); this.geo.setAttribute('aTo', this.shapes[b.shape]);
      this.u.uModeA.value = id(a); this.u.uModeB.value = id(b);
    }

    toWorld(px, py) {                          // screen point on the z = 0 plane
      const v = new THREE.Vector3(px / this.w * 2 - 1, 1 - py / this.h * 2, .5).unproject(this.camera).sub(this.camera.position);
      return this.camera.position.clone().addScaledVector(v, -this.camera.position.z / v.z);
    }
    pointer(x, y, on = 1) { const m = this.mouse; m.px = x; m.py = y; m.ton = on; }
    shock(x, y) { const p = this.toWorld(x, y); this.u.uShock.value.set(p.x, p.y, 0, this.time); }

    /* how strongly a given formation is on screen, 0..1 */
    weight(shape) { const i = this.stops.findIndex(s => s.shape === shape); return Math.max(0, 1 - Math.abs(this.at - i) * 2.2); }

    frame(now) {
      const raw = Math.min(.1, (now - this.clock) / 1000); this.clock = now;
      if (this.paused || document.hidden) return;
      const dt = Math.min(raw, .05), k = r => 1 - Math.exp(-dt * r);
      this.time += dt * (this.reduced ? .15 : 1);
      this.at += (this.goal - this.at) * k(this.reduced ? 30 : 6.5);
      if (Math.abs(this.goal - this.at) < 1e-4) this.at = this.goal;
      this.vel += -this.vel * k(5);
      this.spread += -this.spread * k(1.5);

      const last = this.stops.length - 1, i = Math.min(last - 1, Math.max(0, Math.floor(this.at))), t = ease(Math.min(1, this.at - i));
      this.setSegment(i);
      const a = this.stops[i], b = this.stops[i + 1], n = key => mix(a[key] ?? 0, b[key] ?? 0, t), u = this.u, f = this.final.uniforms;
      const col = (dst, key, j) => { const p = a.rgb[key], q = b.rgb[key]; dst.set(mix(p[0], q[0], t), mix(p[1], q[1], t), mix(p[2], q[2], t)); };
      col(u.uC0.value, 0); col(u.uC1.value, 1); col(u.uC2.value, 2); col(f.uGlow.value, 3); f.uBase.value.set(.024, .012, .034);

      const m = this.mouse; if (m.px !== undefined) { const p = this.toWorld(m.px, m.py); m.tx = p.x; m.ty = p.y; }
      m.x += (m.tx - m.x) * k(9); m.y += (m.ty - m.y) * k(9); m.on += (m.ton - m.on) * k(4);
      const nx = m.px === undefined ? 0 : (m.px / this.w - .5) * m.on, ny = m.px === undefined ? 0 : (m.py / this.h - .5) * m.on;
      this.nx = mix(this.nx || 0, nx, k(3)); this.ny = mix(this.ny || 0, ny, k(3));

      const fit = mix(1, this.fit, 1 - n('free')), W = this.wide;
      this.group.position.set(n('x') * W, n('y') * W + n('my') * (1 - W), 0);
      this.group.scale.setScalar(n('scale') * fit);
      this.group.rotation.set(n('rx') + this.ny * .22, n('ry') + Math.sin(this.time * .16) * n('sway') + this.nx * .32, n('rz'));
      this.camera.position.set(this.nx * .5, -this.ny * .35, n('cam') + Math.sin(this.time * .23) * .12);
      this.camera.lookAt(this.nx * .12, 0, 0); this.camera.updateMatrixWorld();

      u.uTime.value = this.time; u.uMix.value = this.at - i; u.uFlow.value = this.flow; u.uSpread.value = this.spread;
      u.uVel.value = Math.max(-1.2, Math.min(1.2, this.vel)); u.uMouse.value.set(m.x, m.y, m.on * (this.reduced ? 0 : 1));
      u.uHeat.value = n('heat') * mix(.72, 1, W) * (this.count < 30000 ? 1.35 : 1);
      f.uLight.value.set(.5 + n('x') * .07 * W, .5 + n('my') * .1 * (1 - W)); f.uVel.value = this.vel; f.uTime.value = this.time;
      this.onframe?.(dt);
      this.draw(dt); this.adapt(raw);
    }

    draw(dt) {
      const r = this.renderer, { scene, t0, t1, b0, b1 } = this.rt;
      const blit = (mat, target) => { this.quad.material = mat; r.setRenderTarget(target); r.render(this.quadScene, this.quadCam); };
      r.setClearColor(0, 1); r.setRenderTarget(scene); r.clear(); r.render(this.scene, this.camera);
      this.trail.uniforms.tNew.value = scene.texture; this.trail.uniforms.tOld.value = t0.texture;
      this.trail.uniforms.uDecay.value = Math.pow(.9, dt * 60); blit(this.trail, t1);
      this.rt.t0 = t1; this.rt.t1 = t0;
      let src = t1; const B = this.blur.uniforms;
      for (const s of [1, 2.6]) {
        B.tNew.value = src.texture; B.uDir.value.set(s / b0.width, 0); blit(this.blur, b0);
        B.tNew.value = b0.texture; B.uDir.value.set(0, s / b0.height); blit(this.blur, b1); src = b1;
      }
      const f = this.final.uniforms; f.tScene.value = scene.texture; f.tTrail.value = t1.texture; f.tBloom.value = b1.texture; blit(this.final, null);
    }

    /* keep the frame rate: if frames run long, drop resolution first, then density */
    adapt(raw) {
      if (++this.frames < 40) return;
      this.slow = mix(this.slow, raw > 1 / 48 ? 1 : 0, .03);
      if (this.slow > .6) {
        this.slow = 0; this.frames = -40;
        if (this.dprCap > 1) { this.dprCap = Math.max(1, this.dprCap - .4); this.resize(); }
        else { this.density = Math.max(.3, (this.density || 1) * .72); this.geo.setDrawRange(0, Math.floor(this.count * this.density)); }
      }
    }
  }

  /* resolve the colour strings once */
  Stage.prepare = stops => stops.map(s => ({ scale: 1, cam: 9, heat: 1, sway: .15, ...s, rgb: s.colors.map(hex) }));
  Descent.Stage = Stage;
}
