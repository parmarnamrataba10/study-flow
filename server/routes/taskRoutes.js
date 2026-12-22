import { Router } from 'express';
import {
  createTask,
  deleteTask,
  getTask,
  getTasks,
  toggleTask,
  updateTask,
} from '../controllers/taskController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = Router();

// Every task route requires a logged-in user.
router.use(protect);

router.route('/').get(getTasks).post(createTask);
router.patch('/:id/toggle', toggleTask);
router.route('/:id').get(getTask).put(updateTask).delete(deleteTask);

export default router;
