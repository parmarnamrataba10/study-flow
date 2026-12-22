import Note from '../models/Note.js';
import { cleanText, escapeRegex } from '../utils/validation.js';

function validateNoteInput(body) {
  const title = cleanText(body?.title);
  const content = cleanText(body?.content);
  const errors = [];

  if (title.length === 0) {
    errors.push('Note title is required.');
  } else if (title.length > 120) {
    errors.push('Note title cannot be longer than 120 characters.');
  }

  if (content.length === 0) {
    errors.push('Note content is required.');
  } else if (content.length > 5000) {
    errors.push('Note content cannot be longer than 5000 characters.');
  }

  return { errors, values: { title, content } };
}

/** GET /api/notes?search=keyword */
export async function getNotes(req, res) {
  const search = cleanText(req.query.search);

  if (search.length > 120) {
    return res.status(400).json({ message: 'Search text is too long.' });
  }

  const query = { user: req.user._id };

  if (search) {
    const safeSearch = escapeRegex(search);
    query.$or = [
      { title: { $regex: safeSearch, $options: 'i' } },
      { content: { $regex: safeSearch, $options: 'i' } },
    ];
  }

  const notes = await Note.find(query).sort({ updatedAt: -1 }).lean();

  return res.status(200).json({ notes, count: notes.length });
}

/** GET /api/notes/:id */
export async function getNote(req, res) {
  const note = await Note.findOne({
    _id: req.params.id,
    user: req.user._id,
  }).lean();

  if (!note) {
    return res.status(404).json({ message: 'Note not found.' });
  }

  return res.status(200).json({ note });
}

/** POST /api/notes */
export async function createNote(req, res) {
  const { errors, values } = validateNoteInput(req.body);

  if (errors.length > 0) {
    return res.status(400).json({
      message: 'Please fix the highlighted fields.',
      errors,
    });
  }

  const note = await Note.create({
    ...values,
    user: req.user._id,
  });

  return res.status(201).json({
    message: 'Note saved.',
    note,
  });
}

/** PUT /api/notes/:id */
export async function updateNote(req, res) {
  const { errors, values } = validateNoteInput(req.body);

  if (errors.length > 0) {
    return res.status(400).json({
      message: 'Please fix the highlighted fields.',
      errors,
    });
  }

  const note = await Note.findOne({
    _id: req.params.id,
    user: req.user._id,
  });

  if (!note) {
    return res.status(404).json({ message: 'Note not found.' });
  }

  Object.assign(note, values);
  await note.save();

  return res.status(200).json({
    message: 'Note updated.',
    note,
  });
}

/** DELETE /api/notes/:id */
export async function deleteNote(req, res) {
  const note = await Note.findOneAndDelete({
    _id: req.params.id,
    user: req.user._id,
  });

  if (!note) {
    return res.status(404).json({ message: 'Note not found.' });
  }

  return res.status(200).json({
    message: 'Note deleted.',
    id: note._id,
  });
}
