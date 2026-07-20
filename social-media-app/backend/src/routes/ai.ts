import express from 'express';
import { chatbotAssistant, generateCaption, translateText, moderateContent } from '../controllers/aiController';
import { requireAuth } from '../middleware/auth';

const router = express.Router();

router.post('/chatbot', requireAuth, chatbotAssistant);
router.post('/caption', requireAuth, generateCaption);
router.post('/translate', requireAuth, translateText);
router.post('/moderate', requireAuth, moderateContent);

export default router;
