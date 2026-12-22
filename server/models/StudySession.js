import mongoose from 'mongoose';
import { minutesFromTime, TIME_PATTERN } from '../utils/validation.js';

const studySessionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    subject: {
      type: String,
      required: [true, 'Subject is required.'],
      trim: true,
      maxlength: [80, 'Subject cannot be longer than 80 characters.'],
    },
    // Stored as YYYY-MM-DD so the daily timetable stays on the correct day.
    date: {
      type: String,
      required: [true, 'Session date is required.'],
      match: [/^\d{4}-\d{2}-\d{2}$/, 'Session date must use the YYYY-MM-DD format.'],
    },
    startTime: {
      type: String,
      required: [true, 'Start time is required.'],
      match: [TIME_PATTERN, 'Start time must use the HH:mm format.'],
    },
    endTime: {
      type: String,
      required: [true, 'End time is required.'],
      match: [TIME_PATTERN, 'End time must use the HH:mm format.'],
      validate: {
        validator(value) {
          if (!TIME_PATTERN.test(this.startTime) || !TIME_PATTERN.test(value)) {
            return true;
          }
          return minutesFromTime(value) > minutesFromTime(this.startTime);
        },
        message: 'End time must be later than start time.',
      },
    },
    durationMinutes: {
      type: Number,
      required: true,
      min: [1, 'A study session must last at least 1 minute.'],
    },
  },
  { timestamps: true }
);

// Calculate the duration automatically from the two times.
studySessionSchema.pre('validate', function setDuration() {
  if (TIME_PATTERN.test(this.startTime) && TIME_PATTERN.test(this.endTime)) {
    const difference =
      minutesFromTime(this.endTime) - minutesFromTime(this.startTime);
    if (difference > 0) this.durationMinutes = difference;
  }
});

studySessionSchema.index({ user: 1, date: 1, startTime: 1 });

const StudySession = mongoose.model('StudySession', studySessionSchema);

export default StudySession;
