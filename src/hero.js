// Isometric field of liquidity bins.
// Price bins run left to right (down-right on screen); time recedes toward the back (up-left).
// The front row is "now". Quote-token bins (left of the active bin) are mint, base-token bins blue, the active bin white.
export function mountHero(canvas) {
  const ctx = canvas.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const COLS = 27, ROWS = 14;
  const BG = [8, 11, 15], MINT = [54, 241, 176], BLUE = [122, 168, 255], WHITE = [244, 247, 250];
  let W = 0, H = 0, raf = 0, t = 0, run = true, tx = 0, ty = 0, px = 0, py = 0;

  // draw order: back to front (smaller c + r first)
  const order = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) order.push([c, r]);
  order.sort((a, b) => a[0] + a[1] - (b[0] + b[1]) || a[1] - b[1]);

  const size = () => {
    const b = canvas.getBoundingClientRect();
    const d = Math.min(devicePixelRatio || 1, 2);
    W = b.width; H = b.height;
    canvas.width = Math.round(W * d); canvas.height = Math.round(H * d);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    if (reduce || !raf) draw();
  };
  const ro = new ResizeObserver(size);
  ro.observe(canvas);

  const onMove = (e) => { tx = (e.clientX / innerWidth - 0.5) * 2; ty = (e.clientY / innerHeight - 0.5) * 2; };
  addEventListener('pointermove', onMove, { passive: true });
  const io = new IntersectionObserver(([e]) => { run = e.isIntersecting; if (run && !raf && !reduce) loop(); });
  io.observe(canvas);

  const mix = (rgb, k) => `rgb(${rgb.map((v, i) => Math.round(BG[i] + (v - BG[i]) * k)).join(',')})`;

  function draw() {
    if (!W || !H) return;
    ctx.clearRect(0, 0, W, H);
    const mobile = W < 760;
    // cell size so the whole grid fits the right part of the hero (or the top band on phones)
    const areaW = mobile ? W * 0.98 : W * 0.6;
    const areaH = mobile ? H * 0.42 : H * 0.8;
    const cell = Math.min(areaW / ((COLS + ROWS) * 0.866), (areaH * 0.62) / ((COLS + ROWS) * 0.5), 44);
    const cx = cell * 0.866, cy = cell * 0.5;
    const hmax = Math.min(areaH * 0.58, cell * 10);
    // centre of the floor grid on screen
    const gx = (mobile ? W * 0.5 : W * 0.7) + px * 12;
    const gy = (mobile ? H * 0.22 : H * 0.62) + py * 8;
    const ox = gx - ((COLS - 1) - (ROWS - 1)) * cx / 2;
    const oy = gy - ((COLS - 1) + (ROWS - 1)) * cy / 2;
    const w = cx * 0.92, hy = cy * 0.92;

    for (const [c, r] of order) {
      const age = (ROWS - 1 - r) / (ROWS - 1); // 0 = front row (now), 1 = oldest
      const center = (COLS - 1) / 2 + Math.sin(t / 150 - age * 2.2) * 3.6 + Math.sin(t / 67 - age * 4.1) * 1.1;
      const spread = 3.3 + Math.sin(t / 95 + age * 3) * 0.6;
      const d = c - center;
      const liq = Math.exp(-(d * d) / (2 * spread * spread));
      const h = 2 + liq * hmax * (1 - age * 0.5) * (0.9 + 0.1 * Math.sin(c * 1.9 + r * 2.7 + t / 28));
      const rgb = Math.abs(d) < 0.5 ? WHITE : d < 0 ? MINT : BLUE;
      const k = (1 - age * 0.78) * (0.3 + 0.7 * liq);
      const x = ox + (c - r) * cx, y = oy + (c + r) * cy;

      ctx.fillStyle = mix(rgb, k * 0.55); // left face
      ctx.beginPath(); ctx.moveTo(x - w, y - h); ctx.lineTo(x, y + hy - h); ctx.lineTo(x, y + hy); ctx.lineTo(x - w, y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = mix(rgb, k * 0.34); // right face
      ctx.beginPath(); ctx.moveTo(x + w, y - h); ctx.lineTo(x, y + hy - h); ctx.lineTo(x, y + hy); ctx.lineTo(x + w, y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = mix(rgb, Math.min(1, k * 1.05)); // top
      ctx.beginPath(); ctx.moveTo(x, y - hy - h); ctx.lineTo(x + w, y - h); ctx.lineTo(x, y + hy - h); ctx.lineTo(x - w, y - h); ctx.closePath(); ctx.fill();
    }

    // soft glow over the active bin of the front row
    const fc = (COLS - 1) / 2 + Math.sin(t / 150) * 3.6 + Math.sin(t / 67) * 1.1;
    const fx = ox + (fc - (ROWS - 1)) * cx, fy = oy + (fc + ROWS - 1) * cy - hmax;
    const g = ctx.createRadialGradient(fx, fy, 0, fx, fy, cell * 5);
    g.addColorStop(0, 'rgba(244,247,250,.16)'); g.addColorStop(1, 'rgba(244,247,250,0)');
    ctx.fillStyle = g; ctx.fillRect(fx - cell * 5, fy - cell * 5, cell * 10, cell * 10);
  }

  function loop() {
    if (!canvas.isConnected) { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); removeEventListener('pointermove', onMove); return; }
    if (!run) { raf = 0; return; }
    t += 1;
    px += (tx - px) * 0.04; py += (ty - py) * 0.04;
    draw();
    raf = requestAnimationFrame(loop);
  }
  size();
  if (!reduce) loop();
}
