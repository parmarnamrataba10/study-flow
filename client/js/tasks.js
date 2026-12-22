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
  formatDueLabel,
  isOverdueDate,
  parseDateOnly,
  pluralize,
  setButtonLoading,
  showFieldError,
  showToast,
  todayString,
} from './ui.js';

const state = {
  tasks: [],
  filter: 'all',
  sort: 'dueDate',
};

let modal = null;
let requestId = 0;

const form = () => document.getElementById('taskForm');
const formError = () => document.getElementById('taskFormError');
const submitButton = () => document.getElementById('taskSubmitBtn');

function isValidDateValue(value) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    todayString(parseDateOnly(value)) === value
  );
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

export function initTasks() {
  const addButton = document.getElementById('addTaskBtn');
  if (!addButton) return;

  modal = window.bootstrap.Modal.getOrCreateInstance(
    document.getElementById('taskModal')
  );

  addButton.addEventListener('click', () => openTaskModal());

  $$('[data-task-filter]').forEach((button) => {
    button.addEventListener('click', () => {
      state.filter = button.dataset.taskFilter;
      $$('[data-task-filter]').forEach((item) =>
        item.classList.toggle('active', item === button)
      );
      loadTasks();
    });
  });

  document.getElementById('taskSort')?.addEventListener('change', (event) => {
    state.sort = event.target.value;
    loadTasks();
  });

  form()?.addEventListener('submit', handleSubmit);
  document.getElementById('taskList')?.addEventListener('click', handleListClick);

  // Clear a field error as soon as the student edits that field.
  $$('#taskForm .form-control, #taskForm .form-select').forEach((input) => {
    input.addEventListener('input', () => {
      clearFieldError(input);
      hideFormError();
    });
    input.addEventListener('change', () => {
      clearFieldError(input);
      hideFormError();
    });
  });

  document.getElementById('taskModal')?.addEventListener('hidden.bs.modal', () => {
    resetTaskForm();
  });
}

export function openTaskModal(task = null) {
  if (!modal) {
    modal = window.bootstrap.Modal.getOrCreateInstance(
      document.getElementById('taskModal')
    );
  }

  resetTaskForm();

  if (task) {
    document.getElementById('taskId').value = task._id;
    document.getElementById('taskTitle').value = task.title;
    document.getElementById('taskSubject').value = task.subject;
    document.getElementById('taskPriority').value = task.priority;
    document.getElementById('taskDueDate').value = task.dueDate;
    document.getElementById('taskDescription').value = task.description || '';
    document.getElementById('taskModalTitle').textContent = 'Edit task';
    submitButton().textContent = 'Save changes';
  } else {
    document.getElementById('taskDueDate').value = todayString();
    document.getElementById('taskModalTitle').textContent = 'Add task';
    submitButton().textContent = 'Save task';
  }

  modal.show();
  window.setTimeout(() => document.getElementById('taskTitle')?.focus(), 250);
}

function resetTaskForm() {
  const taskForm = form();
  if (!taskForm) return;

  taskForm.reset();
  document.getElementById('taskId').value = '';
  document.getElementById('taskDueDate').value = todayString();
  document.getElementById('taskPriority').value = 'medium';
  document.getElementById('taskModalTitle').textContent = 'Add task';
  submitButton().textContent = 'Save task';
  clearFormErrors(taskForm);
  hideFormError();
}

