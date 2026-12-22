/**
 * Firebase-backed API adapter for StudyFlow.
 *
 * Preserves the exact `api.get / post / put / patch / delete` interface used
 * by the frontend modules while persisting accounts and data permanently in
 * Firebase Authentication and Cloud Firestore.
 */
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';

import { auth, db } from './firebase-config.js';

const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 };
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export class ApiError extends Error {
  constructor(message, status = 0, data = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

/* --------------------------------------------------------------------------
   Helpers
   -------------------------------------------------------------------------- */
let authReadyPromise = null;

/** Wait until Firebase Auth finishes restoring any saved session. */
export function waitForAuth() {
  if (auth.currentUser) {
    return Promise.resolve(auth.currentUser);
  }

  if (!authReadyPromise) {
    authReadyPromise = new Promise((resolve) => {
      const unsubscribe = onAuthStateChanged(auth, (user) => {
        unsubscribe();
        authReadyPromise = null;
        resolve(user);
      });
    });
  }

  return authReadyPromise;
}

async function requireUser() {
  const user = await waitForAuth();
  if (!user) {
    throw new ApiError('Please sign in to continue.', 401);
  }
  return user;
}

function cleanText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function isValidDateString(value) {
  if (!DATE_PATTERN.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
}

function localDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function minutesFromTime(value) {
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
}

function toIso(value) {
  if (!value) return new Date().toISOString();
  if (typeof value === 'string') return value;
  if (typeof value.toDate === 'function') return value.toDate().toISOString();
  return new Date(value).toISOString();
}

function serializeDoc(snapshot) {
  const data = snapshot.data();
  return {
    _id: snapshot.id,
    ...data,
    createdAt: data.createdAt ? toIso(data.createdAt) : undefined,
    updatedAt: data.updatedAt ? toIso(data.updatedAt) : undefined,
    completedAt: data.completedAt ? toIso(data.completedAt) : null,
  };
}

function mapFirebaseError(error) {
  if (error instanceof ApiError) return error;

  switch (error?.code) {
    case 'auth/email-already-in-use':
      return new ApiError('This email is already registered.', 409);
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return new ApiError('Incorrect email or password.', 401);
    case 'auth/invalid-email':
      return new ApiError('Enter a valid email address.', 400);
    case 'auth/weak-password':
      return new ApiError(
        'Use at least 8 characters with one letter and one number.',
        400
      );
    case 'auth/too-many-requests':
      return new ApiError(
        'Too many attempts. Please wait a few minutes and try again.',
        429
      );
    case 'auth/operation-not-allowed':
      return new ApiError(
        'Email/Password sign-in is not enabled in Firebase Authentication yet.',
        400
      );
    case 'auth/network-request-failed':
      return new ApiError(
        'Network error. Check your internet connection and try again.',
        0
      );
    case 'permission-denied':
      return new ApiError(
        'Permission denied by Firestore rules. Deploy firestore.rules and try again.',
        403
      );
    case 'not-found':
    case 'unavailable':
      return new ApiError(
        'Could not reach Firestore. Make sure Firestore Database is created and try again.',
        503
      );
    default:
      return new ApiError(
        error?.message || 'Something went wrong. Please try again.',
        500
      );
  }
}

async function listUserDocs(collectionName, uid) {
  const q = query(collection(db, collectionName), where('userId', '==', uid));
  const snapshot = await getDocs(q);
  return snapshot.docs.map(serializeDoc);
}

async function getOwnedDoc(collectionName, id, uid, notFoundMessage) {
  const ref = doc(db, collectionName, id);
  const snapshot = await getDoc(ref);

  if (!snapshot.exists() || snapshot.data().userId !== uid) {
    throw new ApiError(notFoundMessage, 404);
  }

  return { ref, data: serializeDoc(snapshot) };
}

/* --------------------------------------------------------------------------
   Validation
   -------------------------------------------------------------------------- */
function validateTaskInput(body) {
  const title = cleanText(body?.title);
  const subject = cleanText(body?.subject);
  const dueDate = cleanText(body?.dueDate);
  const priority = cleanText(body?.priority || 'medium').toLowerCase();
  const description = cleanText(body?.description);

  const errors = [];
  if (!title) errors.push('Task title is required.');
  else if (title.length > 120) {
    errors.push('Task title cannot be longer than 120 characters.');
  }

  if (!subject) errors.push('Subject is required.');
  else if (subject.length > 60) {
    errors.push('Subject cannot be longer than 60 characters.');
  }

  if (!isValidDateString(dueDate)) {
    errors.push('Choose a valid due date.');
  }

  if (!['low', 'medium', 'high'].includes(priority)) {
    errors.push('Priority must be low, medium, or high.');
  }

  if (description.length > 1000) {
    errors.push('Description cannot be longer than 1000 characters.');
  }

  return {
    errors,
    values: { title, subject, dueDate, priority, description },
  };
}

function validateSessionInput(body) {
  const subject = cleanText(body?.subject);
  const date = cleanText(body?.date);
  const startTime = cleanText(body?.startTime);
  const endTime = cleanText(body?.endTime);

  const errors = [];
  if (!subject) errors.push('Subject is required.');
  else if (subject.length > 80) {
    errors.push('Subject cannot be longer than 80 characters.');
  }

  if (!isValidDateString(date)) {
    errors.push('Please choose a valid session date.');
  }

  if (!TIME_PATTERN.test(startTime)) {
    errors.push('Please choose a valid start time.');
  }

  if (!TIME_PATTERN.test(endTime)) {
    errors.push('Please choose a valid end time.');
  }

  if (
    TIME_PATTERN.test(startTime) &&
    TIME_PATTERN.test(endTime) &&
    minutesFromTime(endTime) <= minutesFromTime(startTime)
  ) {
    errors.push('End time must be later than start time.');
  }

  const durationMinutes =
    TIME_PATTERN.test(startTime) && TIME_PATTERN.test(endTime)
      ? minutesFromTime(endTime) - minutesFromTime(startTime)
      : 0;

  return {
    errors,
    values: { subject, date, startTime, endTime, durationMinutes },
  };
}

function validateNoteInput(body) {
  const title = cleanText(body?.title);
  const content = cleanText(body?.content);

  const errors = [];
  if (!title) errors.push('Note title is required.');
  else if (title.length > 120) {
    errors.push('Note title cannot be longer than 120 characters.');
  }

  if (!content) errors.push('Note content is required.');
  else if (content.length > 5000) {
    errors.push('Note content cannot be longer than 5000 characters.');
  }

  return {
    errors,
    values: { title, content },
  };
}

/* --------------------------------------------------------------------------
   Auth handlers
   -------------------------------------------------------------------------- */
async function buildUserPayload(user) {
  let name = user.displayName || '';
  const email = user.email || '';

  try {
    const profileSnap = await getDoc(doc(db, 'users', user.uid));
    if (profileSnap.exists() && profileSnap.data().name) {
      name = profileSnap.data().name;
    }
  } catch {
    // Fall back to the Auth displayName if the profile doc isn't readable yet.
  }

  if (!name) {
    name = email.split('@')[0] || 'Student';
  }

  return {
    _id: user.uid,
    id: user.uid,
    name,
    email,
  };
}

async function handleAuth(method, subPath, body) {
  if (method === 'GET' && subPath === '/me') {
    const user = await requireUser();
    return { user: await buildUserPayload(user) };
  }

  if (method === 'POST' && subPath === '/register') {
    const name = cleanText(body?.name);
    const email = cleanText(body?.email).toLowerCase();
    const password = String(body?.password || '');
    const confirmPassword = String(body?.confirmPassword || '');

    if (name.length < 2 || name.length > 60) {
      throw new ApiError('Enter your full name (2 to 60 characters).', 400);
    }
    if (!EMAIL_PATTERN.test(email)) {
      throw new ApiError('Enter a valid email address.', 400);
    }
    if (!/^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(password)) {
      throw new ApiError(
        'Use at least 8 characters with one letter and one number.',
        400
      );
    }
    if (password !== confirmPassword) {
      throw new ApiError('Passwords do not match.', 400);
    }

    const credential = await createUserWithEmailAndPassword(auth, email, password);
    await updateProfile(credential.user, { displayName: name });

    const now = new Date().toISOString();
    await setDoc(doc(db, 'users', credential.user.uid), {
      name,
      email,
      createdAt: now,
      updatedAt: now,
    });

    return { user: { _id: credential.user.uid, id: credential.user.uid, name, email } };
  }

  if (method === 'POST' && subPath === '/login') {
    const email = cleanText(body?.email).toLowerCase();
    const password = String(body?.password || '');

    if (!EMAIL_PATTERN.test(email) || !password) {
      throw new ApiError('Enter a valid email and password.', 400);
    }

    const credential = await signInWithEmailAndPassword(auth, email, password);
    return { user: await buildUserPayload(credential.user) };
  }

  if (method === 'POST' && subPath === '/logout') {
    await signOut(auth);
    return { message: 'Signed out.' };
  }

  throw new ApiError('Endpoint not found.', 404);
}

/* --------------------------------------------------------------------------
   Task handlers
   -------------------------------------------------------------------------- */
function sortTasks(tasks, sortKey = 'dueDate') {
  return [...tasks].sort((a, b) => {
    if (sortKey === 'priority') {
      return (
        (PRIORITY_ORDER[a.priority] ?? 99) - (PRIORITY_ORDER[b.priority] ?? 99) ||
        a.dueDate.localeCompare(b.dueDate)
      );
    }
    return (
      a.dueDate.localeCompare(b.dueDate) ||
      (PRIORITY_ORDER[a.priority] ?? 99) - (PRIORITY_ORDER[b.priority] ?? 99)
    );
  });
}

async function handleTasks(method, segments, params, body) {
  const user = await requireUser();
  const id = segments[1] || null;
  const subAction = segments[2] || null;

  if (method === 'GET' && !id) {
    const status = params.get('status') || 'all';
    const sort = params.get('sort') || 'dueDate';

    let tasks = await listUserDocs('tasks', user.uid);
    if (status === 'pending') tasks = tasks.filter((t) => !t.completed);
    else if (status === 'completed') tasks = tasks.filter((t) => t.completed);

    tasks = sortTasks(tasks, sort);
    return { tasks, count: tasks.length };
  }

  if (method === 'GET' && id) {
    const { data } = await getOwnedDoc('tasks', id, user.uid, 'Task not found.');
    return { task: data };
  }

  if (method === 'POST' && !id) {
    const { errors, values } = validateTaskInput(body);
    if (errors.length > 0) {
      throw new ApiError('Please fix the highlighted fields.', 400, { errors });
    }

    const now = new Date().toISOString();
    const record = {
      ...values,
      userId: user.uid,
      completed: false,
      completedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    const ref = await addDoc(collection(db, 'tasks'), record);
    return {
      message: 'Task added.',
      task: { _id: ref.id, ...record },
    };
  }

  if (method === 'PUT' && id) {
    const { errors, values } = validateTaskInput(body);
    if (errors.length > 0) {
      throw new ApiError('Please fix the highlighted fields.', 400, { errors });
    }

    const { ref, data } = await getOwnedDoc('tasks', id, user.uid, 'Task not found.');
    const updates = { ...values, updatedAt: new Date().toISOString() };
    await updateDoc(ref, updates);

    return {
      message: 'Task updated.',
      task: { ...data, ...updates },
    };
  }

  if (method === 'PATCH' && id && subAction === 'toggle') {
    const { ref, data } = await getOwnedDoc('tasks', id, user.uid, 'Task not found.');
    const completed = !data.completed;
    const now = new Date().toISOString();
    const updates = {
      completed,
      completedAt: completed ? now : null,
      updatedAt: now,
    };
    await updateDoc(ref, updates);

    return {
      message: completed ? 'Task marked as completed.' : 'Task marked as pending.',
      task: { ...data, ...updates },
    };
  }

  if (method === 'DELETE' && id) {
    const { ref } = await getOwnedDoc('tasks', id, user.uid, 'Task not found.');
    await deleteDoc(ref);
    return { message: 'Task deleted.', id };
  }

  throw new ApiError('Endpoint not found.', 404);
}

/* --------------------------------------------------------------------------
   Study session handlers
   -------------------------------------------------------------------------- */
async function ensureNoOverlap({ uid, date, startTime, endTime, excludeId = null }) {
  const existing = await listUserDocs('sessions', uid);
  const overlap = existing.find(
    (s) =>
      s.date === date &&
      s._id !== excludeId &&
      s.startTime < endTime &&
      s.endTime > startTime
  );

  if (overlap) {
    throw new ApiError(
      'This time range overlaps another study session on that day.',
      409
    );
  }
}

async function handleSessions(method, segments, params, body) {
  const user = await requireUser();
  const id = segments[1] || null;

  if (method === 'GET' && !id) {
    const date = params.get('date');
    if (date && !isValidDateString(date)) {
      throw new ApiError('Invalid date format.', 400);
    }

    let sessions = await listUserDocs('sessions', user.uid);
    if (date) {
      sessions = sessions.filter((s) => s.date === date);
    }

    sessions.sort(
      (a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime)
    );

    const totalMinutes = sessions.reduce(
      (total, session) => total + (Number(session.durationMinutes) || 0),
      0
    );

    return { sessions, count: sessions.length, totalMinutes };
  }

  if (method === 'GET' && id) {
    const { data } = await getOwnedDoc(
      'sessions',
      id,
      user.uid,
      'Study session not found.'
    );
    return { session: data };
  }

  if (method === 'POST' && !id) {
    const { errors, values } = validateSessionInput(body);
    if (errors.length > 0) {
      throw new ApiError('Please fix the highlighted fields.', 400, { errors });
    }

    await ensureNoOverlap({
      uid: user.uid,
      date: values.date,
      startTime: values.startTime,
      endTime: values.endTime,
    });

    const now = new Date().toISOString();
    const record = {
      ...values,
      userId: user.uid,
      createdAt: now,
      updatedAt: now,
    };

    const ref = await addDoc(collection(db, 'sessions'), record);
    return {
      message: 'Study session added.',
      session: { _id: ref.id, ...record },
    };
  }

  if (method === 'PUT' && id) {
    const { errors, values } = validateSessionInput(body);
    if (errors.length > 0) {
      throw new ApiError('Please fix the highlighted fields.', 400, { errors });
    }

    const { ref, data } = await getOwnedDoc(
      'sessions',
      id,
      user.uid,
      'Study session not found.'
    );

    await ensureNoOverlap({
      uid: user.uid,
      date: values.date,
      startTime: values.startTime,
      endTime: values.endTime,
      excludeId: id,
    });

    const updates = { ...values, updatedAt: new Date().toISOString() };
    await updateDoc(ref, updates);

    return {
      message: 'Study session updated.',
      session: { ...data, ...updates },
    };
  }

  if (method === 'DELETE' && id) {
    const { ref } = await getOwnedDoc(
      'sessions',
      id,
      user.uid,
      'Study session not found.'
    );
    await deleteDoc(ref);
    return { message: 'Study session deleted.', id };
  }

  throw new ApiError('Endpoint not found.', 404);
}

/* --------------------------------------------------------------------------
   Note handlers
   -------------------------------------------------------------------------- */
async function handleNotes(method, segments, params, body) {
  const user = await requireUser();
  const id = segments[1] || null;

  if (method === 'GET' && !id) {
    const search = cleanText(params.get('search')).toLowerCase();

    let notes = await listUserDocs('notes', user.uid);
    if (search) {
      notes = notes.filter(
        (n) =>
          (n.title || '').toLowerCase().includes(search) ||
          (n.content || '').toLowerCase().includes(search)
      );
    }

    notes.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    return { notes, count: notes.length };
  }

  if (method === 'GET' && id) {
    const { data } = await getOwnedDoc('notes', id, user.uid, 'Note not found.');
    return { note: data };
  }

  if (method === 'POST' && !id) {
    const { errors, values } = validateNoteInput(body);
    if (errors.length > 0) {
      throw new ApiError('Please fix the highlighted fields.', 400, { errors });
    }

    const now = new Date().toISOString();
    const record = {
      ...values,
      userId: user.uid,
      createdAt: now,
      updatedAt: now,
    };

    const ref = await addDoc(collection(db, 'notes'), record);
    return {
      message: 'Note saved.',
      note: { _id: ref.id, ...record },
    };
  }

  if (method === 'PUT' && id) {
    const { errors, values } = validateNoteInput(body);
    if (errors.length > 0) {
      throw new ApiError('Please fix the highlighted fields.', 400, { errors });
    }

    const { ref, data } = await getOwnedDoc('notes', id, user.uid, 'Note not found.');
    const updates = { ...values, updatedAt: new Date().toISOString() };
    await updateDoc(ref, updates);

    return {
      message: 'Note updated.',
      note: { ...data, ...updates },
    };
  }

  if (method === 'DELETE' && id) {
    const { ref } = await getOwnedDoc('notes', id, user.uid, 'Note not found.');
    await deleteDoc(ref);
    return { message: 'Note deleted.', id };
  }

  throw new ApiError('Endpoint not found.', 404);
}

/* --------------------------------------------------------------------------
   Dashboard handler
   -------------------------------------------------------------------------- */
async function handleDashboard(params) {
  const user = await requireUser();
  const date = params.get('date') || localDateString();

  if (!isValidDateString(date)) {
    throw new ApiError('Invalid dashboard date.', 400);
  }

  const [tasks, sessions, notes] = await Promise.all([
    listUserDocs('tasks', user.uid),
    listUserDocs('sessions', user.uid),
    listUserDocs('notes', user.uid),
  ]);

  const completedTasks = tasks.filter((task) => task.completed).length;
  const pendingTasks = tasks.length - completedTasks;
  const overdueTasks = tasks.filter(
    (task) => !task.completed && task.dueDate < date
  ).length;

  const todayTasks = tasks.filter((task) => task.dueDate === date);
  const todayCompletedTasks = todayTasks.filter((task) => task.completed).length;
  const todayProgress =
    todayTasks.length === 0
      ? 0
      : Math.round((todayCompletedTasks / todayTasks.length) * 100);

  const upcomingTasks = tasks
    .filter((task) => !task.completed && task.dueDate >= date)
    .sort(
      (a, b) =>
        a.dueDate.localeCompare(b.dueDate) ||
        (PRIORITY_ORDER[a.priority] ?? 99) - (PRIORITY_ORDER[b.priority] ?? 99)
    )
    .slice(0, 6);

  const todaySessions = sessions
    .filter((session) => session.date === date)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  const totalStudyMinutes = todaySessions.reduce(
    (total, session) => total + (Number(session.durationMinutes) || 0),
    0
  );

  return {
    date,
    stats: {
      totalTasks: tasks.length,
      completedTasks,
      pendingTasks,
      overdueTasks,
      completionRate:
        tasks.length === 0
          ? 0
          : Math.round((completedTasks / tasks.length) * 100),
      todayTasks: todayTasks.length,
      todayCompletedTasks,
      todayProgress,
      totalStudyMinutes,
      todaySessionCount: todaySessions.length,
      notesCount: notes.length,
    },
    upcomingTasks,
    todaySessions,
  };
}

/* --------------------------------------------------------------------------
   Router
   -------------------------------------------------------------------------- */
async function request(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const [rawPath, rawQuery = ''] = path.split('?');
  const segments = rawPath.split('/').filter(Boolean);
  const params = new URLSearchParams(rawQuery);
  const resource = segments[0];

  try {
    if (resource === 'auth') {
      const subPath = `/${segments.slice(1).join('/')}`;
      return await handleAuth(method, subPath, options.body);
    }

    if (resource === 'tasks') {
      return await handleTasks(method, segments, params, options.body);
    }

    if (resource === 'sessions') {
      return await handleSessions(method, segments, params, options.body);
    }

    if (resource === 'notes') {
      return await handleNotes(method, segments, params, options.body);
    }

    if (resource === 'dashboard' && method === 'GET') {
      return await handleDashboard(params);
    }

    throw new ApiError('Endpoint not found.', 404);
  } catch (rawError) {
    const error = mapFirebaseError(rawError);

    if (error.status === 401 && resource !== 'auth') {
      window.location.assign('/login');
    }

    throw error;
  }
}

export const api = {
  get: (path) => request(path),
  post: (path, body) => request(path, { method: 'POST', body }),
  put: (path, body) => request(path, { method: 'PUT', body }),
  patch: (path, body) => request(path, { method: 'PATCH', body }),
  delete: (path) => request(path, { method: 'DELETE' }),
};
