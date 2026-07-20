import express from 'express';
import { followUser, unfollowUser, getProfileDetails, getSuggestedUsers } from '../controllers/followController';
import { requireAuth } from '../middleware/auth';

const router = express.Router();

router.get('/suggestions', requireAuth, getSuggestedUsers);
router.get('/profile/:userId', requireAuth, getProfileDetails);
router.post('/:id', requireAuth, followUser);
router.delete('/:id', requireAuth, unfollowUser);

export default router;
