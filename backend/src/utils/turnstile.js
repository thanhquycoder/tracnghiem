const config = require('../config/env');

/**
 * Verify Cloudflare Turnstile CAPTCHA token directly with Cloudflare siteverify API.
 * Secret key is read exclusively from backend .env and never exposed to Frontend.
 */
async function verifyTurnstileToken(token, remoteIp) {
  const secret = config.turnstile.secretKey;

  // In non-production, allow local testing if TURNSTILE_SECRET_KEY is not configured yet
  if (!secret) {
    if (config.isProd) {
      return {
        success: false,
        error: 'Cloudflare Turnstile chưa được cấu hình trên máy chủ.',
      };
    }
    return { success: true, skippedInDev: true };
  }

  if (!token || typeof token !== 'string') {
    return {
      success: false,
      error: 'Vui lòng hoàn thành xác minh bảo mật Cloudflare Turnstile.',
    };
  }

  const formData = new URLSearchParams();
  formData.append('secret', secret);
  formData.append('response', token);
  if (remoteIp) {
    formData.append('remoteip', remoteIp);
  }

  try {
    const response = await fetch(
      'https://challenges.cloudflare.com/turnstile/v0/siteverify',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: formData.toString(),
      }
    );

    const data = await response.json();
    if (!data.success) {
      return {
        success: false,
        error: 'Xác minh bảo mật Turnstile thất bại. Vui lòng thử lại.',
        codes: data['error-codes'] || [],
      };
    }

    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: 'Không thể kết nối máy chủ xác minh Turnstile.',
    };
  }
}

module.exports = { verifyTurnstileToken };
