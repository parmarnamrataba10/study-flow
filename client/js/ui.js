/**
 * Shared frontend helpers: formatting, safe HTML, toasts, modals,
 * field validation and button loading states.
 */

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

/* --------------------------------------------------------------------------
   Text and safety
   -------------------------------------------------------------------------- */
export function escapeHtml(value = '') {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

export function initials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'S';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function pluralize(count, singular, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`;
}

/* --------------------------------------------------------------------------
   Dates and times (all app dates use YYYY-MM-DD, no timezone surprises)
   -------------------------------------------------------------------------- */
export function todayString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseDateOnly(dateString) {
  const [year, month, day] = dateString.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function formatDate(dateString, options = {}) {
  if (!dateString) return '';
  return parseDateOnly(dateString).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...options,
  });
}

export function formatDateLong(dateString) {
  return formatDate(dateString, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function formatDateShort(dateString) {
  return formatDate(dateString, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

export function shiftDate(dateString, days) {
  const date = parseDateOnly(dateString);
  date.setDate(date.getDate() + days);
  return todayString(date);
}

export function isOverdueDate(dateString) {
  return Boolean(dateString) && dateString < todayString();
}

export function formatDueLabel(dateString) {
  if (!dateString) return '';

  const today = todayString();

  if (dateString === today) return 'Today';
  if (dateString === shiftDate(today, 1)) return 'Tomorrow';
  if (dateString === shiftDate(today, -1)) return 'Yesterday';

  return formatDate(dateString);
}

/** Convert 14:30 into 2:30 PM. */
export function formatTime(timeString) {
  if (!timeString) return '';
  const [hours, minutes] = timeString.split(':').map(Number);
  const suffix = hours >= 12 ? 'PM' : 'AM';
  const hour = hours % 12 || 12;
  return `${hour}:${String(minutes).padStart(2, '0')} ${suffix}`;
}

/** Convert 150 into "2h 30m". */
export function formatDuration(totalMinutes) {
  const minutes = Math.max(0, Number(totalMinutes) || 0);
  if (minutes < 60) return `${minutes} min`;

  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return remainder === 0 ? `${hours}h` : `${hours}h ${remainder}m`;
}

/* --------------------------------------------------------------------------
   Field validation helpers
   -------------------------------------------------------------------------- */
export function showFieldError(input, message) {
  if (!input) return;

  input.classList.add('is-invalid');
  input.setAttribute('aria-invalid', 'true');

  const group =
    input.closest('.mb-3') ||
    input.closest('.col-sm-6') ||
    input.closest('.col-sm-4') ||
    input.parentElement;

  const feedback = group?.querySelector('.invalid-feedback');

  if (feedback) {
    feedback.textContent = message;
    feedback.classList.add('d-block');
  }
}

export function clearFieldError(input) {
  if (!input) return;

  input.classList.remove('is-invalid');
  input.removeAttribute('aria-invalid');

  const group =
    input.closest('.mb-3') ||
    input.closest('.col-sm-6') ||
    input.closest('.col-sm-4') ||
    input.parentElement;

  group?.querySelector('.invalid-feedback')?.classList.remove('d-block');
}

export function clearFormErrors(form) {
  if (!form) return;

  $$('.is-invalid', form).forEach((field) => clearFieldError(field));

  $$('.invalid-feedback', form).forEach((feedback) => {
    feedback.textContent = '';
    feedback.classList.remove('d-block');
  });
}

export function focusFirstInvalid(form) {
  form?.querySelector('.is-invalid')?.focus();
}

/* --------------------------------------------------------------------------
   Loading buttons
   -------------------------------------------------------------------------- */
export function setButtonLoading(button, isLoading, loadingText = 'Please wait...') {
  if (!button) return;

  if (isLoading) {
    if (!button.dataset.originalHtml) {
      button.dataset.originalHtml = button.innerHTML;
    }
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    button.innerHTML = `<span class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>${escapeHtml(
      loadingText
    )}`;
    return;
  }

  button.disabled = false;
  button.removeAttribute('aria-busy');

  if (button.dataset.originalHtml) {
    button.innerHTML = button.dataset.originalHtml;
    delete button.dataset.originalHtml;
  }
}

/* --------------------------------------------------------------------------
   Toasts
   -------------------------------------------------------------------------- */
export function showToast(message, type = 'success') {
  const container = document.getElementById('toastContainer');

  if (!container || !window.bootstrap?.Toast) {
    console.log(`[StudyFlow ${type}] ${message}`);
    return;
  }

  const icons = {
    success: 'bi-check-circle-fill',
    error: 'bi-exclamation-circle-fill',
    info: 'bi-info-circle-fill',
  };

  const element = document.createElement('div');
  element.className = `toast sf-toast toast-${type}`;
  element.setAttribute('role', 'status');
  element.setAttribute('aria-live', 'polite');
  element.setAttribute('aria-atomic', 'true');
  element.innerHTML = `
    <div class="d-flex">
      <div class="toast-icon"><i class="bi ${icons[type] || icons.info}"></i></div>
      <div class="toast-body">${escapeHtml(message)}</div>
      <button type="button" class="btn-close" data-bs-dismiss="toast" aria-label="Close"></button>
    </div>
  `;

  container.appendChild(element);

  const toast = new window.bootstrap.Toast(element, {
    delay: type === 'error' ? 5000 : 3800,
  });

  element.addEventListener('hidden.bs.toast', () => element.remove(), { once: true });
  toast.show();
}

/* --------------------------------------------------------------------------
   Confirmation modal (returns a Promise<boolean>)
   -------------------------------------------------------------------------- */
let confirmModal = null;
let confirmResolver = null;
let confirmReady = false;

function resolveConfirm(value) {
  if (!confirmResolver) return;
  const resolve = confirmResolver;
  confirmResolver = null;
  resolve(value);
}

function setupConfirmModal() {
  if (confirmReady || !document.getElementById('confirmModal')) return;
  confirmReady = true;

  const modalElement = document.getElementById('confirmModal');
  confirmModal = new window.bootstrap.Modal(modalElement);

  document.getElementById('confirmOkBtn').addEventListener('click', () => {
    const resolve = confirmResolver;
    confirmResolver = null;
    confirmModal.hide();
    resolve?.(true);
  });

  document.getElementById('confirmCancelBtn').addEventListener('click', () => {
    const resolve = confirmResolver;
    confirmResolver = null;
    confirmModal.hide();
    resolve?.(false);
  });

  // Covers the X button and clicking the backdrop.
  modalElement.addEventListener('hidden.bs.modal', () => resolveConfirm(false));
}

export function confirmAction({
  title = 'Are you sure?',
  message = 'This action cannot be undone.',
  confirmText = 'Delete',
  variant = 'danger',
} = {}) {
  if (!document.getElementById('confirmModal') || !window.bootstrap?.Modal) {
    return Promise.resolve(window.confirm(message));
  }

  setupConfirmModal();

  // Resolve any previous promise before starting a new confirmation.
  resolveConfirm(false);

  document.getElementById('confirmTitle').textContent = title;
  document.getElementById('confirmMessage').textContent = message;

  const okButton = document.getElementById('confirmOkBtn');
  okButton.textContent = confirmText;
  okButton.className = `btn ${variant === 'danger' ? 'btn-danger' : 'btn-primary'}`;

  confirmModal.show();

  return new Promise((resolve) => {
    confirmResolver = resolve;
  });
}

/* --------------------------------------------------------------------------
   Misc
   -------------------------------------------------------------------------- */
export function debounce(callback, wait = 300) {
  let timerId;
  return (...args) => {
    clearTimeout(timerId);
    timerId = setTimeout(() => callback(...args), wait);
  };
}

export function setupPasswordToggles(root = document) {
  $$('[data-password-target]', root).forEach((button) => {
    button.addEventListener('click', () => {
      const input = document.getElementById(button.dataset.passwordTarget);
      if (!input) return;

      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      button.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      button.innerHTML = `<i class="bi ${show ? 'bi-eye-slash' : 'bi-eye'}"></i>`;
      input.focus({ preventScroll: true });
    });
  });
}

/** Scroll the window to a section heading when switching tabs. */
export function scrollToTop() {
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
