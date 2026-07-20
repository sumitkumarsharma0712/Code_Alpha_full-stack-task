"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const instagramController_1 = require("../controllers/instagramController");
const auth_1 = require("../middleware/auth");
const router = express_1.default.Router();
router.post('/', auth_1.requireAuth, instagramController_1.createPost);
router.get('/feed', auth_1.requireAuth, instagramController_1.getFeed);
router.get('/user/:userId', auth_1.requireAuth, instagramController_1.getPostsByUser);
router.post('/tip', auth_1.requireAuth, instagramController_1.tipCreator);
router.post('/:id/like', auth_1.requireAuth, instagramController_1.toggleLike);
router.post('/:id/comments', auth_1.requireAuth, instagramController_1.addComment);
router.post('/:id/vote', auth_1.requireAuth, instagramController_1.votePoll);
exports.default = router;
