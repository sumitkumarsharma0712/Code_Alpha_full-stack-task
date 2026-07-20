// SocialVerse AI Instagram & X Post Cards Component

// Render visual post card
function renderPostCard(p) {
  const initials = p.author.username[0].toUpperCase();
  const timeAgo = formatTimeAgo(p.createdAt);
  const isLikedClass = p.isLiked ? 'liked' : '';
  
  // Choose like reactions emoji
  let likeEmoji = '🤍';
  if (p.isLiked) {
    likeEmoji = '❤️';
  }

  const badgeVerified = p.author.verified ? '<span class="badge-verified">✓</span>' : '';
  const premiumTag = p.author.isPremium ? '<span class="skill-tag" style="padding: 1px 5px; font-size: 0.65rem;">PRO</span>' : '';

  // Render Poll container if post type is POLL
  let pollHTML = '';
  if (p.type === 'POLL' && p.pollOptions && p.pollOptions.length > 0) {
    const totalVotes = p.pollVotes.reduce((a, b) => a + b, 0);
    const optionsHTML = p.pollOptions.map((opt, idx) => {
      const votes = p.pollVotes[idx] || 0;
      const percent = totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 0;
      return `
        <button class="poll-option-btn" onclick="votePollOption(${p.id}, ${idx})">
          <div class="poll-option-fill" style="width: ${percent}%;"></div>
          <div class="poll-option-text">
            <span>${escapeHTML(opt)}</span>
            <strong>${percent}% (${votes})</strong>
          </div>
        </button>
      `;
    }).join('');

    pollHTML = `
      <div class="post-poll-container">
        ${optionsHTML}
      </div>
    `;
  }

  return `
    <div class="glass-card post-card animate-slide-up" id="post-card-${p.id}" data-post-id="${p.id}">
      <div class="post-header">
        <div class="post-author" onclick="navigateToProfile(${p.author.id})">
          <div class="user-avatar">${initials}</div>
          <div>
            <strong>@${p.author.username}${badgeVerified} ${premiumTag}</strong>
            <span>${timeAgo}</span>
          </div>
        </div>
        
        <!-- Creator Actions -->
        <div style="display: flex; gap: 0.5rem;">
          <button class="btn btn-secondary tip-creator-btn" style="padding: 0.35rem 0.75rem; font-size: 0.78rem;">
            💸 Tip
          </button>
        </div>
      </div>

      <!-- Poll Details -->
      ${pollHTML}

      <!-- Media contents -->
      ${p.mediaUrl && p.type !== 'POLL' && p.type !== 'TEXT'
        ? `<div class="post-media-container">
            ${p.type === 'REEL' || p.mediaUrl.endsWith('.mp4')
              ? `<video src="${p.mediaUrl}" controls loop muted></video>` 
              : `<img src="${p.mediaUrl}" alt="Feed Post Content" loading="lazy">`
            }
           </div>`
        : ''
      }
      
      <div class="post-caption">
        <p><strong>@${p.author.username}</strong>: ${escapeHTML(p.caption)}</p>
      </div>

      <div class="post-actions">
        <!-- Likes with reaction picker selection -->
        <div style="position: relative; display: inline-block;">
          <button class="post-action-btn like-post-btn ${isLikedClass}" oncontextmenu="showReactionPicker(event, ${p.id}); return false;">
            <span class="like-heart">${likeEmoji}</span>
            <span class="likes-count">${p.likesCount}</span> Reactions
          </button>
        </div>

        <!-- Comments -->
        <button class="post-action-btn comment-post-btn">
          <span>💬</span>
          <span class="comments-count">${p.commentsCount}</span> Comments
        </button>
      </div>
    </div>
  `;
}

function escapeHTML(str) {
  if (!str) return '';
  return str.replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
}

