import { api } from './api.js';
import { refreshDashboard } from './dashboard.js';
import {
  $,
  $$,
  clearFieldError,
  clearFormErrors,
  confirmAction,
  debounce,
  escapeHtml,
  focusFirstInvalid,
  pluralize,
  setButtonLoading,
  showFieldError,
  showToast,
} from './ui.js';

const state = {
  notes: [],
  search: '',
};

let modal = null;
let requestId = 0;

const form = () => document.getElementById('noteForm');
const formError = () => document.getElementById('noteFormError');
const submitButton = () => document.getElementById('noteSubmitBtn');

function formatUpdated(isoDate) {
  const date = new Date(isoDate);
  return `${date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
  })} · ${date.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  })}`;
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

function updateCharacterCount() {
  const content = document.getElementById('noteContent');
  const counter = document.getElementById('noteContentCount');
  if (content && counter) {
    counter.textContent = `${content.value.length} / 5000`;
  }
}

function toggleClearButton() {
  const input = document.getElementById('noteSearch');
  const clear = document.getElementById('clearNoteSearch');
  if (!input || !clear) return;

  clear.classList.toggle('d-none', input.value.length === 0);
}

export function initNotes() {
  const addButton = document.getElementById('addNoteBtn');
  if (!addButton) return;

  modal = window.bootstrap.Modal.getOrCreateInstance(
    document.getElementById('noteModal')
  );

  addButton.addEventListener('click', () => openNoteModal());

  const searchInput = document.getElementById('noteSearch');
  const runSearch = debounce(() => {
    state.search = searchInput.value.trim();
    loadNotes();
  }, 320);

  searchInput?.addEventListener('input', () => {
    toggleClearButton();
    runSearch();
  });

  document.getElementById('clearNoteSearch')?.addEventListener('click', () => {
    if (!searchInput) return;
    searchInput.value = '';
    state.search = '';
    toggleClearButton();
    loadNotes();
    searchInput.focus();
  });

  document.getElementById('notesGrid')?.addEventListener('click', handleGridClick);

  const noteContent = document.getElementById('noteContent');
  noteContent?.addEventListener('input', updateCharacterCount);

  form()?.addEventListener('submit', handleSubmit);

  $$('#noteForm .form-control').forEach((input) => {
    input.addEventListener('input', () => {
      clearFieldError(input);
      hideFormError();
    });
  });

  document.getElementById('noteModal')?.addEventListener('hidden.bs.modal', () => {
    resetNoteForm();
  });
}

export function openNoteModal(note = null) {
  if (!modal) {
    modal = window.bootstrap.Modal.getOrCreateInstance(
      document.getElementById('noteModal')
    );
  }

  resetNoteForm();

  if (note) {
    document.getElementById('noteId').value = note._id;
    document.getElementById('noteTitle').value = note.title;
    document.getElementById('noteContent').value = note.content;
    document.getElementById('noteModalTitle').textContent = 'Edit note';
    submitButton().textContent = 'Save changes';
  } else {
    document.getElementById('noteModalTitle').textContent = 'New note';
    submitButton().textContent = 'Save note';
  }

  updateCharacterCount();
  modal.show();
  window.setTimeout(() => document.getElementById('noteTitle')?.focus(), 250);
}

function resetNoteForm() {
  const noteForm = form();
  if (!noteForm) return;

  noteForm.reset();
  document.getElementById('noteId').value = '';
  document.getElementById('noteModalTitle').textContent = 'New note';
  submitButton().textContent = 'Save note';
  clearFormErrors(noteForm);
  hideFormError();
  updateCharacterCount();
}

async function handleSubmit(event) {
  event.preventDefault();
  hideFormError();
  clearFormErrors(form());

  const noteId = document.getElementById('noteId').value;
  const title = document.getElementById('noteTitle').value.trim();
  const content = document.getElementById('noteContent').value.trim();

  let valid = true;

  if (!title) {
    showFieldError(document.getElementById('noteTitle'), 'Note title is required.');
    valid = false;
  } else if (title.length > 120) {
    showFieldError(
      document.getElementById('noteTitle'),
      'Note title cannot be longer than 120 characters.'
    );
    valid = false;
  }

  if (!content) {
    showFieldError(document.getElementById('noteContent'), 'Note content is required.');
    valid = false;
  } else if (content.length > 5000) {
    showFieldError(
      document.getElementById('noteContent'),
      'Note content cannot be longer than 5000 characters.'
    );
    valid = false;
  }

  if (!valid) {
    focusFirstInvalid(form());
    return;
  }

  setButtonLoading(submitButton(), true, 'Saving...');

  try {
    await api[noteId ? 'put' : 'post'](noteId ? `/notes/${noteId}` : '/notes', {
      title,
      content,
    });
  } catch (error) {
    showFormError(firstServerError(error));
    return;
  } finally {
    setButtonLoading(submitButton(), false);
  }

  modal.hide();
  showToast(noteId ? 'Note updated.' : 'Note saved.');
  await loadNotes();
  refreshDashboard();
}

export async function loadNotes() {
  const grid = document.getElementById('notesGrid');
  if (!grid) return;

  const currentRequest = ++requestId;

  grid.innerHTML = `
    <div class="note-card skeleton-note">
      <span class="skeleton skeleton-line short"></span>
      <span class="skeleton skeleton-line"></span>
      <span class="skeleton skeleton-line"></span>
    </div>
    <div class="note-card skeleton-note">
      <span class="skeleton skeleton-line short"></span>
      <span class="skeleton skeleton-line"></span>
      <span class="skeleton skeleton-line short"></span>
    </div>
    <div class="note-card skeleton-note">
      <span class="skeleton skeleton-line short"></span>
      <span class="skeleton skeleton-line"></span>
      <span class="skeleton skeleton-line"></span>
    </div>
  `;

  try {
    const query = state.search ? `?search=${encodeURIComponent(state.search)}` : '';
    const data = await api.get(`/notes${query}`);

    if (currentRequest !== requestId) return;

    state.notes = data.notes;
    renderNotes(data.count);
  } catch (error) {
    if (currentRequest !== requestId) return;
    renderNoteError(error.message);
  }
}

function renderNotes(count) {
  const grid = document.getElementById('notesGrid');
  const countLabel = document.getElementById('notesCountLabel');
  if (!grid) return;

  if (countLabel) {
    countLabel.textContent =
      state.search && count > 0
        ? `${pluralize(count, 'match', 'matches')}`
        : pluralize(count, 'note');
  }

  if (state.notes.length === 0) {
    grid.innerHTML = state.search
      ? `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <div class="empty-icon"><i class="bi bi-search"></i></div>
          <h3>No notes match your search</h3>
          <p>Try a different word, or clear the search to see all your notes.</p>
          <button class="btn btn-outline-secondary btn-sm" type="button" data-action="clear-search">
            <i class="bi bi-x-circle"></i> Clear search
          </button>
        </div>
      `
      : `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <div class="empty-icon"><i class="bi bi-journal-plus"></i></div>
          <h3>No notes yet</h3>
          <p>Write down a summary, a reminder or an idea worth keeping.</p>
          <button class="btn btn-primary btn-sm" type="button" data-action="add">
            <i class="bi bi-plus-lg"></i> Create your first note
          </button>
        </div>
      `;
    return;
  }

  grid.innerHTML = state.notes.map(noteMarkup).join('');
}

function noteMarkup(note) {
  return `
    <article class="note-card" data-note-id="${escapeHtml(note._id)}">
      <div class="note-card-head">
        <h3>${escapeHtml(note.title)}</h3>
        <div class="note-card-actions">
          <button class="icon-btn" type="button" data-action="edit" title="Edit note" aria-label="Edit note">
            <i class="bi bi-pencil"></i>
          </button>
          <button class="icon-btn delete" type="button" data-action="delete" title="Delete note" aria-label="Delete note">
            <i class="bi bi-trash3"></i>
          </button>
        </div>
      </div>
      <p class="note-content">${escapeHtml(note.content)}</p>
      <div class="note-footer">
        <span><i class="bi bi-clock-history"></i> Updated ${escapeHtml(
          formatUpdated(note.updatedAt)
        )}</span>
      </div>
    </article>
  `;
}

async function handleGridClick(event) {
  const button = event.target.closest('[data-action]');
  if (!button) return;

  const action = button.dataset.action;

  if (action === 'add') {
    openNoteModal();
    return;
  }

  if (action === 'retry') {
    loadNotes();
    return;
  }

  if (action === 'clear-search') {
    const searchInput = document.getElementById('noteSearch');
    if (searchInput) searchInput.value = '';
    state.search = '';
    toggleClearButton();
    loadNotes();
    return;
  }

  const card = button.closest('[data-note-id]');
  const note = state.notes.find((item) => item._id === card?.dataset.noteId);
  if (!note) return;

  if (action === 'edit') {
    openNoteModal(note);
    return;
  }

  if (action === 'delete') {
    const confirmed = await confirmAction({
      title: 'Delete this note?',
      message: `"${note.title}" will be permanently removed.`,
      confirmText: 'Delete note',
    });

    if (!confirmed) return;

    try {
      const data = await api.delete(`/notes/${note._id}`);
      showToast(data.message || 'Note deleted.');
      await loadNotes();
      refreshDashboard();
    } catch (error) {
      showToast(error.message, 'error');
    }
  }
}

function renderNoteError(message) {
  const grid = document.getElementById('notesGrid');
  if (!grid) return;

  grid.innerHTML = `
    <div class="empty-state" style="grid-column: 1 / -1;">
      <div class="empty-icon"><i class="bi bi-cloud-slash"></i></div>
      <h3>Could not load your notes</h3>
      <p>${escapeHtml(message)}</p>
      <button class="btn btn-outline-secondary btn-sm" type="button" data-action="retry">
        <i class="bi bi-arrow-clockwise"></i> Try again
      </button>
    </div>
  `;
}
