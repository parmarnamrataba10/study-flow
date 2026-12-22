/**
 * Zero-setup preview server.
 *
 * This script starts a temporary, in-memory MongoDB (mongodb-memory-server),
 * seeds a demo account with sample data, and serves the real StudyFlow app.
 * Nothing is written to your disk database, and data disappears when you stop
 * the script. It is ideal for trying the app without installing MongoDB.
 *
 * Run with:  npm run preview
 * Then open: http://localhost:5000
 *
 * Demo login:
 *   Email:    demo@studyflow.app
 *   Password: StudyFlow123
 */

import path from 'node:path';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.NODE_ENV = process.env.NODE_ENV || 'development';
process.env.MONGOMS_DOWNLOAD_DIR = path.join(
  process.cwd(),
  'tests',
  '.mongo-cache'
);

const PORT = Number(process.env.PREVIEW_PORT || process.env.PORT) || 5000;

function dateOffset(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

async function seedDemoData() {
  const { default: User } = await import('../server/models/User.js');
  const { default: Task } = await import('../server/models/Task.js');
  const { default: StudySession } = await import('../server/models/StudySession.js');
  const { default: Note } = await import('../server/models/Note.js');

  const existing = await User.findOne({ email: 'demo@studyflow.app' });
  if (existing) return existing;

  const user = await User.create({
    name: 'Demo Student',
    email: 'demo@studyflow.app',
    password: 'StudyFlow123',
  });

  await Task.create([
    {
      user: user._id,
      title: 'Revise cell division for the biology test',
      subject: 'Biology',
      description: 'Focus on mitosis, meiosis and labelled diagrams.',
      dueDate: dateOffset(0),
      priority: 'high',
    },
    {
      user: user._id,
      title: 'Submit history essay draft',
      subject: 'History',
      description: 'Check the introduction and add two more sources.',
      dueDate: dateOffset(-1),
      priority: 'medium',
    },
    {
      user: user._id,
      title: 'Practise quadratic equations',
      subject: 'Mathematics',
      description: 'Complete exercises 4.2 and 4.3.',
      dueDate: dateOffset(1),
      priority: 'high',
    },
    {
      user: user._id,
      title: 'Read chemistry chapter 6',
      subject: 'Chemistry',
      description: 'Make a summary of the periodic trends.',
      dueDate: dateOffset(3),
      priority: 'low',
    },
    {
      user: user._id,
      title: 'Finish physics lab report',
      subject: 'Physics',
      description: 'Graph the results and write the conclusion.',
      dueDate: dateOffset(-2),
      priority: 'medium',
      completed: true,
      completedAt: new Date(),
    },
  ]);

  await StudySession.create([
    {
      user: user._id,
      subject: 'Biology revision',
      date: dateOffset(0),
      startTime: '09:00',
      endTime: '10:30',
      durationMinutes: 90,
    },
    {
      user: user._id,
      subject: 'Mathematics practice',
      date: dateOffset(0),
      startTime: '14:00',
      endTime: '15:00',
      durationMinutes: 60,
    },
    {
      user: user._id,
      subject: 'History reading',
      date: dateOffset(1),
      startTime: '11:00',
      endTime: '12:00',
      durationMinutes: 60,
    },
  ]);

  await Note.create([
    {
      user: user._id,
      title: 'Biology: stages of mitosis',
      content:
        'Prophase - chromosomes condense.\nMetaphase - chromosomes line up.\nAnaphase - chromatids separate.\nTelophase - two nuclei form.',
    },
    {
      user: user._id,
      title: 'Essay structure reminder',
      content:
        'Introduction: clear argument and roadmap.\nBody: one idea per paragraph with evidence.\nConclusion: restate the argument without new points.',
    },
    {
      user: user._id,
      title: 'Maths formulas to memorise',
      content:
        'Quadratic formula: x = (-b ± √(b² - 4ac)) / 2a\nDifference of squares: a² - b² = (a + b)(a - b)',
    },
  ]);

  return user;
}

async function main() {
  console.log('Starting a temporary in-memory MongoDB...');
  const mongo = await MongoMemoryServer.create({ instance: { dbName: 'studyflow-preview' } });

  process.env.MONGODB_URI = mongo.getUri();
  process.env.JWT_SECRET =
    process.env.JWT_SECRET ||
    'studyflow_preview_secret_change_me_1234567890abcdefghijklmnop';
  process.env.JWT_EXPIRES_IN = '1d';

  const { default: app } = await import('../server/app.js');
  const { connectDB } = await import('../server/config/db.js');

  await connectDB(process.env.MONGODB_URI);
  await seedDemoData();

  const server = app.listen(PORT, () => {
    console.log('');
    console.log('  StudyFlow preview is ready');
    console.log(`  URL:      http://localhost:${PORT}`);
    console.log('  Email:    demo@studyflow.app');
    console.log('  Password: StudyFlow123');
    console.log('');
    console.log('  Press Ctrl+C to stop. Preview data is temporary.');
  });

  async function shutdown() {
    console.log('\nStopping preview...');
    server.close();
    await mongo.stop().catch(() => {});
    process.exit(0);
  }

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((error) => {
  console.error('Could not start the preview server.');
  console.error(error);
  process.exit(1);
});
