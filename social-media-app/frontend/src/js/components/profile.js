// SocialVerse AI User Profiles Component

// Render Profile Header and Posts Timeline
async function loadUserProfile(userId) {
  const container = document.getElementById('profile-container');
  if (!container) return;
  container.innerHTML = '<div class="spinner" style="margin: 4rem auto;"></div>';

  try {
    // 1. Fetch Profile Data (eager counts likes / follows)
    const profileDetails = await apiRequest(`/api/follow/profile/${userId}`);
    const p = profileDetails.profile;

    const initials = p.username[0].toUpperCase();
    const isOwner = State.currentUser && State.currentUser.id === p.id;
    
    let actionBtnHTML = '';
    if (!isOwner) {
      const btnText = p.isFollowing ? 'Unfollow' : 'Follow';
      const btnClass = p.isFollowing ? 'btn-secondary' : 'btn-primary';
      actionBtnHTML = `<button class="btn ${btnClass}" id="profile-follow-toggle-btn" style="margin-top: 1rem;">${btnText}</button>`;
    } else {
      actionBtnHTML = `<button class="btn btn-secondary" id="profile-edit-trigger-btn" style="margin-top: 1rem;">✏️ Edit Profile</button>`;
    }

    // Skills tag mapping
    let skillsHTML = '';
    if (p.skills) {
      skillsHTML = p.skills.split(',').map(s => `<span class="skill-tag">${escapeHTML(s.trim())}</span>`).join('');
    }

    // Work experience list
    let workHTML = '<p style="color:var(--text-muted); font-size:0.88rem; font-style:italic;">No work milestones registered.</p>';
    if (p.workExperience && p.workExperience.length > 0) {
      workHTML = p.workExperience.map(w => `
        <div class="milestone-item">
          <strong>${escapeHTML(w.role || 'Professional')}</strong> at <span>${escapeHTML(w.company || 'Enterprise')}</span>
        </div>
      `).join('');
    }

    // Education experience list
    let eduHTML = '<p style="color:var(--text-muted); font-size:0.88rem; font-style:italic;">No education milestones registered.</p>';
    if (p.education && p.education.length > 0) {
      eduHTML = p.education.map(e => `
        <div class="milestone-item">
          <strong>${escapeHTML(e.degree || 'Degree')}</strong>, <span>${escapeHTML(e.school || 'Academy')}</span>
        </div>
      `).join('');
    }

    const badgeVerified = p.verified ? '<span class="badge-verified" style="color:#d97706; font-size:1.1rem;" title="Official verified Badge">✓</span>' : '';
    const coverUrl = p.coverPhoto || 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=1200&auto=format&fit=crop';

    container.innerHTML = `
      <!-- Cover wrapper -->
      <div class="profile-cover-wrap">
        <img src="${coverUrl}" alt="Profile Cover">
      </div>

      <div class="profile-header-premium">
        <div class="profile-avatar-large">${initials}</div>
        <h2 style="margin-top:0.5rem;">@${p.username} ${badgeVerified}</h2>
        <p style="font-size:0.85rem; color:var(--text-muted); font-weight:600;">📍 ${escapeHTML(p.location) || 'Remote Network'}</p>
        <p class="profile-bio">${escapeHTML(p.bio) || 'No bio description provided.'}</p>
        
        <div class="profile-stats">
          <div class="stat-item">
            <strong id="profile-followers-count">${p.followersCount}</strong>
            <span>Followers</span>
          </div>
          <div class="stat-item">
            <strong>${p.followingCount}</strong>
            <span>Following</span>
          </div>
        </div>

        <div class="profile-skills-tags">
          ${skillsHTML}
        </div>
        
        ${actionBtnHTML}
      </div>

      <div class="profile-section-card glass-card">
        <h3 style="margin-bottom:1rem; border-bottom:1px solid var(--border-color); padding-bottom:0.5rem;">Professional Experience 💼</h3>
        ${workHTML}
      </div>

      <div class="profile-section-card glass-card">
        <h3 style="margin-bottom:1rem; border-bottom:1px solid var(--border-color); padding-bottom:0.5rem;">Education History 🎓</h3>
        ${eduHTML}
      </div>

      <h3 style="margin-top: 2rem; margin-bottom: 1rem;">Posts by @${p.username}</h3>
      <div class="posts-feed" id="profile-posts-list">
        <!-- Loaded dynamically -->
      </div>
    `;

    // Bind triggers
    if (!isOwner) {
      bindProfileFollowEvents(p);
    } else {
      bindProfileEditEvents(p);
    }

    loadProfilePosts(p.id);

  } catch (err) {
    container.innerHTML = `<div class="empty-state"><h3>Profile Not Found</h3><p>${err.message}</p></div>`;
  }
}

