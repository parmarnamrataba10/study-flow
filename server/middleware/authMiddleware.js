import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { AUTH_COOKIE } from '../utils/token.js';

/**
 * Read a JWT from the HttpOnly cookie (or an Authorization header for API tools),
 * verify it, and load the matching user.
 */
async function getUserFromRequest(req) {
  let token = req.cookies?.[AUTH_COOKIE];

  if (!token && req.headers.authorization?.startsWith('Bearer ')) {
    token = req.headers.authorization.slice(7);
  }

  if (!token) return null;

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (!decoded?.id) return null;

    return await User.findById(decoded.id);
  } catch {
    return null;
  }
}

/** Protect JSON API routes. */
export async function protect(req, res, next) {
  const user = await getUserFromRequest(req);

  if (!user) {
    return res.status(401).json({
      message: 'Please sign in to continue.',
    });
  }

  req.user = user;
  return next();
}

/** Protect HTML pages: unauthenticated visitors are sent to the login page. */
export async function protectPage(req, res, next) {
  const user = await getUserFromRequest(req);

  if (!user) {
    return res.redirect('/login');
  }

  req.user = user;
  return next();
}

/** Keep logged-in users away from the login and register pages. */
export async function guestOnly(req, res, next) {
  const user = await getUserFromRequest(req);

  if (user) {
    return res.redirect('/');
  }

  return next();
}
