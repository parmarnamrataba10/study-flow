import { $$, showToast, todayString } from './ui.js';

const MODES = {
  focus: { label: 'Focus', phase: 'Focus time', minutes: 25 },
  short: { label: 'Short break', phase: 'Break time', minutes: 5 },
  long: { label: 'Long break', phase: 'Long break', minutes: 15 },
};

const TIMER_STORAGE_KEY = 'studyflow.timer';
const FOCUS_STORAGE_KEY = 'studyflow.focus-sessions';
const FOCUS_GOAL = 4;
const RING_RADIUS = 116;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

let state = {
  mode: 'focus',
  duration: MODES.focus.minutes * 60,
  remaining: MODES.focus.minutes * 60,
  isRunning: false,
  endAt: null,
};

let initialized = false;
let tickHandle = null;

function readStorage(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // localStorage can be unavailable in private mode; the timer still works.
  }
}

function loadTimerState() {
  const saved = readStorage(TIMER_STORAGE_KEY);

  if (!saved || !MODES[saved.mode]) {
    return {
      mode: 'focus',
      duration: MODES.focus.minutes * 60,
      remaining: MODES.focus.minutes * 60,
      isRunning: false,
      endAt: null,
    };
  }

  const duration = MODES[saved.mode].minutes * 60;
  let remaining = Number(saved.remaining);

  if (!Number.isFinite(remaining) || remaining < 0 || remaining > duration) {
    remaining = duration;
  }

  let isRunning = Boolean(saved.isRunning && saved.endAt);
  let endAt = isRunning ? Number(saved.endAt) : null;

  if (isRunning) {
    remaining = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
    if (remaining === 0) {
      isRunning = false;
      endAt = null;
    }
  }

  return { mode: saved.mode, duration, remaining, isRunning, endAt };
}

function saveTimerState() {
  writeStorage(TIMER_STORAGE_KEY, state);
}

function getFocusData() {
  const today = todayString();
  const saved = readStorage(FOCUS_STORAGE_KEY);

  if (!saved || saved.date !== today) {
    return { date: today, count: 0 };
  }

  return { date: today, count: Number(saved.count) || 0 };
}

function incrementFocusCount() {
  const data = getFocusData();
  data.count += 1;
  writeStorage(FOCUS_STORAGE_KEY, data);
  renderFocusSummary();
}

function formatClock(totalSeconds) {
  const safeSeconds = Math.max(0, totalSeconds);
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function initTimer() {
  if (initialized) return;
  if (!document.getElementById('timerDisplay')) return;

  initialized = true;
  state = loadTimerState();

  $$('[data-timer-mode]').forEach((button) => {
    button.addEventListener('click', () => {
      if (state.isRunning || button.dataset.timerMode === state.mode) return;
      setMode(button.dataset.timerMode);
    });
  });

  document.getElementById('timerStartBtn')?.addEventListener('click', startTimer);
  document.getElementById('timerPauseBtn')?.addEventListener('click', pauseTimer);
  document.getElementById('timerResumeBtn')?.addEventListener('click', startTimer);
  document.getElementById('timerResetBtn')?.addEventListener('click', resetTimer);

  const ring = document.getElementById('timerRingProgress');
  if (ring) {
    ring.style.strokeDasharray = `${RING_CIRCUMFERENCE}`;
  }

  render();
  renderFocusSummary();

  tickHandle = window.setInterval(tick, 250);

  // Re-sync immediately when the student comes back to the tab.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) tick();
  });

  window.addEventListener('beforeunload', () => {
    if (tickHandle) window.clearInterval(tickHandle);
  });
}

function setMode(mode) {
  state = {
    mode,
    duration: MODES[mode].minutes * 60,
    remaining: MODES[mode].minutes * 60,
    isRunning: false,
    endAt: null,
  };

  saveTimerState();
  render();
}

function startTimer() {
  if (state.isRunning) return;

  if (state.remaining <= 0) {
    state.remaining = state.duration;
  }

  state.isRunning = true;
  state.endAt = Date.now() + state.remaining * 1000;
  saveTimerState();
  render();
}

