import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { prisma } from '../config/db';
import { AuthenticatedRequest } from '../middleware/auth';

const JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'auraconnect_enterprise_secret_access_jwt_key_9988';
const COOKIE_ACCESS_MAX_AGE = 15 * 60 * 1000; // 15 minutes in ms
const COOKIE_REFRESH_MAX_AGE = 7 * 24 * 60 * 60 * 1000; // 7 days in ms

// Helper to generate access token
const generateAccessToken = (user: { id: number; username: string; email: string }) => {
  return jwt.sign(
    { id: user.id, username: user.username, email: user.email },
    JWT_ACCESS_SECRET,
    { expiresIn: '15m' }
  );
};

// Helper to set session cookies
const setCookies = (res: Response, accessToken: string, refreshToken: string) => {
  const isSecure = process.env.NODE_ENV === 'production';
  
  res.cookie('accessToken', accessToken, {
    httpOnly: true,
    secure: isSecure,
    sameSite: 'strict',
    maxAge: COOKIE_ACCESS_MAX_AGE
  });

  res.cookie('refreshToken', refreshToken, {
    httpOnly: true,
    secure: isSecure,
    sameSite: 'strict',
    maxAge: COOKIE_REFRESH_MAX_AGE
  });
};

export const register = async (req: Request, res: Response) => {
  const { username, email, password, bio, avatarUrl } = req.body;
  const normalizedUsername = typeof username === 'string' ? username.trim() : '';
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

  if (!normalizedUsername || !normalizedEmail || !password) {
    return res.status(400).json({ error: 'Username, email, and password are required.' });
  }

  try {
    // Check if user exists
    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [
          { username: normalizedUsername },
          { email: normalizedEmail }
        ]
      }
    });

    if (existingUser) {
      return res.status(400).json({ error: 'Username or email already registered.' });
    }

    // Salt and hash password (12 rounds)
    const salt = await bcrypt.genSalt(12);
    const passwordHash = await bcrypt.hash(password, salt);

    // Create user in DB (seed wallet with $1000.0)
    const user = await prisma.user.create({
      data: {
        username: normalizedUsername,
        email: normalizedEmail,
        passwordHash,
        bio: bio || '',
        avatarUrl: avatarUrl || `https://api.dicebear.com/7.x/bottts/svg?seed=${normalizedUsername}`,
        walletBalance: 1000.0
      }
    });

    const accessToken = generateAccessToken(user);
    const refreshTokenString = crypto.randomBytes(40).toString('hex');

    // Save refresh token
    await prisma.refreshToken.create({
      data: {
        token: refreshTokenString,
        userId: user.id,
        expiresAt: new Date(Date.now() + COOKIE_REFRESH_MAX_AGE)
      }
    });

    setCookies(res, accessToken, refreshTokenString);

    res.status(201).json({
      message: 'Registered successfully.',
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        bio: user.bio,
        avatarUrl: user.avatarUrl,
        walletBalance: user.walletBalance
      }
    });

  } catch (error: any) {
    res.status(500).json({ error: 'Registration failed: ' + error.message });
  }
};

export const login = async (req: Request, res: Response) => {
  const { email, password } = req.body;
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

  if (!normalizedEmail || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  try {
    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail }
    });

    if (!user) {
      return res.status(400).json({ error: 'Invalid email or password.' });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(400).json({ error: 'Invalid email or password.' });
    }

    const accessToken = generateAccessToken(user);
    const refreshTokenString = crypto.randomBytes(40).toString('hex');

    // Save refresh token
    await prisma.refreshToken.create({
      data: {
        token: refreshTokenString,
        userId: user.id,
        expiresAt: new Date(Date.now() + COOKIE_REFRESH_MAX_AGE)
      }
    });

    setCookies(res, accessToken, refreshTokenString);

    res.json({
      message: 'Logged in successfully.',
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        bio: user.bio,
        avatarUrl: user.avatarUrl,
        walletBalance: user.walletBalance
      }
    });

  } catch (error: any) {
    res.status(500).json({ error: 'Login failed: ' + error.message });
  }
};

