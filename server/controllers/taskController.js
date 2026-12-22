import Task from '../models/Task.js';
import {
  cleanText,
  isValidDateString,
} from '../utils/validation.js';

const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 };
const VALID_PRIORITIES = ['low', 'medium', 'high'];
const VALID_FILTERS = ['all', 'pending', 'completed'];
const VALID_SORTS = ['dueDate', 'priority'];

function validateTaskInput(body) {
  const title = cleanText(body?.title);
  const subject = cleanText(body?.subject);
  const description = cleanText(body?.description);
  const dueDate = cleanText(body?.dueDate);
  const priority = cleanText(body?.priority) || 'medium';

  const errors = [];

  if (title.length === 0) {
    errors.push('Task title is required.');
  } else if (title.length > 120) {
    errors.push('Task title cannot be longer than 120 characters.');
  }

  if (subject.length === 0) {
    errors.push('Subject is required.');
  } else if (subject.length > 60) {
    errors.push('Subject cannot be longer than 60 characters.');
  }

  if (!isValidDateString(dueDate)) {
    errors.push('Please choose a valid due date.');
  }

  if (!VALID_PRIORITIES.includes(priority)) {
    errors.push('Priority must be low, medium or high.');
  }

  if (description.length > 1000) {
    errors.push('Description cannot be longer than 1000 characters.');
  }

  return {
    errors,
    values: { title, subject, description, dueDate, priority },
  };
}

function sortTasks(tasks, sort) {
  if (sort === 'priority') {
    tasks.sort(
      (a, b) =>
        PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] ||
        a.dueDate.localeCompare(b.dueDate)
    );
    return;
  }

  tasks.sort(
    (a, b) =>
      a.dueDate.localeCompare(b.dueDate) ||
      PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] ||
      new Date(b.createdAt) - new Date(a.createdAt)
  );
}

/** GET /api/tasks?status=all&sort=dueDate */
export async function getTasks(req, res) {
  const status = req.query.status || 'all';
  const sort = req.query.sort || 'dueDate';

  if (!VALID_FILTERS.includes(status)) {
    return res.status(400).json({ message: 'Invalid task filter.' });
  }

  if (!VALID_SORTS.includes(sort)) {
    return res.status(400).json({ message: 'Invalid sort option.' });
  }

  const query = { user: req.user._id };

  if (status === 'pending') query.completed = false;
  if (status === 'completed') query.completed = true;

  const tasks = await Task.find(query).lean();
  sortTasks(tasks, sort);

  return res.status(200).json({ tasks, count: tasks.length });
}

/** GET /api/tasks/:id */
export async function getTask(req, res) {
  const task = await Task.findOne({
    _id: req.params.id,
    user: req.user._id,
  }).lean();

  if (!task) {
    return res.status(404).json({ message: 'Task not found.' });
  }

  return res.status(200).json({ task });
}

/** POST /api/tasks */
export async function createTask(req, res) {
  const { errors, values } = validateTaskInput(req.body);

  if (errors.length > 0) {
    return res.status(400).json({
      message: 'Please fix the highlighted fields.',
      errors,
    });
  }

  const task = await Task.create({
    ...values,
    user: req.user._id,
  });

  return res.status(201).json({
    message: 'Task added.',
    task,
  });
}

/** PUT /api/tasks/:id */
export async function updateTask(req, res) {
  const { errors, values } = validateTaskInput(req.body);

  if (errors.length > 0) {
    return res.status(400).json({
      message: 'Please fix the highlighted fields.',
      errors,
    });
  }

  const task = await Task.findOne({
    _id: req.params.id,
    user: req.user._id,
  });

  if (!task) {
    return res.status(404).json({ message: 'Task not found.' });
  }

  Object.assign(task, values);
  await task.save();

  return res.status(200).json({
    message: 'Task updated.',
    task,
  });
}

/** PATCH /api/tasks/:id/toggle */
export async function toggleTask(req, res) {
  const task = await Task.findOne({
    _id: req.params.id,
    user: req.user._id,
  });

  if (!task) {
    return res.status(404).json({ message: 'Task not found.' });
  }

  task.completed = !task.completed;
  task.completedAt = task.completed ? new Date() : null;
  await task.save();

  return res.status(200).json({
    message: task.completed ? 'Task completed.' : 'Task marked as pending.',
    task,
  });
}

/** DELETE /api/tasks/:id */
export async function deleteTask(req, res) {
  const task = await Task.findOneAndDelete({
    _id: req.params.id,
    user: req.user._id,
  });

  if (!task) {
    return res.status(404).json({ message: 'Task not found.' });
  }

  return res.status(200).json({
    message: 'Task deleted.',
    id: task._id,
  });
}
