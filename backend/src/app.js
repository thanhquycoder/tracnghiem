const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const path = require('path');
const fs = require('fs');

const config = require('./config/env');
const { pingDb } = require('./config/db');
const { csrfProtection } = require('./middleware/csrf');
const authRoutes = require('./routes/auth.routes');
const statsRoutes = require('./routes/stats.routes');
const examsRoutes = require('./routes/exams.routes');

const app = express();

// Trust reverse proxy (Nginx/Cloudflare) for accurate req.ip and Secure cookies
app.set('trust proxy', 1);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: false,
  })
);

const allowedOrigins = new Set([
  config.frontendUrl,
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4000',
  'http://127.0.0.1:4000',
  'http://tracnghiemoop.local',
]);

app.use(
  cors({
    origin(origin, cb) {
      if (!origin || allowedOrigins.has(origin)) {
        return cb(null, true);
      }
      return cb(new Error('Not allowed by CORS'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-CSRF-Token'],
  })
);

app.use(cookieParser());
app.use(express.json({ limit: '1mb' }));

// General API rate limiter
const apiLimiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  max: 180,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Quá nhiều yêu cầu. Vui lòng chậm lại.', code: 'RATE_LIMITED' },
});
app.use('/api', apiLimiter);

// Health check
app.get('/api/health', async (_req, res) => {
  try {
    await pingDb();
    res.json({ ok: true, db: 'connected', timestamp: new Date().toISOString() });
  } catch (err) {
    res.status(500).json({ ok: false, db: 'disconnected', error: err.message });
  }
});

// CSRF protection on all state-changing API requests
app.use('/api', csrfProtection);

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/exams', examsRoutes);

// Alias /auth/callback so Google OAuth redirect URI http://localhost/auth/callback works directly
app.get('/auth/callback', authRoutes.handleGoogleCallback);

// Serve built frontend whenever frontend/dist exists (works in both local & production)
const frontendDist = path.resolve(__dirname, '../../frontend/dist');
if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

// Central error handler
app.use((err, _req, res, _next) => {
  console.error('[API ERROR]', err);
  res.status(err.status || 500).json({
    error: config.isProd
      ? 'Đã xảy ra lỗi hệ thống. Vui lòng thử lại sau.'
      : err.message || 'Internal Server Error',
  });
});

module.exports = app;
