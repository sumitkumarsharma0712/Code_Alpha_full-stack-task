// Aura Connect Notifications Component

function renderNotificationItem(n) {
  const initials = n.sender.username[0].toUpperCase();
  const timeAgo = formatTimeAgo(n.createdAt);
  const unreadClass = n.isRead ? '' : 'unread';
  
  let actionText = '';
  if (n.type === 'follow') {
    actionText = 'started following you';
  } else if (n.type === 'like') {
    actionText = `liked your post: "${escapeHTML(truncateString(n.Post.content, 40))}"`;
  } else if (n.type === 'comment') {
    actionText = `replied to your post: "${escapeHTML(truncateString(n.Post.content, 40))}"`;
  }

  return `
    <div class="glass-card notification-item ${unreadClass} animate-slide-up" id="noti-item-${n.id}" data-sender-id="${n.senderId}" data-post-id="${n.postId || ''}">
      <div class="notification-content">
        <div class="user-avatar" style="width: 36px; height: 36px; font-size: 0.95rem;">${initials}</div>
        <div>
          <div class="notification-text">
            <strong>@${n.sender.username}</strong> ${actionText}
          </div>
          <div class="notification-date">${timeAgo}</div>
        </div>
      </div>
    </div>
  `;
}

// Truncate text utility
function truncateString(str, num) {
  if (str.length <= num) return str;
  return str.slice(0, num) + '...';
}

// Bind clicks on notifications (navigates to sender profile or post)
function bindNotificationEvents(element, n) {
  element.addEventListener('click', () => {
    if (n.type === 'follow') {
      window.location.hash = `#profile?id=${n.senderId}`;
    } else if (n.postId) {
      // In our simple SPA, let's open the profile of the receiver or highlight the post
      // Navigate to the post by loading profile of current user or authors
      window.location.hash = `#profile?id=${State.currentUser.id}`;
    }
  });
}
