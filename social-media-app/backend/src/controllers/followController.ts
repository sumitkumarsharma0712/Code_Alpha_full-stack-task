import { Request, Response } from 'express';
import { prisma } from '../config/db';
import { AuthenticatedRequest } from '../middleware/auth';

// POST /api/follow/:id - Follow a user
export const followUser = async (req: AuthenticatedRequest, res: Response) => {
  const followerId = req.user?.id;
  const followingId = parseInt(req.params.id);

  if (!followerId) return res.status(401).json({ error: 'Unauthorized.' });
  if (followerId === followingId) {
    return res.status(400).json({ error: 'You cannot follow yourself.' });
  }

  try {
    const targetUser = await prisma.user.findUnique({ where: { id: followingId } });
    if (!targetUser) {
      return res.status(404).json({ error: 'User to follow not found.' });
    }

    // Check existing
    const existing = await prisma.follow.findUnique({
      where: {
        followerId_followingId: { followerId, followingId }
      }
    });

    if (existing) {
      return res.status(400).json({ error: 'You are already following this user.' });
    }

    // Create follow
    await prisma.follow.create({
      data: { followerId, followingId }
    });

    // Create Notification
    await prisma.notification.create({
      data: {
        userId: followingId,
        senderId: followerId,
        senderName: req.user?.username || 'user',
        type: 'FOLLOW',
        text: `started following you.`
      }
    });

    res.json({ success: true, message: `Followed @${targetUser.username} successfully.` });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

// DELETE /api/follow/:id - Unfollow a user
export const unfollowUser = async (req: AuthenticatedRequest, res: Response) => {
  const followerId = req.user?.id;
  const followingId = parseInt(req.params.id);

  if (!followerId) return res.status(401).json({ error: 'Unauthorized.' });

  try {
    const targetUser = await prisma.user.findUnique({ where: { id: followingId } });
    if (!targetUser) {
      return res.status(404).json({ error: 'User to unfollow not found.' });
    }

    const existing = await prisma.follow.findUnique({
      where: {
        followerId_followingId: { followerId, followingId }
      }
    });

    if (!existing) {
      return res.status(400).json({ error: 'You are not following this user.' });
    }

    await prisma.follow.delete({
      where: {
        followerId_followingId: { followerId, followingId }
      }
    });

    res.json({ success: true, message: `Unfollowed @${targetUser.username} successfully.` });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

// GET /api/follow/profile/:userId - Retrieve extensive LinkedIn profile
export const getProfileDetails = async (req: AuthenticatedRequest, res: Response) => {
  const currentUserId = req.user?.id;
  const targetUserId = parseInt(req.params.userId);

  if (!currentUserId) return res.status(401).json({ error: 'Unauthorized.' });

  try {
    const user = await prisma.user.findUnique({
      where: { id: targetUserId },
      select: {
        id: true,
        username: true,
        email: true,
        bio: true,
        avatarUrl: true,
        coverPhoto: true,
        skills: true,
        location: true,
        education: true,
        workExperience: true,
        verified: true,
        isPremium: true,
        walletBalance: true,
        coins: true,
        rewardPoints: true,
        profileMusicId: true
      }
    });

    if (!user) {
      return res.status(404).json({ error: 'User profile not found.' });
    }

    // Counts
    const followersCount = await prisma.follow.count({ where: { followingId: targetUserId } });
    const followingCount = await prisma.follow.count({ where: { followerId: targetUserId } });
    
    // Check if current user is following target
    const followRecord = await prisma.follow.findUnique({
      where: {
        followerId_followingId: {
          followerId: currentUserId,
          followingId: targetUserId
        }
      }
    });

    const isFollowing = !!followRecord;

    // Parse work experience and education
    let parsedWork = [];
    let parsedEdu = [];
    try {
      if (user.workExperience) parsedWork = JSON.parse(user.workExperience);
      if (user.education) parsedEdu = JSON.parse(user.education);
    } catch (e) {
      // Fallback
    }

    res.json({
      profile: {
        ...user,
        followersCount,
        followingCount,
        isFollowing,
        workExperience: parsedWork,
        education: parsedEdu
      }
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

// GET /api/follow/suggestions - Suggested network members
export const getSuggestedUsers = async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ error: 'Unauthorized.' });

  try {
    // Get list of followed user IDs
    const following = await prisma.follow.findMany({
      where: { followerId: userId },
      select: { followingId: true }
    });
    const followedIds = following.map(f => f.followingId);
    followedIds.push(userId); // exclude self

    const suggestions = await prisma.user.findMany({
      where: {
        id: { notIn: followedIds }
      },
      select: {
        id: true,
        username: true,
        avatarUrl: true,
        bio: true,
        verified: true,
        location: true
      },
      take: 5
    });

    res.json({ suggestions });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};
