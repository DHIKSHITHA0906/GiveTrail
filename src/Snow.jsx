import { useEffect, useRef } from 'react';
// Three snowfall layers (far, mid, near six-pointed crystals) + glowing particles + floating ice crystals.
// Respects "reduce motion": nothing is drawn or animated in that case.
const R = (a, b) => a + Math.random() * (b - a);
const LAYERS = [
  { n: 55, r: [0.7, 1.7], v: [0.04, 0.12], blur: 0, crystal: false },
  { n: 34, r: [1.6, 3.2], v: [0.1, 0.24], blur: 4, crystal: false },
  { n: 14, r: [5, 10], v: [0.18, 0.4], blur: 8, crystal: true },
];
function crystal(ctx, x, y, r, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.moveTo(0, 0); ctx.lineTo(0, r);
    ctx.moveTo(0, r * 0.55); ctx.lineTo(r * 0.24, r * 0.82);
    ctx.moveTo(0, r * 0.55); ctx.lineTo(-r * 0.24, r * 0.82);
  }
  ctx.stroke(); ctx.restore();
}
export default function Snow() {
  const ref = useRef(null);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const c = ref.current, ctx = c.getContext('2d');
    let w = 0, h = 0, raf = 0, t = 0;
    const flakes = LAYERS.flatMap((L) => Array.from({ length: L.n }, () => ({ ...L, x: Math.random(), y: Math.random(), r: R(...L.r), v: R(...L.v), p: R(0, 6.28), s: R(-0.6, 0.6) })));
    const orbs = Array.from({ length: 12 }, () => ({ x: Math.random(), y: Math.random(), r: R(14, 42), v: R(0.02, 0.06), p: R(0, 6.28) }));
    const ice = Array.from({ length: 5 }, () => ({ x: Math.random(), y: Math.random(), r: R(16, 28), v: R(0.03, 0.08), p: R(0, 6.28), s: R(-0.4, 0.4) }));
    const size = () => { w = c.width = window.innerWidth; h = c.height = window.innerHeight; };
    size(); window.addEventListener('resize', size);
    const tick = () => {
      t += 0.01; ctx.clearRect(0, 0, w, h);
      ctx.shadowBlur = 0;
      for (const o of orbs) { // soft glowing particles
        o.y -= o.v / 300; if (o.y < -0.1) o.y = 1.1;
        const x = o.x * w + Math.sin(t * 0.6 + o.p) * 30, y = o.y * h;
        const g = ctx.createRadialGradient(x, y, 0, x, y, o.r);
        g.addColorStop(0, 'rgba(168,221,245,.22)'); g.addColorStop(1, 'rgba(168,221,245,0)');
        ctx.fillStyle = g; ctx.fillRect(x - o.r, y - o.r, o.r * 2, o.r * 2);
      }
      ctx.lineCap = 'round'; ctx.shadowColor = 'rgba(168,221,245,.9)'; ctx.shadowBlur = 12;
      ctx.strokeStyle = 'rgba(168,221,245,.45)'; ctx.lineWidth = 1.6; // floating ice crystals
      for (const i of ice) {
        i.y += i.v / 300; if (i.y > 1.1) i.y = -0.1;
        crystal(ctx, i.x * w + Math.sin(t * 0.4 + i.p) * 40, i.y * h, i.r, t * i.s + i.p);
      }
      ctx.fillStyle = ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.3;
      for (const f of flakes) {
        f.y += f.v / 300; if (f.y > 1.04) { f.y = -0.04; f.x = Math.random(); }
        const x = f.x * w + Math.sin(t + f.p) * (6 + f.r * 3), y = f.y * h;
        ctx.shadowBlur = f.blur;
        if (f.crystal) crystal(ctx, x, y, f.r, t * f.s + f.p);
        else { ctx.beginPath(); ctx.arc(x, y, f.r, 0, 6.283); ctx.fill(); }
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', size); };
  }, []);
  return <canvas ref={ref} aria-hidden="true" style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 0 }} />;
}
