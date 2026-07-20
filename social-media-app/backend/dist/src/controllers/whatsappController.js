"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.postGroupMessage = exports.getGroupHistory = exports.createGroupChat = exports.getGroupChats = exports.getStatuses = exports.createStatus = exports.getChatHistory = exports.getContacts = exports.getRoomId = void 0;
const db_1 = require("../config/db");
const mongo_1 = require("../config/mongo");
// Helper to construct composite chat roomId consistently
const getRoomId = (userId1, userId2) => {
    const ids = [userId1, userId2].sort((a, b) => a - b);
    return `room_${ids[0]}_${ids[1]}`;
};
exports.getRoomId = getRoomId;
// GET /api/chat/contacts - Retrieve contacts list (other registered users)
const getContacts = async (req, res) => {
    const userId = req.user?.id;
    if (!userId)
        return res.status(401).json({ error: 'Unauthorized.' });
    try {
        const contacts = await db_1.prisma.user.findMany({
            where: {
                id: { not: userId }
            },
            select: {
                id: true,
                username: true,
                avatarUrl: true,
                verified: true,
                isPremium: true
            }
        });
        res.json({ contacts });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to fetch contacts: ' + error.message });
    }
};
exports.getContacts = getContacts;
// GET /api/chat/history/:partnerId - Retrieve chat history from SQLite (Prisma)
const getChatHistory = async (req, res) => {
    const userId = req.user?.id;
    const partnerId = parseInt(req.params.partnerId);
    if (!userId)
        return res.status(401).json({ error: 'Unauthorized.' });
    if (!partnerId)
        return res.status(400).json({ error: 'Partner ID is required.' });
    try {
        const roomId = (0, exports.getRoomId)(userId, partnerId);
        // Mark incoming messages as READ when user opens the history
        await db_1.prisma.chatMessage.updateMany({
            where: {
                roomId,
                receiverId: userId,
                status: { not: 'READ' }
            },
            data: { status: 'READ' }
        });
        const messages = await mongo_1.chatDb.getChatHistory(roomId);
        res.json({ messages });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to retrieve messages: ' + error.message });
    }
};
exports.getChatHistory = getChatHistory;
// POST /api/status - Disappearing story creation (valid for 24h)
const createStatus = async (req, res) => {
    const userId = req.user?.id;
    const { mediaUrl, caption } = req.body;
    if (!userId || !req.user)
        return res.status(401).json({ error: 'Unauthorized.' });
    if (!mediaUrl)
        return res.status(400).json({ error: 'Media URL is required.' });
    try {
        const newStatus = await mongo_1.chatDb.saveStatus({
            userId,
            username: req.user.username,
            mediaUrl,
            caption: caption || ''
        });
        res.status(201).json(newStatus);
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to post status: ' + error.message });
    }
};
exports.createStatus = createStatus;
// GET /api/chat/status - Retrieve unexpired statuses (filtered by 24h limit)
const getStatuses = async (req, res) => {
    const userId = req.user?.id;
    if (!userId)
        return res.status(401).json({ error: 'Unauthorized.' });
    try {
        const activeStatuses = await mongo_1.chatDb.getActiveStatuses();
        res.json({ statuses: activeStatuses });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to load statuses: ' + error.message });
    }
};
exports.getStatuses = getStatuses;
// GET /api/chat/groups - List all user groups
const getGroupChats = async (req, res) => {
    const userId = req.user?.id;
    if (!userId)
        return res.status(401).json({ error: 'Unauthorized.' });
    try {
        const groups = await db_1.prisma.groupChat.findMany({
            orderBy: { createdAt: 'desc' }
        });
        // Filter groups where current user is a member
        const userGroups = groups.filter(g => {
            const members = g.membersList.split(',');
            return members.includes(String(userId));
        });
        res.json({ groups: userGroups });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
};
exports.getGroupChats = getGroupChats;
// POST /api/chat/groups - Create a group or channel
const createGroupChat = async (req, res) => {
    const userId = req.user?.id;
    const { name, description, isChannel, memberIds } = req.body;
    if (!userId)
        return res.status(401).json({ error: 'Unauthorized.' });
    if (!name)
        return res.status(400).json({ error: 'Group name is required.' });
    try {
        const members = Array.isArray(memberIds) ? memberIds : [];
        if (!members.includes(userId)) {
            members.push(userId);
        }
        const membersListStr = members.join(',');
        const group = await db_1.prisma.groupChat.create({
            data: {
                name,
                description: description || '',
                creatorId: userId,
                membersList: membersListStr,
                isChannel: !!isChannel,
                avatarUrl: `https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(name)}`
            }
        });
        res.status(201).json({ success: true, group });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
};
exports.createGroupChat = createGroupChat;
// GET /api/chat/groups/:id/history - Get group messages history
const getGroupHistory = async (req, res) => {
    const groupId = parseInt(req.params.id);
    try {
        const messages = await db_1.prisma.groupChatMessage.findMany({
            where: { groupId },
            orderBy: { createdAt: 'asc' }
        });
        res.json({ messages });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
};
exports.getGroupHistory = getGroupHistory;
// POST /api/chat/groups/:id/message - Post message to group
const postGroupMessage = async (req, res) => {
    const userId = req.user?.id;
    const groupId = parseInt(req.params.id);
    const { text } = req.body;
    if (!userId)
        return res.status(401).json({ error: 'Unauthorized.' });
    if (!text)
        return res.status(400).json({ error: 'Message text is required.' });
    try {
        const group = await db_1.prisma.groupChat.findUnique({ where: { id: groupId } });
        if (!group)
            return res.status(404).json({ error: 'Group chat not found.' });
        // If channel, check if sender is creator
        if (group.isChannel && group.creatorId !== userId) {
            return res.status(403).json({ error: 'Only admins can post in announcement channels.' });
        }
        const message = await db_1.prisma.groupChatMessage.create({
            data: {
                groupId,
                senderId: userId,
                senderName: req.user?.username || 'user',
                text
            }
        });
        // Relay group message via Sockets
        const io = req.app.get('io');
        if (io) {
            io.to(`group_${groupId}`).emit('group_message', message);
        }
        res.status(201).json({ success: true, message });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
};
exports.postGroupMessage = postGroupMessage;
