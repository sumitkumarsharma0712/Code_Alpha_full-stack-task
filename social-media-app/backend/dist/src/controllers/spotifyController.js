"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.addTrackToPlaylist = exports.createPlaylist = exports.getPlaylists = exports.setProfileMusic = exports.searchTracks = exports.getTracks = void 0;
const db_1 = require("../config/db");
// Helper to seed tracks if database is empty
const seedTracksIfEmpty = async () => {
    const count = await db_1.prisma.musicTrack.count();
    if (count === 0) {
        await db_1.prisma.musicTrack.createMany({
            data: [
                {
                    title: 'Lofi Study Chillout',
                    artist: 'FASSound',
                    album: 'Workspace Vibes',
                    duration: 372,
                    coverUrl: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?q=80&w=200&auto=format&fit=crop',
                    audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3'
                },
                {
                    title: 'Ambient Synthwave Breeze',
                    artist: 'Retro Beats',
                    album: 'Neon Horizon',
                    duration: 423,
                    coverUrl: 'https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?q=80&w=200&auto=format&fit=crop',
                    audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3'
                },
                {
                    title: 'Acoustic Sunrise',
                    artist: 'Guitar Dreams',
                    album: 'Campfire Sessions',
                    duration: 344,
                    coverUrl: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?q=80&w=200&auto=format&fit=crop',
                    audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3'
                },
                {
                    title: 'Deep House Techno',
                    artist: 'Club System',
                    album: 'Subwoofer Live',
                    duration: 502,
                    coverUrl: 'https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?q=80&w=200&auto=format&fit=crop',
                    audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-4.mp3'
                },
                {
                    title: 'Jazz Lounge Piano',
                    artist: 'Miles Trio',
                    album: 'Midnight Blues',
                    duration: 310,
                    coverUrl: 'https://images.unsplash.com/photo-1511192336575-5a79af67a629?q=80&w=200&auto=format&fit=crop',
                    audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-5.mp3'
                }
            ]
        });
    }
};
// GET /api/spotify/tracks - Get all tracks (with automatic seed trigger)
const getTracks = async (req, res) => {
    try {
        await seedTracksIfEmpty();
        const tracks = await db_1.prisma.musicTrack.findMany();
        res.json({ tracks });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to fetch tracks: ' + error.message });
    }
};
exports.getTracks = getTracks;
// GET /api/spotify/search - Search tracks
const searchTracks = async (req, res) => {
    const query = req.query.q;
    if (!query)
        return res.json({ tracks: [] });
    try {
        await seedTracksIfEmpty();
        const tracks = await db_1.prisma.musicTrack.findMany({
            where: {
                OR: [
                    { title: { contains: query } },
                    { artist: { contains: query } }
                ]
            }
        });
        res.json({ tracks });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
};
exports.searchTracks = searchTracks;
// POST /api/spotify/profile-music - Update User Profile Soundtrack
const setProfileMusic = async (req, res) => {
    const userId = req.user?.id;
    const { trackId } = req.body;
    if (!userId)
        return res.status(401).json({ error: 'Unauthorized.' });
    if (trackId === undefined)
        return res.status(400).json({ error: 'Track ID is required.' });
    try {
        const updated = await db_1.prisma.user.update({
            where: { id: userId },
            data: { profileMusicId: trackId ? parseInt(trackId) : null }
        });
        res.json({ success: true, profileMusicId: updated.profileMusicId });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
};
exports.setProfileMusic = setProfileMusic;
// GET /api/spotify/playlists - Get all playlists
const getPlaylists = async (req, res) => {
    try {
        const playlists = await db_1.prisma.playlist.findMany();
        res.json({ playlists });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
};
exports.getPlaylists = getPlaylists;
// POST /api/spotify/playlists - Create new collaborative playlist
const createPlaylist = async (req, res) => {
    const userId = req.user?.id;
    const { name, description, collaborative, trackIds } = req.body;
    if (!userId)
        return res.status(401).json({ error: 'Unauthorized.' });
    if (!name)
        return res.status(400).json({ error: 'Playlist name is required.' });
    try {
        const tracksStr = Array.isArray(trackIds) ? trackIds.join(',') : '';
        const playlist = await db_1.prisma.playlist.create({
            data: {
                name,
                description: description || '',
                creatorId: userId,
                collaborative: !!collaborative,
                tracks: tracksStr
            }
        });
        res.status(201).json({ success: true, playlist });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
};
exports.createPlaylist = createPlaylist;
// POST /api/spotify/playlists/:id/add - Add track to collaborative playlist
const addTrackToPlaylist = async (req, res) => {
    const playlistId = parseInt(req.params.id);
    const { trackId } = req.body;
    if (!trackId)
        return res.status(400).json({ error: 'Track ID is required.' });
    try {
        const playlist = await db_1.prisma.playlist.findUnique({ where: { id: playlistId } });
        if (!playlist)
            return res.status(404).json({ error: 'Playlist not found.' });
        let updatedTracks = playlist.tracks;
        const ids = updatedTracks ? updatedTracks.split(',') : [];
        if (!ids.includes(String(trackId))) {
            ids.push(String(trackId));
            updatedTracks = ids.join(',');
        }
        const updated = await db_1.prisma.playlist.update({
            where: { id: playlistId },
            data: { tracks: updatedTracks }
        });
        res.json({ success: true, playlist: updated });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
};
exports.addTrackToPlaylist = addTrackToPlaylist;
