const crypto = require('crypto');
const config = require('../config/env');

const CSRF_COOKIE_NAME = 'XSRF-TOKEN';
const CSRF_HEADER_NAME = 'x-csrf-token';

function issueCsrfToken(req, res) {
  let token = req.cookies && req.cookies[CSRF_COOKIE_NAME];
  if (!token || token.length < 32) {
    token = crypto.randomBytes(32).toString('hex');
    const opts = {
      httpOnly: false, // Must be readable by Frontend JS to echo in X-CSRF-Token header
      secure: config.cookie.secure,
      sameSite: config.cookie.sameSite,
      path: '/',
      maxAge: 24 * 60 * 60 * 1000,
    };
    if (config.cookie.domain) {
      opts.domain = config.cookie.domain;
    }
    res.cookie(CSRF_COOKIE_NAME, token, opts);
  }
  return token;
}

/**
 * Double-submit cookie CSRF protection for all state-changing requests.
 */
function csrfProtection(req, res, next) {
  const safeMethods = ['GET', 'HEAD', 'OPTIONS'];
  if (safeMethods.includes(req.method)) {
    return next();
  }

  const cookieToken = req.cookies && req.cookies[CSRF_COOKIE_NAME];
  const headerToken = req.headers[CSRF_HEADER_NAME];

  if (!cookieToken || !headerToken || typeof headerToken !== 'string') {
    return res.status(403).json({
      error: 'Thiếu mã xác thực CSRF. Vui lòng tải lại trang.',
      code: 'CSRF_MISSING',
    });
  }

  const a = Buffer.from(cookieToken);
  const b = Buffer.from(headerToken);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(403).json({
      error: 'Mã xác thực CSRF không hợp lệ.',
      code: 'CSRF_INVALID',
    });
  }

  return next();
}

module.exports = {
  issueCsrfToken,
  csrfProtection,
};
