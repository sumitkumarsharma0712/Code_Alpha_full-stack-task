import fs from 'fs';
import path from 'path';
import { prisma } from './db';

export interface ChatMessage {
  roomId: string;
  senderId: number;
  receiverId: number;
  text: string;
  type: 'TEXT' | 'IMAGE' | 'VIDEO' | 'DOCUMENT' | 'LOCATION' | 'CONTACT' | 'AUDIO';
  mediaUrl?: string;
  status: 'SENT' | 'DELIVERED' | 'READ';
  timestamp: string;
}

export interface UserStatus {
  userId: number;
  username: string;
  mediaUrl: string;
  caption: string;
  createdAt: string;
}

const SERVICES_DIR = path.join(__dirname, '../services');
const STATUSES_FILE = path.join(STATUSES_FILE_DIR(), 'statuses_db.json');

function STATUSES_FILE_DIR() {
  if (!fs.existsSync(SERVICES_DIR)) {
    fs.mkdirSync(SERVICES_DIR, { recursive: true });
  }
  return SERVICES_DIR;
}

// Ensure statuses storage file exists
function initFallbackStorage() {
  if (!fs.existsSync(STATUSES_FILE)) {
    fs.writeFileSync(STATUSES_FILE, JSON.stringify([]));
  }
}
initFallbackStorage();

export const chatDb = {
  // Save private WhatsApp chat message to SQL via Prisma
  async saveMessage(msg: Omit<ChatMessage, 'timestamp'>): Promise<any> {
    try {
      const typeStr = msg.type || 'TEXT';
      const statusStr = msg.status || 'SENT';

      const record = await prisma.chatMessage.create({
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
    } catch (err) {
      console.error('Failed to save message to Prisma DB:', err);
      // Fallback
      return {
        ...msg,
        timestamp: new Date().toISOString()
      };
    }
  },

  // Retrieve chat history between two users from Prisma (filtering out expired disappearing messages)
  async getChatHistory(roomId: string): Promise<any[]> {
    try {
      const messages = await prisma.chatMessage.findMany({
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
    } catch (err) {
      console.error('Failed to read messages history from Prisma:', err);
      return [];
    }
  },

  // Save WhatsApp disappearing status story
  async saveStatus(status: Omit<UserStatus, 'createdAt'>): Promise<UserStatus> {
    const newStatus: UserStatus = {
      ...status,
      createdAt: new Date().toISOString()
    };

    try {
      const current = JSON.parse(fs.readFileSync(STATUSES_FILE, 'utf-8'));
      current.push(newStatus);
      fs.writeFileSync(STATUSES_FILE, JSON.stringify(current, null, 2));
      return newStatus;
    } catch (err) {
      console.error('Failed to save status story:', err);
      return newStatus;
    }
  },

  // Get active WhatsApp status stories (filtered by 24h expiration limit)
  async getActiveStatuses(): Promise<UserStatus[]> {
    try {
      const all: UserStatus[] = JSON.parse(fs.readFileSync(STATUSES_FILE, 'utf-8'));
      const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
      return all.filter(s => new Date(s.createdAt).getTime() > oneDayAgo);
    } catch (err) {
      console.error('Failed to fetch status stories:', err);
      return [];
    }
  }
};
