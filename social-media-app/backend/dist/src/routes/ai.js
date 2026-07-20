"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const aiController_1 = require("../controllers/aiController");
const auth_1 = require("../middleware/auth");
const router = express_1.default.Router();
router.post('/chatbot', auth_1.requireAuth, aiController_1.chatbotAssistant);
router.post('/caption', auth_1.requireAuth, aiController_1.generateCaption);
router.post('/translate', auth_1.requireAuth, aiController_1.translateText);
router.post('/moderate', auth_1.requireAuth, aiController_1.moderateContent);
exports.default = router;
