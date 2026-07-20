import express from 'express';
import { register, login, logout, getMe, refresh, updateProfile } from '../controllers/authController';
import { requireAuth } from '../middleware/auth';

const router = express.Router();

router.post('/register', register);
router.post('/login', login);
router.post('/logout', logout);
router.post('/refresh', refresh);
router.get('/me', requireAuth, getMe);
router.post('/profile', requireAuth, updateProfile);

export default router;
