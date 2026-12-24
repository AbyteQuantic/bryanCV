import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import s from './roulette.module.scss';

const COLORS = ['#ffc928', '#ff5436', '#ff9cc2', '#25c2a0', '#fff3dc'];
const LIFE_MS = 3600;

const makePiece = (width) => ({
  x: width * (0.2 + Math.random() * 0.6),
  y: -20 - Math.random() * 120,
  vx: (Math.random() - 0.5) * 5,
  vy: 2 + Math.random() * 4,
  size: 6 + Math.random() * 8,
  spin: Math.random() * 6,
  color: COLORS[Math.floor(Math.random() * COLORS.length)],
});

export default function Confetti({ pieces = 110 }) {
  const ref = useRef(null);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const canvas = ref.current;
    const ctx = canvas.getContext('2d');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const start = performance.now();
    const all = Array.from({ length: pieces }, () => makePiece(canvas.width));
    let frame;

    const paint = (now) => {
      const t = now - start;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (t > LIFE_MS) return;
      ctx.globalAlpha = Math.min(1, (LIFE_MS - t) / 800);
      const step = t / 16;
      all.forEach((p) => {
        const x = p.x + p.vx * step + Math.sin(step / 14 + p.spin) * 14;
        const y = p.y + p.vy * step + 0.012 * step * step;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(p.spin + step / 12);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      });
      frame = requestAnimationFrame(paint);
    };
    frame = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(frame);
  }, [pieces]);

  return createPortal(<canvas ref={ref} className={s.confetti} aria-hidden="true" />, document.body);
}