async function handleSubmit(event) {
  event.preventDefault();
  hideFormError();
  clearFormErrors(form());

  const taskId = document.getElementById('taskId').value;
  const title = document.getElementById('taskTitle').value.trim();
  const subject = document.getElementById('taskSubject').value.trim();
  const dueDate = document.getElementById('taskDueDate').value;
  const priority = document.getElementById('taskPriority').value;
  const description = document.getElementById('taskDescription').value.trim();

  let valid = true;

  if (!title) {
    showFieldError(document.getElementById('taskTitle'), 'Task title is required.');
    valid = false;
  } else if (title.length > 120) {
    showFieldError(
      document.getElementById('taskTitle'),
      'Task title cannot be longer than 120 characters.'
    );
    valid = false;
  }

  if (!subject) {
    showFieldError(document.getElementById('taskSubject'), 'Subject is required.');
    valid = false;
  }

  if (!dueDate) {
    showFieldError(document.getElementById('taskDueDate'), 'Due date is required.');
    valid = false;
  } else if (!isValidDateValue(dueDate)) {
    showFieldError(document.getElementById('taskDueDate'), 'Choose a valid due date.');
    valid = false;
  }

  if (description.length > 1000) {
    showFieldError(
      document.getElementById('taskDescription'),
      'Description cannot be longer than 1000 characters.'
    );
    valid = false;
  }

  if (!valid) {
    focusFirstInvalid(form());
    return;
  }

  setButtonLoading(submitButton(), true, 'Saving...');

  try {
    await api[taskId ? 'put' : 'post'](
      taskId ? `/tasks/${taskId}` : '/tasks',
      { title, subject, dueDate, priority, description }
    );
  } catch (error) {
    showFormError(firstServerError(error));
    return;
  } finally {
    setButtonLoading(submitButton(), false);
  }

  modal.hide();
  showToast(taskId ? 'Task updated.' : 'Task added.');
  await loadTasks();
  refreshDashboard();
}

export async function loadTasks() {
  const list = document.getElementById('taskList');
  if (!list) return;

  const currentRequest = ++requestId;

  list.innerHTML = `
    <div class="skeleton-row">
      <span class="skeleton skeleton-circle"></span>
      <span class="skeleton skeleton-line"></span>
    </div>
    <div class="skeleton-row">
      <span class="skeleton skeleton-circle"></span>
      <span class="skeleton skeleton-line short"></span>
    </div>
    <div class="skeleton-row">
      <span class="skeleton skeleton-circle"></span>
      <span class="skeleton skeleton-line"></span>
    </div>
  `;

  try {
    const data = await api.get(
      `/tasks?status=${encodeURIComponent(state.filter)}&sort=${encodeURIComponent(
        state.sort
      )}`
    );

    if (currentRequest !== requestId) return;

    state.tasks = data.tasks;
    renderTasks();
  } catch (error) {
    if (currentRequest !== requestId) return;
    renderTaskError(error.message);
  }
}

function renderTasks() {
  const list = document.getElementById('taskList');
  const count = document.getElementById('taskCount');
  if (!list) return;

  if (count) count.textContent = pluralize(state.tasks.length, 'task');

  if (state.tasks.length === 0) {
    list.innerHTML = emptyStateMarkup();
    return;
  }

  list.innerHTML = state.tasks.map(taskMarkup).join('');
}

function emptyStateMarkup() {
  const messages = {
    all: {
      icon: 'bi-clipboard-plus',
      title: 'No tasks yet',
      text: 'Add your first task to start planning your study week.',
      action: true,
    },
    pending: {
      icon: 'bi-check2-circle',
      title: 'No pending tasks',
      text: 'Everything is done. Add something new when you are ready.',
      action: true,
    },
    completed: {
      icon: 'bi-archive',
      title: 'No completed tasks yet',
      text: 'Tick a task off and it will appear in this list.',
      action: false,
    },
  };

  const message = messages[state.filter];

  return `
    <div class="empty-state">
      <div class="empty-icon"><i class="bi ${message.icon}"></i></div>
      <h3>${message.title}</h3>
      <p>${message.text}</p>
      ${
        message.action
          ? `<button class="btn btn-primary btn-sm" type="button" data-action="add">
               <i class="bi bi-plus-lg"></i> Add task
             </button>`
          : ''
      }
    </div>
  `;
}

