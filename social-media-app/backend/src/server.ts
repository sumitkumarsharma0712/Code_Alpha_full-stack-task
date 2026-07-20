import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import morgan from 'morgan';
import path from 'path';
import fs from 'fs';
import dotenv from 'dotenv';

import { prisma } from './config/db';
import { chatDb } from './config/mongo';
import authRoutes from './routes/auth';
import instagramRoutes from './routes/instagram';
import whatsappRoutes from './routes/whatsapp';
import supermoneyRoutes from './routes/supermoney';
import followRoutes from './routes/follow';
import aiRoutes from './routes/ai';
import spotifyRoutes from './routes/spotify';
import { getRoomId } from './controllers/whatsappController';

dotenv.config();

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: true,
    credentials: true
  }
});

const PORT = process.env.PORT || 5000;

// Express configurations
app.use(morgan('dev'));
app.use(cors({
  origin: true,
  credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Serve static frontend files
const frontendPath = fs.existsSync(path.join(__dirname, '../../frontend'))
  ? path.join(__dirname, '../../frontend')
  : path.join(__dirname, '../../../frontend');

app.use(express.static(frontendPath));

// Register modular API routes
app.use('/api/auth', authRoutes);
app.use('/api/posts', instagramRoutes);
app.use('/api/chat', whatsappRoutes);
app.use('/api/wallet', supermoneyRoutes);
app.use('/api/follow', followRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/spotify', spotifyRoutes);

// SPA routing fallback: serve index.html
app.get('*', (req, res) => {
  res.sendFile(path.join(frontendPath, 'public/index.html'));
});

// Socket.io WebSocket Connection Logic
io.on('connection', (socket) => {
  console.log('Socket client connected:', socket.id);

  // 1. User joins personal room on login
  socket.on('join_user', (userId: number) => {
    socket.join(`user_${userId}`);
    console.log(`Socket ${socket.id} joined personal room: user_${userId}`);
  });

  // 2. User enters specific chat room with another user
  socket.on('enter_chat', (data: { userId: number; partnerId: number }) => {
    const roomId = getRoomId(data.userId, data.partnerId);
    socket.join(roomId);
    console.log(`Socket ${socket.id} entered chat room: ${roomId}`);
  });

  // 3. User sends a chat message
  socket.on('send_message', async (data: { senderId: number; receiverId: number; text: string }) => {
    const roomId = getRoomId(data.senderId, data.receiverId);
    
    try {
      // Save to NoSQL fallback database
      const msg = await chatDb.saveMessage({
        roomId,
        senderId: data.senderId,
        receiverId: data.receiverId,
        text: data.text,
        type: 'TEXT',
        status: 'SENT'
      });

      // Relay message to chat room
      io.to(roomId).emit('new_message', msg);
      console.log(`Message relayed from User ${data.senderId} to User ${data.receiverId}`);

      // Push real-time notification alert to receiver's personal user room
      io.to(`user_${data.receiverId}`).emit('notification', {
        type: 'chat_message',
        senderUsername: `user_${data.senderId}`,
        text: `New chat from User ${data.senderId}: "${data.text.substring(0, 25)}..."`
      });

    } catch (err) {
      console.error('Socket message relay failure:', err);
    }
  });

  // 4. Typing indicator
  socket.on('typing', (data: { senderId: number; receiverId: number; isTyping: boolean }) => {
    const roomId = getRoomId(data.senderId, data.receiverId);
    socket.to(roomId).emit('typing_status', { senderId: data.senderId, isTyping: data.isTyping });
  });

  // 5. Join Group chat room
  socket.on('join_group', (groupId: number) => {
    socket.join(`group_${groupId}`);
    console.log(`Socket ${socket.id} joined group room: group_${groupId}`);
  });

  // 6. Send group message
  socket.on('send_group_message', async (data: { groupId: number; senderId: number; senderName: string; text: string }) => {
    try {
      const msg = await prisma.groupChatMessage.create({
        data: {
          groupId: data.groupId,
          senderId: data.senderId,
          senderName: data.senderName,
          text: data.text
        }
      });
      io.to(`group_${data.groupId}`).emit('group_message', msg);
    } catch (err) {
      console.error('Socket group message failure:', err);
    }
  });

  socket.on('disconnect', () => {
    console.log('Socket client disconnected:', socket.id);
  });
});

// Expose io socket server globally for routes to trigger real-time balance updates
app.set('io', io);

// Sync Prisma and boot server
async function bootApp() {
  try {
    // Generate SQLite file and sync model schemas
    await prisma.$connect();
    console.log('PostgreSQL/SQLite database synced successfully.');

    server.listen(PORT, () => {
      console.log(`Hybrid social-chat-wallet engine is running on http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error('Failed to boot application:', error);
  }
}

bootApp();
export { io };
