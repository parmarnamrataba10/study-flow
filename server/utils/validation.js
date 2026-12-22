/**
 * Small, shared validation helpers used by controllers and models.
 * Keeping them in one place means the frontend and backend agree on formats.
 */

export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PASSWORD_PATTERN = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;

/** Remove accidental whitespace without crashing on non-string input. */
export function cleanText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

/** Validate a calendar date in the YYYY-MM-DD format. */
export function isValidDateString(value) {
  if (typeof value !== 'string' || !DATE_PATTERN.test(value)) return false;

  const [year, month, day] = value.split('-').map(Number);
  if (year < 1900 || year > 2100) return false;

  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/** Validate a 24-hour time such as 09:30 or 17:05. */
export function isValidTime(value) {
  return typeof value === 'string' && TIME_PATTERN.test(value);
}

/** Convert HH:mm into minutes from midnight. */
export function minutesFromTime(value) {
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
}

/** Today as YYYY-MM-DD using the server's local timezone. */
export function localDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Escape user input before using it inside a MongoDB regular expression. */
export function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