function taskMarkup(task) {
  const overdue = !task.completed && isOverdueDate(task.dueDate);
  const dueLabel = formatDueLabel(task.dueDate);
  const dueText = overdue ? `Was due ${formatDate(task.dueDate)}` : `Due ${dueLabel}`;

  return `
    <article
      class="task-row ${task.completed ? 'is-completed' : ''} ${overdue ? 'is-overdue' : ''}"
      data-task-id="${escapeHtml(task._id)}"
    >
      <button
        class="task-check"
        type="button"
        data-action="toggle"
        aria-label="${task.completed ? 'Mark task as pending' : 'Mark task as completed'}"
        aria-pressed="${task.completed}"
      >
        <i class="bi bi-check-lg"></i>
      </button>

      <div class="task-main">
        <div class="task-title-row">
          <h3 class="task-title">${escapeHtml(task.title)}</h3>
          <span class="priority-badge priority-${escapeHtml(task.priority)}">
            ${escapeHtml(task.priority)}
          </span>
          ${
            overdue
              ? '<span class="overdue-badge"><i class="bi bi-exclamation-triangle-fill"></i> Overdue</span>'
              : ''
          }
        </div>

        <div class="task-meta">
          <span><i class="bi bi-book"></i> ${escapeHtml(task.subject)}</span>
          <span class="${overdue ? 'meta-overdue' : ''}">
            <i class="bi bi-calendar3"></i> ${escapeHtml(dueText)}
          </span>
          ${
            task.completed
              ? '<span><i class="bi bi-check2-circle"></i> Completed</span>'
              : ''
          }
        </div>

        ${
          task.description
            ? `<p class="task-description-preview">${escapeHtml(task.description)}</p>`
            : ''
        }
      </div>

      <div class="task-actions">
        <button class="icon-btn" type="button" data-action="edit" title="Edit task" aria-label="Edit task">
          <i class="bi bi-pencil"></i>
        </button>
        <button class="icon-btn delete" type="button" data-action="delete" title="Delete task" aria-label="Delete task">
          <i class="bi bi-trash3"></i>
        </button>
      </div>
    </article>
  `;
}

async function handleListClick(event) {
  const button = event.target.closest('[data-action]');
  if (!button) return;

  const action = button.dataset.action;

  if (action === 'add') {
    openTaskModal();
    return;
  }

  if (action === 'retry') {
    loadTasks();
    return;
  }

  const row = button.closest('[data-task-id]');
  const task = state.tasks.find((item) => item._id === row?.dataset.taskId);
  if (!task) return;

  if (action === 'edit') {
    openTaskModal(task);
    return;
  }

  if (action === 'toggle') {
    button.disabled = true;
    button.classList.add('is-busy');

    try {
      const data = await api.patch(`/tasks/${task._id}/toggle`);
      showToast(data.message || 'Task updated.');
      await loadTasks();
      refreshDashboard();
    } catch (error) {
      showToast(error.message, 'error');
      button.disabled = false;
      button.classList.remove('is-busy');
    }
    return;
  }

  if (action === 'delete') {
    const confirmed = await confirmAction({
      title: 'Delete this task?',
      message: `"${task.title}" will be permanently removed.`,
      confirmText: 'Delete task',
    });

    if (!confirmed) return;

    try {
      const data = await api.delete(`/tasks/${task._id}`);
      showToast(data.message || 'Task deleted.');
      await loadTasks();
      refreshDashboard();
    } catch (error) {
      showToast(error.message, 'error');
    }
  }
}

function renderTaskError(message) {
  const list = document.getElementById('taskList');
  if (!list) return;

  list.innerHTML = `
    <div class="empty-state">
      <div class="empty-icon"><i class="bi bi-cloud-slash"></i></div>
      <h3>Could not load your tasks</h3>
      <p>${escapeHtml(message)}</p>
      <button class="btn btn-outline-secondary btn-sm" type="button" data-action="retry">
        <i class="bi bi-arrow-clockwise"></i> Try again
      </button>
    </div>
  `;
}