export const refresh = async (req: Request, res: Response) => {
  const token = req.cookies.refreshToken;

  if (!token) {
    return res.status(401).json({ error: 'Refresh token missing. Unauthorized.' });
  }

  try {
    const storedToken = await prisma.refreshToken.findUnique({
      where: { token }
    });

    if (!storedToken) {
      return res.status(401).json({ error: 'Invalid refresh token. Unauthorized.' });
    }

    // Reuse Detection: If the token is already revoked, revoke all tokens in user's family
    if (storedToken.isRevoked) {
      await prisma.refreshToken.updateMany({
        where: { userId: storedToken.userId },
        data: { isRevoked: true }
      });
      res.clearCookie('accessToken');
      res.clearCookie('refreshToken');
      return res.status(401).json({ error: 'Compromised token family detected. All sessions revoked.' });
    }

    // Check expiration
    if (new Date() > storedToken.expiresAt) {
      await prisma.refreshToken.update({
        where: { id: storedToken.id },
        data: { isRevoked: true }
      });
      return res.status(401).json({ error: 'Refresh token expired. Unauthorized.' });
    }

    // Rotate tokens: revoke current one and issue a new one
    await prisma.refreshToken.update({
      where: { id: storedToken.id },
      data: { isRevoked: true }
    });

    const user = await prisma.user.findUnique({
      where: { id: storedToken.userId }
    });

    if (!user) {
      return res.status(401).json({ error: 'User does not exist. Unauthorized.' });
    }

    const newAccessToken = generateAccessToken(user);
    const newRefreshTokenString = crypto.randomBytes(40).toString('hex');

    await prisma.refreshToken.create({
      data: {
        token: newRefreshTokenString,
        userId: user.id,
        expiresAt: new Date(Date.now() + COOKIE_REFRESH_MAX_AGE)
      }
    });

    setCookies(res, newAccessToken, newRefreshTokenString);

    res.json({ message: 'Token refreshed successfully.' });

  } catch (error: any) {
    res.status(500).json({ error: 'Token refresh failed: ' + error.message });
  }
};

export const logout = async (req: Request, res: Response) => {
  const token = req.cookies.refreshToken;

  try {
    if (token) {
      // Revoke in database
      await prisma.refreshToken.updateMany({
        where: { token },
        data: { isRevoked: true }
      });
    }

    res.clearCookie('accessToken');
    res.clearCookie('refreshToken');
    res.json({ message: 'Logged out successfully.' });
  } catch (error: any) {
    res.status(500).json({ error: 'Logout failed: ' + error.message });
  }
};

export const getMe = async (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Unauthorized.' });
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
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
        profileMusicId: true,
        walletBalance: true,
        coins: true,
        rewardPoints: true,
        isPremium: true,
        verified: true
      }
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    res.json({ user });
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to fetch user: ' + error.message });
  }
};

export const updateProfile = async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ error: 'Unauthorized.' });

  const { bio, avatarUrl, coverPhoto, skills, location, education, workExperience } = req.body;

  try {
    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        bio: bio !== undefined ? bio : undefined,
        avatarUrl: avatarUrl !== undefined ? avatarUrl : undefined,
        coverPhoto: coverPhoto !== undefined ? coverPhoto : undefined,
        skills: skills !== undefined ? skills : undefined,
        location: location !== undefined ? location : undefined,
        education: education !== undefined ? JSON.stringify(education) : undefined,
        workExperience: workExperience !== undefined ? JSON.stringify(workExperience) : undefined
      }
    });

    res.json({
      message: 'Profile updated successfully.',
      user: {
        id: updated.id,
        username: updated.username,
        bio: updated.bio,
        avatarUrl: updated.avatarUrl,
        coverPhoto: updated.coverPhoto,
        skills: updated.skills,
        location: updated.location,
        education: updated.education,
        workExperience: updated.workExperience
      }
    });
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to update profile: ' + error.message });
  }
};

