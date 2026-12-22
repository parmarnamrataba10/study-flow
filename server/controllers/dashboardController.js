import Task from '../models/Task.js';
import StudySession from '../models/StudySession.js';
import Note from '../models/Note.js';
import {
  isValidDateString,
  localDateString,
} from '../utils/validation.js';

const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 };

/** GET /api/dashboard?date=YYYY-MM-DD */
export async function getDashboard(req, res) {
  const date = req.query.date || localDateString();

  if (!isValidDateString(date)) {
    return res.status(400).json({ message: 'Invalid dashboard date.' });
  }

  const [tasks, todaySessions, notesCount] = await Promise.all([
    Task.find({ user: req.user._id }).lean(),
    StudySession.find({ user: req.user._id, date })
      .sort({ startTime: 1 })
      .lean(),
    Note.countDocuments({ user: req.user._id }),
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
        PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]
    )
    .slice(0, 6);

  const totalStudyMinutes = todaySessions.reduce(
    (total, session) => total + session.durationMinutes,
    0
  );

  return res.status(200).json({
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
      notesCount,
    },
    upcomingTasks,
    todaySessions,
  });
}
