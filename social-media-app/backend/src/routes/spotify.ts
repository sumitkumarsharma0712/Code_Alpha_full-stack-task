import express from 'express';
import { getTracks, searchTracks, setProfileMusic, getPlaylists, createPlaylist, addTrackToPlaylist } from '../controllers/spotifyController';
import { requireAuth } from '../middleware/auth';

const router = express.Router();

router.get('/tracks', requireAuth, getTracks);
router.get('/search', requireAuth, searchTracks);
router.post('/profile-music', requireAuth, setProfileMusic);
router.get('/playlists', requireAuth, getPlaylists);
router.post('/playlists', requireAuth, createPlaylist);
router.post('/playlists/:id/add', requireAuth, addTrackToPlaylist);

export default router;
