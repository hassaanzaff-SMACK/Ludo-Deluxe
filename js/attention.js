/* Attention explorer: pick a word, see where it looks. Weights are illustrative. */
window.Descent = window.Descent || {};
Descent.attention = root => {
  const line = root.querySelector('.tokens'), svg = root.querySelector('svg'), note = root.querySelector('.att-note');
  const words = line.dataset.text.split(' ');
  const W = {                                   // strongest links per query word; the rest share what is left
    0: { 1: .7 }, 1: { 0: .3, 10: .22, 3: .2 }, 2: { 3: .5, 1: .25 }, 3: { 1: .32, 5: .3, 2: .22 }, 4: { 5: .75 }, 5: { 3: .45, 4: .3 },
    6: { 3: .3, 8: .25, 10: .25 }, 7: { 1: .62, 10: .16, 3: .08 }, 8: { 7: .5, 10: .3 }, 9: { 10: .8 }, 10: { 1: .48, 7: .26, 9: .14 }
  };
  const why = { 7: '“it” looks hardest at “animal”. Nothing told the model what the pronoun means. It learned to look.', 10: '“tired” looks back at “animal”: only one thing in this sentence can be tired.', 3: '“cross” gathers who is crossing and what is crossed.', 1: '“animal” collects its article, its action and its condition.' };
  line.innerHTML = words.map((w, i) => `<button type="button" data-i="${i}">${w}</button>`).join(' ');
  const btn = [...line.children]; let cur = 7;
  const show = i => {
    cur = i; const box = svg.getBoundingClientRect(), given = W[i], rest = (1 - Object.values(given).reduce((a, b) => a + b, 0)) / (words.length - 1);
    const mid = b => { const r = b.getBoundingClientRect(); return [r.left + r.width / 2 - box.left, r.top - box.top, r.bottom - box.top]; };
    svg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
    const [x, y] = mid(btn[i]); let d = '';
    btn.forEach((b, j) => {
      const w = j === i ? 0 : given[j] ?? rest; b.style.setProperty('--w', w); b.setAttribute('aria-pressed', j === i);
      if (j === i) return; const [X, Y] = mid(b), lift = 36 + Math.abs(X - x) * .42 + Math.abs(Y - y) * .2, top = Math.max(6, Math.min(y, Y) - lift);
      d += `<path pathLength="1" d="M${x} ${y} C${x} ${top} ${X} ${top} ${X} ${Y}" style="stroke-width:${1 + w * 15};opacity:${.16 + w * 1.2};--d:${j * 22}ms"/>`;
    });
    svg.innerHTML = d;
    const top = Object.entries(given).sort((a, b) => b[1] - a[1])[0];
    note.textContent = why[i] || `“${words[i]}” puts most of its weight on “${words[top[0]]}”.`;
  };
  line.addEventListener('pointerover', e => { const b = e.target.closest('button'); if (b && +b.dataset.i !== cur) show(+b.dataset.i); });
  line.addEventListener('focusin', e => e.target.dataset.i && show(+e.target.dataset.i));
  line.addEventListener('click', e => { const b = e.target.closest('button'); if (b) show(+b.dataset.i); });
  new ResizeObserver(() => show(cur)).observe(line);
  document.fonts?.ready.then(() => show(cur));
};
