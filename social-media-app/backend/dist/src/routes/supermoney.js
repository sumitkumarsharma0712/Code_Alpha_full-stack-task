"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const supermoneyController_1 = require("../controllers/supermoneyController");
const auth_1 = require("../middleware/auth");
const router = express_1.default.Router();
router.post('/transfer', auth_1.requireAuth, supermoneyController_1.transferMoney);
router.get('/statement', auth_1.requireAuth, supermoneyController_1.getStatement);
router.post('/premium', auth_1.requireAuth, supermoneyController_1.buyPremium);
router.post('/giftcard', auth_1.requireAuth, supermoneyController_1.buyGiftCard);
exports.default = router;
