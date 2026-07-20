"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const auth_1 = require("../middleware/auth");
const rtcController_1 = require("../controllers/rtcController");
const router = express_1.default.Router();
// Meeting Routes
router.post('/meetings', auth_1.requireAuth, rtcController_1.createMeeting);
router.get('/meetings', auth_1.requireAuth, rtcController_1.getMeetings);
router.get('/meetings/:code', auth_1.requireAuth, rtcController_1.getMeeting);
router.put('/meetings/:code/end', auth_1.requireAuth, rtcController_1.endMeeting);
router.post('/meetings/:code/summarize', auth_1.requireAuth, rtcController_1.summarizeMeeting);
// Task Routes (Kanban)
router.get('/tasks', auth_1.requireAuth, rtcController_1.getTasks);
router.post('/tasks', auth_1.requireAuth, rtcController_1.createTask);
router.put('/tasks/:id', auth_1.requireAuth, rtcController_1.updateTask);
router.delete('/tasks/:id', auth_1.requireAuth, rtcController_1.deleteTask);
router.post('/tasks/suggest', auth_1.requireAuth, rtcController_1.suggestTasks);
// Collaborative Docs Routes (Notion)
router.get('/docs', auth_1.requireAuth, rtcController_1.getDocs);
router.get('/docs/:id', auth_1.requireAuth, rtcController_1.getDocById);
router.post('/docs', auth_1.requireAuth, rtcController_1.createDoc);
router.put('/docs/:id', auth_1.requireAuth, rtcController_1.updateDoc);
router.delete('/docs/:id', auth_1.requireAuth, rtcController_1.deleteDoc);
// Whiteboard Routes (Miro)
router.get('/whiteboards/:sessionCode', auth_1.requireAuth, rtcController_1.getWhiteboard);
router.post('/whiteboards/:sessionCode', auth_1.requireAuth, rtcController_1.saveWhiteboard);
router.post('/whiteboards/generate-diagram', auth_1.requireAuth, rtcController_1.generateDiagram);
// AI Code Hub Routes
router.post('/ai/explain-code', auth_1.requireAuth, rtcController_1.explainCode);
exports.default = router;
