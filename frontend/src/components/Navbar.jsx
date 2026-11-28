import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { createExam } from '../engine/localExamStore';

export default function Navbar() {
  const location = useLocation();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [starting, setStarting] = useState(false);

  const isActive = (path) => location.pathname === path;

  const handleQuickStart = async () => {
    if (starting) return;
    setStarting(true);
    try {
      const { examId } = await createExam({
        mode: 'random50',
        examType: 'practice',
        shuffleOptions: true,
        durationMinutes: 60,
      });
      setMenuOpen(false);
      navigate(`/exam/${examId}`);
    } finally {
      setStarting(false);
    }
  };

  return (
    <header className="nav">
      <Link to="/" className="brand" onClick={() => setMenuOpen(false)}>
        <div className="brand-badge">
          <i className="fa-solid fa-cubes" aria-hidden="true" />
        </div>
        <div className="brand-tx">
          <b>THÀNH QUÝ TECH</b>
          <i>OOP 2025 · TRẮC NGHIỆM</i>
        </div>
      </Link>

      <nav className={`nav-links ${menuOpen ? 'open' : ''}`}>
        <div className="sidebar-section-label">Điều hướng</div>

        <Link
          to="/"
          className={`nav-pill-link ${isActive('/') ? 'active' : ''}`}
          onClick={() => setMenuOpen(false)}
        >
          <i className="fa-solid fa-house" aria-hidden="true" />
          <span>Trang chủ</span>
        </Link>

        <Link
          to="/history"
          className={`nav-pill-link ${isActive('/history') ? 'active' : ''}`}
          onClick={() => setMenuOpen(false)}
        >
          <i className="fa-solid fa-clock-rotate-left" aria-hidden="true" />
          <span>Lịch sử thi</span>
        </Link>

        <div className="sidebar-divider" />

        <button
          type="button"
          className="cta cta--sm cta--vermilion nav-login-cta"
          disabled={starting}
          onClick={handleQuickStart}
        >
          <i className="fa-solid fa-bolt" aria-hidden="true" />
          <span>{starting ? 'Đang tạo...' : 'Thi nhanh 50 câu'}</span>
        </button>
      </nav>

      <button
        type="button"
        className={`nav-burger ${menuOpen ? 'open' : ''}`}
        aria-label="Mở menu"
        onClick={() => setMenuOpen((v) => !v)}
      >
        <i />
        <i />
      </button>

      {menuOpen && (
        <div
          className="nav-backdrop"
          onClick={() => setMenuOpen(false)}
          aria-hidden="true"
        />
      )}
    </header>
  );
}
