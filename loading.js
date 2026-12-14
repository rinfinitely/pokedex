/* loading.js — drives loading.css. Tiny, passive, no dependencies.
   · marks sprites .ld when they arrive (fade/blur-in)
   · adds #grid.enter after a tab / view / filter change so the cards rise in (never on ticks or search typing) */
(() => {
  'use strict';
  const grid = document.getElementById('grid'); if (!grid) return;
  const real = im => im.complete && im.naturalWidth && !String(im.currentSrc || im.src).startsWith('data:');
  const mark = im => { if (!im.classList.contains('ld') && real(im)) im.classList.add('ld'); };
  // images finishing later
  document.addEventListener('load', e => { const t = e.target; if (t && t.tagName === 'IMG' && t.closest && t.closest('#grid .sprite')) mark(t); }, true);
  const sweep = root => root.querySelectorAll('.sprite > img:not(.ld)').forEach(mark);

  // stagger index for first-load skeletons
  grid.querySelectorAll('.skel').forEach((s, i) => s.style.setProperty('--k', Math.min(i, 24)));

  let sig = null, timer = 0;
  const signature = () => {
    const P = window.PDX || {};
    const g = (document.querySelector('#generation') || {}).value || '';
    return [document.body.dataset.view || '', P.active || '', g].join('|');
  };
  const enter = () => {
    grid.classList.remove('enter'); void grid.offsetWidth; grid.classList.add('enter');
    clearTimeout(timer); timer = setTimeout(() => grid.classList.remove('enter'), 1100);
  };
  let scheduled = false;
  new MutationObserver(muts => {
    let swapped = false;
    for (const m of muts) if (m.removedNodes.length > 6 || (m.addedNodes.length > 6 && !sig)) swapped = true;
    if (!scheduled) { scheduled = true; requestAnimationFrame(() => { scheduled = false; sweep(grid); setTimeout(() => sweep(grid), 350); }); }
    if (!swapped) return;
    const s = signature();
    if (s !== sig) { sig = s; enter(); }
  }).observe(grid, { childList: true });
  sweep(grid);

  // slim progress line: sweeps on tab / view changes, creeps during first load until the page is ready
  const bar = document.createElement('div'); bar.id = 'ldBar'; document.body.appendChild(bar);
  const setBar = c => { bar.className = c; };
  const sweepBar = () => { setBar(''); void bar.offsetWidth; setBar('run'); };
  if (document.readyState !== 'complete') {
    setBar('hold');
    const fin = () => { setBar('done'); };
    window.addEventListener('load', () => setTimeout(fin, 250), { once: true });
    setTimeout(fin, 9000);
  }
  document.addEventListener('pdx:tab', () => { if (!bar.classList.contains('hold')) sweepBar(); });
  let lastView = document.body.dataset.view;
  new MutationObserver(() => { const v = document.body.dataset.view; if (v !== lastView) { lastView = v; if (!bar.classList.contains('hold')) sweepBar(); } })
    .observe(document.body, { attributes: true, attributeFilter: ['data-view'] });

  // tick feedback: ripple only on a real click (never when the grid re-renders)
  grid.addEventListener('change', e => {
    const inp = e.target; if (!inp || inp.type !== 'checkbox') return;
    const chk = inp.parentElement && inp.parentElement.querySelector('.chk'); if (!chk) return;
    chk.classList.remove('popping', 'off'); void chk.offsetWidth;
    chk.classList.add('popping'); if (!inp.checked) chk.classList.add('off');
    setTimeout(() => chk.classList.remove('popping', 'off'), 700);
  });
})();
