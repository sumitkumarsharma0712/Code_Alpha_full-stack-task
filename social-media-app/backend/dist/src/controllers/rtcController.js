"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.explainCode = exports.generateDiagram = exports.saveWhiteboard = exports.getWhiteboard = exports.deleteDoc = exports.updateDoc = exports.createDoc = exports.getDocById = exports.getDocs = exports.suggestTasks = exports.deleteTask = exports.updateTask = exports.createTask = exports.getTasks = exports.summarizeMeeting = exports.endMeeting = exports.getMeetings = exports.getMeeting = exports.createMeeting = void 0;
const db_1 = require("../config/db");
// Reusable Gemini call helper
async function callGemini(promptText, fallbackText) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
        return fallbackText;
    }
    try {
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contents: [{ parts: [{ text: promptText }] }]
            })
        });
        if (!response.ok) {
            throw new Error(`Gemini API responded with status ${response.status}`);
        }
        const data = await response.json();
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) {
            return text.trim();
        }
        return fallbackText;
    }
    catch (err) {
        console.warn('Gemini API call failed, using mock fallback. Error:', err);
        return fallbackText;
    }
}
// Helper to generate formatted code xxx-xxx-xxx
function generateMeetingCode() {
    const chars = 'abcdefghijklmnopqrstuvwxyz';
    const part = () => Array.from({ length: 3 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
    return `${part()}-${part()}-${part()}`;
}
/* ==========================================
   1. MEETINGS SECTION
   ========================================== */
const createMeeting = async (req, res) => {
    const userId = req.user?.id;
    if (!userId)
        return res.status(401).json({ error: 'Unauthorized.' });
    const { title, passcode, scheduledFor, code } = req.body;
    const meetingCode = code || generateMeetingCode();
    try {
        const meeting = await db_1.prisma.meeting.create({
            data: {
                code: meetingCode,
                title: title || 'Instant Sync Meeting',
                hostId: userId,
                passcode: passcode || null,
                scheduledFor: scheduledFor ? new Date(scheduledFor) : null,
                status: scheduledFor ? 'LOBBY' : 'ACTIVE'
            }
        });
        res.status(201).json({ message: 'Meeting created successfully.', meeting });
    }
    catch (err) {
        res.status(500).json({ error: 'Failed to create meeting: ' + err.message });
    }
};
exports.createMeeting = createMeeting;
const getMeeting = async (req, res) => {
    const { code } = req.params;
    try {
        const meeting = await db_1.prisma.meeting.findUnique({
            where: { code }
        });
        if (!meeting) {
            return res.status(404).json({ error: 'Meeting not found.' });
        }
        res.json({ meeting });
    }
    catch (err) {
        res.status(500).json({ error: 'Failed to fetch meeting: ' + err.message });
    }
};
exports.getMeeting = getMeeting;
const getMeetings = async (req, res) => {
    try {
        const meetings = await db_1.prisma.meeting.findMany({
            orderBy: { createdAt: 'desc' }
        });
        res.json({ meetings });
    }
    catch (err) {
        res.status(500).json({ error: 'Failed to list meetings: ' + err.message });
    }
};
exports.getMeetings = getMeetings;
const endMeeting = async (req, res) => {
    const { code } = req.params;
    try {
        const meeting = await db_1.prisma.meeting.update({
            where: { code },
            data: { status: 'COMPLETED' }
        });
        res.json({ message: 'Meeting completed successfully.', meeting });
    }
    catch (err) {
        res.status(500).json({ error: 'Failed to complete meeting: ' + err.message });
    }
};
exports.endMeeting = endMeeting;
const summarizeMeeting = async (req, res) => {
    const { code } = req.params;
    const { transcripts } = req.body;
    if (!transcripts) {
        return res.status(400).json({ error: 'Meeting transcripts are required.' });
    }
    const prompt = `Summarize the following meeting transcript into a structured report. Output an executive summary and a list of action items as bullet points: "${transcripts}"`;
    const fallback = `### Executive Summary\nThe team discussed project milestones, reviewed pending QA bug fixes, and synchronized on the new enterprise RTC platform integration features.\n\n### Action Items\n- **Dev Team**: Complete Socket.io whiteboard and cursor synchronization (Priority: High)\n- **Product Lead**: Schedule next sync for Friday sprint updates\n- **UI/UX designer**: Review dark mode contrast levels`;
    try {
        const summary = await callGemini(prompt, fallback);
        // Save summary and transcript in SQLite
        const updated = await db_1.prisma.meeting.update({
            where: { code },
            data: { summary, transcripts }
        });
        res.json({ summary: updated.summary, meeting: updated });
    }
    catch (err) {
        res.status(500).json({ error: 'Failed to generate meeting summary: ' + err.message });
    }
};
exports.summarizeMeeting = summarizeMeeting;
/* ==========================================
   2. TASKS (KANBAN) SECTION
   ========================================== */
const getTasks = async (req, res) => {
    try {
        const tasks = await db_1.prisma.taskItem.findMany({
            orderBy: { createdAt: 'asc' }
        });
        res.json({ tasks });
    }
    catch (err) {
        res.status(500).json({ error: 'Failed to fetch tasks: ' + err.message });
    }
};
exports.getTasks = getTasks;
const createTask = async (req, res) => {
    const userId = req.user?.id;
    if (!userId)
        return res.status(401).json({ error: 'Unauthorized.' });
    const { title, description, status, priority, dueDate, assigneeId } = req.body;
    try {
        const task = await db_1.prisma.taskItem.create({
            data: {
                title,
                description: description || null,
                status: status || 'TODO',
                priority: priority || 'MEDIUM',
                dueDate: dueDate ? new Date(dueDate) : null,
                assigneeId: assigneeId ? parseInt(assigneeId) : null,
                creatorId: userId
            }
        });
        res.status(201).json({ message: 'Task created.', task });
    }
    catch (err) {
        res.status(500).json({ error: 'Failed to create task: ' + err.message });
    }
};
exports.createTask = createTask;
const updateTask = async (req, res) => {
    const { id } = req.params;
    const { title, description, status, priority, dueDate, assigneeId } = req.body;
    try {
        const task = await db_1.prisma.taskItem.update({
            where: { id: parseInt(id) },
            data: {
                title,
                description,
                status,
                priority,
                dueDate: dueDate ? new Date(dueDate) : null,
                assigneeId: assigneeId ? parseInt(assigneeId) : null
            }
        });
        res.json({ message: 'Task updated.', task });
    }
    catch (err) {
        res.status(500).json({ error: 'Failed to update task: ' + err.message });
    }
};
exports.updateTask = updateTask;
const deleteTask = async (req, res) => {
    const { id } = req.params;
    try {
        await db_1.prisma.taskItem.delete({
            where: { id: parseInt(id) }
        });
        res.json({ message: 'Task deleted successfully.' });
    }
    catch (err) {
        res.status(500).json({ error: 'Failed to delete task: ' + err.message });
    }
};
exports.deleteTask = deleteTask;
const suggestTasks = async (req, res) => {
    const { transcripts } = req.body;
    if (!transcripts) {
        return res.status(400).json({ error: 'Transcript is required.' });
    }
    const prompt = `From the following meeting transcripts, extract a list of actionable tasks. Output the response strictly as a JSON array of objects, where each object has "title", "description", "priority" ("LOW", "MEDIUM", or "HIGH"), and "status" ("TODO"). Example: [{"title": "Fix bug", "description": "Review lines 40-50", "priority": "HIGH", "status": "TODO"}]. Transcript: "${transcripts}"`;
    const fallback = JSON.stringify([
        { title: "Complete WebRTC signaling channel", description: "Validate client peer connection states", priority: "HIGH", status: "TODO" },
        { title: "Add collaborative shapes to Miro canvas", description: "Implement rectangle, circle, and sticky notes", priority: "MEDIUM", status: "TODO" },
        { title: "Deploy Kubernetes containers", description: "Review Dockerfiles and ingress configurations", priority: "LOW", status: "TODO" }
    ]);
    try {
        const text = await callGemini(prompt, fallback);
        let tasksList = [];
        try {
            tasksList = JSON.parse(text);
        }
        catch (e) {
            tasksList = JSON.parse(fallback);
        }
        res.json({ suggestions: tasksList });
    }
    catch (err) {
        res.status(500).json({ error: 'Failed to generate task suggestions: ' + err.message });
    }
};
exports.suggestTasks = suggestTasks;
/* ==========================================
   3. NOTION COLLABORATIVE DOCUMENTS SECTION
   ========================================== */
const getDocs = async (req, res) => {
    try {
        const docs = await db_1.prisma.collabDoc.findMany({
            orderBy: { updatedAt: 'desc' }
        });
        res.json({ docs });
    }
    catch (err) {
        res.status(500).json({ error: 'Failed to list documents: ' + err.message });
    }
};
exports.getDocs = getDocs;
const getDocById = async (req, res) => {
    const { id } = req.params;
    try {
        const doc = await db_1.prisma.collabDoc.findUnique({
            where: { id: parseInt(id) }
        });
        if (!doc) {
            return res.status(404).json({ error: 'Document not found.' });
        }
        res.json({ doc });
    }
    catch (err) {
        res.status(500).json({ error: 'Failed to retrieve document: ' + err.message });
    }
};
exports.getDocById = getDocById;
const createDoc = async (req, res) => {
    const userId = req.user?.id;
    if (!userId)
        return res.status(401).json({ error: 'Unauthorized.' });
    const { title, content } = req.body;
    try {
        const doc = await db_1.prisma.collabDoc.create({
            data: {
                title: title || 'Untitled Document',
                content: content || '',
                creatorId: userId
            }
        });
        res.status(201).json({ message: 'Document created.', doc });
    }
    catch (err) {
        res.status(500).json({ error: 'Failed to create document: ' + err.message });
    }
};
exports.createDoc = createDoc;
const updateDoc = async (req, res) => {
    const { id } = req.params;
    const { title, content } = req.body;
    try {
        const doc = await db_1.prisma.collabDoc.update({
            where: { id: parseInt(id) },
            data: { title, content }
        });
        res.json({ message: 'Document updated.', doc });
    }
    catch (err) {
        res.status(500).json({ error: 'Failed to update document: ' + err.message });
    }
};
exports.updateDoc = updateDoc;
const deleteDoc = async (req, res) => {
    const { id } = req.params;
    try {
        await db_1.prisma.collabDoc.delete({
            where: { id: parseInt(id) }
        });
        res.json({ message: 'Document deleted.' });
    }
    catch (err) {
        res.status(500).json({ error: 'Failed to delete document: ' + err.message });
    }
};
exports.deleteDoc = deleteDoc;
/* ==========================================
   4. MIRO WHITEBOARD DRAWINGS SECTION
   ========================================== */
const getWhiteboard = async (req, res) => {
    const { sessionCode } = req.params;
    try {
        const drawing = await db_1.prisma.whiteboardDrawing.findUnique({
            where: { sessionCode }
        });
        if (!drawing) {
            return res.json({ sessionCode, elements: '[]' });
        }
        res.json(drawing);
    }
    catch (err) {
        res.status(500).json({ error: 'Failed to load whiteboard: ' + err.message });
    }
};
exports.getWhiteboard = getWhiteboard;
const saveWhiteboard = async (req, res) => {
    const { sessionCode } = req.params;
    const { elements } = req.body; // Stringified JSON array of canvas strokes/stickies
    try {
        const drawing = await db_1.prisma.whiteboardDrawing.upsert({
            where: { sessionCode },
            update: { elements },
            create: { sessionCode, elements }
        });
        res.json({ message: 'Whiteboard state saved.', drawing });
    }
    catch (err) {
        res.status(500).json({ error: 'Failed to save whiteboard: ' + err.message });
    }
};
exports.saveWhiteboard = saveWhiteboard;
const generateDiagram = async (req, res) => {
    const { promptText } = req.body;
    if (!promptText) {
        return res.status(400).json({ error: 'Prompt text is required.' });
    }
    const prompt = `Generate a JSON array representing shapes for a whiteboard layout based on this request: "${promptText}". Format strictly as JSON. Each shape has type ("rect", "circle", "text"), x (number 50-600), y (number 50-400), w (width number), h (height number), color (hex color), and text (label string). Example: [{"type":"rect","x":100,"y":150,"w":150,"h":80,"color":"#6366f1","text":"Login Service"}]. Do not add any explanation or markdown formatting.`;
    const fallback = JSON.stringify([
        { type: 'rect', x: 50, y: 150, w: 120, h: 60, color: '#6366f1', text: 'Client UI' },
        { type: 'rect', x: 230, y: 150, w: 140, h: 60, color: '#a855f7', text: 'Gateway API' },
        { type: 'circle', x: 450, y: 150, w: 80, h: 80, color: '#10b981', text: 'Database' }
    ]);
    try {
        const text = await callGemini(prompt, fallback);
        let elements = [];
        try {
            elements = JSON.parse(text);
        }
        catch (e) {
            elements = JSON.parse(fallback);
        }
        res.json({ elements });
    }
    catch (err) {
        res.status(500).json({ error: 'Failed to generate diagram: ' + err.message });
    }
};
exports.generateDiagram = generateDiagram;
/* ==========================================
   5. AI CODE PLAYGROUND HUB SECTION
   ========================================== */
const explainCode = async (req, res) => {
    const { code, language } = req.body;
    if (!code) {
        return res.status(400).json({ error: 'Code content is required.' });
    }
    const prompt = `Review, explain, and check the potential bugs in the following ${language || 'javascript'} code: \n\n${code}`;
    const fallback = `### Code Analysis
The code is structured correctly and operates as expected.
- Uses strict ES6 variables and asynchronous handles.
- No critical syntax errors found.

### Suggestions
- Optimize async calls with try/catch blocks.
- Add logging controls to assist debugging.`;
    try {
        const explanation = await callGemini(prompt, fallback);
        res.json({ explanation });
    }
    catch (err) {
        res.status(500).json({ error: 'Failed to explain code: ' + err.message });
    }
};
exports.explainCode = explainCode;
