import express from 'express';
import { createPost, getFeed, tipCreator, toggleLike, addComment, getPostsByUser, votePoll } from '../controllers/instagramController';
import { requireAuth } from '../middleware/auth';

const router = express.Router();

router.post('/', requireAuth, createPost);
router.get('/feed', requireAuth, getFeed);
router.get('/user/:userId', requireAuth, getPostsByUser);
router.post('/tip', requireAuth, tipCreator);
router.post('/:id/like', requireAuth, toggleLike);
router.post('/:id/comments', requireAuth, addComment);
router.post('/:id/vote', requireAuth, votePoll);

export default router;
