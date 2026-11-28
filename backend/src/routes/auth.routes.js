const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const rateLimit = require('express-rate-limit');
const config = require('../config/env');
const { query } = require('../config/db');
const {
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  setAuthCookies,
  clearAuthCookies,
} = require('../utils/jwt');
const { verifyTurnstileToken } = require('../utils/turnstile');
const { requireAuth } = require('../middleware/auth');
const { issueCsrfToken } = require('../middleware/csrf');

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Quá nhiều yêu cầu xác thực. Vui lòng thử lại sau 15 phút.',
    code: 'RATE_LIMITED',
  },
});

const registerSchema = z.object({
  email: z.string().trim().email('Email không hợp lệ').max(255),
  password: z.string().min(8, 'Mật khẩu phải có ít nhất 8 ký tự').max(128),
  fullName: z.string().trim().min(2, 'Họ tên phải có ít nhất 2 ký tự').max(150),
  turnstileToken: z.string().optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email('Email không hợp lệ'),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu'),
  turnstileToken: z.string().optional(),
});

const profileUpdateSchema = z.object({
  fullName: z.string().trim().min(2, 'Họ tên phải có ít nhất 2 ký tự').max(150),
});

const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1, 'Vui lòng nhập mật khẩu hiện tại'),
  newPassword: z.string().min(8, 'Mật khẩu mới phải có ít nhất 8 ký tự').max(128),
});

