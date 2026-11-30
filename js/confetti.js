// Confeti en canvas (sin dependencias). Respeta "reducir movimiento".
export default function confetti(host, n = 100) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cv = document.createElement('canvas');
  cv.className = 'confetti';
  document.body.append(cv);
  const dpr = window.devicePixelRatio || 1;
  const W = (cv.width = innerWidth * dpr), H = (cv.height = innerHeight * dpr);
  const ctx = cv.getContext('2d');
  const cols = ['#ff5a43', '#ffb020', '#2fbf71', '#3b82f6', '#a855f7', '#ff7ab6'];
  const ps = Array.from({ length: n }, () => ({
    x: W / 2 + (Math.random() - 0.5) * W * 0.3, y: H * 0.35,
    vx: (Math.random() - 0.5) * 16 * dpr, vy: (-Math.random() * 14 - 4) * dpr,
    r: (4 + Math.random() * 6) * dpr, a: Math.random() * 6.28, va: (Math.random() - 0.5) * 0.4,
    c: cols[(Math.random() * cols.length) | 0], life: 1,
  }));
  let raf;
  const tick = () => {
    ctx.clearRect(0, 0, W, H);
    let alive = 0;
    for (const p of ps) {
      p.vy += 0.38 * dpr; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.a += p.va;
      if (p.y < H + 20) alive++;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c;
      ctx.fillRect(-p.r / 2, -p.r / 3, p.r, p.r * 0.6); ctx.restore();
    }
    if (alive) raf = requestAnimationFrame(tick); else cv.remove();
  };
  raf = requestAnimationFrame(tick);
  setTimeout(() => { cancelAnimationFrame(raf); cv.remove(); }, 4500);
}
