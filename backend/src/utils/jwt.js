const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const config = require('../config/env');

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function signAccessToken(user) {
  return jwt.sign(
    {
      sub: String(user.id),
      email: user.email,
      role: user.role || 'student',
    },
    config.jwt.accessSecret,
    { expiresIn: config.jwt.accessExpiresIn }
  );
}

function signRefreshToken(user, familyId) {
  const jti = crypto.randomUUID();
  const token = jwt.sign(
    {
      sub: String(user.id),
      fid: familyId,
      jti,
    },
    config.jwt.refreshSecret,
    { expiresIn: `${config.jwt.refreshExpiresDays}d` }
  );
  return { token, jti };
}

function verifyAccessToken(token) {
  return jwt.verify(token, config.jwt.accessSecret);
}

function verifyRefreshToken(token) {
  return jwt.verify(token, config.jwt.refreshSecret);
}

function getCookieOptions(maxAgeMs, httpOnly = true) {
  const opts = {
    httpOnly,
    secure: config.cookie.secure,
    sameSite: config.cookie.sameSite,
    path: '/',
    maxAge: maxAgeMs,
  };
  if (config.cookie.domain) {
    opts.domain = config.cookie.domain;
  }
  return opts;
}

function setAuthCookies(res, accessToken, refreshToken) {
  const accessMaxAge = 15 * 60 * 1000; // 15 minutes
  const refreshMaxAge = config.jwt.refreshExpiresDays * 24 * 60 * 60 * 1000;

  res.cookie('access_token', accessToken, getCookieOptions(accessMaxAge, true));
  res.cookie('refresh_token', refreshToken, getCookieOptions(refreshMaxAge, true));
}

function clearAuthCookies(res) {
  const base = {
    httpOnly: true,
    secure: config.cookie.secure,
    sameSite: config.cookie.sameSite,
    path: '/',
  };
  if (config.cookie.domain) {
    base.domain = config.cookie.domain;
  }
  res.clearCookie('access_token', base);
  res.clearCookie('refresh_token', base);
}

module.exports = {
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  setAuthCookies,
  clearAuthCookies,
  getCookieOptions,
};
