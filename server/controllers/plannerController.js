import StudySession from '../models/StudySession.js';
import {
  cleanText,
  isValidDateString,
  isValidTime,
  minutesFromTime,
} from '../utils/validation.js';

function validateSessionInput(body) {
  const subject = cleanText(body?.subject);
  const date = cleanText(body?.date);
  const startTime = cleanText(body?.startTime);
  const endTime = cleanText(body?.endTime);

  const errors = [];

  if (subject.length === 0) {
    errors.push('Subject is required.');
  } else if (subject.length > 80) {
    errors.push('Subject cannot be longer than 80 characters.');
  }

  if (!isValidDateString(date)) {
    errors.push('Please choose a valid session date.');
  }

  if (!isValidTime(startTime)) {
    errors.push('Please choose a valid start time.');
  }

  if (!isValidTime(endTime)) {
    errors.push('Please choose a valid end time.');
  }

  if (
    isValidTime(startTime) &&
    isValidTime(endTime) &&
    minutesFromTime(endTime) <= minutesFromTime(startTime)
  ) {
    errors.push('End time must be later than start time.');
  }

  return {
    errors,
    values: { subject, date, startTime, endTime },
  };
}

async function findOverlappingSession({
  userId,
  date,
  startTime,
  endTime,
  excludeId = null,
}) {
  const query = {
    user: userId,
    date,
    startTime: { $lt: endTime },
    endTime: { $gt: startTime },
  };

  if (excludeId) {
    query._id = { $ne: excludeId };
  }

  return StudySession.findOne(query).lean();
}

/** GET /api/sessions?date=YYYY-MM-DD */
export async function getSessions(req, res) {
  const { date } = req.query;

  if (date && !isValidDateString(date)) {
    return res.status(400).json({ message: 'Invalid date format.' });
  }

  const query = { user: req.user._id };
  if (date) query.date = date;

  const sessions = await StudySession.find(query)
    .sort({ date: 1, startTime: 1 })
    .lean();

  const totalMinutes = sessions.reduce(
    (total, session) => total + session.durationMinutes,
    0
  );

  return res.status(200).json({
    sessions,
    count: sessions.length,
    totalMinutes,
  });
}

/** GET /api/sessions/:id */
export async function getSession(req, res) {
  const session = await StudySession.findOne({
    _id: req.params.id,
    user: req.user._id,
  }).lean();

  if (!session) {
    return res.status(404).json({ message: 'Study session not found.' });
  }

  return res.status(200).json({ session });
}

/** POST /api/sessions */
export async function createSession(req, res) {
  const { errors, values } = validateSessionInput(req.body);

  if (errors.length > 0) {
    return res.status(400).json({
      message: 'Please fix the highlighted fields.',
      errors,
    });
  }

  const overlap = await findOverlappingSession({
    userId: req.user._id,
    date: values.date,
    startTime: values.startTime,
    endTime: values.endTime,
  });

  if (overlap) {
    return res.status(409).json({
      message: 'This time range overlaps another study session on that day.',
    });
  }

  const session = await StudySession.create({
    ...values,
    user: req.user._id,
  });

  return res.status(201).json({
    message: 'Study session added.',
    session,
  });
}

/** PUT /api/sessions/:id */
export async function updateSession(req, res) {
  const { errors, values } = validateSessionInput(req.body);

  if (errors.length > 0) {
    return res.status(400).json({
      message: 'Please fix the highlighted fields.',
      errors,
    });
  }

  const session = await StudySession.findOne({
    _id: req.params.id,
    user: req.user._id,
  });

  if (!session) {
    return res.status(404).json({ message: 'Study session not found.' });
  }

  const overlap = await findOverlappingSession({
    userId: req.user._id,
    date: values.date,
    startTime: values.startTime,
    endTime: values.endTime,
    excludeId: session._id,
  });

  if (overlap) {
    return res.status(409).json({
      message: 'This time range overlaps another study session on that day.',
    });
  }

  Object.assign(session, values);
  await session.save();

  return res.status(200).json({
    message: 'Study session updated.',
    session,
  });
}

/** DELETE /api/sessions/:id */
export async function deleteSession(req, res) {
  const session = await StudySession.findOneAndDelete({
    _id: req.params.id,
    user: req.user._id,
  });

  if (!session) {
    return res.status(404).json({ message: 'Study session not found.' });
  }

  return res.status(200).json({
    message: 'Study session deleted.',
    id: session._id,
  });
}
