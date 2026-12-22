import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import dotenv from 'dotenv';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';

import authRoutes from './routes/authRoutes.js';
import taskRoutes from './routes/taskRoutes.js';
import plannerRoutes from './routes/plannerRoutes.js';
import noteRoutes from './routes/noteRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import { guestOnly, protectPage } from './middleware/authMiddleware.js';
import { errorHandler, notFound } from './middleware/errorMiddleware.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const CLIENT_DIR = path.join(ROOT_DIR, 'client');

// Load environment variables from the project root .env file.
dotenv.config({ path: path.join(ROOT_DIR, '.env') });

const app = express();
app.disable('x-powered-by');

if (process.env.NODE_ENV === 'production') {
  app.set('trust proxy', 1);
}

// ---------------------------------------------------------------------------
// Security and request parsing
// ---------------------------------------------------------------------------
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:'],
        fontSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
        upgradeInsecureRequests: null,
      },
    },
    crossOriginEmbedderPolicy: false,
  })
);

const port = Number(process.env.PORT) || 5000;
const allowedOrigins = [
  `http://localhost:${port}`,
  `http://127.0.0.1:${port}`,
  ...(process.env.CLIENT_ORIGIN || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
];

app.use(
  cors({
    origin(origin, callback) {
      // Same-origin requests and tools such as curl have no Origin header.
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      const error = new Error('This origin is not allowed.');
      error.status = 403;
      return callback(error);
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: false, limit: '100kb' }));
app.use(cookieParser());

if (process.env.NODE_ENV !== 'test') {
  app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
}

// ---------------------------------------------------------------------------
// Rate limiting
// ---------------------------------------------------------------------------
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many requests. Please wait a few minutes and try again.' },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: 'Too many sign-in attempts. Please wait a few minutes and try again.',
  },
});

app.use('/api', apiLimiter);
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);

// ---------------------------------------------------------------------------
// API routes
// ---------------------------------------------------------------------------
app.get('/api/health', (_req, res) => {
  res.status(200).json({ status: 'ok', app: 'StudyFlow' });
});

app.use('/api/auth', authRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/sessions', plannerRoutes);
app.use('/api/notes', noteRoutes);
app.use('/api/dashboard', dashboardRoutes);

// ---------------------------------------------------------------------------
// Pages and static files
// ---------------------------------------------------------------------------
const sendPage = (fileName) => (_req, res) => {
  res.sendFile(path.join(CLIENT_DIR, fileName));
};

app.get('/', protectPage, sendPage('index.html'));
app.get('/login', guestOnly, sendPage('login.html'));
app.get('/register', guestOnly, sendPage('register.html'));

// Keep URLs tidy: /login.html becomes /login.
app.get('/index.html', (_req, res) => res.redirect('/'));
app.get('/login.html', (_req, res) => res.redirect('/login'));
app.get('/register.html', (_req, res) => res.redirect('/register'));

// Vendored frontend libraries (served from node_modules so the app works offline).
app.use(
  '/vendor/bootstrap',
  express.static(path.join(ROOT_DIR, 'node_modules/bootstrap/dist'), {
    maxAge: '7d',
  })
);
app.use(
  '/vendor/bootstrap-icons',
  express.static(path.join(ROOT_DIR, 'node_modules/bootstrap-icons/font'), {
    maxAge: '7d',
  })
);

app.use(express.static(CLIENT_DIR, { index: false }));

// 404 page and centralized error handling must be last.
app.use(notFound);
app.use(errorHandler);

export default app;