// Vote on a poll choice
async function votePollOption(postId, optionIndex) {
  try {
    const data = await apiRequest(`/api/posts/${postId}/vote`, {
      method: 'POST',
      body: JSON.stringify({ optionIndex })
    });
    showToast('Vote registered successfully!');
    
    // Refresh Discovery feed to sync results
    loadInstagramFeed();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// Bind visual card actions
function bindPostCardEvents(card, post) {
  const likeBtn = card.querySelector('.like-post-btn');
  const commentBtn = card.querySelector('.comment-post-btn');
  const tipBtn = card.querySelector('.tip-creator-btn');

  // Left click like toggles LIKE reaction
  likeBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    togglePostReaction(post.id, 'LIKE');
  });

  // Right click/Long press reaction picker simulated simply by a prompt for demo
  likeBtn.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const rx = prompt('Enter reaction: ❤️ (LOVE), 😂 (LAUGH), 😡 (ANGRY), 👍 (LIKE):');
    let type = 'LIKE';
    if (rx && rx.includes('❤️')) type = 'LOVE';
    if (rx && rx.includes('😂')) type = 'LAUGH';
    if (rx && rx.includes('😡')) type = 'ANGRY';
    togglePostReaction(post.id, type);
  });

  // Comments trigger
  commentBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    openCommentsModal(post);
  });

  // Tipping dialog
  tipBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    const amountStr = prompt(`Enter tip amount for @${post.author.username}:`);
    if (!amountStr) return;
    
    const amount = parseFloat(amountStr);
    if (isNaN(amount) || amount <= 0) {
      showToast('Please enter a positive numeric value.', 'error');
      return;
    }

    try {
      const data = await apiRequest('/api/posts/tip', {
        method: 'POST',
        body: JSON.stringify({ postId: post.id, amount })
      });

      showToast(data.message);
      State.setWalletBalance(data.newBalance);
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}

