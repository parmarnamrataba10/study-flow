import mongoose from 'mongoose';

const noteSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Note title is required.'],
      trim: true,
      maxlength: [120, 'Note title cannot be longer than 120 characters.'],
    },
    content: {
      type: String,
      required: [true, 'Note content is required.'],
      trim: true,
      maxlength: [5000, 'Note content cannot be longer than 5000 characters.'],
    },
  },
  { timestamps: true }
);

noteSchema.index({ user: 1, updatedAt: -1 });

const Note = mongoose.model('Note', noteSchema);

export default Note;
