"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.chatDb = void 0;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const db_1 = require("./db");
const SERVICES_DIR = path_1.default.join(__dirname, '../services');
const STATUSES_FILE = path_1.default.join(STATUSES_FILE_DIR(), 'statuses_db.json');
function STATUSES_FILE_DIR() {
    if (!fs_1.default.existsSync(SERVICES_DIR)) {
        fs_1.default.mkdirSync(SERVICES_DIR, { recursive: true });
    }
    return SERVICES_DIR;
}
// Ensure statuses storage file exists
function initFallbackStorage() {
    if (!fs_1.default.existsSync(STATUSES_FILE)) {
        fs_1.default.writeFileSync(STATUSES_FILE, JSON.stringify([]));
    }
}
initFallbackStorage();
exports.chatDb = {
    // Save private WhatsApp chat message to SQL via Prisma
    async saveMessage(msg) {
        try {
            const typeStr = msg.type || 'TEXT';
            const statusStr = msg.status || 'SENT';
            const record = await db_1.prisma.chatMessage.create({
                data: {
                    roomId: msg.roomId,
                    senderId: msg.senderId,
                    receiverId: msg.receiverId,
                    text: msg.text,
                    type: typeStr,
                    mediaUrl: msg.mediaUrl || null,
                    status: statusStr
                }
            });
            return {
                roomId: record.roomId,
                senderId: record.senderId,
                receiverId: record.receiverId,
                text: record.text,
                type: record.type,
                mediaUrl: record.mediaUrl,
                status: record.status,
                timestamp: record.createdAt.toISOString()
            };
        }
        catch (err) {
            console.error('Failed to save message to Prisma DB:', err);
            // Fallback
            return {
                ...msg,
                timestamp: new Date().toISOString()
            };
        }
    },
    // Retrieve chat history between two users from Prisma (filtering out expired disappearing messages)
    async getChatHistory(roomId) {
        try {
            const messages = await db_1.prisma.chatMessage.findMany({
                where: {
                    roomId,
                    OR: [
                        { disappearsAt: null },
                        { disappearsAt: { gt: new Date() } }
                    ]
                },
                orderBy: { createdAt: 'asc' }
            });
            return messages.map(m => ({
                roomId: m.roomId,
                senderId: m.senderId,
                receiverId: m.receiverId,
                text: m.text,
                type: m.type,
                mediaUrl: m.mediaUrl,
                status: m.status,
                timestamp: m.createdAt.toISOString()
            }));
        }
        catch (err) {
            console.error('Failed to read messages history from Prisma:', err);
            return [];
        }
    },
    // Save WhatsApp disappearing status story
    async saveStatus(status) {
        const newStatus = {
            ...status,
            createdAt: new Date().toISOString()
        };
        try {
            const current = JSON.parse(fs_1.default.readFileSync(STATUSES_FILE, 'utf-8'));
            current.push(newStatus);
            fs_1.default.writeFileSync(STATUSES_FILE, JSON.stringify(current, null, 2));
            return newStatus;
        }
        catch (err) {
            console.error('Failed to save status story:', err);
            return newStatus;
        }
    },
    // Get active WhatsApp status stories (filtered by 24h expiration limit)
    async getActiveStatuses() {
        try {
            const all = JSON.parse(fs_1.default.readFileSync(STATUSES_FILE, 'utf-8'));
            const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
            return all.filter(s => new Date(s.createdAt).getTime() > oneDayAgo);
        }
        catch (err) {
            console.error('Failed to fetch status stories:', err);
            return [];
        }
    }
};
