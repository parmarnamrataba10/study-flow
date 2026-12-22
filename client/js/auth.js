import { api, waitForAuth } from './api.js';
import {
  $,
  clearFieldError,
  clearFormErrors,
  focusFirstInvalid,
  setButtonLoading,
  setupPasswordToggles,
  showFieldError,
} from './ui.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_PATTERN = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;

// Send already-signed-in visitors straight to the dashboard (like guestOnly middleware).
waitForAuth()
  .then((user) => {
    if (user) {
      window.location.replace('/');
    }
  })
  .catch(() => {});

setupPasswordToggles();

function showAuthError(message) {
  const box = document.getElementById('authError');
  if (!box) return;

  box.textContent = message;
  box.classList.remove('d-none');
}

function hideAuthError() {
  const box = document.getElementById('authError');
  if (!box) return;

  box.textContent = '';
  box.classList.add('d-none');
}

function attachFieldCleanup(form) {
  form.querySelectorAll('.form-control').forEach((input) => {
    input.addEventListener('input', () => {
      clearFieldError(input);
      hideAuthError();
    });
  });
}

/* --------------------------------------------------------------------------
   Login
   -------------------------------------------------------------------------- */
const loginForm = document.getElementById('loginForm');

if (loginForm) {
  const emailInput = $('#loginEmail');
  const passwordInput = $('#loginPassword');
  const submitButton = $('#loginSubmitBtn');

  attachFieldCleanup(loginForm);

  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    hideAuthError();
    clearFormErrors(loginForm);

    const email = emailInput.value.trim().toLowerCase();
    const password = passwordInput.value;

    let valid = true;

    if (!email) {
      showFieldError(emailInput, 'Email is required.');
      valid = false;
    } else if (!EMAIL_PATTERN.test(email)) {
      showFieldError(emailInput, 'Enter a valid email address.');
      valid = false;
    }

    if (!password) {
      showFieldError(passwordInput, 'Password is required.');
      valid = false;
    }

    if (!valid) {
      focusFirstInvalid(loginForm);
      return;
    }

    setButtonLoading(submitButton, true, 'Signing in...');

    try {
      await api.post('/auth/login', { email, password });
      window.location.assign('/');
    } catch (error) {
      showAuthError(error.message);

      if (error.status === 401) {
        showFieldError(passwordInput, 'Incorrect email or password.');
      } else if (error.status === 400) {
        showFieldError(emailInput, 'Check your email and password.');
      }

      focusFirstInvalid(loginForm);
    } finally {
      setButtonLoading(submitButton, false);
    }
  });

  emailInput.focus();
}

/* --------------------------------------------------------------------------
   Register
   -------------------------------------------------------------------------- */
const registerForm = document.getElementById('registerForm');

if (registerForm) {
  const nameInput = $('#registerName');
  const emailInput = $('#registerEmail');
  const passwordInput = $('#registerPassword');
  const confirmInput = $('#registerConfirmPassword');
  const submitButton = $('#registerSubmitBtn');
  const rulesList = document.getElementById('passwordRules');

  attachFieldCleanup(registerForm);

  function updatePasswordRules() {
    if (!rulesList) return;

    const value = passwordInput.value;
    const checks = {
      length: value.length >= 8,
      letter: /[A-Za-z]/.test(value),
      number: /\d/.test(value),
    };

    rulesList.querySelectorAll('[data-rule]').forEach((item) => {
      const passed = checks[item.dataset.rule];
      item.classList.toggle('ok', passed);
      const icon = item.querySelector('i');
      if (icon) {
        icon.className = `bi ${passed ? 'bi-check-circle-fill' : 'bi-circle'}`;
      }
    });
  }

  passwordInput.addEventListener('input', updatePasswordRules);

  registerForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    hideAuthError();
    clearFormErrors(registerForm);

    const name = nameInput.value.trim();
    const email = emailInput.value.trim().toLowerCase();
    const password = passwordInput.value;
    const confirmPassword = confirmInput.value;

    let valid = true;

    if (name.length < 2) {
      showFieldError(nameInput, 'Enter your full name (at least 2 characters).');
      valid = false;
    } else if (name.length > 60) {
      showFieldError(nameInput, 'Name cannot be longer than 60 characters.');
      valid = false;
    }

    if (!email) {
      showFieldError(emailInput, 'Email is required.');
      valid = false;
    } else if (!EMAIL_PATTERN.test(email)) {
      showFieldError(emailInput, 'Enter a valid email address.');
      valid = false;
    }

    if (!PASSWORD_PATTERN.test(password)) {
      showFieldError(
        passwordInput,
        'Use at least 8 characters with one letter and one number.'
      );
      valid = false;
    }

    if (!confirmPassword) {
      showFieldError(confirmInput, 'Please confirm your password.');
      valid = false;
    } else if (password !== confirmPassword) {
      showFieldError(confirmInput, 'Passwords do not match.');
      valid = false;
    }

    if (!valid) {
      focusFirstInvalid(registerForm);
      return;
    }

    setButtonLoading(submitButton, true, 'Creating account...');

    try {
      await api.post('/auth/register', {
        name,
        email,
        password,
        confirmPassword,
      });
      window.location.assign('/');
    } catch (error) {
      showAuthError(error.message);

      if (error.status === 409) {
        showFieldError(emailInput, 'This email is already registered.');
      }

      focusFirstInvalid(registerForm);
    } finally {
      setButtonLoading(submitButton, false);
    }
  });

  nameInput.focus();
}
