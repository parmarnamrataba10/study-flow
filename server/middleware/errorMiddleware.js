import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_DIR = path.resolve(__dirname, '../../client');

/** Handle unknown API and page routes. */
export function notFound(req, res) {
  if (req.path.startsWith('/api')) {
    return res.status(404).json({ message: 'API route not found.' });
  }

  return res.status(404).sendFile(path.join(CLIENT_DIR, '404.html'));
}

/**
 * Central error handler.
 * Controllers can simply throw or return a response; Mongoose and Express errors
 * are translated into friendly JSON messages here.
 */
export function errorHandler(error, req, res, _next) {
  if (res.headersSent) {
    return;
  }

  let statusCode = error.status || error.statusCode || 500;
  let message = error.message || 'Something went wrong on the server.';

  if (error.name === 'ValidationError') {
    statusCode = 400;
    message = Object.values(error.errors)[0]?.message || 'Invalid data.';
  } else if (error.name === 'CastError') {
    statusCode = 400;
    message = 'That record ID is not valid.';
  } else if (error.code === 11000) {
    statusCode = 409;
    message = 'An account with this email already exists.';
  } else if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Your session has expired. Please sign in again.';
  } else if (error.type === 'entity.parse.failed') {
    statusCode = 400;
    message = 'The request contains invalid JSON.';
  } else if (error.type === 'entity.too.large') {
    statusCode = 413;
    message = 'The request is too large.';
  }

  if (process.env.NODE_ENV !== 'test') {
    console.error(error);
  }

  if (statusCode >= 500) {
    message = 'Something went wrong on the server. Please try again.';
  }

  return res.status(statusCode).json({ message });
}
