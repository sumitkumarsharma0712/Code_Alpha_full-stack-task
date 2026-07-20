// SocialVerse AI Ecosystem Coordinator & Single-Page Application Router

// SPA Router Dispatcher
async function router() {
  const hash = window.location.hash || '#feed';
  
  const views = document.querySelectorAll('.feed-view');
  views.forEach(v => v.classList.remove('active-view'));

  const navItems = document.querySelectorAll('.nav-item');
  navItems.forEach(item => item.classList.remove('active'));

  if (hash.startsWith('#profile')) {
    document.getElementById('view-profile').classList.add('active-view');
    
    const urlParams = new URLSearchParams(hash.split('?')[1] || '');
    const userId = urlParams.get('id') || (State.currentUser && State.currentUser.id);
    
    if (userId) {
      loadUserProfile(userId);
    }
  } else if (hash === '#search') {
    document.getElementById('view-search').classList.add('active-view');
    document.getElementById('nav-search').classList.add('active');
    
    document.getElementById('directory-search-input').value = '';
    loadSearchResults('');
  } else if (hash === '#music') {
    document.getElementById('view-music').classList.add('active-view');
    document.getElementById('nav-music').classList.add('active');
    
    loadSpotifyTracks();
    loadSpotifyPlaylists();
  } else if (hash === '#wallet') {
    document.getElementById('view-wallet').classList.add('active-view');
    document.getElementById('nav-wallet').classList.add('active');
    
    State.updateWalletUI();
  } else if (hash === '#admin') {
    document.getElementById('view-admin').classList.add('active-view');
    document.getElementById('nav-admin').classList.add('active');
    
    loadAdminDashboardStats();
  } else {
    // Default to Discovery feed
    document.getElementById('view-feed').classList.add('active-view');
    document.getElementById('nav-feed').classList.add('active');
    
    loadInstagramFeed();
  }
}

// --- DISCOVERY FEED LOAD ---
async function loadInstagramFeed() {
  const container = document.getElementById('timeline-posts-container');
  if (!container) return;
  container.innerHTML = '<div class="spinner" style="margin: 3rem auto;"></div>';

  const isReels = document.getElementById('feed-filter-reels').classList.contains('active');
  const isFollowing = document.getElementById('feed-filter-following').classList.contains('active');

  let feedType = 'foryou';
  if (isReels) feedType = 'reels';
  if (isFollowing) feedType = 'following';

  try {
    const data = await apiRequest(`/api/posts/feed?feedType=${feedType}`);
    container.innerHTML = '';

    if (data.posts.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <span style="font-size: 3rem;">📸</span>
          <h3>No Visual Posts Yet</h3>
          <p>Be the first to share an Image, video Reel, or Poll with the community!</p>
        </div>
      `;
      return;
    }

    data.posts.forEach(p => {
      const card = document.createElement('div');
      card.innerHTML = renderPostCard(p);
      const cardElement = card.firstElementChild;
      container.appendChild(cardElement);
      bindPostCardEvents(cardElement, p);
    });

  } catch (err) {
    container.innerHTML = `<p style="color: var(--danger-color); text-align: center; padding: 2rem;">Failed to fetch feed: ${err.message}</p>`;
  }
}

// Toggle Post creator composer inputs
function toggleCreatorInputs(type) {
  const mediaInput = document.getElementById('post-media-url');
  const pollInput = document.getElementById('post-poll-options');

  if (type === 'POLL') {
    mediaInput.style.display = 'none';
    mediaInput.required = false;
    pollInput.style.display = 'block';
    pollInput.required = true;
  } else {
    mediaInput.style.display = 'block';
    mediaInput.required = true;
    pollInput.style.display = 'none';
    pollInput.required = false;
  }
}

// Post Creator submit handler
document.getElementById('create-post-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  
  const textarea = document.getElementById('post-textarea');
  const mediaInput = document.getElementById('post-media-url');
  const pollInput = document.getElementById('post-poll-options');

  const caption = textarea.value.trim();
  const mediaUrl = mediaInput.value.trim();
  const type = document.querySelector('input[name="post-type"]:checked').value;
  
  // Format poll options if type is POLL
  let pollOptions = [];
  if (type === 'POLL') {
    pollOptions = pollInput.value.split(',').map(s => s.trim()).filter(Boolean);
    if (pollOptions.length < 2) {
      showToast('Polls require at least 2 choices separated by commas.', 'error');
      return;
    }
  }

  try {
    await apiRequest('/api/posts', {
      method: 'POST',
      body: JSON.stringify({ mediaUrl, caption, type, pollOptions })
    });

    textarea.value = '';
    mediaInput.value = '';
    pollInput.value = '';
    toggleCreatorInputs('IMAGE');
    document.querySelector('input[name="post-type"][value="IMAGE"]').checked = true;

    showToast('Published to SocialVerse feed!');
    loadInstagramFeed();
  } catch (err) {
    showToast(err.message, 'error');
  }
});

// Feed filter chip events
document.getElementById('feed-filter-foryou').addEventListener('click', (e) => {
  setActiveFilter(e.target);
  loadInstagramFeed();
});
document.getElementById('feed-filter-following').addEventListener('click', (e) => {
  setActiveFilter(e.target);
  loadInstagramFeed();
});
document.getElementById('feed-filter-reels').addEventListener('click', (e) => {
  setActiveFilter(e.target);
  loadInstagramFeed();
});

function setActiveFilter(target) {
  document.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
  target.classList.add('active');
}


// --- SEARCH DIRECTORY ---
async function loadSearchResults(query) {
  const container = document.getElementById('search-results-container');
  if (!query) {
    container.innerHTML = `
      <div class="empty-state">
        <span style="font-size: 2.5rem;">🔍</span>
        <h3>Explore Network Profiles</h3>
        <p>Type keywords to discover SocialVerse AI creators.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = '<div class="spinner" style="margin: 2rem auto;"></div>';

  try {
    const data = await apiRequest(`/api/chat/contacts`);
    const filtered = data.contacts.filter(u => u.username.toLowerCase().includes(query.toLowerCase()));

    if (filtered.length === 0) {
      container.innerHTML = `<div class="empty-state"><p>No creators match "${escapeHTML(query)}".</p></div>`;
      return;
    }

    container.innerHTML = filtered.map(u => {
      const initials = u.username[0].toUpperCase();
      const badge = u.verified ? '✓' : '';
      return `
        <div class="glass-card user-card animate-slide-up" onclick="navigateToProfile(${u.id})">
          <div class="user-profile-summary">
            <div class="user-avatar">${initials}</div>
            <div>
              <h4>@${u.username} <span class="badge-verified">${badge}</span></h4>
              <p>Community Member</p>
            </div>
          </div>
          <button class="btn btn-secondary" style="padding: 0.35rem 0.75rem; font-size: 0.75rem;">View Profile</button>
        </div>
      `;
    }).join('');

  } catch (err) {
    container.innerHTML = `<p style="color:var(--danger-color); text-align:center;">Search failed: ${err.message}</p>`;
  }
}

let searchTimer = null;
document.getElementById('directory-search-input').addEventListener('input', (e) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    loadSearchResults(e.target.value.trim());
  }, 400);
});


