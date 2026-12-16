/* LIB landing — language switch, navigation, print, petri-dish illustration. */
(() => {
  'use strict';

  const root = document.documentElement;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------------- Language ---------------- */
  const META = {
    en: {
      title: 'LIB — Laboratory of Innovative Biotechnologies',
      description: 'LIB is an independent Ukrainian research-and-production biotech company: from scientific research to industrial biological solutions for agriculture, livestock, forestry and the circular bioeconomy.',
    },
    uk: {
      title: 'ЛІБ — Лабораторія інноваційних біотехнологій',
      description: 'ЛІБ — незалежна українська науково-виробнича компанія: від наукової розробки до промислового впровадження біотехнологічних рішень для сільського, лісового господарства, тваринництва та циркулярної біоекономіки.',
    },
  };

  function setLang(lang, persist) {
    if (!META[lang]) lang = 'en';
    root.lang = lang;
    document.title = META[lang].title;
    document.querySelector('meta[name="description"]')?.setAttribute('content', META[lang].description);
    document.querySelectorAll('[data-set-lang]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.setLang === lang));
    });
    document.querySelectorAll('[data-alt-en]').forEach((img) => {
      img.alt = lang === 'uk' ? img.dataset.altUk : img.dataset.altEn;
    });
    if (persist) {
      try { localStorage.setItem('lib-lang', lang); } catch (e) { /* storage unavailable */ }
      const url = new URL(location.href);
      url.searchParams.set('lang', lang === 'uk' ? 'uk' : 'en');
      history.replaceState(null, '', url);
    }
  }

  setLang(root.lang, false);
  document.querySelectorAll('[data-set-lang]').forEach((b) => {
    b.addEventListener('click', () => setLang(b.dataset.setLang, true));
  });

  /* ---------------- Print / PDF profile ---------------- */
  document.querySelectorAll('[data-print]').forEach((b) => b.addEventListener('click', () => window.print()));

  /* ---------------- Header & navigation ---------------- */
  const header = document.querySelector('[data-header]');
  const nav = document.querySelector('[data-nav]');
  const toggle = document.querySelector('[data-nav-toggle]');

  const onScroll = () => header.classList.toggle('is-scrolled', window.scrollY > 8);
  onScroll();
  addEventListener('scroll', onScroll, { passive: true });

  function closeNav() {
    nav.classList.remove('is-open');
    toggle.setAttribute('aria-expanded', 'false');
  }
  toggle.addEventListener('click', () => {
    const open = !nav.classList.contains('is-open');
    nav.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
  });
  nav.addEventListener('click', (e) => { if (e.target.closest('a')) closeNav(); });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && nav.classList.contains('is-open')) { closeNav(); toggle.focus(); }
  });

  // Highlight the nav item of the section in view.
  const navLinks = [...nav.querySelectorAll('a[href^="#"]')];
  const sections = navLinks.map((a) => document.querySelector(a.getAttribute('href'))).filter(Boolean);
  const spy = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      navLinks.forEach((a) => {
        if (a.getAttribute('href') === '#' + entry.target.id) a.setAttribute('aria-current', 'true');
        else a.removeAttribute('aria-current');
      });
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  sections.forEach((s) => spy.observe(s));

  /* ---------------- Petri dish ---------------- */
  initDish();

  function initDish() {
    const figure = document.querySelector('.dish-figure');
    const dish = document.querySelector('[data-dish]');
    const canvas = document.querySelector('[data-dish-canvas]');
    const labelList = document.querySelector('[data-dish-labels]');
    const pauseBtn = document.querySelector('[data-dish-pause]');
    if (!dish || !canvas) return;
    const ctx = canvas.getContext('2d');

    // Deterministic randomness so the dish looks the same on every visit.
    let seed = 20261216;
    const rand = () => {
      seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    const css = getComputedStyle(root);
    const colorVar = (name) => css.getPropertyValue(name).trim();
    const hexToRgb = (hex) => {
      const h = hex.replace('#', '');
      const n = parseInt(h.length === 3 ? h.replace(/(.)/g, '$1$1') : h, 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    };

    // All geometry is in units of the canvas side (0..1).
    const C = 0.5;            // dish centre
    const DISH_R = 0.455;     // agar radius
    const RING_DIST = 0.265;  // distance of colonies from the centre

    const defs = [
      { color: '--c-agri', size: 0.092, n: 70 },
      { color: '--c-feed', size: 0.08, n: 55 },
      { color: '--c-eco', size: 0.088, n: 64 },
      { color: '--c-forest', size: 0.094, n: 72 },
      { color: '--c-vet', size: 0.066, n: 34 },
      { color: '--c-cos', size: 0.078, n: 50 },
      { color: '--c-new', size: 0.06, n: 26 },
    ];

    const colonies = defs.map((d, i) => {
      const angle = (-90 + i * (360 / defs.length) + (rand() - 0.5) * 14) * Math.PI / 180;
      const dist = RING_DIST + (rand() - 0.5) * 0.04;
      return {
        x: C + Math.cos(angle) * dist,
        y: C + Math.sin(angle) * dist,
        angle, r: d.size, rgb: hexToRgb(colorVar(d.color)),
        cells: makeCells(d.size, d.n), delay: 0.35 + i * 0.22, focus: 1,
      };
    });
    // The core: LIB's shared technology platform in the middle.
    colonies.push({
      x: C, y: C, angle: Math.PI / 2, r: 0.07, rgb: hexToRgb(colorVar('--ink')),
      cells: makeCells(0.07, 40), delay: 0, focus: 1, core: true,
    });

    function makeCells(R, n) {
      const cells = [];
      let tries = 0;
      while (cells.length < n && tries < n * 80) {
        tries++;
        const a = rand() * Math.PI * 2;
        const d = Math.sqrt(rand()) * R;
        const k = d / R;
        const r = (0.019 - 0.011 * k) * (0.7 + rand() * 0.55);
        const x = Math.cos(a) * d;
        const y = Math.sin(a) * d;
        if (d + r > R * 1.08) continue;
        if (cells.some((c) => Math.hypot(c.x - x, c.y - y) < (c.r + r) * 0.9)) continue;
        cells.push({ x, y, r, k, phase: rand() * Math.PI * 2, shade: rand(), birth: k * 1.3 + rand() * 0.35 });
      }
      return cells;
    }

    // Free-floating spores in the agar.
    const spores = Array.from({ length: 46 }, () => {
      const a = rand() * Math.PI * 2;
      const d = Math.sqrt(rand()) * (DISH_R - 0.03);
      return { x: C + Math.cos(a) * d, y: C + Math.sin(a) * d, r: 0.0018 + rand() * 0.003, phase: rand() * 6.28, speed: 0.2 + rand() * 0.4 };
    });

    // Position HTML labels just outside each colony.
    const labels = [...labelList.querySelectorAll('[data-colony]')];
    labels.forEach((a) => {
      const c = colonies[Number(a.dataset.colony)];
      const li = a.parentElement;
      const off = c.core ? c.r + 0.045 : c.r + 0.05;
      const lx = c.x + Math.cos(c.angle) * off;
      const ly = c.y + Math.sin(c.angle) * off;
      li.style.setProperty('--x', (lx * 100).toFixed(2) + '%');
      li.style.setProperty('--y', (ly * 100).toFixed(2) + '%');
    });

    let size = 0, dpr = 1;
    function resize() {
      const rect = dish.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      size = rect.width;
      canvas.width = Math.round(size * dpr);
      canvas.height = Math.round(size * dpr);
      draw(lastT);
    }

    /* ---- focus handling (hover a label or a colony) ---- */
    let active = -1;
    function setActive(i) {
      if (i === active) return;
      active = i;
      labels.forEach((a) => a.classList.toggle('is-active', Number(a.dataset.colony) === i));
      if (i >= 0) dish.setAttribute('data-has-focus', ''); else dish.removeAttribute('data-has-focus');
      if (!running) draw(lastT);
    }
    labels.forEach((a) => {
      const i = Number(a.dataset.colony);
      a.addEventListener('pointerenter', () => setActive(i));
      a.addEventListener('pointerleave', () => setActive(-1));
      a.addEventListener('focus', () => setActive(i));
      a.addEventListener('blur', () => setActive(-1));
    });
    function hit(e) {
      const rect = canvas.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width;
      const y = (e.clientY - rect.top) / rect.height;
      return colonies.findIndex((c) => Math.hypot(c.x - x, c.y - y) < c.r * 1.15);
    }
    canvas.addEventListener('pointermove', (e) => {
      const i = hit(e);
      setActive(i);
      canvas.style.cursor = i >= 0 ? 'pointer' : '';
    });
    canvas.addEventListener('pointerleave', () => { setActive(-1); canvas.style.cursor = ''; });
    canvas.addEventListener('click', (e) => {
      const i = hit(e);
      if (i >= 0) labels.find((a) => Number(a.dataset.colony) === i)?.click();
    });

    /* ---- drawing ---- */
    const easeOutBack = (t) => { const c1 = 1.4, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
    const clamp01 = (v) => Math.max(0, Math.min(1, v));
    const rgba = (rgb, a) => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;

    function draw(t) {
      if (!size) return;
      const S = size * dpr;
      const animated = !reduceMotion.matches;
      const time = animated ? t : 99; // fully grown & still when motion is reduced
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Measurement ring
      const ringR = (DISH_R + 0.028) * S;
      const rot = animated ? time * 0.01 : 0;
      ctx.lineWidth = Math.max(1, dpr * 0.8);
      for (let k = 0; k < 180; k++) {
        const a = rot + (k / 180) * Math.PI * 2;
        const long = k % 15 === 0;
        const r1 = ringR, r2 = ringR + (long ? 0.018 : 0.008) * S;
        ctx.strokeStyle = long ? 'rgba(16,32,26,.45)' : 'rgba(16,32,26,.18)';
        ctx.beginPath();
        ctx.moveTo(C * S + Math.cos(a) * r1, C * S + Math.sin(a) * r1);
        ctx.lineTo(C * S + Math.cos(a) * r2, C * S + Math.sin(a) * r2);
        ctx.stroke();
      }

      // Dish body + agar
      const cx = C * S, cy = C * S, R = DISH_R * S;
      ctx.save();
      ctx.shadowColor = 'rgba(16,32,26,.18)';
      ctx.shadowBlur = 40 * dpr;
      ctx.shadowOffsetY = 18 * dpr;
      const agar = ctx.createRadialGradient(cx - R * 0.25, cy - R * 0.3, R * 0.1, cx, cy, R);
      agar.addColorStop(0, '#fbf9f1');
      agar.addColorStop(0.7, '#f1eedf');
      agar.addColorStop(1, '#e6e1cc');
      ctx.fillStyle = agar;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      ctx.lineWidth = 1.5 * dpr;
      ctx.strokeStyle = 'rgba(16,32,26,.38)';
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 1 * dpr;
      ctx.strokeStyle = 'rgba(16,32,26,.12)';
      ctx.beginPath(); ctx.arc(cx, cy, R * 0.965, 0, Math.PI * 2); ctx.stroke();

      ctx.save();
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip();

      // Hyphae: thin threads from the core to each colony
      const core = colonies[colonies.length - 1];
      colonies.forEach((c, i) => {
        if (c.core) return;
        const grow = clamp01((time - 0.2 - i * 0.12) / 1.4);
        if (grow <= 0) return;
        const f = active < 0 ? 1 : (active === i || active === colonies.length - 1 ? 1 : 0.25);
        const x0 = core.x * S, y0 = core.y * S;
        const x1 = c.x * S, y1 = c.y * S;
        const mx = (x0 + x1) / 2 + Math.cos(c.angle + Math.PI / 2) * 0.05 * S;
        const my = (y0 + y1) / 2 + Math.sin(c.angle + Math.PI / 2) * 0.05 * S;
        ctx.setLineDash([3 * dpr, 5 * dpr]);
        ctx.lineDashOffset = animated ? -time * 12 * dpr : 0;
        ctx.strokeStyle = rgba(c.rgb, 0.45 * f);
        ctx.lineWidth = 1.2 * dpr;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        // partial quadratic curve for the growth effect
        const steps = 24, end = Math.round(steps * grow);
        for (let s = 1; s <= end; s++) {
          const u = s / steps;
          const qx = (1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * mx + u * u * x1;
          const qy = (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * my + u * u * y1;
          ctx.lineTo(qx, qy);
        }
        ctx.stroke();
      });
      ctx.setLineDash([]);

      // Spores
      spores.forEach((s) => {
        const dx = animated ? Math.sin(time * s.speed + s.phase) * 0.004 : 0;
        const dy = animated ? Math.cos(time * s.speed * 0.8 + s.phase) * 0.004 : 0;
        ctx.fillStyle = 'rgba(16,32,26,.16)';
        ctx.beginPath(); ctx.arc((s.x + dx) * S, (s.y + dy) * S, s.r * S, 0, Math.PI * 2); ctx.fill();
      });

      // Colonies
      colonies.forEach((c, i) => {
        const target = active < 0 || active === i ? 1 : 0.28;
        c.focus += (target - c.focus) * (running ? 0.12 : 1);
        const f = c.focus;
        const ccx = c.x * S, ccy = c.y * S;

        // diffusion halo in the agar
        const colonyGrow = clamp01((time - c.delay) / 1.6);
        if (colonyGrow > 0) {
          const halo = ctx.createRadialGradient(ccx, ccy, 0, ccx, ccy, c.r * 1.7 * S);
          halo.addColorStop(0, rgba(c.rgb, 0.16 * f * colonyGrow));
          halo.addColorStop(1, rgba(c.rgb, 0));
          ctx.fillStyle = halo;
          ctx.beginPath(); ctx.arc(ccx, ccy, c.r * 1.7 * S, 0, Math.PI * 2); ctx.fill();
        }

        c.cells.forEach((cell) => {
          const g = clamp01((time - c.delay - cell.birth) / 0.6);
          if (g <= 0) return;
          const scale = easeOutBack(g);
          const breathe = animated ? 1 + Math.sin(time * 1.1 + cell.phase) * 0.045 : 1;
          const wobX = animated ? Math.sin(time * 0.6 + cell.phase) * 0.0012 : 0;
          const wobY = animated ? Math.cos(time * 0.5 + cell.phase) * 0.0012 : 0;
          const x = ccx + (cell.x + wobX) * S;
          const y = ccy + (cell.y + wobY) * S;
          const r = Math.max(0.5, cell.r * S * scale * breathe);
          const alpha = (0.5 + 0.45 * (1 - cell.k) * (0.6 + cell.shade * 0.4)) * f;

          ctx.fillStyle = rgba(c.rgb, alpha);
          ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
          ctx.lineWidth = 1 * dpr;
          ctx.strokeStyle = rgba(c.rgb, Math.min(1, alpha + 0.25));
          ctx.stroke();
          // nucleus highlight
          ctx.fillStyle = `rgba(255,255,255,${(c.core ? 0.22 : 0.32) * f})`;
          ctx.beginPath(); ctx.arc(x - r * 0.28, y - r * 0.28, r * 0.32, 0, Math.PI * 2); ctx.fill();
        });
      });
      ctx.restore();

      // Glass glare on the rim
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255,255,255,.75)';
      ctx.lineWidth = 0.009 * S;
      ctx.beginPath(); ctx.arc(cx, cy, R * 0.935, Math.PI * 1.08, Math.PI * 1.32); ctx.stroke();
      ctx.lineWidth = 0.005 * S;
      ctx.beginPath(); ctx.arc(cx, cy, R * 0.935, Math.PI * 1.36, Math.PI * 1.4); ctx.stroke();
    }

    /* ---- animation loop with pause / visibility handling ---- */
    let running = false, raf = 0, lastT = 0, startStamp = 0, paused = false, inView = true;

    function frame(stamp) {
      if (!startStamp) startStamp = stamp - lastT * 1000;
      lastT = (stamp - startStamp) / 1000;
      draw(lastT);
      if (lastT > 2.4) dish.classList.add('is-ready');
      raf = requestAnimationFrame(frame);
    }
    function start() {
      if (running || paused || !inView || reduceMotion.matches || document.hidden) return;
      running = true; startStamp = 0;
      raf = requestAnimationFrame(frame);
    }
    function stop() { running = false; cancelAnimationFrame(raf); }

    function applyMotionPref() {
      if (reduceMotion.matches) {
        stop(); dish.classList.add('is-ready'); draw(lastT);
        pauseBtn.hidden = true;
      } else {
        pauseBtn.hidden = false; start();
      }
    }

    pauseBtn.addEventListener('click', () => {
      paused = !paused;
      figure.toggleAttribute('data-paused', paused);
      if (paused) { stop(); lastT = Math.max(lastT, 4); draw(lastT); dish.classList.add('is-ready'); } else start();
    });
    new IntersectionObserver(([e]) => { inView = e.isIntersecting; inView ? start() : stop(); }).observe(dish);
    document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
    reduceMotion.addEventListener('change', applyMotionPref);
    new ResizeObserver(resize).observe(dish);
    addEventListener('beforeprint', () => { lastT = Math.max(lastT, 6); draw(lastT); });

    resize();
    applyMotionPref();
  }
})();
