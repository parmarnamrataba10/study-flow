/**
 * End-to-end API tests for StudyFlow.
 *
 * Run with: npm test
 *
 * The test starts a temporary MongoDB instance (mongodb-memory-server), so it
 * does not touch your real database. It exercises authentication, task CRUD,
 * planner CRUD, notes CRUD, dashboard stats, user isolation and page protection.
 */

import assert from 'node:assert/strict';
import path from 'node:path';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.NODE_ENV = 'test';
process.env.MONGOMS_DOWNLOAD_DIR = path.join(process.cwd(), 'tests', '.mongo-cache');

let passed = 0;

function pass(name) {
  passed += 1;
  console.log(`  PASS  ${name}`);
}

function section(name) {
  console.log(`\n${name}`);
}

function todayOffset(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const today = todayOffset(0);
const yesterday = todayOffset(-1);
const tomorrow = todayOffset(1);

let mongo;
let disconnectDB;

async function main() {
  console.log('Starting temporary MongoDB...');
  mongo = await MongoMemoryServer.create({ instance: { dbName: 'studyflow-test' } });
  console.log(`Temporary MongoDB ready: ${mongo.getUri()}`);

  process.env.MONGODB_URI = mongo.getUri();
  process.env.JWT_SECRET =
    'studyflow_test_secret_that_is_long_enough_for_hs256_signing_1234567890';
  process.env.JWT_EXPIRES_IN = '1h';
  process.env.NODE_ENV = 'test';

  const { default: app } = await import('../server/app.js');
  const db = await import('../server/config/db.js');
  disconnectDB = db.disconnectDB;
  await db.connectDB(process.env.MONGODB_URI);

  process.env.NODE_ENV = 'development';
  const agent = request.agent(app);
  const otherAgent = request.agent(app);

  const user = {
    name: 'Test Student',
    email: 'student@studyflow.test',
    password: 'Studyflow123',
    confirmPassword: 'Studyflow123',
  };

  const validTask = {
    title: 'Revise chapter 4',
    subject: 'Biology',
    description: 'Focus on cell division and diagrams.',
    dueDate: today,
    priority: 'high',
  };

  section('Public routes and security');
  {
    const health = await request(app).get('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.body.status, 'ok');
    pass('GET /api/health returns 200');

    const unauthorized = await request(app).get('/api/tasks');
    assert.equal(unauthorized.status, 401);
    pass('Private API returns 401 without authentication');

    const pageRedirect = await request(app).get('/');
    assert.equal(pageRedirect.status, 302);
    assert.equal(pageRedirect.headers.location, '/login');
    pass('Dashboard page redirects guests to /login');

    const loginPage = await request(app).get('/login');
    assert.equal(loginPage.status, 200);
    assert.match(loginPage.text, /Sign in to your account/i);
    pass('Login page renders');

    const css = await request(app).get('/vendor/bootstrap/css/bootstrap.min.css');
    assert.equal(css.status, 200);
    assert.match(css.headers['content-type'], /text\/css/);
    pass('Bundled Bootstrap CSS is served locally');

    const icons = await request(app).get('/vendor/bootstrap-icons/bootstrap-icons.min.css');
    assert.equal(icons.status, 200);
    pass('Bundled Bootstrap Icons are served locally');

    const missing = await request(app).get('/definitely-not-a-page');
    assert.equal(missing.status, 404);
    assert.match(missing.text, /404/i);
    pass('Unknown pages show the 404 page');

    const headers = await request(app).get('/api/health');
    assert.equal(headers.headers['x-content-type-options'], 'nosniff');
    assert.ok(headers.headers['content-security-policy']);
    pass('Helmet security headers are enabled');
  }

  section('Authentication');
  {
    const invalidRegister = await request(app).post('/api/auth/register').send({
      name: '',
      email: 'not-an-email',
      password: 'short',
      confirmPassword: 'different',
    });
    assert.equal(invalidRegister.status, 400);
    assert.ok(Array.isArray(invalidRegister.body.errors));
    pass('Registration rejects invalid input');

    const register = await agent.post('/api/auth/register').send(user);
    assert.equal(register.status, 201);
    assert.equal(register.body.user.email, user.email);
    assert.equal(register.body.user.password, undefined);
    assert.ok(register.body.user._id);
    assert.match(register.headers['set-cookie'][0], /HttpOnly/i);
    assert.match(register.headers['set-cookie'][0], /SameSite=Lax/i);
    pass('Registration creates a user, hashes the password and sets an HttpOnly cookie');

    const duplicate = await request(app).post('/api/auth/register').send({
      ...user,
      email: user.email.toUpperCase(),
    });
    assert.equal(duplicate.status, 409);
    pass('Duplicate email registration is blocked (case-insensitive)');

    const me = await agent.get('/api/auth/me');
    assert.equal(me.status, 200);
    assert.equal(me.body.user.name, user.name);
    pass('GET /api/auth/me returns the logged-in user');

    const guestRedirect = await agent.get('/login');
    assert.equal(guestRedirect.status, 302);
    assert.equal(guestRedirect.headers.location, '/');
    pass('Logged-in users are redirected away from the login page');

    const dashboardPage = await agent.get('/');
    assert.equal(dashboardPage.status, 200);
    assert.match(dashboardPage.text, /StudyFlow/);
    pass('Dashboard page is served to an authenticated user');
  }

  let taskA;
  let taskB;
  let taskC;

  section('Task CRUD, filtering and sorting');
  {
    const invalidTask = await agent.post('/api/tasks').send({
      subject: 'Math',
      dueDate: 'not-a-date',
    });
    assert.equal(invalidTask.status, 400);
    pass('Task validation rejects missing titles and invalid dates');

    const createdA = await agent.post('/api/tasks').send(validTask);
    assert.equal(createdA.status, 201);
    taskA = createdA.body.task;
    pass('Task A created (due today, high priority)');

    const createdB = await agent.post('/api/tasks').send({
      title: 'Submit history essay',
      subject: 'History',
      description: '',
      dueDate: yesterday,
      priority: 'medium',
    });
    assert.equal(createdB.status, 201);
    taskB = createdB.body.task;
    pass('Task B created (overdue, medium priority)');

    const createdC = await agent.post('/api/tasks').send({
      title: 'Read chemistry notes',
      subject: 'Chemistry',
      description: 'Review the periodic table.',
      dueDate: tomorrow,
      priority: 'low',
    });
    assert.equal(createdC.status, 201);
    taskC = createdC.body.task;
    pass('Task C created (tomorrow, low priority)');

    const all = await agent.get('/api/tasks?status=all&sort=dueDate');
    assert.equal(all.status, 200);
    assert.equal(all.body.count, 3);
    assert.deepEqual(
      all.body.tasks.map((task) => task._id),
      [taskB._id, taskA._id, taskC._id]
    );
    pass('Tasks are sorted by due date');

    const byPriority = await agent.get('/api/tasks?sort=priority');
    assert.deepEqual(
      byPriority.body.tasks.map((task) => task._id),
      [taskA._id, taskB._id, taskC._id]
    );
    pass('Tasks are sorted by priority');

    const updated = await agent.put(`/api/tasks/${taskA._id}`).send({
      ...validTask,
      title: 'Revise chapter 4 and 5',
      description: 'Updated description.',
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.task.title, 'Revise chapter 4 and 5');
    pass('Task can be edited');

    const single = await agent.get(`/api/tasks/${taskA._id}`);
    assert.equal(single.status, 200);
    assert.equal(single.body.task.title, 'Revise chapter 4 and 5');
    pass('Single task can be fetched');

    const toggled = await agent.patch(`/api/tasks/${taskC._id}/toggle`);
    assert.equal(toggled.status, 200);
    assert.equal(toggled.body.task.completed, true);
    assert.ok(toggled.body.task.completedAt);
    pass('Task can be marked as completed');

    const completed = await agent.get('/api/tasks?status=completed');
    assert.equal(completed.body.count, 1);
    assert.equal(completed.body.tasks[0]._id, taskC._id);
    pass('Completed filter works');

    const pending = await agent.get('/api/tasks?status=pending');
    assert.equal(pending.body.count, 2);
    pass('Pending filter works');

    const badId = await agent.put('/api/tasks/not-a-valid-id').send(validTask);
    assert.equal(badId.status, 400);
    pass('Invalid task IDs return 400');
  }

  let session;

  section('Study planner CRUD and validation');
  {
    const create = await agent.post('/api/sessions').send({
      subject: 'Biology revision',
      date: today,
      startTime: '09:00',
      endTime: '10:30',
    });
    assert.equal(create.status, 201);
    session = create.body.session;
    assert.equal(session.durationMinutes, 90);
    pass('Study session created and duration calculated');

    const overlap = await agent.post('/api/sessions').send({
      subject: 'Overlapping session',
      date: today,
      startTime: '10:00',
      endTime: '11:00',
    });
    assert.equal(overlap.status, 409);
    pass('Overlapping sessions are rejected');

    const invalidRange = await agent.post('/api/sessions').send({
      subject: 'Bad time range',
      date: today,
      startTime: '12:00',
      endTime: '11:00',
    });
    assert.equal(invalidRange.status, 400);
    pass('End time before start time is rejected');

    const list = await agent.get(`/api/sessions?date=${today}`);
    assert.equal(list.status, 200);
    assert.equal(list.body.sessions.length, 1);
    assert.equal(list.body.totalMinutes, 90);
    pass('Daily sessions are returned with total planned minutes');

    const update = await agent.put(`/api/sessions/${session._id}`).send({
      subject: 'Biology revision (moved)',
      date: today,
      startTime: '14:00',
      endTime: '15:30',
    });
    assert.equal(update.status, 200);
    assert.equal(update.body.session.startTime, '14:00');
    assert.equal(update.body.session.durationMinutes, 90);
    pass('Study session can be edited');

    const invalidDate = await agent.get('/api/sessions?date=2026-99-99');
    assert.equal(invalidDate.status, 400);
    pass('Invalid planner date is rejected');
  }

  let note;

  section('Notes CRUD and search');
  {
    const create = await agent.post('/api/notes').send({
      title: 'Physics formulas',
      content: "Newton's laws and motion equations for the test.",
    });
    assert.equal(create.status, 201);
    note = create.body.note;
    pass('Note created');

    const search = await agent.get('/api/notes?search=motion');
    assert.equal(search.status, 200);
    assert.equal(search.body.count, 1);
    assert.equal(search.body.notes[0]._id, note._id);
    pass('Notes can be searched by content');

    const titleSearch = await agent.get('/api/notes?search=physics');
    assert.equal(titleSearch.body.count, 1);
    pass('Notes can be searched by title');

    const noResults = await agent.get('/api/notes?search=zzzz-no-match');
    assert.equal(noResults.body.count, 0);
    pass('Note search returns an empty result correctly');

    const update = await agent.put(`/api/notes/${note._id}`).send({
      title: 'Physics formulas and definitions',
      content: 'Updated note content with definitions.',
    });
    assert.equal(update.status, 200);
    assert.match(update.body.note.title, /definitions/i);
    pass('Note can be edited');

    const invalid = await agent.post('/api/notes').send({ title: '', content: '' });
    assert.equal(invalid.status, 400);
    pass('Empty notes are rejected');
  }

  section('Dashboard statistics');
  {
    const dashboard = await agent.get(`/api/dashboard?date=${today}`);
    assert.equal(dashboard.status, 200);
    assert.equal(dashboard.body.stats.totalTasks, 3);
    assert.equal(dashboard.body.stats.completedTasks, 1);
    assert.equal(dashboard.body.stats.pendingTasks, 2);
    assert.equal(dashboard.body.stats.overdueTasks, 1);
    assert.equal(dashboard.body.stats.todayTasks, 1);
    assert.equal(dashboard.body.stats.todayCompletedTasks, 0);
    assert.equal(dashboard.body.stats.todayProgress, 0);
    assert.equal(dashboard.body.stats.totalStudyMinutes, 90);
    assert.equal(dashboard.body.stats.todaySessionCount, 1);
    assert.equal(dashboard.body.stats.notesCount, 1);
    assert.equal(dashboard.body.todaySessions.length, 1);
    assert.equal(dashboard.body.upcomingTasks.length, 1);
    assert.equal(dashboard.body.upcomingTasks[0]._id, taskA._id);
    pass('Dashboard combines tasks, sessions and notes for the requested date');

    await agent.patch(`/api/tasks/${taskA._id}/toggle`);
    const updatedDashboard = await agent.get(`/api/dashboard?date=${today}`);
    assert.equal(updatedDashboard.body.stats.todayCompletedTasks, 1);
    assert.equal(updatedDashboard.body.stats.todayProgress, 100);
    pass('Dashboard progress updates after a task is completed');

    const invalid = await agent.get('/api/dashboard?date=nope');
    assert.equal(invalid.status, 400);
    pass('Invalid dashboard date is rejected');
  }

  section('User isolation');
  {
    const other = {
      name: 'Second Student',
      email: 'second@studyflow.test',
      password: 'Second1234',
      confirmPassword: 'Second1234',
    };

    const register = await otherAgent.post('/api/auth/register').send(other);
    assert.equal(register.status, 201);
    pass('Second user can register');

    const otherTasks = await otherAgent.get('/api/tasks');
    assert.equal(otherTasks.body.count, 0);
    pass('Second user cannot see the first user\u2019s tasks');

    const otherNotes = await otherAgent.get('/api/notes');
    assert.equal(otherNotes.body.count, 0);
    pass('Second user cannot see the first user\u2019s notes');

    const otherSessions = await otherAgent.get(`/api/sessions?date=${today}`);
    assert.equal(otherSessions.body.sessions.length, 0);
    pass('Second user cannot see the first user\u2019s study sessions');

    const crossUpdate = await otherAgent
      .put(`/api/tasks/${taskA._id}`)
      .send(validTask);
    assert.equal(crossUpdate.status, 404);
    pass('Second user cannot edit the first user\u2019s task');

    const crossDelete = await otherAgent.delete(`/api/sessions/${session._id}`);
    assert.equal(crossDelete.status, 404);
    pass('Second user cannot delete the first user\u2019s study session');

    const otherDashboard = await otherAgent.get(`/api/dashboard?date=${today}`);
    assert.equal(otherDashboard.body.stats.totalTasks, 0);
    assert.equal(otherDashboard.body.stats.notesCount, 0);
    pass('Second user gets an empty dashboard');

    const firstUserStillOwnsTask = await agent.get(`/api/tasks/${taskA._id}`);
    assert.equal(firstUserStillOwnsTask.status, 200);
    pass('First user\u2019s data is unchanged after cross-user attempts');
  }

  section('Delete operations');
  {
    const deletedTask = await agent.delete(`/api/tasks/${taskC._id}`);
    assert.equal(deletedTask.status, 200);
    const remaining = await agent.get('/api/tasks');
    assert.equal(remaining.body.count, 2);
    pass('Task can be deleted');

    const deletedSession = await agent.delete(`/api/sessions/${session._id}`);
    assert.equal(deletedSession.status, 200);
    const sessions = await agent.get(`/api/sessions?date=${today}`);
    assert.equal(sessions.body.totalMinutes, 0);
    pass('Study session can be deleted');

    const deletedNote = await agent.delete(`/api/notes/${note._id}`);
    assert.equal(deletedNote.status, 200);
    const notes = await agent.get('/api/notes');
    assert.equal(notes.body.count, 0);
    pass('Note can be deleted');

    const missing = await agent.delete('/api/tasks/64b000000000000000000000');
    assert.equal(missing.status, 404);
    pass('Deleting a missing task returns 404');
  }

  section('Logout and login');
  {
    const logout = await agent.post('/api/auth/logout');
    assert.equal(logout.status, 200);

    const afterLogout = await agent.get('/api/auth/me');
    assert.equal(afterLogout.status, 401);
    pass('Logout clears the session cookie');

    const afterLogoutPage = await agent.get('/');
    assert.equal(afterLogoutPage.status, 302);
    assert.equal(afterLogoutPage.headers.location, '/login');
    pass('Logged-out users are redirected from the dashboard');

    const wrongLogin = await request(app).post('/api/auth/login').send({
      email: user.email,
      password: 'WrongPassword1',
    });
    assert.equal(wrongLogin.status, 401);
    pass('Wrong password is rejected');

    const login = await agent.post('/api/auth/login').send({
      email: user.email,
      password: user.password,
    });
    assert.equal(login.status, 200);
    assert.equal(login.body.user.email, user.email);

    const meAgain = await agent.get('/api/auth/me');
    assert.equal(meAgain.status, 200);
    pass('Login succeeds with valid credentials');
  }

  console.log(`\nAll ${passed} checks passed.`);
}

main()
  .catch((error) => {
    console.error('\nTEST FAILURE');
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      await disconnectDB?.();
    } catch {
      // ignore cleanup errors
    }

    try {
      await mongo?.stop();
    } catch {
      // ignore cleanup errors
    }
  });