// --- PAYTM FINTECH CARD ACTIONS ---
const sendMoneyModal = document.getElementById('send-money-modal');
const statementModal = document.getElementById('statement-modal');
const giftcardModal = document.getElementById('giftcard-modal');

document.getElementById('header-send-money-btn').addEventListener('click', () => {
  document.getElementById('send-recipient').value = '';
  document.getElementById('send-amount').value = '';
  sendMoneyModal.classList.add('active');
});

document.getElementById('send-money-modal-close').addEventListener('click', () => {
  sendMoneyModal.classList.remove('active');
});

document.getElementById('header-statement-btn').addEventListener('click', () => {
  statementModal.classList.add('active');
  loadWalletLedger();
});

document.getElementById('statement-modal-close').addEventListener('click', () => {
  statementModal.classList.remove('active');
});

// P2P Money Transfer Submit
document.getElementById('send-money-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  
  const recipient = document.getElementById('send-recipient').value.trim();
  const amount = parseFloat(document.getElementById('send-amount').value);
  const btn = document.getElementById('send-money-submit-btn');

  if (!recipient || isNaN(amount) || amount <= 0) return;

  btn.disabled = true;
  btn.textContent = 'Executing Secure transfer...';

  try {
    const data = await apiRequest('/api/wallet/transfer', {
      method: 'POST',
      body: JSON.stringify({ receiverUsername: recipient, amount })
    });

    showToast(data.message);
    State.setWalletStats(data.newBalance, data.coins, data.rewardPoints);
    sendMoneyModal.classList.remove('active');

  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Execute Transfer';
  }
});

// Digital Gift Card sending
const giftBtn = document.getElementById('wallet-gift-btn');
const giftClose = document.getElementById('giftcard-modal-close');
if (giftBtn) {
  giftBtn.addEventListener('click', () => {
    document.getElementById('gift-recipient').value = '';
    document.getElementById('gift-amount').value = '';
    giftcardModal.classList.add('active');
  });
}
if (giftClose) {
  giftClose.addEventListener('click', () => {
    giftcardModal.classList.remove('active');
  });
}

document.getElementById('giftcard-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const receiverUsername = document.getElementById('gift-recipient').value.trim();
  const amount = parseFloat(document.getElementById('gift-amount').value);
  const btn = document.getElementById('giftcard-submit-btn');

  btn.disabled = true;
  btn.textContent = 'Processing Vault Gift Card...';

  try {
    const data = await apiRequest('/api/wallet/giftcard', {
      method: 'POST',
      body: JSON.stringify({ receiverUsername, amount })
    });
    showToast(data.message);
    State.setWalletBalance(data.newBalance);
    giftcardModal.classList.remove('active');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Purchase & Send';
  }
});

// Premium Membership Subscriptions Upgrade
const premiumBtn = document.getElementById('wallet-buy-premium-btn');
const upgradeHeaderBtn = document.getElementById('upgrade-premium-btn');

