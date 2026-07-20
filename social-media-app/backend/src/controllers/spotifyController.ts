import { Request, Response } from 'express';
import { prisma } from '../config/db';
import { AuthenticatedRequest } from '../middleware/auth';

// Helper to seed tracks if database is empty
const seedTracksIfEmpty = async () => {
  const count = await prisma.musicTrack.count();
  if (count === 0) {
    await prisma.musicTrack.createMany({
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
export const getTracks = async (req: Request, res: Response) => {
  try {
    await seedTracksIfEmpty();
    const tracks = await prisma.musicTrack.findMany();
    res.json({ tracks });
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to fetch tracks: ' + error.message });
  }
};

// GET /api/spotify/search - Search tracks
export const searchTracks = async (req: Request, res: Response) => {
  const query = req.query.q as string;
  if (!query) return res.json({ tracks: [] });

  try {
    await seedTracksIfEmpty();
    const tracks = await prisma.musicTrack.findMany({
      where: {
        OR: [
          { title: { contains: query } },
          { artist: { contains: query } }
        ]
      }
    });
    res.json({ tracks });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

// POST /api/spotify/profile-music - Update User Profile Soundtrack
export const setProfileMusic = async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user?.id;
  const { trackId } = req.body;

  if (!userId) return res.status(401).json({ error: 'Unauthorized.' });
  if (trackId === undefined) return res.status(400).json({ error: 'Track ID is required.' });

  try {
    const updated = await prisma.user.update({
      where: { id: userId },
      data: { profileMusicId: trackId ? parseInt(trackId) : null }
    });
    res.json({ success: true, profileMusicId: updated.profileMusicId });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

// GET /api/spotify/playlists - Get all playlists
export const getPlaylists = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const playlists = await prisma.playlist.findMany();
    res.json({ playlists });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

// POST /api/spotify/playlists - Create new collaborative playlist
export const createPlaylist = async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user?.id;
  const { name, description, collaborative, trackIds } = req.body;

  if (!userId) return res.status(401).json({ error: 'Unauthorized.' });
  if (!name) return res.status(400).json({ error: 'Playlist name is required.' });

  try {
    const tracksStr = Array.isArray(trackIds) ? trackIds.join(',') : '';
    const playlist = await prisma.playlist.create({
      data: {
        name,
        description: description || '',
        creatorId: userId,
        collaborative: !!collaborative,
        tracks: tracksStr
      }
    });
    res.status(201).json({ success: true, playlist });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

// POST /api/spotify/playlists/:id/add - Add track to collaborative playlist
export const addTrackToPlaylist = async (req: AuthenticatedRequest, res: Response) => {
  const playlistId = parseInt(req.params.id);
  const { trackId } = req.body;

  if (!trackId) return res.status(400).json({ error: 'Track ID is required.' });

  try {
    const playlist = await prisma.playlist.findUnique({ where: { id: playlistId } });
    if (!playlist) return res.status(404).json({ error: 'Playlist not found.' });

    let updatedTracks = playlist.tracks;
    const ids = updatedTracks ? updatedTracks.split(',') : [];
    if (!ids.includes(String(trackId))) {
      ids.push(String(trackId));
      updatedTracks = ids.join(',');
    }

    const updated = await prisma.playlist.update({
      where: { id: playlistId },
      data: { tracks: updatedTracks }
    });

    res.json({ success: true, playlist: updated });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};
