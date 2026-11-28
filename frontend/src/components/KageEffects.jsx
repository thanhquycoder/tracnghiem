import React, { useEffect, useState } from 'react';

/**
 * Luminous White · Blue · Cyan Preloader (#pre)
 */
export default function KageEffects() {
  const [preDone, setPreDone] = useState(false);
  const [progress, setProgress] = useState(20);

  useEffect(() => {
    const t1 = setTimeout(() => setProgress(68), 110);
    const t2 = setTimeout(() => setProgress(100), 280);
    const t3 = setTimeout(() => setPreDone(true), 480);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, []);

  return (
    <div id="pre" className={preDone ? 'done' : ''} aria-hidden={preDone}>
      <div className="pre-in">
        <div className="pre-mark">
          <svg viewBox="0 0 44 44" fill="none">
            <defs>
              <linearGradient id="preGrad" x1="0" y1="0" x2="44" y2="44">
                <stop offset="0%" stopColor="#2563eb" />
                <stop offset="100%" stopColor="#06b6d4" />
              </linearGradient>
            </defs>
            <rect width="44" height="44" rx="12" fill="url(#preGrad)" />
            <circle cx="22" cy="24" r="9.5" fill="rgba(255,255,255,0.22)" />
            <rect x="9" y="13" width="26" height="3" rx="1.5" fill="#ffffff" />
            <rect x="13" y="19" width="18" height="2.4" rx="1.2" fill="#e0f7ff" />
          </svg>
        </div>
        <div className="pre-jp">THÀNH QUÝ TECH · OOP 2025</div>
        <div className="pre-bar">
          <i style={{ right: `${100 - progress}%` }} />
        </div>
        <div className="pre-meta">
          <span>HỆ THỐNG TRẮC NGHIỆM</span>
          <b>{String(progress).padStart(3, '0')}%</b>
        </div>
      </div>
    </div>
  );
}
