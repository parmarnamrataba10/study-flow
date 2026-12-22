import User from '../models/User.js';
import {
  EMAIL_PATTERN,
  PASSWORD_PATTERN,
  cleanText,
} from '../utils/validation.js';
import {
  AUTH_COOKIE,
  authCookieOptions,
  clearCookieOptions,
  createToken,
} from '../utils/token.js';

function sendAuthResponse(res, user, statusCode, message) {
  const token = createToken(user._id);

  res.cookie(AUTH_COOKIE, token, authCookieOptions());

  return res.status(statusCode).json({
    message,
    user: user.toJSON(),
  });
}

/** POST /api/auth/register */
export async function register(req, res) {
  const name = cleanText(req.body?.name);
  const email = cleanText(req.body?.email).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const confirmPassword =
    typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

  const errors = [];

  if (name.length < 2 || name.length > 60) {
    errors.push('Full name must be between 2 and 60 characters.');
  }

  if (!EMAIL_PATTERN.test(email) || email.length > 254) {
    errors.push('Please enter a valid email address.');
  }

  if (!PASSWORD_PATTERN.test(password)) {
    errors.push(
      'Password must be at least 8 characters and include a letter and a number.'
    );
  }

  if (password !== confirmPassword) {
    errors.push('Passwords do not match.');
  }

  if (errors.length > 0) {
    return res.status(400).json({
      message: 'Please fix the highlighted fields.',
      errors,
    });
  }

  const existingUser = await User.exists({ email });
  if (existingUser) {
    return res.status(409).json({
      message: 'An account with this email already exists. Try signing in instead.',
      errors: ['An account with this email already exists.'],
    });
  }

  const user = await User.create({ name, email, password });

  return sendAuthResponse(res, user, 201, 'Your account is ready. Welcome to StudyFlow!');
}

/** POST /api/auth/login */
export async function login(req, res) {
  const email = cleanText(req.body?.email).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!email || !password) {
    return res.status(400).json({
      message: 'Please enter your email and password.',
    });
  }

  const user = await User.findOne({ email }).select('+password');

  if (!user || !(await user.comparePassword(password))) {
    return res.status(401).json({
      message: 'Incorrect email or password. Please try again.',
    });
  }

  return sendAuthResponse(res, user, 200, 'Signed in successfully.');
}

/** POST /api/auth/logout */
export function logout(_req, res) {
  res.clearCookie(AUTH_COOKIE, clearCookieOptions());
  return res.status(200).json({ message: 'You have been signed out.' });
}

/** GET /api/auth/me */
export function getMe(req, res) {
  return res.status(200).json({ user: req.user.toJSON() });
}
