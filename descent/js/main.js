/* Choreography: scroll, text, navigation, and which formation is on stage when. */
{
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches, touch = matchMedia('(hover: none)').matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  gsap.registerPlugin(ScrollTrigger, SplitText);

  /* ---------- the stage ------------------------------------------------ */
  // colours: low, middle and high end of the map, then the glow behind it.
  // x / y offset on wide screens, my offset on stacked ones.
  const magma = ['#5a1a6e', '#e0405f', '#ffc98f', '#4a1238'];
  const stops = Descent.Stage.prepare([
    { shape: 'funnel', colors: ['#4b1a78', '#e8445a', '#ffd9a0', '#5a1636'], x: 1.1, y: -.35, my: -.1, rx: .5, rz: -.12, scale: 1, cam: 9.2, sway: .12 },
    { shape: 'noise', colors: ['#3b2a78', '#8a3a8c', '#ffb48a', '#2a1040'], scale: 1.5, cam: 8.5, sway: .5, heat: .5 },
    { shape: 'network', colors: ['#6a2a7a', '#f0525a', '#ffe1b0', '#47122f'], x: 1.75, my: 1.7, ry: -.4, rx: .12, scale: .74, sway: .28 },
    { shape: 'spirals', colors: ['#1f8f86', '#8a3a6a', '#ff8a4c', '#16303a'], rx: .95, y: .2, scale: 1.35, cam: 8.5, heat: .42 },
    { shape: 'terrain', colors: ['#3a2a86', '#c23a74', '#ffc27e', '#3a1440'], x: -1.75, y: .25, my: 1.9, rx: .72, ry: .5, scale: .84, sway: .1 },
    { shape: 'conv', colors: ['#25607a', '#3fb8a8', '#f2ffd8', '#0f3038'], x: 1.7, y: .75, my: 1.1, ry: -.62, rx: .2, scale: .95, sway: .16 },
    { shape: 'recurrent', colors: ['#7a2a3a', '#ff7a45', '#fff0c0', '#4a1c14'], x: -1.5, y: 1.2, my: 1.1, ry: .45, rx: .16, scale: .82, sway: .2 },
    { shape: 'attention', colors: ['#4a2a9a', '#d8509a', '#ffe0e8', '#34124a'], x: 1.7, y: .85, my: 1.1, ry: -.35, rx: .35, scale: .88, sway: .3 },
    { shape: 'diffusion', colors: ['#8a1a4a', '#ff5a6a', '#ffe6a8', '#4a0f2c'], x: -2.2, y: .7, my: 1.1, rx: -.35, ry: .3, scale: .84, sway: .35 },
    { shape: 'tunnel', colors: ['#3a1a7a', '#e04a6a', '#ffd9a0', '#3a1040'], cam: 9, free: 1, heat: .8, sway: .06 },
    { shape: 'theta', colors: ['#a02a5a', '#ff7a45', '#fff0c8', '#5a1a26'], x: 2.5, y: .1, my: 2.15, scale: 1, sway: .3, heat: .62 }
  ]);
  let stage = null;
  try { stage = new Descent.Stage($('#stage'), stops, { reduced }); window.Descent.stage = stage; }
  catch (e) { console.warn('WebGL unavailable, continuing without the particle stage.', e); }

  // where each stop holds still: [from, to] in page pixels. Between holds, it morphs.
  let holds = [];
  const measure = () => {
    const vh = innerHeight, box = s => { const r = $(s).getBoundingClientRect(), t = r.top + scrollY; return [t, t + r.height - vh]; };
    const hold = (s, pad = .1) => { const [a, b] = box(s); return [a - vh * pad, Math.max(b + vh * pad, a)]; };
    const [a, b] = box('#architectures'), q = (b - a) / 9;
    const panel = i => [a + q * i * 2.67 - (i ? 0 : vh * .1), a + q * (i * 2.67 + 1)];
    const at = box('#attention'), d = hold('#depth');
    holds = [[0, vh * .12], hold('#intro', -.12), hold('#network'), hold('#playground', -.05), hold('#landscape'), panel(0), panel(1), panel(2), [panel(3)[0], at[0] - vh * .1], [at[1] - vh * 1.1, d[1]], [$('#begin').offsetTop - vh * .05, 1e9]];
  };
  const goalAt = y => {
    for (let i = 0; i < holds.length - 1; i++) if (y < holds[i + 1][0]) return i + clamp((y - holds[i][1]) / (holds[i + 1][0] - holds[i][1]));
    return holds.length - 1;
  };

  /* ---------- scrolling ------------------------------------------------ */
  const lenis = reduced ? null : new Lenis({ lerp: .1, wheelMultiplier: .95 });
  const go = (el, extra = 0) => { const y = el.id === 'top' ? 0 : el.getBoundingClientRect().top + scrollY + extra; lenis ? lenis.scrollTo(y, { duration: 2.2, easing: t => t < .5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2 }) : scrollTo(0, y); };
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]'); if (!a) return; const el = $(a.getAttribute('href')); if (!el) return;
    e.preventDefault(); closeMenu(); history.replaceState?.(null, '', a.getAttribute('href'));
    go(el, { attention: innerHeight * 1.0, depth: innerHeight * .35, landscape: innerHeight * .4 }[el.id] || 0);
    if (!el.hasAttribute('tabindex')) el.tabIndex = -1; el.focus({ preventScroll: true });
  });

  const hud = { loss: $('.hud b'), fg: $('.hud .fg'), dot: $('.hud circle') };
  const curveY = p => 4 + 46 * (1 - Math.exp(-4.2 * p)) + Math.sin(p * 46) * 2.4 * Math.exp(-3 * p) * p * 4;
  { const d = Array.from({ length: 81 }, (_, i) => `${i ? 'L' : 'M'}${i * 1.5} ${curveY(i / 80).toFixed(2)}`).join(''); $$('.hud path').forEach(p => p.setAttribute('d', d)); }
  const nav = $('.nav'), links = $$('.nav nav a'), attention = $('#attention');
  const hudAvoid = $$('.big, .trio, .lab, .cta .row, .shelf, footer');
  let lastY = 0;
  const onScroll = () => {
    const y = scrollY, p = clamp(y / Math.max(1, document.documentElement.scrollHeight - innerHeight));
    hud.fg.style.strokeDashoffset = 1 - p; hud.dot.setAttribute('cx', p * 120); hud.dot.setAttribute('cy', curveY(p));
    hud.loss.textContent = (.012 + 2.291 * Math.exp(-5 * p) * (1 - p)).toFixed(3);
    if (Math.abs(y - lastY) > 6) { nav.classList.toggle('away', y > lastY && y > innerHeight && !menu.classList.contains('open')); lastY = y; }
    const mid = y + innerHeight / 2; links.forEach(a => { const s = $(a.getAttribute('href')); a.classList.toggle('on', mid > s.offsetTop && mid < s.offsetTop + s.offsetHeight); });
    // the gauge steps aside whenever content needs its corner
    const busy = hudAvoid.some(el => { const r = el.getBoundingClientRect(); return r.top < innerHeight - 10 && r.bottom > innerHeight - 130; });
    const r = attention.getBoundingClientRect(); $('.hud').classList.toggle('hide', busy || (r.top < innerHeight * .1 && r.bottom > innerHeight * 1.05));
    if (stage) stage.goal = goalAt(y);
  };
  const menu = $('#menu'), burger = $('.burger');
  const closeMenu = () => { menu.classList.remove('open'); burger.setAttribute('aria-expanded', false); };
  burger.onclick = () => burger.setAttribute('aria-expanded', menu.classList.toggle('open'));
  addEventListener('keydown', e => e.key === 'Escape' && closeMenu());

  /* ---------- modules -------------------------------------------------- */
  Descent.playground($('#playground'));
  Descent.attention(attention);
  const race = Descent.landscape($('#landscape'), stage);
  const steps = $$('.network .steps article');

  /* ---------- text and section choreography ---------------------------- */
  const letters = $$('h1 span');
  letters.forEach((l, i) => l.style.setProperty('--y', (.52 * (1 - Math.exp(-i * .55))).toFixed(3)));

  const splitReveal = (el, trigger = el) => SplitText.create(el, { type: 'lines', mask: 'lines', linesClass: 'line', autoSplit: true, onSplit: s => gsap.from(s.lines, { yPercent: 110, rotate: 2.5, transformOrigin: '0 100%', duration: 1.3, ease: 'expo.out', stagger: .09, scrollTrigger: { trigger, start: 'top 86%' } }) });
  const eras = $$('.eras article'), arch = $$('.track article'), archTicks = $$('.architectures .ticks i'), netTicks = $$('.network .ticks i');

  // four equal moves inside a pinned section
  const stepTo = p => {
    const s = clamp(p * 4, 0, 3.999), i = s | 0;
    netTicks.forEach((t, k) => t.style.setProperty('--p', clamp(s - k)));
    if (stage) stage.flow = [1, 0, -1, 0][i];
    if (stepTo.i === i) return; const back = i < stepTo.i, old = steps[stepTo.i]; stepTo.i = i;
    steps.forEach((el, k) => { if (k !== i) { gsap.killTweensOf([el, ...el.children]); if (el === old && !reduced) gsap.to(el, { autoAlpha: 0, y: back ? 30 : -30, filter: 'blur(8px)', duration: .35, ease: 'power2.in' }); else gsap.set(el, { autoAlpha: 0 }); } });
    const el = steps[i]; gsap.killTweensOf([el, ...el.children]); gsap.set(el, { autoAlpha: 1, y: 0, filter: 'none' });
    if (!reduced) gsap.fromTo(el.children, { autoAlpha: 0, y: back ? -34 : 34 }, { autoAlpha: 1, y: 0, duration: .9, ease: 'expo.out', stagger: .07, delay: old ? .22 : 0 });
    if (stage && old && (i === 1 || i === 3)) { const x = innerWidth * (stage.wide ? .72 : .5); stage.shock(x, innerHeight * (stage.wide ? .5 : .3)); }
  };
  stepTo.i = -1; stepTo(0);
  ScrollTrigger.create({ trigger: '#network', start: 'top top', end: 'bottom bottom', onUpdate: s => stepTo(s.progress) });

  // sideways track: hold on each panel, glide between them (same timing as `holds`)
  const tl = gsap.timeline({ scrollTrigger: { trigger: '#architectures', start: 'top top', end: 'bottom bottom', scrub: true, onUpdate: s => archTicks.forEach((t, k) => t.style.setProperty('--p', clamp((s.progress * 9 - k * 2.67) / (k === 3 ? .99 : 2.2)))) } });
  arch.slice(1).forEach((_, i) => tl.to('.track', { xPercent: -25 * (i + 1), duration: 1.67, ease: 'power2.inOut' }, 1 + i * 2.67));
  tl.set({}, {}, 9);
  if (!reduced) arch.forEach((a, i) => { const c = a.firstElementChild.children; if (i) tl.from(c, { x: 260, opacity: 0, stagger: .1, duration: 1.1, ease: 'power2.out' }, 1.35 + (i - 1) * 2.67); });

  // iris in, iris out
  const iris = v => `circle(${v}% at 50% 50%)`;
  gsap.timeline({ scrollTrigger: { trigger: '#attention', start: reduced ? 'top 60%' : 'top 40%', end: 'bottom bottom', scrub: true } })
    .fromTo('.iris', { clipPath: iris(0) }, { clipPath: iris(76), duration: .9, ease: 'power2.in' })
    .fromTo('.att', { scale: reduced ? 1 : .72 }, { scale: 1, duration: 1, ease: 'power2.out' }, 0)
    .to('.att', { scale: reduced ? 1 : 1.5, opacity: 0, duration: .5, ease: 'power2.in' }, 2.1)
    .to('.iris', { clipPath: iris(0), duration: .75, ease: 'power2.out' }, 2.2);

  // eras come out of the distance and pass the camera
  const deep = gsap.timeline({ scrollTrigger: { trigger: '#depth', start: 'top 30%', end: 'bottom bottom', scrub: reduced ? true : .4 } });
  eras.forEach((e, i) => {
    deep.fromTo(e, { scale: reduced ? 1 : .12, autoAlpha: 0, filter: 'blur(10px)' }, { scale: 1, autoAlpha: 1, filter: 'blur(0px)', duration: .7, ease: 'power2.out' }, i * 1.25);
    if (i < eras.length - 1) deep.to(e, { scale: reduced ? 1 : 5, autoAlpha: 0, filter: 'blur(6px)', duration: .55, ease: 'power3.in' }, i * 1.25 + .9);
  });
  deep.to({}, { duration: .35 });

  if (!reduced) {
    // opening
    gsap.timeline({ delay: .15 })
      .from(letters, { yPercent: -160, opacity: 0, duration: 1.9, ease: 'expo.out', stagger: .085 })
      .from('.lede > *, .hint', { y: 44, opacity: 0, duration: 1.3, ease: 'expo.out', stagger: .12 }, .9)
      .from(nav, { autoAlpha: 0, duration: 1 }, 1.1).from('.hud', { autoAlpha: 0, duration: 1 }, 1.2);
    gsap.to('.hero h1', { yPercent: 45, scale: 1.25, opacity: 0, transformOrigin: '30% 50%', ease: 'power1.in', scrollTrigger: { trigger: '.hero', start: 'top top', end: '85% top', scrub: true } });
    gsap.to('.lede', { y: -140, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });

    // introduction: the paragraph is read by the scroll
    SplitText.create('.big', { type: 'words', autoSplit: true, onSplit: s => gsap.fromTo(s.words, { opacity: .13 }, { opacity: 1, stagger: .1, ease: 'none', scrollTrigger: { trigger: '.big', start: 'top 78%', end: 'bottom 48%', scrub: .5 } }) });
    gsap.from('.trio > div', { y: i => 90 + i * 70, opacity: 0, ease: 'power2.out', stagger: .1, scrollTrigger: { trigger: '.trio', start: 'top 98%', end: 'top 58%', scrub: .6 } });

    splitReveal('.network h2'); splitReveal('.head h2'); splitReveal('.cta h2');
    gsap.from('.head p', { opacity: 0, y: 40, duration: 1.2, ease: 'expo.out', scrollTrigger: { trigger: '.head', start: 'top 80%' } });
    gsap.from('.lab', { rotateX: 24, scale: .86, y: 120, opacity: .2, transformPerspective: 1300, ease: 'power2.out', scrollTrigger: { trigger: '.lab', start: 'top 100%', end: 'top 45%', scrub: .5 } });
    gsap.from('.panel', { xPercent: 30, opacity: 0, duration: 1.4, ease: 'expo.out', scrollTrigger: { trigger: '#landscape', start: 'top 35%', toggleActions: 'play none none reverse' } });
    gsap.from('.cta p, .cta .row', { opacity: 0, y: 50, duration: 1.2, stagger: .12, ease: 'expo.out', scrollTrigger: { trigger: '.cta p', start: 'top 88%' } });
    gsap.from('.card', { rotateX: -38, y: 130, opacity: 0, transformOrigin: '50% 0', duration: 1.4, ease: 'expo.out', stagger: .12, clearProps: 'transform,opacity', scrollTrigger: { trigger: '.shelf', start: 'top 88%' } });
    gsap.from('.word', { yPercent: 55, ease: 'none', scrollTrigger: { trigger: 'footer', start: 'top bottom', end: 'bottom bottom', scrub: true } });
  }

  /* ---------- pointer -------------------------------------------------- */
  let px = -1e4, py = -1e4;
  addEventListener('pointermove', e => { px = e.clientX; py = e.clientY; stage?.pointer(px, py); }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => stage?.pointer(px, py, 0));
  addEventListener('pointerup', e => e.pointerType !== 'mouse' && stage?.pointer(px, py, 0));
  addEventListener('click', e => { if (stage && e.clientX && !reduced && !e.target.closest('input,label,.lab,.panel,.iris')) stage.shock(e.clientX, e.clientY); });

  $$('.btn, .card').forEach(el => {
    const card = el.matches('.card'), still = reduced || touch;
    el.addEventListener('pointermove', e => {
      const r = el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, u = x / r.width - .5, v = y / r.height - .5;
      el.style.setProperty('--px', x + 'px'); el.style.setProperty('--py', y + 'px'); if (still) return;
      gsap.to(el, card ? { rotateY: u * 14, rotateX: -v * 14, z: 30, duration: .6, ease: 'power3.out' } : { x: u * 16, y: v * 12, duration: .5, ease: 'power3.out' });
    });
    el.addEventListener('pointerleave', () => !still && gsap.to(el, { x: 0, y: 0, z: 0, rotateX: 0, rotateY: 0, duration: 1.1, ease: 'elastic.out(1,.45)' }));
  });
  $('[data-burst]').addEventListener('click', () => { if (stage && !reduced) stage.spread = .8; });

  // hero letters: weight is activation, distance to the pointer is the input
  const act = letters.map(() => 0);
  const activate = t => letters.forEach((l, i) => {
    const r = l.getBoundingClientRect(), d = Math.hypot(px - (r.left + r.width / 2), (py - (r.top + r.height / 2)) * .8) / (innerWidth * .16);
    const idle = .22 + .2 * Math.sin(t * 1.1 - i * .75), target = Math.max(idle, Math.exp(-d * d) * (stage?.mouse.ton ?? 1));
    act[i] += (target - act[i]) * .09; l.style.setProperty('--w', Math.round(250 + act[i] * 620));
  });

  /* ---------- one loop for everything ---------------------------------- */
  if (stage) stage.onframe = race;
  gsap.ticker.lagSmoothing(0);
  gsap.ticker.add((t, dtMs) => {
    lenis?.raf(t * 1000);
    if (scrollY < innerHeight && !reduced) activate(t);
    if (stage) {
      if (lenis) stage.vel += (clamp(lenis.velocity / 90, -1, 1) - stage.vel) * .12;
      const r = attention.getBoundingClientRect(); stage.paused = r.top < -innerHeight * .75 && r.bottom > innerHeight * 1.9;  // iris fully open: nothing to see behind it
      stage.frame(performance.now());
    } else race(dtMs / 1000);
  });

  const refresh = () => { measure(); onScroll(); };
  addEventListener('scroll', onScroll, { passive: true });
  let width = innerWidth;
  addEventListener('resize', () => { if (touch && innerWidth === width) return; width = innerWidth; stage?.resize(); refresh(); });
  ScrollTrigger.addEventListener('refresh', refresh);
  addEventListener('load', () => ScrollTrigger.refresh());
  document.fonts?.load('italic 200px "STIX Two Text"', 'θ*').then(() => { if (stage) { stage.shapes.theta.array.set(Descent.buildShape('theta', stage.count)); stage.shapes.theta.needsUpdate = true; } ScrollTrigger.refresh(); });
  refresh(); if (stage) stage.at = stage.goal;
}
