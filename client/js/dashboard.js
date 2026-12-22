import { api } from './api.js';
import {
  $,
  escapeHtml,
  formatDate,
  formatDateLong,
  formatDueLabel,
  formatDuration,
  formatTime,
  pluralize,
  showToast,
  todayString,
} from './ui.js';

let requestId = 0;

/**
 * Fetch and render every dashboard widget.
 * Called at startup and after tasks, sessions or notes change.
 */
export async function refreshDashboard() {
  const currentRequest = ++requestId;

  try {
    const data = await api.get(`/dashboard?date=${todayString()}`);

    // Ignore a slow response if a newer refresh has already started.
    if (currentRequest !== requestId) return;

    renderStats(data.stats);
    renderUpcomingTasks(data.upcomingTasks);
    renderTodaySchedule(data.todaySessions, data.stats);
    setTodayProgress(data.stats);
  } catch (error) {
    if (currentRequest !== requestId) return;

    renderDashboardError(error.message);
    showToast(error.message, 'error');
  }
}

function setText(id, value) {
  const element = document.getElementById(id);
  if (element) element.textContent = value;
}

function renderStats(stats) {
  setText('statTotalTasks', stats.totalTasks);
  setText('statCompletedTasks', stats.completedTasks);
  setText('statPendingTasks', stats.pendingTasks);
  setText('statStudyToday', formatDuration(stats.totalStudyMinutes));
  setText(
    'statStudyTodayFoot',
    stats.todaySessionCount > 0
      ? pluralize(stats.todaySessionCount, 'session')
      : 'No sessions yet'
  );

  setText('overdueCount', stats.overdueTasks);
  setText('notesCount', stats.notesCount);
}

function setTodayProgress(stats) {
  const percent = Math.max(0, Math.min(100, stats.todayProgress));

  const ring = document.getElementById('todayProgressRing');
  ring?.style.setProperty('--progress', String(percent));

  setText('todayProgressValue', `${percent}%`);

  const bar = document.getElementById('todayProgressBar');
  if (bar) bar.style.width = `${percent}%`;

  const track = document.getElementById('todayProgressTrack');
  if (track) track.setAttribute('aria-valuenow', String(percent));

  if (stats.todayTasks === 0) {
    setText('todayProgressTitle', 'No tasks due today');
    setText('todayTasksSummary', "Add a task with today's due date to start tracking.");
  } else if (stats.todayCompletedTasks === stats.todayTasks) {
    setText('todayProgressTitle', 'All done for today');
    setText(
      'todayTasksSummary',
      `You completed all ${pluralize(stats.todayTasks, 'task')} due today.`
    );
  } else {
    const remaining = stats.todayTasks - stats.todayCompletedTasks;
    setText(
      'todayProgressTitle',
      `${stats.todayCompletedTasks} of ${pluralize(stats.todayTasks, 'task')} done`
    );
    setText('todayTasksSummary', `${pluralize(remaining, 'task')} still due today.`);
  }
}

function renderUpcomingTasks(tasks) {
  const container = document.getElementById('upcomingTasksList');
  if (!container) return;

  if (!tasks.length) {
    container.innerHTML = `
      <div class="empty-state compact">
        <div class="empty-icon"><i class="bi bi-calendar-check"></i></div>
        <h3>You're all caught up</h3>
        <p>No pending tasks right now. Add one whenever you're ready.</p>
        <button class="btn btn-primary btn-sm" type="button" data-go-section="tasks" data-open-task="true">
          <i class="bi bi-plus-lg"></i> Add a task
        </button>
      </div>
    `;
    return;
  }

  container.innerHTML = tasks
    .map((task) => {
      const isToday = task.dueDate === todayString();
      const dueLabel = formatDueLabel(task.dueDate);

      return `
        <div class="upcoming-item">
          <span class="upcoming-dot priority-${escapeHtml(task.priority)}"></span>
          <div class="upcoming-info">
            <span class="upcoming-title">${escapeHtml(task.title)}</span>
            <div class="upcoming-meta">
              <span><i class="bi bi-book"></i> ${escapeHtml(task.subject)}</span>
              <span class="due-badge ${isToday ? 'is-today' : ''}">
                <i class="bi bi-calendar3"></i> ${escapeHtml(dueLabel)}
              </span>
              <span class="priority-badge priority-${escapeHtml(task.priority)}">${escapeHtml(
        task.priority
      )}</span>
            </div>
          </div>
        </div>
      `;
    })
    .join('');
}

function renderTodaySchedule(sessions, stats) {
  const container = document.getElementById('todayScheduleList');
  if (!container) return;

  setText(
    'scheduleSummary',
    sessions.length === 0
      ? 'No study time planned.'
      : `${pluralize(sessions.length, 'session')} · ${formatDuration(
          stats.totalStudyMinutes
        )} planned.`
  );

  if (!sessions.length) {
    container.innerHTML = `
      <div class="empty-state compact">
        <div class="empty-icon"><i class="bi bi-calendar-plus"></i></div>
        <h3>Nothing scheduled today</h3>
        <p>Set aside a block of time for focused study.</p>
        <button class="btn btn-primary btn-sm" type="button" data-go-section="planner">
          <i class="bi bi-plus-lg"></i> Plan a session
        </button>
      </div>
    `;
    return;
  }

  container.innerHTML = sessions
    .map(
      (session) => `
        <div class="schedule-item">
          <div class="schedule-time">
            ${escapeHtml(formatTime(session.startTime))}
            <span>${escapeHtml(formatTime(session.endTime))}</span>
          </div>
          <div class="schedule-info">
            <span class="schedule-subject">${escapeHtml(session.subject)}</span>
            <div class="schedule-meta">
              <span><i class="bi bi-clock"></i> ${formatDuration(session.durationMinutes)}</span>
            </div>
          </div>
        </div>
      `
    )
    .join('');
}

function renderDashboardError(message) {
  const container = document.getElementById('upcomingTasksList');
  if (container) {
    container.innerHTML = `
      <div class="empty-state compact">
        <div class="empty-icon"><i class="bi bi-cloud-slash"></i></div>
        <h3>Could not load the dashboard</h3>
        <p>${escapeHtml(message)}</p>
        <button class="btn btn-outline-secondary btn-sm" type="button" data-retry-dashboard>
          <i class="bi bi-arrow-clockwise"></i> Try again
        </button>
      </div>
    `;

    container
      .querySelector('[data-retry-dashboard]')
      ?.addEventListener('click', refreshDashboard);
  }

  const schedule = document.getElementById('todayScheduleList');
  if (schedule) {
    schedule.innerHTML = `
      <div class="empty-state compact">
        <div class="empty-icon"><i class="bi bi-cloud-slash"></i></div>
        <h3>Schedule unavailable</h3>
        <p>Please try refreshing in a moment.</p>
      </div>
    `;
  }
}

/** Show the current date in the welcome banner and top bar. */
export function renderTodayDate() {
  const today = todayString();
  const topbar = document.getElementById('topbarDate');
  const welcome = document.getElementById('welcomeDate');

  if (topbar) topbar.textContent = formatDate(today, { weekday: 'short' });
  if (welcome) {
    welcome.textContent = `${formatDateLong(today)} · Let's make a plan that works.`;
  }
}