async function issueSessionTokens(req, res, user, existingFamilyId = null) {
  const familyId = existingFamilyId || crypto.randomUUID();
  const accessToken = signAccessToken(user);
  const { token: refreshToken } = signRefreshToken(user, familyId);
  const tokenHash = hashToken(refreshToken);
  const expiresAt = new Date(
    Date.now() + config.jwt.refreshExpiresDays * 24 * 60 * 60 * 1000
  );

  await query(
    `INSERT INTO refresh_tokens (user_id, token_hash, family_id, expires_at, user_agent, ip_address)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      user.id,
      tokenHash,
      familyId,
      expiresAt,
      (req.headers['user-agent'] || '').slice(0, 255),
      (req.ip || '').slice(0, 64),
    ]
  );

  setAuthCookies(res, accessToken, refreshToken);
  issueCsrfToken(req, res);
  return { tokenHash, familyId };
}

function serializeUser(u) {
  return {
    id: u.id,
    email: u.email,
    fullName: u.full_name,
    avatarUrl: u.avatar_url || null,
    role: u.role || 'student',
    hasGoogle: Boolean(u.google_id),
    createdAt: u.created_at,
  };
}

// GET /api/auth/csrf-token
router.get('/csrf-token', (req, res) => {
  const token = issueCsrfToken(req, res);
  res.json({
    csrfToken: token,
    turnstileSiteKey: config.turnstile.siteKey || null,
    googleOAuthEnabled: Boolean(config.google.clientId && config.google.clientSecret),
  });
});

// POST /api/auth/register
router.post('/register', authLimiter, async (req, res, next) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Dữ liệu đăng ký không hợp lệ.',
      });
    }

    const { email, password, fullName, turnstileToken } = parsed.data;
    const normalizedEmail = email.toLowerCase();

    const captcha = await verifyTurnstileToken(turnstileToken, req.ip);
    if (!captcha.success) {
      return res.status(400).json({ error: captcha.error, code: 'CAPTCHA_FAILED' });
    }

    const existing = await query('SELECT id FROM users WHERE email = ? LIMIT 1', [
      normalizedEmail,
    ]);
    if (existing.length > 0) {
      return res.status(409).json({ error: 'Email này đã được đăng ký.' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const result = await query(
      `INSERT INTO users (email, password_hash, full_name, role)
       VALUES (?, ?, ?, 'student')`,
      [normalizedEmail, passwordHash, fullName]
    );

    const rows = await query(
      'SELECT id, email, full_name, avatar_url, role, google_id, created_at FROM users WHERE id = ? LIMIT 1',
      [result.insertId]
    );
    const user = rows[0];

    await issueSessionTokens(req, res, user);
    return res.status(201).json({ user: serializeUser(user) });
  } catch (err) {
    return next(err);
  }
});

// POST /api/auth/login
router.post('/login', authLimiter, async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Thông tin đăng nhập không hợp lệ.',
      });
    }

    const { email, password, turnstileToken } = parsed.data;
    const normalizedEmail = email.toLowerCase();

    const captcha = await verifyTurnstileToken(turnstileToken, req.ip);
    if (!captcha.success) {
      return res.status(400).json({ error: captcha.error, code: 'CAPTCHA_FAILED' });
    }

    const rows = await query(
      'SELECT id, email, password_hash, full_name, avatar_url, role, google_id, created_at FROM users WHERE email = ? LIMIT 1',
      [normalizedEmail]
    );
    const user = rows[0];

    if (!user || !user.password_hash) {
      return res.status(401).json({
        error: 'Email hoặc mật khẩu không chính xác.',
      });
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({
        error: 'Email hoặc mật khẩu không chính xác.',
      });
    }

    await issueSessionTokens(req, res, user);
    return res.json({ user: serializeUser(user) });
  } catch (err) {
    return next(err);
  }
});

// POST /api/auth/refresh — Refresh Token Rotation with reuse detection
router.post('/refresh', async (req, res, next) => {
  try {
    const token = req.cookies && req.cookies.refresh_token;
    if (!token) {
      clearAuthCookies(res);
      return res.status(401).json({ error: 'Không tìm thấy phiên làm mới.', code: 'NO_REFRESH' });
    }

    let payload;
    try {
      payload = verifyRefreshToken(token);
    } catch {
      clearAuthCookies(res);
      return res.status(401).json({ error: 'Phiên đăng nhập đã hết hạn.', code: 'INVALID_REFRESH' });
    }

    const tokenHash = hashToken(token);
    const storedRows = await query(
      'SELECT * FROM refresh_tokens WHERE token_hash = ? LIMIT 1',
      [tokenHash]
    );
    const stored = storedRows[0];

    if (!stored) {
      clearAuthCookies(res);
      return res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ.', code: 'UNKNOWN_REFRESH' });
    }

    // Reuse detection: if token was already revoked, revoke entire family!
    if (stored.revoked_at) {
      await query(
        'UPDATE refresh_tokens SET revoked_at = NOW() WHERE family_id = ? AND revoked_at IS NULL',
        [stored.family_id]
      );
      clearAuthCookies(res);
      return res.status(401).json({
        error: 'Phát hiện sử dụng lại mã phiên. Vui lòng đăng nhập lại.',
        code: 'TOKEN_REUSE_DETECTED',
      });
    }

    if (new Date(stored.expires_at).getTime() <= Date.now()) {
      await query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = ?', [stored.id]);
      clearAuthCookies(res);
      return res.status(401).json({ error: 'Phiên đăng nhập đã hết hạn.', code: 'REFRESH_EXPIRED' });
    }

    const userRows = await query(
      'SELECT id, email, full_name, avatar_url, role, google_id, created_at FROM users WHERE id = ? LIMIT 1',
      [Number(payload.sub)]
    );
    const user = userRows[0];
    if (!user) {
      clearAuthCookies(res);
      return res.status(401).json({ error: 'Tài khoản không tồn tại.' });
    }

    // Rotate token
    const { tokenHash: newHash } = await issueSessionTokens(req, res, user, stored.family_id);
    await query(
      'UPDATE refresh_tokens SET revoked_at = NOW(), replaced_by_hash = ? WHERE id = ?',
      [newHash, stored.id]
    );

    return res.json({ user: serializeUser(user) });
  } catch (err) {
    return next(err);
  }
});

// POST /api/auth/logout — Revoke refresh token session & clear cookies
router.post('/logout', async (req, res, next) => {
  try {
    const token = req.cookies && req.cookies.refresh_token;
    if (token) {
      const tokenHash = hashToken(token);
      await query(
        'UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_hash = ? AND revoked_at IS NULL',
        [tokenHash]
      );
    }
    clearAuthCookies(res);
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

// GET /api/auth/me
router.get('/me', requireAuth, (req, res) => {
  res.json({ user: serializeUser(req.user) });
});

// PUT /api/auth/profile
router.put('/profile', requireAuth, async (req, res, next) => {
  try {
    const parsed = profileUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Dữ liệu không hợp lệ.' });
    }
    await query('UPDATE users SET full_name = ? WHERE id = ?', [
      parsed.data.fullName,
      req.user.id,
    ]);
    const rows = await query(
      'SELECT id, email, full_name, avatar_url, role, google_id, created_at FROM users WHERE id = ? LIMIT 1',
      [req.user.id]
    );
    return res.json({ user: serializeUser(rows[0]) });
  } catch (err) {
    return next(err);
  }
});

// PUT /api/auth/password
router.put('/password', requireAuth, async (req, res, next) => {
  try {
    const parsed = passwordChangeSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Dữ liệu không hợp lệ.' });
    }

    const rows = await query('SELECT password_hash FROM users WHERE id = ? LIMIT 1', [req.user.id]);
    const currentHash = rows[0]?.password_hash;
    if (currentHash) {
      const valid = await bcrypt.compare(parsed.data.currentPassword, currentHash);
      if (!valid) {
        return res.status(400).json({ error: 'Mật khẩu hiện tại không chính xác.' });
      }
    }

    const newHash = await bcrypt.hash(parsed.data.newPassword, 12);
    await query('UPDATE users SET password_hash = ? WHERE id = ?', [newHash, req.user.id]);
    // Revoke other active refresh tokens on password change
    await query(
      'UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL',
      [req.user.id]
    );
    await issueSessionTokens(req, res, req.user);
    return res.json({ ok: true, message: 'Đổi mật khẩu thành công.' });
  } catch (err) {
    return next(err);
  }
});

// ============================================================================
// GOOGLE OAUTH 2.0
// ============================================================================

// GET /api/auth/google
router.get('/google', (req, res) => {
  if (!config.google.clientId || !config.google.clientSecret) {
    return res.redirect(`${config.frontendUrl}/auth?error=google_not_configured`);
  }

  const state = crypto.randomBytes(24).toString('hex');
  res.cookie('oauth_state', state, {
    httpOnly: true,
    secure: config.cookie.secure,
    sameSite: 'lax',
    maxAge: 10 * 60 * 1000,
    path: '/',
  });

  const params = new URLSearchParams({
    client_id: config.google.clientId,
    redirect_uri: config.google.callbackUrl,
    response_type: 'code',
    scope: 'openid email profile',
    access_type: 'online',
    prompt: 'select_account',
    state,
  });

  return res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
});

// GET /api/auth/google/callback (also mounted at /auth/callback for local Google OAuth)
async function handleGoogleCallback(req, res) {
  try {
    const { code, state, error } = req.query;
    const savedState = req.cookies && req.cookies.oauth_state;
    res.clearCookie('oauth_state', { path: '/' });

    if (error || !code || !state || state !== savedState) {
      return res.redirect(`${config.frontendUrl}/auth?error=google_oauth_failed`);
    }

    // Exchange authorization code for tokens
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: String(code),
        client_id: config.google.clientId,
        client_secret: config.google.clientSecret,
        redirect_uri: config.google.callbackUrl,
        grant_type: 'authorization_code',
      }).toString(),
    });

    if (!tokenRes.ok) {
      return res.redirect(`${config.frontendUrl}/auth?error=google_token_exchange_failed`);
    }

    const tokenData = await tokenRes.json();
    const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });

    if (!profileRes.ok) {
      return res.redirect(`${config.frontendUrl}/auth?error=google_profile_failed`);
    }

    const profile = await profileRes.json();
    const email = (profile.email || '').toLowerCase();
    const googleId = String(profile.sub || '');
    const fullName = profile.name || email.split('@')[0] || 'Học viên OOP';
    const avatarUrl = profile.picture || null;

    if (!email || !googleId) {
      return res.redirect(`${config.frontendUrl}/auth?error=google_missing_email`);
    }

    let rows = await query(
      'SELECT id, email, full_name, avatar_url, role, google_id, created_at FROM users WHERE google_id = ? OR email = ? LIMIT 1',
      [googleId, email]
    );

    let user = rows[0];
    if (!user) {
      const insert = await query(
        `INSERT INTO users (email, full_name, avatar_url, google_id, role)
         VALUES (?, ?, ?, ?, 'student')`,
        [email, fullName, avatarUrl, googleId]
      );
      rows = await query(
        'SELECT id, email, full_name, avatar_url, role, google_id, created_at FROM users WHERE id = ? LIMIT 1',
        [insert.insertId]
      );
      user = rows[0];
    } else if (!user.google_id || user.avatar_url !== avatarUrl) {
      await query(
        'UPDATE users SET google_id = COALESCE(google_id, ?), avatar_url = COALESCE(?, avatar_url) WHERE id = ?',
        [googleId, avatarUrl, user.id]
      );
      rows = await query(
        'SELECT id, email, full_name, avatar_url, role, google_id, created_at FROM users WHERE id = ? LIMIT 1',
        [user.id]
      );
      user = rows[0];
    }

    await issueSessionTokens(req, res, user);
    return res.redirect(`${config.frontendUrl}/`);
  } catch {
    return res.redirect(`${config.frontendUrl}/auth?error=google_oauth_error`);
  }
}

router.get('/google/callback', handleGoogleCallback);

module.exports = router;
module.exports.handleGoogleCallback = handleGoogleCallback;
