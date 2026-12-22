import { api } from './api.js';
import { refreshDashboard } from './dashboard.js';
import {
  $,
  $$,
  clearFieldError,
  clearFormErrors,
  confirmAction,
  escapeHtml,
  focusFirstInvalid,
  formatDate,
  formatDateLong,
  formatDuration,
  formatTime,
  parseDateOnly,
  pluralize,
  setButtonLoading,
  shiftDate,
  showFieldError,
  showToast,
  todayString,
} from './ui.js';

const state = {
  date: todayString(),
  sessions: [],
};

let modal = null;
let requestId = 0;

const form = () => document.getElementById('sessionForm');
const formError = () => document.getElementById('sessionFormError');
const submitButton = () => document.getElementById('sessionSubmitBtn');

function isValidDateValue(value) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    todayString(parseDateOnly(value)) === value
  );
}

function minutesFromTime(value) {
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
}

function showFormError(message) {
  const box = formError();
  if (!box) return;
  box.textContent = message;
  box.classList.remove('d-none');
}

function hideFormError() {
  const box = formError();
  if (!box) return;
  box.textContent = '';
  box.classList.add('d-none');
}

function firstServerError(error) {
  return error.data?.errors?.[0] || error.message;
}

export function initPlanner() {
  const addButton = document.getElementById('addSessionBtn');
  if (!addButton) return;

  modal = window.bootstrap.Modal.getOrCreateInstance(
    document.getElementById('sessionModal')
  );

  const dateInput = document.getElementById('plannerDate');
  dateInput.value = state.date;
  updateDayHeading();

  addButton.addEventListener('click', () => openSessionModal());
  document.getElementById('prevDayBtn')?.addEventListener('click', () => {
    setDate(shiftDate(state.date, -1));
  });
  document.getElementById('nextDayBtn')?.addEventListener('click', () => {
    setDate(shiftDate(state.date, 1));
  });
  document.getElementById('todayPlannerBtn')?.addEventListener('click', () => {
    setDate(todayString());
  });

  dateInput.addEventListener('change', () => {
    if (!isValidDateValue(dateInput.value)) {
      dateInput.value = state.date;
      return;
    }
    setDate(dateInput.value);
  });

  form()?.addEventListener('submit', handleSubmit);
  document.getElementById('sessionList')?.addEventListener('click', handleListClick);

  $$('#sessionForm .form-control').forEach((input) => {
    input.addEventListener('input', () => {
      clearFieldError(input);
      hideFormError();
    });
    input.addEventListener('change', () => {
      clearFieldError(input);
      hideFormError();
    });
  });

  document.getElementById('sessionModal')?.addEventListener('hidden.bs.modal', () => {
    resetSessionForm();
  });
}

function setDate(date) {
  state.date = date;
  const input = document.getElementById('plannerDate');
  if (input) input.value = date;
  updateDayHeading();
  loadSessions();
}

function updateDayHeading() {
  const heading = document.getElementById('plannerDateHeading');
  const subheading = document.getElementById('plannerDateSubheading');

  if (heading) {
    heading.textContent =
      state.date === todayString()
        ? 'Today'
        : formatDate(state.date, {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
          });
  }

  if (subheading) {
    subheading.textContent =
      state.date === todayString()
        ? `${formatDateLong(state.date)} · Make the most of your day.`
        : `Study timetable for ${formatDateLong(state.date)}.`;
  }
}

