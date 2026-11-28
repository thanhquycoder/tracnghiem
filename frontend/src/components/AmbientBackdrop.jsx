import React, { useEffect, useRef } from 'react';

/**
 * Luminous White · Azure Blue · Cyan Aurora Backdrop
 * Smoothly blends soft white ice canvas with breathing royal blue & cyan light orbs
 * and subtle floating light motes. Throttled to ~30fps for silky performance.
 */
export default function AmbientBackdrop() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let width = 0;
    let height = 0;

    const orbs = [
      { bx: 0.84, by: 0.16, r: 0.34, color: [6, 182, 212], alpha: 0.24, speed: 0.00045, phase: 0 },
      { bx: 0.14, by: 0.82, r: 0.38, color: [37, 99, 235], alpha: 0.2, speed: 0.00038, phase: 1.8 },
      { bx: 0.56, by: 0.58, r: 0.3, color: [56, 189, 248], alpha: 0.16, speed: 0.00052, phase: 3.4 },
      { bx: 0.24, by: 0.2, r: 0.26, color: [34, 211, 238], alpha: 0.15, speed: 0.00041, phase: 5.1 },
    ];

    const motes = Array.from({ length: 28 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 1.2 + Math.random() * 2.4,
      vy: 0.00009 + Math.random() * 0.00018,
      vx: (Math.random() - 0.5) * 0.00012,
      alpha: 0.16 + Math.random() * 0.28,
      cyan: Math.random() > 0.45,
      phase: Math.random() * Math.PI * 2,
    }));

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = (t) => {
      // Base luminous white -> soft sky-cyan wash
      const base = ctx.createLinearGradient(0, 0, width, height);
      base.addColorStop(0, '#ffffff');
      base.addColorStop(0.5, '#f2f8ff');
      base.addColorStop(1, '#e8fafe');
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, width, height);

      const minDim = Math.max(width, height);

      // Soft drifting Blue + Cyan aurora orbs
      for (const o of orbs) {
        const dx = reduced ? 0 : Math.sin(t * o.speed + o.phase) * 0.045;
        const dy = reduced ? 0 : Math.cos(t * o.speed * 0.85 + o.phase) * 0.04;
        const cx = (o.bx + dx) * width;
        const cy = (o.by + dy) * height;
        const rad = minDim * o.r;

        const g = ctx.createRadialGradient(cx, cy, rad * 0.05, cx, cy, rad);
        g.addColorStop(0, `rgba(${o.color[0]}, ${o.color[1]}, ${o.color[2]}, ${o.alpha})`);
        g.addColorStop(0.5, `rgba(${o.color[0]}, ${o.color[1]}, ${o.color[2]}, ${o.alpha * 0.35})`);
        g.addColorStop(1, `rgba(${o.color[0]}, ${o.color[1]}, ${o.color[2]}, 0)`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, width, height);
      }

      // Delicate floating cyan/blue light motes
      for (const m of motes) {
        if (!reduced) {
          m.y -= m.vy;
          m.x += m.vx + Math.sin(t * 0.0007 + m.phase) * 0.00006;
          if (m.y < -0.02) {
            m.y = 1.02;
            m.x = Math.random();
          }
          if (m.x < -0.02) m.x = 1.02;
          if (m.x > 1.02) m.x = -0.02;
        }

        ctx.beginPath();
        ctx.arc(m.x * width, m.y * height, m.r, 0, Math.PI * 2);
        ctx.fillStyle = m.cyan
          ? `rgba(6, 182, 212, ${m.alpha})`
          : `rgba(37, 99, 235, ${m.alpha * 0.8})`;
        ctx.fill();
      }
    };

    resize();
    draw(0);
    window.addEventListener('resize', resize);

    if (!reduced) {
      let last = 0;
      const loop = (now) => {
        rafId = requestAnimationFrame(loop);
        if (document.hidden || now - last < 33) return;
        last = now;
        draw(now);
      };
      rafId = requestAnimationFrame(loop);
    }

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <>
      <canvas id="gl-ambient" ref={canvasRef} aria-hidden="true" />
      <div id="vignette" aria-hidden="true" />
      <div id="grain" aria-hidden="true" />
    </>
  );
}
