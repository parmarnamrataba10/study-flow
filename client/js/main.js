import { api } from './api.js';
import { refreshDashboard, renderTodayDate } from './dashboard.js';
import { initNotes, loadNotes } from './notes.js';
import { initPlanner, loadSessions } from './planner.js';
import { initTasks, loadTasks, openTaskModal } from './tasks.js';
import { initTimer } from './timer.js';
import { $, $$, initials, showToast } from './ui.js';

const appState = {
  user: null,
  section: 'dashboard',
  loaded: {
    tasks: false,
    planner: false,
    notes: false,
  },
  loggingOut: false,
};

function setText(id, value) {
  const element = document.getElementById(id);
  if (element) element.textContent = value;
}

function fillUserDetails(user) {
  const firstName = user.name?.trim().split(/\s+/)[0] || 'student';

  setText('userName', user.name || 'Student');
  setText('dropdownUserName', user.name || 'StudyFlow user');
  setText('dropdownUserEmail', user.email || '');
  setText('userAvatar', initials(user.name || 'Student'));
  setText('welcomeName', firstName);

  document.title = 'StudyFlow - Dashboard';
}

/* --------------------------------------------------------------------------
   Section navigation
   -------------------------------------------------------------------------- */
export function goToSection(name, { scroll = true } = {}) {
  const section = document.getElementById(`section-${name}`);
  if (!section) return;

  appState.section = name;

  $$('.app-section').forEach((item) => {
    item.classList.toggle('active', item === section);
  });

  $$('.sidebar-link[data-section]').forEach((item) => {
    item.classList.toggle('active', item.dataset.section === name);
  });

  const title = section.dataset.title || 'Dashboard';
  const subtitle = section.dataset.subtitle || '';

  setText('pageTitle', title);
  setText('pageSubtitle', subtitle);
  document.title = `StudyFlow - ${title}`;

  closeSidebar();

  if (name === 'dashboard') {
    refreshDashboard();
  } else if (name === 'tasks' && !appState.loaded.tasks) {
    appState.loaded.tasks = true;
    loadTasks();
  } else if (name === 'planner' && !appState.loaded.planner) {
    appState.loaded.planner = true;
    loadSessions();
  } else if (name === 'notes' && !appState.loaded.notes) {
    appState.loaded.notes = true;
    loadNotes();
  }

  if (scroll) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

function setupNavigation() {
  $$('.sidebar-link[data-section]').forEach((button) => {
    button.addEventListener('click', () => goToSection(button.dataset.section));
  });

  // Any element can ask to switch sections, e.g. "View all tasks" or empty states.
  document.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-go-section]');
    if (!trigger) return;

    event.preventDefault();
    const target = trigger.dataset.goSection;
    goToSection(target);

    if (trigger.dataset.openTask === 'true') {
      window.setTimeout(() => openTaskModal(), 60);
    }
  });
}

/* --------------------------------------------------------------------------
   Mobile sidebar
   -------------------------------------------------------------------------- */
function openSidebar() {
  document.getElementById('appSidebar')?.classList.add('open');
  document.getElementById('sidebarOverlay')?.classList.add('show');
  document.getElementById('mobileMenuBtn')?.setAttribute('aria-expanded', 'true');
}

function closeSidebar() {
  document.getElementById('appSidebar')?.classList.remove('open');
  document.getElementById('sidebarOverlay')?.classList.remove('show');
  document.getElementById('mobileMenuBtn')?.setAttribute('aria-expanded', 'false');
}

function setupSidebar() {
  const sidebar = document.getElementById('appSidebar');
  const overlay = document.getElementById('sidebarOverlay');

  document.getElementById('mobileMenuBtn')?.addEventListener('click', () => {
    if (sidebar?.classList.contains('open')) {
      closeSidebar();
    } else {
      openSidebar();
    }
  });

  document.getElementById('sidebarCloseBtn')?.addEventListener('click', closeSidebar);
  overlay?.addEventListener('click', closeSidebar);

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeSidebar();
  });

  window.addEventListener('resize', () => {
    if (window.innerWidth >= 992) closeSidebar();
  });
}

/* --------------------------------------------------------------------------
   Logout
   -------------------------------------------------------------------------- */
function setupLogout() {
  const buttons = [
    document.getElementById('logoutBtn'),
    document.getElementById('sidebarLogoutBtn'),
  ].filter(Boolean);

  buttons.forEach((button) => {
    button.addEventListener('click', async () => {
      if (appState.loggingOut) return;

      appState.loggingOut = true;
      buttons.forEach((item) => {
        item.disabled = true;
      });

      try {
        await api.post('/auth/logout');
        window.location.replace('/login');
      } catch (error) {
        showToast(error.message, 'error');
        appState.loggingOut = false;
        buttons.forEach((item) => {
          item.disabled = false;
        });
      }
    });
  });
}

/* --------------------------------------------------------------------------
   Startup
   -------------------------------------------------------------------------- */
async function boot() {
  let user;

  try {
    const data = await api.get('/auth/me');
    user = data.user;
  } catch {
    window.location.replace('/login');
    return;
  }

  appState.user = user;
  fillUserDetails(user);
  renderTodayDate();

  setupSidebar();
  setupNavigation();
  setupLogout();

  initTasks();
  initPlanner();
  initNotes();
  initTimer();

  refreshDashboard();

  // Keep the dashboard fresh when the student returns to the tab.
  window.addEventListener('focus', () => {
    if (appState.section === 'dashboard') refreshDashboard();
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && appState.section === 'dashboard') {
      refreshDashboard();
    }
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
