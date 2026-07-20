"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const followController_1 = require("../controllers/followController");
const auth_1 = require("../middleware/auth");
const router = express_1.default.Router();
router.get('/suggestions', auth_1.requireAuth, followController_1.getSuggestedUsers);
router.get('/profile/:userId', auth_1.requireAuth, followController_1.getProfileDetails);
router.post('/:id', auth_1.requireAuth, followController_1.followUser);
router.delete('/:id', auth_1.requireAuth, followController_1.unfollowUser);
exports.default = router;
