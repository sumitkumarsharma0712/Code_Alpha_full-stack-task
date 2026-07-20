"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buyGiftCard = exports.buyPremium = exports.getStatement = exports.transferMoney = void 0;
const db_1 = require("../config/db");
// POST /api/wallet/transfer - Peer-to-peer wallet money transfer via username + Paytm cashback & coins
const transferMoney = async (req, res) => {
    const senderId = req.user?.id;
    const { receiverUsername, amount } = req.body;
    if (!senderId)
        return res.status(401).json({ error: 'Unauthorized.' });
    if (!receiverUsername || !amount || amount <= 0) {
        return res.status(400).json({ error: 'Invalid receiver username or amount.' });
    }
    try {
        // 1. Fetch receiver
        const receiver = await db_1.prisma.user.findUnique({
            where: { username: receiverUsername.trim() }
        });
        if (!receiver) {
            return res.status(404).json({ error: 'Receiver username not found.' });
        }
        if (receiver.id === senderId) {
            return res.status(400).json({ error: 'You cannot transfer money to yourself.' });
        }
        // Calculate rewards (e.g. 5% cashback if transfer > $10)
        const cashback = amount >= 10.0 ? parseFloat((amount * 0.05).toFixed(2)) : 0.0;
        const bonusCoins = amount >= 10.0 ? 5 : 0;
        const bonusPoints = amount >= 10.0 ? 10 : 0;
        // 2. Run Serializable database transaction to prevent double spending
        const result = await db_1.prisma.$transaction(async (tx) => {
            // Fetch sender with locking
            const sender = await tx.user.findUnique({ where: { id: senderId } });
            if (!sender || sender.walletBalance < amount) {
                throw new Error('Insufficient wallet balance to complete transfer.');
            }
            // Deduct sender balance (net transfer)
            // If there's cashback, credit it back to sender balance, increment coins & reward points!
            const updatedSender = await tx.user.update({
                where: { id: senderId },
                data: {
                    walletBalance: { decrement: amount - cashback },
                    coins: { increment: bonusCoins },
                    rewardPoints: { increment: bonusPoints }
                }
            });
            // Credit receiver balance
            await tx.user.update({
                where: { id: receiver.id },
                data: { walletBalance: { increment: amount } }
            });
            // Create ledger entry for the main transfer
            const log = await tx.walletTransaction.create({
                data: {
                    senderId,
                    receiverId: receiver.id,
                    amount,
                    type: 'P2P_TRANSFER',
                    status: 'SUCCESS'
                }
            });
            // Create notification for receiver
            await tx.notification.create({
                data: {
                    userId: receiver.id,
                    senderId,
                    senderName: req.user?.username || 'user',
                    type: 'PAYMENT',
                    text: `sent you $${amount.toFixed(2)} via Supermoney.`
                }
            });
            return { updatedSender, log };
        }, {
            isolationLevel: 'Serializable'
        });
        const io = req.app.get('io');
        if (io) {
            // Emit live updates to recipient
            io.to(`user_${receiver.id}`).emit('notification', {
                type: 'wallet_transfer',
                text: `You received $${amount.toFixed(2)} from @${req.user?.username || 'user'}!`
            });
        }
        let successMsg = `Successfully transferred $${amount.toFixed(2)} to @${receiverUsername}.`;
        if (cashback > 0) {
            successMsg += ` You earned $${cashback.toFixed(2)} cashback and ${bonusCoins} coins!`;
        }
        res.json({
            message: successMsg,
            newBalance: result.updatedSender.walletBalance,
            coins: result.updatedSender.coins,
            rewardPoints: result.updatedSender.rewardPoints,
            transactionId: result.log.id
        });
    }
    catch (error) {
        res.status(400).json({ error: error.message || 'Transaction transfer failed.' });
    }
};
exports.transferMoney = transferMoney;
// GET /api/wallet/statement - Get transaction ledger statements list
const getStatement = async (req, res) => {
    const userId = req.user?.id;
    if (!userId)
        return res.status(401).json({ error: 'Unauthorized.' });
    try {
        const statement = await db_1.prisma.walletTransaction.findMany({
            where: {
                OR: [
                    { senderId: userId },
                    { receiverId: userId }
                ]
            },
            orderBy: { createdAt: 'desc' },
            include: {
                sender: {
                    select: { id: true, username: true }
                },
                receiver: {
                    select: { id: true, username: true }
                }
            }
        });
        res.json({ statement });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to load statements: ' + error.message });
    }
};
exports.getStatement = getStatement;
// POST /api/wallet/premium - Upgrade user to premium profile
const buyPremium = async (req, res) => {
    const userId = req.user?.id;
    if (!userId)
        return res.status(401).json({ error: 'Unauthorized.' });
    const premiumCost = 9.99;
    try {
        const result = await db_1.prisma.$transaction(async (tx) => {
            const user = await tx.user.findUnique({ where: { id: userId } });
            if (!user)
                throw new Error('User not found.');
            if (user.isPremium)
                throw new Error('You are already a premium member.');
            if (user.walletBalance < premiumCost) {
                throw new Error('Insufficient wallet balance to upgrade. Cost: $9.99');
            }
            // Deduct balance and set isPremium
            const updatedUser = await tx.user.update({
                where: { id: userId },
                data: {
                    walletBalance: { decrement: premiumCost },
                    isPremium: true,
                    coins: { increment: 50 } // Bonus coins for premium upgrade
                }
            });
            // Create transaction (Receiver ID 1 simulates the platform vault)
            await tx.walletTransaction.create({
                data: {
                    senderId: userId,
                    receiverId: 1, // Vault account ID
                    amount: premiumCost,
                    type: 'PREMIUM_SUB',
                    status: 'SUCCESS'
                }
            });
            return updatedUser;
        });
        res.json({
            message: 'Congratulations! You are now a premium member of SocialVerse AI.',
            user: {
                isPremium: result.isPremium,
                walletBalance: result.walletBalance,
                coins: result.coins
            }
        });
    }
    catch (error) {
        res.status(400).json({ error: error.message });
    }
};
exports.buyPremium = buyPremium;
// POST /api/wallet/giftcard - Secure digital gift card purchase
const buyGiftCard = async (req, res) => {
    const senderId = req.user?.id;
    const { receiverUsername, amount } = req.body;
    if (!senderId)
        return res.status(401).json({ error: 'Unauthorized.' });
    if (!receiverUsername || !amount || amount <= 0) {
        return res.status(400).json({ error: 'Invalid recipient or gift card value.' });
    }
    try {
        const receiver = await db_1.prisma.user.findUnique({ where: { username: receiverUsername } });
        if (!receiver)
            return res.status(404).json({ error: 'Recipient username not found.' });
        const result = await db_1.prisma.$transaction(async (tx) => {
            const sender = await tx.user.findUnique({ where: { id: senderId } });
            if (!sender || sender.walletBalance < amount) {
                throw new Error('Insufficient wallet balance to buy gift card.');
            }
            // Deduct sender
            const updatedSender = await tx.user.update({
                where: { id: senderId },
                data: { walletBalance: { decrement: amount } }
            });
            // Credit receiver
            await tx.user.update({
                where: { id: receiver.id },
                data: {
                    walletBalance: { increment: amount },
                    coins: { increment: 20 } // Bonus coins for recipient
                }
            });
            // Create ledger logs
            const log = await tx.walletTransaction.create({
                data: {
                    senderId,
                    receiverId: receiver.id,
                    amount,
                    type: 'GIFT_CARD',
                    status: 'SUCCESS'
                }
            });
            // Create notification
            await tx.notification.create({
                data: {
                    userId: receiver.id,
                    senderId,
                    senderName: req.user?.username || 'user',
                    type: 'PAYMENT',
                    text: `sent you a $${amount.toFixed(2)} Digital Gift Card! 🎁`
                }
            });
            return { updatedSender, log };
        });
        const io = req.app.get('io');
        if (io) {
            io.to(`user_${receiver.id}`).emit('notification', {
                type: 'gift_card',
                text: `You received a $${amount.toFixed(2)} digital gift card from @${req.user?.username || 'user'}! 🎁`
            });
        }
        res.json({
            message: `Gift card of $${amount.toFixed(2)} sent successfully to @${receiverUsername}.`,
            newBalance: result.updatedSender.walletBalance
        });
    }
    catch (error) {
        res.status(400).json({ error: error.message });
    }
};
exports.buyGiftCard = buyGiftCard;
