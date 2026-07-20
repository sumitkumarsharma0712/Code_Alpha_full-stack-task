"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateProfile = exports.getMe = exports.logout = exports.refresh = exports.login = exports.register = void 0;
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const crypto_1 = __importDefault(require("crypto"));
const db_1 = require("../config/db");
const JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'auraconnect_enterprise_secret_access_jwt_key_9988';
const COOKIE_ACCESS_MAX_AGE = 15 * 60 * 1000; // 15 minutes in ms
const COOKIE_REFRESH_MAX_AGE = 7 * 24 * 60 * 60 * 1000; // 7 days in ms
// Helper to generate access token
const generateAccessToken = (user) => {
    return jsonwebtoken_1.default.sign({ id: user.id, username: user.username, email: user.email }, JWT_ACCESS_SECRET, { expiresIn: '15m' });
};
// Helper to set session cookies
const setCookies = (res, accessToken, refreshToken) => {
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
const register = async (req, res) => {
    const { username, email, password, bio, avatarUrl } = req.body;
    const normalizedUsername = typeof username === 'string' ? username.trim() : '';
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!normalizedUsername || !normalizedEmail || !password) {
        return res.status(400).json({ error: 'Username, email, and password are required.' });
    }
    try {
        // Check if user exists
        const existingUser = await db_1.prisma.user.findFirst({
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
        const salt = await bcryptjs_1.default.genSalt(12);
        const passwordHash = await bcryptjs_1.default.hash(password, salt);
        // Create user in DB (seed wallet with $1000.0)
        const user = await db_1.prisma.user.create({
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
        const refreshTokenString = crypto_1.default.randomBytes(40).toString('hex');
        // Save refresh token
        await db_1.prisma.refreshToken.create({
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
    }
    catch (error) {
        res.status(500).json({ error: 'Registration failed: ' + error.message });
    }
};
exports.register = register;
const login = async (req, res) => {
    const { email, password } = req.body;
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!normalizedEmail || !password) {
        return res.status(400).json({ error: 'Email and password are required.' });
    }
    try {
        const user = await db_1.prisma.user.findUnique({
            where: { email: normalizedEmail }
        });
        if (!user) {
            return res.status(400).json({ error: 'Invalid email or password.' });
        }
        const isMatch = await bcryptjs_1.default.compare(password, user.passwordHash);
        if (!isMatch) {
            return res.status(400).json({ error: 'Invalid email or password.' });
        }
        const accessToken = generateAccessToken(user);
        const refreshTokenString = crypto_1.default.randomBytes(40).toString('hex');
        // Save refresh token
        await db_1.prisma.refreshToken.create({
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
    }
    catch (error) {
        res.status(500).json({ error: 'Login failed: ' + error.message });
    }
};
exports.login = login;
const refresh = async (req, res) => {
    const token = req.cookies.refreshToken;
    if (!token) {
        return res.status(401).json({ error: 'Refresh token missing. Unauthorized.' });
    }
    try {
        const storedToken = await db_1.prisma.refreshToken.findUnique({
            where: { token }
        });
        if (!storedToken) {
            return res.status(401).json({ error: 'Invalid refresh token. Unauthorized.' });
        }
        // Reuse Detection: If the token is already revoked, revoke all tokens in user's family
        if (storedToken.isRevoked) {
            await db_1.prisma.refreshToken.updateMany({
                where: { userId: storedToken.userId },
                data: { isRevoked: true }
            });
            res.clearCookie('accessToken');
            res.clearCookie('refreshToken');
            return res.status(401).json({ error: 'Compromised token family detected. All sessions revoked.' });
        }
        // Check expiration
        if (new Date() > storedToken.expiresAt) {
            await db_1.prisma.refreshToken.update({
                where: { id: storedToken.id },
                data: { isRevoked: true }
            });
            return res.status(401).json({ error: 'Refresh token expired. Unauthorized.' });
        }
        // Rotate tokens: revoke current one and issue a new one
        await db_1.prisma.refreshToken.update({
            where: { id: storedToken.id },
            data: { isRevoked: true }
        });
        const user = await db_1.prisma.user.findUnique({
            where: { id: storedToken.userId }
        });
        if (!user) {
            return res.status(401).json({ error: 'User does not exist. Unauthorized.' });
        }
        const newAccessToken = generateAccessToken(user);
        const newRefreshTokenString = crypto_1.default.randomBytes(40).toString('hex');
        await db_1.prisma.refreshToken.create({
            data: {
                token: newRefreshTokenString,
                userId: user.id,
                expiresAt: new Date(Date.now() + COOKIE_REFRESH_MAX_AGE)
            }
        });
        setCookies(res, newAccessToken, newRefreshTokenString);
        res.json({ message: 'Token refreshed successfully.' });
    }
    catch (error) {
        res.status(500).json({ error: 'Token refresh failed: ' + error.message });
    }
};
exports.refresh = refresh;
const logout = async (req, res) => {
    const token = req.cookies.refreshToken;
    try {
        if (token) {
            // Revoke in database
            await db_1.prisma.refreshToken.updateMany({
                where: { token },
                data: { isRevoked: true }
            });
        }
        res.clearCookie('accessToken');
        res.clearCookie('refreshToken');
        res.json({ message: 'Logged out successfully.' });
    }
    catch (error) {
        res.status(500).json({ error: 'Logout failed: ' + error.message });
    }
};
exports.logout = logout;
const getMe = async (req, res) => {
    if (!req.user) {
        return res.status(401).json({ error: 'Unauthorized.' });
    }
    try {
        const user = await db_1.prisma.user.findUnique({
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
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to fetch user: ' + error.message });
    }
};
exports.getMe = getMe;
const updateProfile = async (req, res) => {
    const userId = req.user?.id;
    if (!userId)
        return res.status(401).json({ error: 'Unauthorized.' });
    const { bio, avatarUrl, coverPhoto, skills, location, education, workExperience } = req.body;
    try {
        const updated = await db_1.prisma.user.update({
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
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to update profile: ' + error.message });
    }
};
exports.updateProfile = updateProfile;
