import React, { useState, useCallback } from 'react';
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import TurnstileWidget from '../components/TurnstileWidget';

const API_BASE = import.meta.env.VITE_API_URL || '/api';

export default function AuthPage() {
  const { login, register, authMeta } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const [tab, setTab] = useState('login'); // 'login' | 'register'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(
    searchParams.get('error')
      ? 'Đăng nhập Google OAuth không thành công hoặc chưa được cấu hình.'
      : ''
  );

  const from = location.state?.from || '/';

  const handleVerify = useCallback((token) => setTurnstileToken(token), []);
  const handleExpire = useCallback(() => setTurnstileToken(''), []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (tab === 'login') {
        await login({ email, password, turnstileToken });
      } else {
        await register({ email, password, fullName, turnstileToken });
      }
      navigate(from, { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container" style={{ maxWidth: 500, paddingTop: 48, paddingBottom: 72 }}>
      <div className="panel">
        <h1 className="display" style={{ fontSize: 28, marginBottom: 22, textAlign: 'center' }}>
          {tab === 'login' ? 'ĐĂNG NHẬP TÀI KHOẢN' : 'TẠO TÀI KHOẢN MỚI'}
        </h1>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 8,
            marginBottom: 22,
            padding: 4,
            borderRadius: 10,
            background: '#eff6ff',
            border: '1px solid rgba(37, 99, 235, 0.16)',
          }}
        >
          <button
            type="button"
            onClick={() => {
              setTab('login');
              setError('');
            }}
            style={{
              padding: '10px 12px',
              borderRadius: 8,
              fontSize: 12,
              fontWeight: 600,
              letterSpacing: '0.14em',
              textTransform: 'uppercase',
              background: tab === 'login' ? 'var(--grad-brand)' : 'transparent',
              color: tab === 'login' ? '#ffffff' : 'var(--bone-dim)',
            }}
          >
            Đăng nhập
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('register');
              setError('');
            }}
            style={{
              padding: '10px 12px',
              borderRadius: 8,
              fontSize: 12,
              fontWeight: 600,
              letterSpacing: '0.14em',
              textTransform: 'uppercase',
              background: tab === 'register' ? 'var(--grad-brand)' : 'transparent',
              color: tab === 'register' ? '#ffffff' : 'var(--bone-dim)',
            }}
          >
            Đăng ký
          </button>
        </div>

        {error && <div className="alert alert--error">{error}</div>}

        <form onSubmit={handleSubmit}>
          {tab === 'register' && (
            <div className="field">
              <label htmlFor="auth-name">Họ và tên</label>
              <input
                id="auth-name"
                type="text"
                className="input"
                placeholder="Nguyễn Văn A"
                required
                minLength={2}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>
          )}

          <div className="field">
            <label htmlFor="auth-email">Email</label>
            <input
              id="auth-email"
              type="email"
              className="input"
              placeholder="sinhvien@example.com"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="auth-password">Mật khẩu</label>
            <input
              id="auth-password"
              type="password"
              className="input"
              placeholder={tab === 'register' ? 'Tối thiểu 8 ký tự' : '••••••••'}
              required
              minLength={tab === 'register' ? 8 : 1}
              autoComplete={tab === 'register' ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <TurnstileWidget
            siteKey={authMeta.turnstileSiteKey}
            onVerify={handleVerify}
            onExpire={handleExpire}
          />

          <button
            type="submit"
            className="cta cta--vermilion"
            disabled={submitting}
            style={{ width: '100%' }}
          >
            <span>
              {submitting
                ? 'Đang xử lý...'
                : tab === 'login'
                ? 'Đăng nhập'
                : 'Đăng ký tài khoản'}
            </span>
            <i className="fa-solid fa-arrow-right-to-bracket" aria-hidden="true" />
          </button>
        </form>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            margin: '22px 0',
            color: 'var(--muted)',
            fontSize: 11,
            letterSpacing: '0.18em',
            textTransform: 'uppercase',
          }}
        >
          <span className="rule" />
          <span>HOẶC</span>
          <span className="rule" />
        </div>

        <a
          href={`${API_BASE}/auth/google`}
          className="cta"
          style={{ width: '100%' }}
        >
          <i className="fa-brands fa-google" aria-hidden="true" />
          <span>Tiếp tục với Google OAuth 2.0</span>
        </a>
      </div>
    </div>
  );
}
