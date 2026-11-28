const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');

const localEnv = path.resolve(__dirname, '../../.env');
const rootEnv = path.resolve(__dirname, '../../../.env');
if (fs.existsSync(localEnv)) {
  dotenv.config({ path: localEnv });
} else if (fs.existsSync(rootEnv)) {
  dotenv.config({ path: rootEnv });
}

const isProd = process.env.NODE_ENV === 'production';

const config = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd,
  port: Number(process.env.PORT || 4000),
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  backendUrl: process.env.BACKEND_URL || 'http://localhost:4000',

  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'oop_tracnghiem',
  },

  jwt: {
    accessSecret:
      process.env.JWT_ACCESS_SECRET ||
      'dev-only-access-secret-change-in-production-64chars-minimum-01',
    refreshSecret:
      process.env.JWT_REFRESH_SECRET ||
      'dev-only-refresh-secret-change-in-production-64chars-minimum-02',
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
    refreshExpiresDays: Number(process.env.JWT_REFRESH_EXPIRES_DAYS || 7),
  },

  cookie: {
    secure: process.env.COOKIE_SECURE === 'true' || isProd,
    sameSite: process.env.COOKIE_SAMESITE || (isProd ? 'strict' : 'lax'),
    domain: process.env.COOKIE_DOMAIN || undefined,
  },

  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
    callbackUrl:
      process.env.GOOGLE_CALLBACK_URL ||
      `${process.env.BACKEND_URL || 'http://localhost:4000'}/api/auth/google/callback`,
  },

  turnstile: {
    siteKey: process.env.TURNSTILE_SITE_KEY || '',
    secretKey: process.env.TURNSTILE_SECRET_KEY || '',
  },
};

if (isProd) {
  if (
    !process.env.JWT_ACCESS_SECRET ||
    !process.env.JWT_REFRESH_SECRET ||
    process.env.JWT_ACCESS_SECRET.includes('replace-with')
  ) {
    throw new Error('FATAL: Strong JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be set in production.');
  }
}

module.exports = config;