function pauseTimer() {
  if (!state.isRunning) return;

  state.remaining = Math.max(0, Math.ceil((state.endAt - Date.now()) / 1000));
  state.isRunning = false;
  state.endAt = null;
  saveTimerState();
  render();
}

function resetTimer() {
  state.remaining = state.duration;
  state.isRunning = false;
  state.endAt = null;
  saveTimerState();
  render();
}

function tick() {
  if (!state.isRunning) return;

  const remaining = Math.max(0, Math.ceil((state.endAt - Date.now()) / 1000));

  if (remaining !== state.remaining) {
    state.remaining = remaining;
    render();
  }

  if (remaining <= 0) {
    completeTimer();
  }
}

function completeTimer() {
  const finishedMode = state.mode;

  state.isRunning = false;
  state.remaining = 0;
  state.endAt = null;
  saveTimerState();
  render();

  playBeep();

  if (finishedMode === 'focus') {
    incrementFocusCount();
    showToast('Focus session complete. Time for a short break!', 'success');
  } else {
    showToast('Break finished. Ready for another focus block?', 'info');
  }
}

function render() {
  const display = document.getElementById('timerDisplay');
  if (!display) return;

  display.textContent = formatClock(state.remaining);

  const phase = document.getElementById('timerPhase');
  if (phase) phase.textContent = MODES[state.mode].phase;

  const status = document.getElementById('timerStatus');
  if (status) {
    if (state.isRunning) {
      status.textContent = 'In progress';
    } else if (state.remaining === 0) {
      status.textContent = 'Session complete';
    } else if (state.remaining < state.duration) {
      status.textContent = 'Paused';
    } else {
      status.textContent = 'Ready to start';
    }
  }

  const progress = Math.max(0, Math.min(1, state.remaining / state.duration));
  const ring = document.getElementById('timerRingProgress');
  if (ring) {
    ring.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - progress));
  }

  $$('[data-timer-mode]').forEach((button) => {
    const active = button.dataset.timerMode === state.mode;
    button.classList.toggle('active', active);
    button.setAttribute('aria-selected', String(active));
    button.disabled = state.isRunning;
  });

  const startButton = document.getElementById('timerStartBtn');
  const pauseButton = document.getElementById('timerPauseBtn');
  const resumeButton = document.getElementById('timerResumeBtn');

  if (startButton) {
    startButton.disabled =
      state.isRunning || (state.remaining > 0 && state.remaining < state.duration);
  }

  if (pauseButton) {
    pauseButton.disabled = !state.isRunning;
  }

  if (resumeButton) {
    resumeButton.disabled =
      state.isRunning ||
      state.remaining <= 0 ||
      state.remaining >= state.duration;
  }
}

function renderFocusSummary() {
  const data = getFocusData();
  const count = document.getElementById('focusCount');
  const bar = document.getElementById('focusProgressBar');
  const hint = document.getElementById('focusHint');

  if (count) count.textContent = String(data.count);

  const percent = Math.min(100, Math.round((data.count / FOCUS_GOAL) * 100));
  if (bar) bar.style.width = `${percent}%`;

  if (hint) {
    if (data.count === 0) {
      hint.textContent = 'Complete your first focus session to start the day strong.';
    } else if (data.count < FOCUS_GOAL) {
      const left = FOCUS_GOAL - data.count;
      hint.textContent = `${left} more focus session${
        left === 1 ? '' : 's'
      } to reach today's goal of ${FOCUS_GOAL}.`;
    } else {
      hint.textContent = "Daily focus goal reached. That's excellent work.";
    }
  }
}

function playBeep() {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;

    const context = new AudioContext();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const now = context.currentTime;

    oscillator.type = 'sine';
    oscillator.frequency.value = 660;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.18, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);

    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.6);

    window.setTimeout(() => {
      context.close().catch(() => {});
    }, 900);
  } catch {
    // Sound is a nice extra; the visual toast still announces completion.
  }
}
