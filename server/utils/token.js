import jwt from 'jsonwebtoken';

export const AUTH_COOKIE = 'studyflow_token';

function getSecret() {
  if (!process.env.JWT_SECRET) {
    throw new Error(
      'JWT_SECRET is missing. Add a long random value to your .env file.'
    );
  }
  return process.env.JWT_SECRET;
}

/** Create a signed login token that contains only the user's id. */
export function createToken(userId) {
  return jwt.sign({ id: userId.toString() }, getSecret(), {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

/** Cookie settings for the HttpOnly JWT cookie. */
export function authCookieOptions() {
  const days = Number(process.env.COOKIE_DAYS) || 7;

  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: days * 24 * 60 * 60 * 1000,
    path: '/',
  };
}

/** Same options minus maxAge, used when clearing the cookie on logout. */
export function clearCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
  };
}