export function openSessionModal(session = null) {
  if (!modal) {
    modal = window.bootstrap.Modal.getOrCreateInstance(
      document.getElementById('sessionModal')
    );
  }

  resetSessionForm();

  if (session) {
    document.getElementById('sessionId').value = session._id;
    document.getElementById('sessionSubject').value = session.subject;
    document.getElementById('sessionDate').value = session.date;
    document.getElementById('sessionStartTime').value = session.startTime;
    document.getElementById('sessionEndTime').value = session.endTime;
    document.getElementById('sessionModalTitle').textContent = 'Edit study session';
    submitButton().textContent = 'Save changes';
  } else {
    document.getElementById('sessionDate').value = state.date;
    document.getElementById('sessionStartTime').value = '09:00';
    document.getElementById('sessionEndTime').value = '10:00';
    document.getElementById('sessionModalTitle').textContent = 'Add study session';
    submitButton().textContent = 'Save session';
  }

  modal.show();
  window.setTimeout(() => document.getElementById('sessionSubject')?.focus(), 250);
}

function resetSessionForm() {
  const sessionForm = form();
  if (!sessionForm) return;

  sessionForm.reset();
  document.getElementById('sessionId').value = '';
  document.getElementById('sessionDate').value = state.date;
  document.getElementById('sessionStartTime').value = '09:00';
  document.getElementById('sessionEndTime').value = '10:00';
  document.getElementById('sessionModalTitle').textContent = 'Add study session';
  submitButton().textContent = 'Save session';
  clearFormErrors(sessionForm);
  hideFormError();
}

async function handleSubmit(event) {
  event.preventDefault();
  hideFormError();
  clearFormErrors(form());

  const sessionId = document.getElementById('sessionId').value;
  const subject = document.getElementById('sessionSubject').value.trim();
  const date = document.getElementById('sessionDate').value;
  const startTime = document.getElementById('sessionStartTime').value;
  const endTime = document.getElementById('sessionEndTime').value;

  let valid = true;

  if (!subject) {
    showFieldError(document.getElementById('sessionSubject'), 'Subject is required.');
    valid = false;
  } else if (subject.length > 80) {
    showFieldError(
      document.getElementById('sessionSubject'),
      'Subject cannot be longer than 80 characters.'
    );
    valid = false;
  }

  if (!date) {
    showFieldError(document.getElementById('sessionDate'), 'Session date is required.');
    valid = false;
  } else if (!isValidDateValue(date)) {
    showFieldError(document.getElementById('sessionDate'), 'Choose a valid date.');
    valid = false;
  }

  if (!startTime) {
    showFieldError(document.getElementById('sessionStartTime'), 'Start time is required.');
    valid = false;
  }

  if (!endTime) {
    showFieldError(document.getElementById('sessionEndTime'), 'End time is required.');
    valid = false;
  }

  if (
    startTime &&
    endTime &&
    minutesFromTime(endTime) <= minutesFromTime(startTime)
  ) {
    showFieldError(
      document.getElementById('sessionEndTime'),
      'End time must be later than start time.'
    );
    valid = false;
  }

  if (!valid) {
    focusFirstInvalid(form());
    return;
  }

  setButtonLoading(submitButton(), true, 'Saving...');

  try {
    await api[sessionId ? 'put' : 'post'](
      sessionId ? `/sessions/${sessionId}` : '/sessions',
      { subject, date, startTime, endTime }
    );
  } catch (error) {
    showFormError(firstServerError(error));
    return;
  } finally {
    setButtonLoading(submitButton(), false);
  }

  modal.hide();
  showToast(sessionId ? 'Study session updated.' : 'Study session added.');
  await loadSessions();
  refreshDashboard();
}

export async function loadSessions() {
  const list = document.getElementById('sessionList');
  if (!list) return;

  const currentRequest = ++requestId;

  list.innerHTML = `
    <div class="skeleton-row">
      <span class="skeleton skeleton-line short"></span>
      <span class="skeleton skeleton-line"></span>
    </div>
    <div class="skeleton-row">
      <span class="skeleton skeleton-line short"></span>
      <span class="skeleton skeleton-line"></span>
    </div>
    <div class="skeleton-row">
      <span class="skeleton skeleton-line short"></span>
      <span class="skeleton skeleton-line"></span>
    </div>
  `;

  try {
    const data = await api.get(`/sessions?date=${encodeURIComponent(state.date)}`);

    if (currentRequest !== requestId) return;

    state.sessions = data.sessions;
    updateSummary(data.totalMinutes, data.sessions.length);
    renderSessions();
  } catch (error) {
    if (currentRequest !== requestId) return;
    updateSummary(0, 0);
    renderSessionError(error.message);
  }
}

