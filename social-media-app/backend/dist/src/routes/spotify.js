"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const spotifyController_1 = require("../controllers/spotifyController");
const auth_1 = require("../middleware/auth");
const router = express_1.default.Router();
router.get('/tracks', auth_1.requireAuth, spotifyController_1.getTracks);
router.get('/search', auth_1.requireAuth, spotifyController_1.searchTracks);
router.post('/profile-music', auth_1.requireAuth, spotifyController_1.setProfileMusic);
router.get('/playlists', auth_1.requireAuth, spotifyController_1.getPlaylists);
router.post('/playlists', auth_1.requireAuth, spotifyController_1.createPlaylist);
router.post('/playlists/:id/add', auth_1.requireAuth, spotifyController_1.addTrackToPlaylist);
exports.default = router;
