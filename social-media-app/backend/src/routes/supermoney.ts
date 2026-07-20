import express from 'express';
import { transferMoney, getStatement, buyPremium, buyGiftCard } from '../controllers/supermoneyController';
import { requireAuth } from '../middleware/auth';

const router = express.Router();

router.post('/transfer', requireAuth, transferMoney);
router.get('/statement', requireAuth, getStatement);
router.post('/premium', requireAuth, buyPremium);
router.post('/giftcard', requireAuth, buyGiftCard);

export default router;
