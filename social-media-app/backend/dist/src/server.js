"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.io = void 0;
const express_1 = __importDefault(require("express"));
const http_1 = __importDefault(require("http"));
const socket_io_1 = require("socket.io");
const cookie_parser_1 = __importDefault(require("cookie-parser"));
const cors_1 = __importDefault(require("cors"));
const morgan_1 = __importDefault(require("morgan"));
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
const dotenv_1 = __importDefault(require("dotenv"));
const db_1 = require("./config/db");
const mongo_1 = require("./config/mongo");
const auth_1 = __importDefault(require("./routes/auth"));
const instagram_1 = __importDefault(require("./routes/instagram"));
const whatsapp_1 = __importDefault(require("./routes/whatsapp"));
const supermoney_1 = __importDefault(require("./routes/supermoney"));
const follow_1 = __importDefault(require("./routes/follow"));
const ai_1 = __importDefault(require("./routes/ai"));
const spotify_1 = __importDefault(require("./routes/spotify"));
const rtc_1 = __importDefault(require("./routes/rtc"));
const whatsappController_1 = require("./controllers/whatsappController");
dotenv_1.default.config();
const app = (0, express_1.default)();
const server = http_1.default.createServer(app);
const io = new socket_io_1.Server(server, {
    cors: {
        origin: true,
        credentials: true
    }
});
exports.io = io;
const PORT = process.env.PORT || 5000;
// Express configurations
app.use((0, morgan_1.default)('dev'));
app.use((0, cors_1.default)({
    origin: true,
    credentials: true
}));
app.use(express_1.default.json());
app.use(express_1.default.urlencoded({ extended: true }));
app.use((0, cookie_parser_1.default)());
// Serve static frontend files
const frontendPath = fs_1.default.existsSync(path_1.default.join(__dirname, '../../frontend'))
    ? path_1.default.join(__dirname, '../../frontend')
    : path_1.default.join(__dirname, '../../../frontend');
app.use(express_1.default.static(frontendPath));
// Register modular API routes
app.use('/api/auth', auth_1.default);
app.use('/api/posts', instagram_1.default);
app.use('/api/chat', whatsapp_1.default);
app.use('/api/wallet', supermoney_1.default);
app.use('/api/follow', follow_1.default);
app.use('/api/ai', ai_1.default);
app.use('/api/spotify', spotify_1.default);
app.use('/api/rtc', rtc_1.default);
// SPA routing fallback: serve index.html
app.get('*', (req, res) => {
    res.sendFile(path_1.default.join(frontendPath, 'public/index.html'));
});
// Socket.io WebSocket Connection Logic
io.on('connection', (socket) => {
    console.log('Socket client connected:', socket.id);
    // 1. User joins personal room on login
    socket.on('join_user', (userId) => {
        socket.join(`user_${userId}`);
        console.log(`Socket ${socket.id} joined personal room: user_${userId}`);
    });
    // 2. User enters specific chat room with another user
    socket.on('enter_chat', (data) => {
        const roomId = (0, whatsappController_1.getRoomId)(data.userId, data.partnerId);
        socket.join(roomId);
        console.log(`Socket ${socket.id} entered chat room: ${roomId}`);
    });
    // 3. User sends a chat message
    socket.on('send_message', async (data) => {
        const roomId = (0, whatsappController_1.getRoomId)(data.senderId, data.receiverId);
        try {
            // Save to NoSQL fallback database
            const msg = await mongo_1.chatDb.saveMessage({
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
        }
        catch (err) {
            console.error('Socket message relay failure:', err);
        }
    });
    // 4. Typing indicator
    socket.on('typing', (data) => {
        const roomId = (0, whatsappController_1.getRoomId)(data.senderId, data.receiverId);
        socket.to(roomId).emit('typing_status', { senderId: data.senderId, isTyping: data.isTyping });
    });
    // 5. Join Group chat room
    socket.on('join_group', (groupId) => {
        socket.join(`group_${groupId}`);
        console.log(`Socket ${socket.id} joined group room: group_${groupId}`);
    });
    // 6. Send group message
    socket.on('send_group_message', async (data) => {
        try {
            const msg = await db_1.prisma.groupChatMessage.create({
                data: {
                    groupId: data.groupId,
                    senderId: data.senderId,
                    senderName: data.senderName,
                    text: data.text
                }
            });
            io.to(`group_${data.groupId}`).emit('group_message', msg);
        }
        catch (err) {
            console.error('Socket group message failure:', err);
        }
    });
    // ==========================================
    // RTC Platform Socket Handlers
    // ==========================================
    // A. Join video call room
    socket.on('join_call', (data) => {
        socket.join(`call_${data.meetingCode}`);
        console.log(`Socket ${socket.id} joined call room: call_${data.meetingCode}`);
        socket.to(`call_${data.meetingCode}`).emit('user_joined_call', {
            socketId: socket.id,
            userId: data.userId,
            username: data.username
        });
    });
    // B. Relay WebRTC peer connection signaling messages
    socket.on('meeting_signal', (data) => {
        io.to(data.targetSocketId).emit('meeting_signal', {
            senderSocketId: socket.id,
            signal: data.signal,
            senderId: data.senderId,
            senderName: data.senderName
        });
    });
    // C. Emojis and reactions in call
    socket.on('send_call_reaction', (data) => {
        io.to(`call_${data.meetingCode}`).emit('call_reaction', data);
    });
    // D. Raise hand toggle
    socket.on('raise_hand', (data) => {
        io.to(`call_${data.meetingCode}`).emit('user_hand_raised', data);
    });
    // E. Admit user from waiting room
    socket.on('admit_user', (data) => {
        io.to(`call_${data.meetingCode}`).emit('user_admitted', data);
    });
    // F. Whiteboard draw strokes synchronization
    socket.on('join_board', (sessionCode) => {
        socket.join(`board_${sessionCode}`);
        console.log(`Socket ${socket.id} joined whiteboard room: board_${sessionCode}`);
    });
    socket.on('draw_element', (data) => {
        socket.to(`board_${data.sessionCode}`).emit('draw_element', data.element);
    });
    socket.on('clear_board', (data) => {
        socket.to(`board_${data.sessionCode}`).emit('clear_board');
    });
    // G. Live cursor tracking for whiteboard/docs
    socket.on('cursor_move', (data) => {
        socket.to(`board_${data.sessionCode}`).emit('cursor_move', {
            username: data.username,
            x: data.x,
            y: data.y,
            socketId: socket.id
        });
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
        await db_1.prisma.$connect();
        console.log('PostgreSQL/SQLite database synced successfully.');
        server.listen(PORT, () => {
            console.log(`Hybrid social-chat-wallet engine is running on http://localhost:${PORT}`);
        });
    }
    catch (error) {
        console.error('Failed to boot application:', error);
    }
}
bootApp();
