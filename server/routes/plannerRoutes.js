import { Router } from 'express';
import {
  createSession,
  deleteSession,
  getSession,
  getSessions,
  updateSession,
} from '../controllers/plannerController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = Router();

router.use(protect);

router.route('/').get(getSessions).post(createSession);
router
  .route('/:id')
  .get(getSession)
  .put(updateSession)
  .delete(deleteSession);

export default router;
