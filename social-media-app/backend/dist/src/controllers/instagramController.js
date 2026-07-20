"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.addComment = exports.toggleLike = exports.tipCreator = exports.votePoll = exports.getPostsByUser = exports.getFeed = exports.createPost = void 0;
const db_1 = require("../config/db");
// Create Post (Supports TEXT, IMAGE, VIDEO, AUDIO, POLL, CAROUSEL, REEL, STORY, EVENT)
const createPost = async (req, res) => {
    const { mediaUrl, caption, type, pollOptions, visibility, musicId } = req.body;
    const userId = req.user?.id;
    if (!userId)
        return res.status(401).json({ error: 'Unauthorized.' });
    try {
        const postType = type || 'IMAGE';
        let stringifiedOptions = null;
        let stringifiedVotes = null;
        if (postType === 'POLL' && Array.isArray(pollOptions) && pollOptions.length > 0) {
            stringifiedOptions = JSON.stringify(pollOptions);
            stringifiedVotes = JSON.stringify(new Array(pollOptions.length).fill(0));
        }
        const post = await db_1.prisma.post.create({
            data: {
                userId,
                mediaUrl: mediaUrl || '',
                caption: caption || '',
                type: postType,
                visibility: visibility || 'PUBLIC',
                pollOptions: stringifiedOptions,
                pollVotes: stringifiedVotes,
                musicId: musicId ? parseInt(musicId) : null
            },
            include: {
                user: {
                    select: { id: true, username: true, avatarUrl: true, verified: true }
                }
            }
        });
        res.status(201).json({
            ...post,
            likesCount: 0,
            commentsCount: 0,
            isLiked: false,
            comments: []
        });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to upload post: ' + error.message });
    }
};
exports.createPost = createPost;
// GET /api/posts/feed - Feed algorithm retrieval
const getFeed = async (req, res) => {
    const userId = req.user?.id;
    if (!userId)
        return res.status(401).json({ error: 'Unauthorized.' });
    const { feedType } = req.query; // "foryou", "following", "trending", "reels"
    try {
        let whereCondition = { visibility: 'PUBLIC' };
        // Following feed filter
        if (feedType === 'following') {
            const following = await db_1.prisma.follow.findMany({
                where: { followerId: userId },
                select: { followingId: true }
            });
            const followingIds = following.map(f => f.followingId);
            followingIds.push(userId); // include self posts
            whereCondition = {
                userId: { in: followingIds },
                visibility: 'PUBLIC'
            };
        }
        else if (feedType === 'reels') {
            whereCondition = {
                type: 'REEL',
                visibility: 'PUBLIC'
            };
        }
        const posts = await db_1.prisma.post.findMany({
            where: whereCondition,
            orderBy: { createdAt: 'desc' },
            include: {
                user: {
                    select: { id: true, username: true, avatarUrl: true, verified: true }
                },
                likes: {
                    select: { userId: true, type: true }
                },
                comments: {
                    where: { parentId: null }, // Fetch only top-level comments initially
                    orderBy: { createdAt: 'asc' },
                    include: {
                        user: {
                            select: { id: true, username: true, avatarUrl: true }
                        },
                        replies: {
                            include: {
                                user: {
                                    select: { id: true, username: true, avatarUrl: true }
                                }
                            }
                        }
                    }
                }
            }
        });
        const mappedFeed = posts.map(p => {
            // Parse poll data if present
            let parsedOptions = [];
            let parsedVotes = [];
            if (p.pollOptions) {
                try {
                    parsedOptions = JSON.parse(p.pollOptions);
                    parsedVotes = JSON.parse(p.pollVotes || '[]');
                }
                catch (e) {
                    // ignore
                }
            }
            return {
                id: p.id,
                mediaUrl: p.mediaUrl,
                caption: p.caption,
                type: p.type,
                pollOptions: parsedOptions,
                pollVotes: parsedVotes,
                musicId: p.musicId,
                visibility: p.visibility,
                createdAt: p.createdAt,
                author: p.user,
                likesCount: p.likes.length,
                commentsCount: p.comments.length,
                isLiked: p.likes.some(l => l.userId === userId),
                comments: p.comments.map(c => ({
                    id: c.id,
                    content: c.content,
                    createdAt: c.createdAt,
                    author: c.user,
                    replies: c.replies.map(r => ({
                        id: r.id,
                        content: r.content,
                        createdAt: r.createdAt,
                        author: r.user
                    }))
                }))
            };
        });
        res.json({ posts: mappedFeed });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to load feed: ' + error.message });
    }
};
exports.getFeed = getFeed;
// GET /api/posts/user/:userId - Get posts by a specific user (for Profile view)
const getPostsByUser = async (req, res) => {
    const targetUserId = parseInt(req.params.userId);
    const currentUserId = req.user?.id;
    if (!currentUserId)
        return res.status(401).json({ error: 'Unauthorized.' });
    try {
        // If private profile, check if current user is following target
        const isOwner = currentUserId === targetUserId;
        let isFollowing = false;
        if (!isOwner) {
            const follow = await db_1.prisma.follow.findUnique({
                where: { followerId_followingId: { followerId: currentUserId, followingId: targetUserId } }
            });
            isFollowing = !!follow;
        }
        const posts = await db_1.prisma.post.findMany({
            where: {
                userId: targetUserId,
                // Only return public posts unless it's the owner or follower
                visibility: (isOwner || isFollowing) ? undefined : 'PUBLIC'
            },
            orderBy: { createdAt: 'desc' },
            include: {
                user: {
                    select: { id: true, username: true, avatarUrl: true, verified: true }
                },
                likes: {
                    select: { userId: true }
                },
                comments: {
                    where: { parentId: null },
                    orderBy: { createdAt: 'asc' },
                    include: {
                        user: { select: { id: true, username: true, avatarUrl: true } },
                        replies: {
                            include: {
                                user: { select: { id: true, username: true, avatarUrl: true } }
                            }
                        }
                    }
                }
            }
        });
        const mapped = posts.map(p => {
            let parsedOptions = [];
            let parsedVotes = [];
            if (p.pollOptions) {
                try {
                    parsedOptions = JSON.parse(p.pollOptions);
                    parsedVotes = JSON.parse(p.pollVotes || '[]');
                }
                catch (e) { }
            }
            return {
                id: p.id,
                mediaUrl: p.mediaUrl,
                caption: p.caption,
                type: p.type,
                pollOptions: parsedOptions,
                pollVotes: parsedVotes,
                musicId: p.musicId,
                createdAt: p.createdAt,
                author: p.user,
                likesCount: p.likes.length,
                commentsCount: p.comments.length,
                isLiked: p.likes.some(l => l.userId === currentUserId),
                comments: p.comments.map(c => ({
                    id: c.id,
                    content: c.content,
                    createdAt: c.createdAt,
                    author: c.user,
                    replies: c.replies.map(r => ({
                        id: r.id,
                        content: r.content,
                        createdAt: r.createdAt,
                        author: r.user
                    }))
                }))
            };
        });
        res.json({ posts: mapped });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
};
exports.getPostsByUser = getPostsByUser;
// POST /api/posts/:id/vote - Vote on a Poll
const votePoll = async (req, res) => {
    const userId = req.user?.id;
    const postId = parseInt(req.params.id);
    const { optionIndex } = req.body;
    if (!userId)
        return res.status(401).json({ error: 'Unauthorized.' });
    if (optionIndex === undefined)
        return res.status(400).json({ error: 'Option index is required.' });
    try {
        const post = await db_1.prisma.post.findUnique({ where: { id: postId } });
        if (!post || !post.pollOptions || !post.pollVotes) {
            return res.status(404).json({ error: 'Poll not found.' });
        }
        const votesArray = JSON.parse(post.pollVotes);
        if (optionIndex < 0 || optionIndex >= votesArray.length) {
            return res.status(400).json({ error: 'Invalid option index.' });
        }
        // Increment vote count
        votesArray[optionIndex] += 1;
        const updated = await db_1.prisma.post.update({
            where: { id: postId },
            data: { pollVotes: JSON.stringify(votesArray) }
        });
        res.json({ success: true, pollVotes: votesArray });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
};
exports.votePoll = votePoll;
// POST /api/posts/tip - Tip Creator directly using Serializable ACID transactions
const tipCreator = async (req, res) => {
    const tipperId = req.user?.id;
    const { postId, amount } = req.body;
    if (!tipperId)
        return res.status(401).json({ error: 'Unauthorized.' });
    if (!postId || !amount || amount <= 0) {
        return res.status(400).json({ error: 'Invalid post ID or tip amount.' });
    }
    try {
        const post = await db_1.prisma.post.findUnique({
            where: { id: postId }
        });
        if (!post) {
            return res.status(404).json({ error: 'Target post not found.' });
        }
        if (post.userId === tipperId) {
            return res.status(400).json({ error: 'You cannot tip your own posts.' });
        }
        // Execute Serializable Transaction to secure ledger balances
        const transactionResult = await db_1.prisma.$transaction(async (tx) => {
            // 1. Lock and check tipper wallet balance
            const tipper = await tx.user.findUnique({ where: { id: tipperId } });
            if (!tipper || tipper.walletBalance < amount) {
                throw new Error('Insufficient wallet balance to tip.');
            }
            // 2. Lock and check creator exists
            const creator = await tx.user.findUnique({ where: { id: post.userId } });
            if (!creator) {
                throw new Error('Creator profile not found.');
            }
            // 3. Deduct tipper balance
            const updatedTipper = await tx.user.update({
                where: { id: tipperId },
                data: { walletBalance: { decrement: amount } }
            });
            // 4. Credit creator balance + bonus 2 coins reward
            const updatedCreator = await tx.user.update({
                where: { id: post.userId },
                data: {
                    walletBalance: { increment: amount },
                    coins: { increment: 2 }
                }
            });
            // 5. Create transaction ledger log
            const log = await tx.walletTransaction.create({
                data: {
                    senderId: tipperId,
                    receiverId: post.userId,
                    amount,
                    type: 'POST_TIPPING',
                    status: 'SUCCESS'
                }
            });
            // 6. Create Notification
            await tx.notification.create({
                data: {
                    userId: post.userId,
                    senderId: tipperId,
                    senderName: tipper.username,
                    postId: post.id,
                    type: 'PAYMENT',
                    text: `tipped you $${amount.toFixed(2)} on your post.`
                }
            });
            return { updatedTipper, log };
        }, {
            isolationLevel: 'Serializable' // Enforces ACID serializability
        });
        // Notify socket user
        const io = req.app.get('io');
        if (io) {
            io.to(`user_${post.userId}`).emit('notification', {
                type: 'post_tip',
                text: `@${req.user?.username || 'user'} tipped you $${amount.toFixed(2)} on your post!`
            });
        }
        res.json({
            message: `Tipped $${amount.toFixed(2)} to creator successfully.`,
            newBalance: transactionResult.updatedTipper.walletBalance,
            transactionId: transactionResult.log.id
        });
    }
    catch (error) {
        res.status(400).json({ error: error.message || 'Tipping transaction failed.' });
    }
};
exports.tipCreator = tipCreator;
// Post Like toggle with reactions (Like, Love, Laugh, Angry)
const toggleLike = async (req, res) => {
    const userId = req.user?.id;
    const postId = parseInt(req.params.id);
    const { reactionType } = req.body; // "LIKE", "LOVE", "LAUGH", "ANGRY"
    if (!userId)
        return res.status(401).json({ error: 'Unauthorized.' });
    const chosenType = reactionType || 'LIKE';
    try {
        const existing = await db_1.prisma.like.findUnique({
            where: {
                userId_postId: { userId, postId }
            }
        });
        if (existing) {
            if (existing.type === chosenType) {
                // Toggle off
                await db_1.prisma.like.delete({
                    where: {
                        userId_postId: { userId, postId }
                    }
                });
                res.json({ liked: false });
            }
            else {
                // Change reaction type
                const updated = await db_1.prisma.like.update({
                    where: {
                        userId_postId: { userId, postId }
                    },
                    data: { type: chosenType }
                });
                res.json({ liked: true, type: updated.type });
            }
        }
        else {
            // Create new reaction
            const created = await db_1.prisma.like.create({
                data: { userId, postId, type: chosenType }
            });
            const post = await db_1.prisma.post.findUnique({ where: { id: postId } });
            if (post && post.userId !== userId) {
                // Create Notification
                await db_1.prisma.notification.create({
                    data: {
                        userId: post.userId,
                        senderId: userId,
                        senderName: req.user?.username || 'user',
                        postId: post.id,
                        type: 'LIKE',
                        text: `reacted with ${chosenType} on your post.`
                    }
                });
                const io = req.app.get('io');
                if (io) {
                    io.to(`user_${post.userId}`).emit('notification', {
                        type: 'post_reaction',
                        text: `@${req.user?.username || 'user'} reacted with ${chosenType} to your post!`
                    });
                }
            }
            res.json({ liked: true, type: created.type });
        }
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
};
exports.toggleLike = toggleLike;
// Post Comment submit with nesting support
const addComment = async (req, res) => {
    const userId = req.user?.id;
    const postId = parseInt(req.params.id);
    const { content, parentId } = req.body;
    if (!userId)
        return res.status(401).json({ error: 'Unauthorized.' });
    if (!content || !content.trim())
        return res.status(400).json({ error: 'Comment cannot be empty.' });
    try {
        const comment = await db_1.prisma.comment.create({
            data: {
                userId,
                postId,
                content,
                parentId: parentId ? parseInt(parentId) : null
            },
            include: {
                user: {
                    select: { id: true, username: true, avatarUrl: true }
                }
            }
        });
        const post = await db_1.prisma.post.findUnique({ where: { id: postId } });
        if (post && post.userId !== userId) {
            // Create Notification
            await db_1.prisma.notification.create({
                data: {
                    userId: post.userId,
                    senderId: userId,
                    senderName: req.user?.username || 'user',
                    postId: post.id,
                    type: 'COMMENT',
                    text: `commented: "${content.substring(0, 20)}..."`
                }
            });
            const io = req.app.get('io');
            if (io) {
                io.to(`user_${post.userId}`).emit('notification', {
                    type: 'post_comment',
                    text: `@${req.user?.username || 'user'} commented on your post: "${content.substring(0, 15)}..."`
                });
            }
        }
        res.status(201).json({
            id: comment.id,
            content: comment.content,
            parentId: comment.parentId,
            createdAt: comment.createdAt,
            author: comment.user
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
};
exports.addComment = addComment;