// Bind follow toggle
function bindProfileFollowEvents(profile) {
  const followBtn = document.getElementById('profile-follow-toggle-btn');
  const countText = document.getElementById('profile-followers-count');

  followBtn.addEventListener('click', async () => {
    const originalFollowing = profile.isFollowing;
    const originalCount = profile.followersCount;

    // Toggle
    profile.isFollowing = !originalFollowing;
    profile.followersCount = originalFollowing ? originalCount - 1 : originalCount + 1;

    followBtn.textContent = profile.isFollowing ? 'Unfollow' : 'Follow';
    followBtn.className = `btn ${profile.isFollowing ? 'btn-secondary' : 'btn-primary'}`;
    countText.textContent = profile.followersCount;

    try {
      const method = profile.isFollowing ? 'POST' : 'DELETE';
      await apiRequest(`/api/follow/${profile.id}`, { method });
      showToast(profile.isFollowing ? `Followed @${profile.username}` : `Unfollowed @${profile.username}`);
    } catch (err) {
      showToast(err.message, 'error');
      // Rollback
      profile.isFollowing = originalFollowing;
      profile.followersCount = originalCount;
      followBtn.textContent = originalFollowing ? 'Unfollow' : 'Follow';
      followBtn.className = `btn ${originalFollowing ? 'btn-secondary' : 'btn-primary'}`;
      countText.textContent = originalCount;
    }
  });
}

// Bind edit triggers
const editModal = document.getElementById('edit-profile-modal');
const editClose = document.getElementById('edit-profile-close');
const editForm = document.getElementById('edit-profile-form');
let profileBeingEdited = null;

function bindProfileEditEvents(profile) {
  const editBtn = document.getElementById('profile-edit-trigger-btn');
  if (editBtn) {
    editBtn.addEventListener('click', () => {
      profileBeingEdited = profile;
      document.getElementById('edit-profile-cover').value = profile.coverPhoto || '';
      document.getElementById('edit-profile-skills').value = profile.skills || '';
      document.getElementById('edit-profile-location').value = profile.location || '';
      document.getElementById('edit-profile-bio').value = profile.bio || '';
      
      // Load serialized milestones
      const w = profile.workExperience?.[0] || {};
      const ed = profile.education?.[0] || {};
      document.getElementById('edit-profile-school').value = ed.school || '';
      document.getElementById('edit-profile-degree').value = ed.degree || '';
      document.getElementById('edit-profile-company').value = w.company || '';
      document.getElementById('edit-profile-role').value = w.role || '';

      editModal.classList.add('active');
    });
  }
}

if (editClose) {
  editClose.addEventListener('click', () => {
    editModal.classList.remove('active');
  });
}

if (editForm) {
  editForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const coverPhoto = document.getElementById('edit-profile-cover').value.trim();
    const skills = document.getElementById('edit-profile-skills').value.trim();
    const location = document.getElementById('edit-profile-location').value.trim();
    const bio = document.getElementById('edit-profile-bio').value.trim();
    
    const school = document.getElementById('edit-profile-school').value.trim();
    const degree = document.getElementById('edit-profile-degree').value.trim();
    const company = document.getElementById('edit-profile-company').value.trim();
    const role = document.getElementById('edit-profile-role').value.trim();

    const education = school || degree ? [{ school, degree }] : [];
    const workExperience = company || role ? [{ company, role }] : [];

    try {
      const data = await apiRequest('/api/auth/profile', {
        method: 'POST',
        body: JSON.stringify({ coverPhoto, skills, location, bio, education, workExperience })
      });

      showToast('LinkedIn Milestones saved!');
      editModal.classList.remove('active');
      
      // Refresh user context and load profile
      const userRes = await apiRequest('/api/auth/me');
      State.setCurrentUser(userRes.user);
      loadUserProfile(profileBeingEdited.id);
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}

// Load Profile Posts
async function loadProfilePosts(userId) {
  const postsList = document.getElementById('profile-posts-list');
  if (!postsList) return;
  postsList.innerHTML = '<div class="spinner" style="margin: 2rem auto;"></div>';

  try {
    const data = await apiRequest(`/api/posts/user/${userId}`);
    
    if (data.posts.length === 0) {
      postsList.innerHTML = '<div class="empty-state"><p>No posts published yet.</p></div>';
      return;
    }

    postsList.innerHTML = '';
    data.posts.forEach(p => {
      const card = document.createElement('div');
      card.innerHTML = renderPostCard(p);
      const cardElement = card.firstElementChild;
      postsList.appendChild(cardElement);
      bindPostCardEvents(cardElement, p);
    });

  } catch (err) {
    postsList.innerHTML = `<div style="color: var(--danger-color); text-align: center;">Failed to load posts: ${err.message}</div>`;
  }
}
