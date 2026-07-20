// SocialVerse AI State Manager & WebSockets Client

const State = {
  currentUser: null,
  socket: null,
  activeChatPartner: null,
  activeGroupId: null, // Track group chat room
  contacts: [],
  statuses: [],
  playlists: [],
  tracks: [],
  currentTrack: null,
  currentAudio: null, // Audio HTML5 object
  isPlaying: false,
  volume: 1.0,

  // Set current authenticated user info
  setCurrentUser(user) {
    this.currentUser = user;
    this.syncNavbarProfile();
    this.updateWalletUI();
    
    if (user) {
      this.initWebSocket(user.id);
      if (user.isPremium) {
        document.body.classList.add('premium-active');
        const badge = document.getElementById('upgrade-premium-btn');
        if (badge) {
          badge.textContent = '✨ Premium Active';
          badge.classList.add('btn-primary');
          badge.disabled = true;
        }
      }
    } else {
      this.disconnectWebSocket();
    }
  },

  // Update Navigation Elements
  syncNavbarProfile() {
    const avatar = document.getElementById('nav-avatar');
    const username = document.getElementById('nav-username');
    const root = document.getElementById('app-root');
    const creatorAvatar = document.getElementById('creator-avatar');

    if (this.currentUser) {
      root.style.display = 'grid'; // reveal SPA dashboard
      const initials = this.currentUser.username[0].toUpperCase();
      
      if (avatar) avatar.textContent = initials;
      if (creatorAvatar) creatorAvatar.textContent = initials;
      if (username) username.textContent = `@${this.currentUser.username}`;

      // Check if admin to reveal dashboard tab
      const adminNav = document.getElementById('nav-admin');
      if (adminNav && (this.currentUser.username.toLowerCase() === 'admin' || this.currentUser.id === 1)) {
        adminNav.style.display = 'flex';
      }
    } else {
      root.style.display = 'none';
    }
  },

  // Update Wallet UI (Supermoney)
  updateWalletUI() {
    const balanceText = document.getElementById('header-wallet-balance');
    const walletMainBal = document.getElementById('wallet-main-bal');
    const coinsText = document.getElementById('header-coins-count');
    const walletCoins = document.getElementById('wallet-coins');
    const rewardsText = document.getElementById('header-rewards-count');
    const walletXp = document.getElementById('wallet-xp');

    if (this.currentUser) {
      const formatted = `$${formatPrice(this.currentUser.walletBalance.toFixed(2))}`;
      if (balanceText) balanceText.textContent = formatted;
      if (walletMainBal) walletMainBal.textContent = formatted;
      
      if (coinsText) coinsText.textContent = this.currentUser.coins;
      if (walletCoins) walletCoins.textContent = this.currentUser.coins;

      if (rewardsText) rewardsText.textContent = this.currentUser.rewardPoints;
      if (walletXp) walletXp.textContent = `${this.currentUser.rewardPoints} XP`;
    }
  },

  // Update specific wallet balance amount
  setWalletBalance(amount) {
    if (this.currentUser) {
      this.currentUser.walletBalance = amount;
      this.updateWalletUI();
    }
  },

  // Sync wallet stats
  setWalletStats(balance, coins, rewardPoints) {
    if (this.currentUser) {
      this.currentUser.walletBalance = balance;
      this.currentUser.coins = coins;
      this.currentUser.rewardPoints = rewardPoints;
      this.updateWalletUI();
    }
  },

  // Initialize WebSockets connection
  initWebSocket(userId) {
    if (this.socket) return;

    // Connect to local Socket.io server
    this.socket = io({
      withCredentials: true
    });

    this.socket.on('connect', () => {
      console.log('Socket.io connected successfully.');
      this.socket.emit('join_user', userId);
    });

    // Handle real-time incoming chat messages
    this.socket.on('new_message', (msg) => {
      console.log('New message received:', msg);
      
      const isChattingWithSender = this.activeChatPartner && 
        (this.activeChatPartner.id === msg.senderId || this.activeChatPartner.id === msg.receiverId);

      if (isChattingWithSender) {
        appendChatMessageBubble(msg);
        scrollChatThreadToBottom();
      } else {
        if (msg.senderId !== this.currentUser.id) {
          showToast(`💬 Message from @user_${msg.senderId}: "${msg.text.substring(0, 15)}..."`);
        }
      }
    });

    // Handle Group messages
    this.socket.on('group_message', (msg) => {
      console.log('Group message received:', msg);
      if (this.activeGroupId === msg.groupId) {
        appendGroupMessageBubble(msg);
        scrollChatThreadToBottom();
      } else {
        showToast(`👥 New message in Group Chat!`);
      }
    });

    // Handle user typing status updates
    this.socket.on('typing_status', (data) => {
      const typingSpan = document.getElementById('chat-partner-typing');
      if (typingSpan && this.activeChatPartner && this.activeChatPartner.id === data.senderId) {
        typingSpan.style.display = data.isTyping ? 'inline' : 'none';
      }
    });

    // Handle notifications
    this.socket.on('notification', async (data) => {
      showToast(data.text);
      
      // Pull fresh details to sync counters
      try {
        const response = await apiRequest('/api/auth/me');
        this.setCurrentUser(response.user);
      } catch (err) {
        console.error('Failed to sync details on socket event:', err);
      }
    });
  },

  disconnectWebSocket() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }
};

// Wire logout actions
document.addEventListener('DOMContentLoaded', () => {
  const logoutBtn = document.getElementById('nav-logout-btn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      try {
        await apiRequest('/api/auth/logout', { method: 'POST' });
        showToast('Logged out successfully.');
        State.setCurrentUser(null);
        setTimeout(() => {
          window.location.replace('auth.html');
        }, 1000);
      } catch (err) {
        showToast('Logout failed. ' + err.message, 'error');
      }
    });
  }
});