const triggerPremiumSubscription = async () => {
  if (State.currentUser && State.currentUser.isPremium) {
    showToast('You are already an active Premium member!', 'error');
    return;
  }
  const check = confirm('Upgrade to SocialVerse AI Premium? This upgrades your account status, adds a golden verification badge, and credits 50 bonus coins. Cost: $9.99 directly from your wallet balance.');
  if (!check) return;

  try {
    const data = await apiRequest('/api/wallet/premium', { method: 'POST' });
    showToast(data.message);
    State.setWalletStats(data.user.walletBalance, data.user.coins, State.currentUser.rewardPoints);
    
    // Set premium states
    State.currentUser.isPremium = true;
    document.body.classList.add('premium-active');
    if (upgradeHeaderBtn) {
      upgradeHeaderBtn.textContent = '✨ Premium Active';
      upgradeHeaderBtn.classList.add('btn-primary');
      upgradeHeaderBtn.disabled = true;
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
};

if (premiumBtn) premiumBtn.addEventListener('click', triggerPremiumSubscription);
if (upgradeHeaderBtn) upgradeHeaderBtn.addEventListener('click', triggerPremiumSubscription);

// Ledger logs statements loading
async function loadWalletLedger() {
  const container = document.getElementById('statement-table-container');
  container.innerHTML = '<div class="spinner" style="margin: 2rem auto;"></div>';

  try {
    const data = await apiRequest('/api/wallet/statement');
    
    if (data.statement.length === 0) {
      container.innerHTML = '<div style="color:var(--text-muted); text-align:center; padding: 2rem 0;">No logs statement records in the ledger.</div>';
      return;
    }

    let rowsHTML = data.statement.map(tx => {
      const isSender = tx.senderId === State.currentUser.id;
      const displayAmount = isSender ? `-$${tx.amount.toFixed(2)}` : `+$${tx.amount.toFixed(2)}`;
      const amountClass = isSender ? 'amount-out' : 'amount-in';
      
      let eventLabel = 'P2P Transfer 💳';
      if (tx.type === 'POST_TIPPING') eventLabel = 'Creator Tip 💸';
      if (tx.type === 'PREMIUM_SUB') eventLabel = 'Premium Sub ✨';
      if (tx.type === 'GIFT_CARD') eventLabel = 'Gift Card 🎁';

      const partnerLabel = isSender ? `to @${tx.receiver.username}` : `from @${tx.sender.username}`;
      const time = new Date(tx.createdAt).toLocaleString();

      return `
        <tr>
          <td>${time}</td>
          <td><strong>${eventLabel}</strong> ${partnerLabel}</td>
          <td class="${amountClass}">${displayAmount}</td>
          <td><span style="color:var(--success-color); font-weight:700;">SUCCESS</span></td>
        </tr>
      `;
    }).join('');

    container.innerHTML = `
      <table class="statement-table">
        <thead>
          <tr>
            <th>Timestamp</th>
            <th>Description</th>
            <th>Amount</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHTML}
        </tbody>
      </table>
    `;

  } catch (err) {
    container.innerHTML = `<p style="color:var(--danger-color); text-align:center;">Failed to load statements: ${err.message}</p>`;
  }
}


// --- ADMIN MANAGEMENT DASHBOARD ---
async function loadAdminDashboardStats() {
  const txCountText = document.getElementById('admin-tx-count');
  const revenueText = document.getElementById('admin-revenue');

  try {
    const data = await apiRequest('/api/wallet/statement');
    const statementList = data.statement;

    txCountText.textContent = statementList.length;

    // Calculate total revenue from vault sub fees ($9.99 premium subscriptions)
    const subFees = statementList
      .filter(tx => tx.type === 'PREMIUM_SUB')
      .reduce((sum, tx) => sum + tx.amount, 0);

    revenueText.textContent = `$${formatPrice(subFees.toFixed(2))}`;

  } catch (err) {
    console.warn('Failed to load admin stats:', err.message);
  }
}


// Nav profile click helper
function navigateToProfile(userId) {
  window.location.hash = `#profile?id=${userId}`;
}


// --- APP INITIALIZER BOOTSTRAP ---
async function initApp() {
  const localTheme = localStorage.getItem('theme') || 'dark';
  document.documentElement.setAttribute('data-theme', localTheme);
  const themeBtn = document.getElementById('theme-toggle-btn');
  if (themeBtn) {
    themeBtn.textContent = localTheme === 'dark' ? '☀️ Light' : '🌙 Dark';
  }

  // Toggle theme click
  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const current = document.documentElement.getAttribute('data-theme');
      const next = current === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem('theme', next);
      themeBtn.textContent = next === 'dark' ? '☀️ Light' : '🌙 Dark';
    });
  }

  try {
    const data = await apiRequest('/api/auth/me');
    State.setCurrentUser(data.user);

    window.addEventListener('hashchange', router);
    router();

    loadChatContacts();
    loadStatusStories();

  } catch (err) {
    resortToAuthScreen();
  }
}

document.addEventListener('DOMContentLoaded', initApp);
