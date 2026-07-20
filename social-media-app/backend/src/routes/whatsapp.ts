import express from 'express';
import { getContacts, getChatHistory, createStatus, getStatuses, getGroupChats, createGroupChat, getGroupHistory, postGroupMessage } from '../controllers/whatsappController';
import { requireAuth } from '../middleware/auth';

const router = express.Router();

router.get('/contacts', requireAuth, getContacts);
router.get('/history/:partnerId', requireAuth, getChatHistory);
router.post('/status', requireAuth, createStatus);
router.get('/status', requireAuth, getStatuses);

// Discord/WhatsApp Group Chats
router.get('/groups', requireAuth, getGroupChats);
router.post('/groups', requireAuth, createGroupChat);
router.get('/groups/:id/history', requireAuth, getGroupHistory);
router.post('/groups/:id/message', requireAuth, postGroupMessage);

export default router;