// Toggle or submit specific post reaction
async function togglePostReaction(postId, reactionType) {
  try {
    const response = await apiRequest(`/api/posts/${postId}/like`, {
      method: 'POST',
      body: JSON.stringify({ reactionType })
    });
    
    showToast(response.liked ? `Reacted with ${reactionType}` : 'Reaction removed');
    loadInstagramFeed();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// --- COMMENTS MODAL INTERACTIVITY ---
const commentsModal = document.getElementById('comments-modal');
const modalClose = document.getElementById('comments-modal-close');
const commentsContainer = document.getElementById('comments-list-container');
const addCommentForm = document.getElementById('add-comment-form');
let activePostForComments = null;

function openCommentsModal(post) {
  activePostForComments = post;
  document.getElementById('comments-modal-post-id').value = post.id;
  document.getElementById('comments-modal-parent-id').value = ''; // clear parent reply hook
  commentsContainer.innerHTML = '<div class="spinner" style="margin: 2rem auto;"></div>';
  commentsModal.classList.add('active');
  loadComments(post.id);
}

async function loadComments(postId) {
  try {
    const data = await apiRequest(`/api/posts/feed`);
    const targetPost = data.posts.find(p => p.id === postId);
    if (targetPost) {
      renderComments(targetPost.comments);
    }
  } catch (err) {
    commentsContainer.innerHTML = `<div style="color: var(--danger-color); text-align:center;">Failed to load comments.</div>`;
  }
}

function renderComments(comments) {
  if (comments.length === 0) {
    commentsContainer.innerHTML = '<div style="color: var(--text-muted); text-align: center; font-style: italic;">No comments yet.</div>';
    return;
  }

  // Render comments with replies nested underneath
  let html = '';
  comments.forEach(c => {
    const initials = c.author.username[0].toUpperCase();
    
    // Sub-comments replies
    let repliesHTML = '';
    if (c.replies && c.replies.length > 0) {
      repliesHTML = c.replies.map(r => {
        const rInitials = r.author.username[0].toUpperCase();
        return `
          <div class="comment-item reply-item" style="margin-left: 2rem; margin-top: 0.5rem; opacity: 0.95;">
            <div class="user-avatar" style="width: 26px; height: 26px; font-size: 0.75rem;">${rInitials}</div>
            <div class="comment-bubble">
              <div class="comment-author-name">@${r.author.username}</div>
              <div class="comment-body" id="comment-text-${r.id}">${escapeHTML(r.content)}</div>
              <div style="margin-top: 4px; font-size: 0.7rem; color: var(--primary-color);">
                <span onclick="triggerAICommentTranslation(${r.id})" style="cursor: pointer; font-weight:600;">🌐 Translate</span>
              </div>
            </div>
          </div>
        `;
      }).join('');
    }

    html += `
      <div class="comment-block" style="border-bottom: 1px solid rgba(255,255,255,0.03); padding-bottom: 0.75rem;">
        <div class="comment-item">
          <div class="user-avatar" style="width: 32px; height: 32px; font-size: 0.85rem;">${initials}</div>
          <div class="comment-bubble">
            <div class="comment-author-name">@${c.author.username}</div>
            <div class="comment-body" id="comment-text-${c.id}">${escapeHTML(c.content)}</div>
            <div style="margin-top: 4px; font-size: 0.72rem; color: var(--primary-color); display: flex; gap: 1rem;">
              <span onclick="triggerCommentReply(${c.id}, '${c.author.username}')" style="cursor: pointer; font-weight:600;">↩️ Reply</span>
              <span onclick="triggerAICommentTranslation(${c.id})" style="cursor: pointer; font-weight:600;">🌐 Translate</span>
            </div>
          </div>
        </div>
        ${repliesHTML}
      </div>
    `;
  });

  commentsContainer.innerHTML = html;
}

// Hook reply selection
function triggerCommentReply(parentId, username) {
  document.getElementById('comments-modal-parent-id').value = parentId;
  const input = document.getElementById('comment-input-field');
  input.placeholder = `Replying to @${username}...`;
  input.focus();
}

// Trigger Instant AI translate
async function triggerAICommentTranslation(commentId) {
  const textContainer = document.getElementById(`comment-text-${commentId}`);
  if (!textContainer) return;
  const text = textContainer.textContent;

  const originalHtml = textContainer.innerHTML;
  textContainer.innerHTML = '<span class="spinner" style="width:14px; height:14px; display:inline-block;"></span> Translating...';

  try {
    const data = await apiRequest('/api/ai/translate', {
      method: 'POST',
      body: JSON.stringify({ text, targetLanguage: 'Spanish' })
    });
    
    textContainer.innerHTML = `${escapeHTML(data.translation)} <small style="display:block; font-size:0.68rem; color:var(--text-muted);">(AI translated from English)</small>`;
  } catch (err) {
    showToast(err.message, 'error');
    textContainer.innerHTML = originalHtml;
  }
}

// Comment submit handler
addCommentForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  
  const contentInput = document.getElementById('comment-input-field');
  const content = contentInput.value.trim();
  const postId = activePostForComments.id;
  const parentId = document.getElementById('comments-modal-parent-id').value;

  if (!content) return;

  // Screening Toxicity via Mock/Gemini AI before publishing!
  try {
    const check = await apiRequest('/api/ai/moderate', {
      method: 'POST',
      body: JSON.stringify({ text: content })
    });

    if (check.isToxic) {
      showToast(`Flagged: ${check.explanation}`, 'error');
      return;
    }
  } catch (err) {
    console.warn('AI moderation skip fallback');
  }

  try {
    await apiRequest(`/api/posts/${postId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ content, parentId })
    });

    contentInput.value = '';
    contentInput.placeholder = 'Write a comment...';
    document.getElementById('comments-modal-parent-id').value = '';
    loadComments(postId);
    
    // Sync counts
    activePostForComments.commentsCount += 1;
    const postCard = document.getElementById(`post-card-${postId}`);
    if (postCard) {
      postCard.querySelector('.comments-count').textContent = activePostForComments.commentsCount;
    }
    
  } catch (err) {
    showToast(err.message, 'error');
  }
});

// Close comments modal
if (modalClose) {
  modalClose.addEventListener('click', () => {
    commentsModal.classList.remove('active');
    activePostForComments = null;
  });
}
