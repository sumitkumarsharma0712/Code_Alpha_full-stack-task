"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const whatsappController_1 = require("../controllers/whatsappController");
const auth_1 = require("../middleware/auth");
const router = express_1.default.Router();
router.get('/contacts', auth_1.requireAuth, whatsappController_1.getContacts);
router.get('/history/:partnerId', auth_1.requireAuth, whatsappController_1.getChatHistory);
router.post('/status', auth_1.requireAuth, whatsappController_1.createStatus);
router.get('/status', auth_1.requireAuth, whatsappController_1.getStatuses);
// Discord/WhatsApp Group Chats
router.get('/groups', auth_1.requireAuth, whatsappController_1.getGroupChats);
router.post('/groups', auth_1.requireAuth, whatsappController_1.createGroupChat);
router.get('/groups/:id/history', auth_1.requireAuth, whatsappController_1.getGroupHistory);
router.post('/groups/:id/message', auth_1.requireAuth, whatsappController_1.postGroupMessage);
exports.default = router;
