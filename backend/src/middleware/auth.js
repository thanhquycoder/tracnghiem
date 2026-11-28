const { verifyAccessToken } = require('../utils/jwt');
const { query } = require('../config/db');

async function attachUserIfPresent(req, _res, next) {
  const token = req.cookies && req.cookies.access_token;
  if (!token) {
    req.user = null;
    return next();
  }
  try {
    const payload = verifyAccessToken(token);
    const rows = await query(
      'SELECT id, email, full_name, avatar_url, role, google_id, created_at FROM users WHERE id = ? LIMIT 1',
      [Number(payload.sub)]
    );
    req.user = rows[0] || null;
  } catch {
    req.user = null;
  }
  return next();
}

async function requireAuth(req, res, next) {
  const token = req.cookies && req.cookies.access_token;
  if (!token) {
    return res.status(401).json({ error: 'Vui lòng đăng nhập để tiếp tục.', code: 'UNAUTHORIZED' });
  }
  try {
    const payload = verifyAccessToken(token);
    const rows = await query(
      'SELECT id, email, full_name, avatar_url, role, google_id, created_at FROM users WHERE id = ? LIMIT 1',
      [Number(payload.sub)]
    );
    if (!rows[0]) {
      return res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ.', code: 'UNAUTHORIZED' });
    }
    req.user = rows[0];
    return next();
  } catch (err) {
    return res.status(401).json({
      error: 'Phiên đăng nhập đã hết hạn.',
      code: err.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'UNAUTHORIZED',
    });
  }
}

module.exports = {
  attachUserIfPresent,
  requireAuth,
};