function updateSummary(totalMinutes, count) {
  const duration = document.getElementById('plannerTotalDuration');
  const sessions = document.getElementById('plannerSessionCount');

  if (duration) duration.textContent = formatDuration(totalMinutes);
  if (sessions) sessions.textContent = pluralize(count, 'session');
}

function renderSessions() {
  const list = document.getElementById('sessionList');
  if (!list) return;

  if (state.sessions.length === 0) {
    list.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon"><i class="bi bi-calendar2-plus"></i></div>
        <h3>No study sessions for this day</h3>
        <p>Plan a focused block and give your study time a clear home.</p>
        <button class="btn btn-primary btn-sm" type="button" data-action="add">
          <i class="bi bi-plus-lg"></i> Add session
        </button>
      </div>
    `;
    return;
  }

  list.innerHTML = state.sessions.map(sessionMarkup).join('');
}

function sessionMarkup(session) {
  return `
    <article class="session-item" data-session-id="${escapeHtml(session._id)}">
      <div class="session-time">
        <strong>${escapeHtml(formatTime(session.startTime))}</strong>
        <span>${escapeHtml(formatTime(session.endTime))}</span>
      </div>
      <div class="session-body">
        <div class="session-card">
          <div>
            <h4 class="session-subject">${escapeHtml(session.subject)}</h4>
            <div class="session-meta">
              <span><i class="bi bi-clock"></i> ${formatDuration(
                session.durationMinutes
              )}</span>
              <span><i class="bi bi-calendar3"></i> ${escapeHtml(
                formatDate(session.date)
              )}</span>
            </div>
          </div>
          <div class="session-actions">
            <button class="icon-btn" type="button" data-action="edit" title="Edit session" aria-label="Edit session">
              <i class="bi bi-pencil"></i>
            </button>
            <button class="icon-btn delete" type="button" data-action="delete" title="Delete session" aria-label="Delete session">
              <i class="bi bi-trash3"></i>
            </button>
          </div>
        </div>
      </div>
    </article>
  `;
}

async function handleListClick(event) {
  const button = event.target.closest('[data-action]');
  if (!button) return;

  const action = button.dataset.action;

  if (action === 'add') {
    openSessionModal();
    return;
  }

  if (action === 'retry') {
    loadSessions();
    return;
  }

  const row = button.closest('[data-session-id]');
  const session = state.sessions.find((item) => item._id === row?.dataset.sessionId);
  if (!session) return;

  if (action === 'edit') {
    openSessionModal(session);
    return;
  }

  if (action === 'delete') {
    const confirmed = await confirmAction({
      title: 'Delete this study session?',
      message: `"${session.subject}" on ${formatDate(session.date)} will be removed.`,
      confirmText: 'Delete session',
    });

    if (!confirmed) return;

    try {
      const data = await api.delete(`/sessions/${session._id}`);
      showToast(data.message || 'Study session deleted.');
      await loadSessions();
      refreshDashboard();
    } catch (error) {
      showToast(error.message, 'error');
    }
  }
}

function renderSessionError(message) {
  const list = document.getElementById('sessionList');
  if (!list) return;

  list.innerHTML = `
    <div class="empty-state">
      <div class="empty-icon"><i class="bi bi-cloud-slash"></i></div>
      <h3>Could not load your timetable</h3>
      <p>${escapeHtml(message)}</p>
      <button class="btn btn-outline-secondary btn-sm" type="button" data-action="retry">
        <i class="bi bi-arrow-clockwise"></i> Try again
      </button>
    </div>
  `;
}
