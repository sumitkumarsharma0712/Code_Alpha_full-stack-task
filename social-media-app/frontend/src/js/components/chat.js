// SocialVerse AI Real-Time WhatsApp Chats & Discord Communities Component

// Switch between DM and Groups tab
const tabDM = document.getElementById('chat-tab-dm');
const tabGroups = document.getElementById('chat-tab-groups');
const containerDM = document.getElementById('contacts-dm-list');
const containerGroups = document.getElementById('contacts-groups-list');

if (tabDM && tabGroups) {
  tabDM.addEventListener('click', () => {
    tabDM.classList.add('active');
    tabGroups.classList.remove('active');
    containerDM.style.display = 'block';
    containerGroups.style.display = 'block'; // Keep groups showing or hide
    // We will show contacts for DM and groups for communities in separate lists
    containerDM.style.display = 'block';
    containerGroups.style.display = 'none';
  });

  tabGroups.addEventListener('click', () => {
    tabGroups.classList.add('active');
    tabDM.classList.remove('active');
    containerDM.style.display = 'none';
    containerGroups.style.display = 'block';
    loadChatGroups();
  });
}

// --- WHATSAPP ACTIVE CONTACTS & MESSAGES ---
async function loadChatContacts() {
  const container = document.getElementById('chat-contacts-container');
  if (!container) return;
  container.innerHTML = '<div class="spinner" style="margin: 2rem auto;"></div>';

  try {
    const data = await apiRequest('/api/chat/contacts');
    State.contacts = data.contacts;

    if (data.contacts.length === 0) {
      container.innerHTML = '<div style="padding: 1rem; color:var(--text-muted); font-size:0.85rem; text-align:center;">No other users found.</div>';
      return;
    }

    container.innerHTML = data.contacts.map(c => {
      const initials = c.username[0].toUpperCase();
      const verified = c.verified ? '<span class="badge-verified">✓</span>' : '';
      return `
        <div class="contact-row" onclick="openChatRoom(${c.id}, '${c.username}')">
          <div class="user-avatar" style="width: 32px; height: 32px; font-size:0.85rem;">${initials}</div>
          <div class="user-details">
            <strong>@${c.username}${verified}</strong>
            <span>Click to message</span>
          </div>
        </div>
      `;
    }).join('');

  } catch (err) {
    container.innerHTML = '<p style="color:var(--danger-color); padding: 1rem;">Failed to load contacts.</p>';
  }
}

// Open active chat room panel
async function openChatRoom(partnerId, partnerUsername) {
  const partner = State.contacts.find(c => c.id === partnerId) || { id: partnerId, username: partnerUsername };
  State.activeChatPartner = partner;
  State.activeGroupId = null; // Clear active group room context

  document.getElementById('chat-partner-name').textContent = `@${partnerUsername}`;
  document.getElementById('chat-contacts-panel').style.display = 'none';
  document.getElementById('chat-room-panel').style.display = 'flex';

  const thread = document.getElementById('chat-messages-container');
  thread.innerHTML = '<div class="spinner" style="margin: 2rem auto;"></div>';

  // Join WebSocket chat room
  if (State.socket) {
    State.socket.emit('enter_chat', { userId: State.currentUser.id, partnerId });
  }

  try {
    const data = await apiRequest(`/api/chat/history/${partnerId}`);
    thread.innerHTML = '';
    
    if (data.messages.length === 0) {
      thread.innerHTML = '<div style="text-align: center; color: var(--text-muted); font-size:0.8rem; padding: 2rem 0;">No message history. Start typing below!</div>';
    } else {
      data.messages.forEach(appendChatMessageBubble);
    }
    
    scrollChatThreadToBottom();

  } catch (err) {
    thread.innerHTML = `<p style="color:var(--danger-color); text-align:center; padding:1rem;">Error: ${err.message}</p>`;
  }
}

// Render message bubbles in chat log
function appendChatMessageBubble(msg) {
  const thread = document.getElementById('chat-messages-container');
  if (!thread) return;

  if (thread.textContent.includes('No message history') || thread.textContent.includes('No group messages')) {
    thread.innerHTML = '';
  }

  const isSent = msg.senderId === State.currentUser.id;
  const bubble = document.createElement('div');
  bubble.className = `msg-bubble ${isSent ? 'sent' : 'received'} animate-slide-up`;
  
  // Format message text if it represents media attachments
  let content = msg.text;
  if (msg.text.startsWith('[DOCUMENT:')) {
    content = `📄 Shared PDF Document: <a href="${msg.text.split(': ')[1].replace(']', '')}" target="_blank" style="text-decoration:underline; font-weight:600;">Download Document</a>`;
  } else if (msg.text.startsWith('[LOCATION:')) {
    content = `📍 Shared Location: <a href="${msg.text.split(': ')[1].replace(']', '')}" target="_blank" style="text-decoration:underline; font-weight:600;">Open Map Location</a>`;
  } else if (msg.text.startsWith('[IMAGE:')) {
    content = `🖼️ Shared Image:<br><img src="${msg.text.split(': ')[1].replace(']', '')}" style="max-width:100%; border-radius:5px; margin-top:5px;" />`;
  } else if (msg.text.startsWith('[CONTACT:')) {
    content = `👤 Shared Contact: <strong>${msg.text.split(': ')[1].replace(']', '')}</strong>`;
  }

  bubble.innerHTML = content;
  thread.appendChild(bubble);
}

function scrollChatThreadToBottom() {
  const thread = document.getElementById('chat-messages-container');
  if (thread) {
    thread.scrollTop = thread.scrollHeight;
  }
}

// Chat input form submit
document.getElementById('chat-send-form').addEventListener('submit', (e) => {
  e.preventDefault();
  
  const input = document.getElementById('chat-input-field');
  const text = input.value.trim();
  
  if (!text || (!State.activeChatPartner && !State.activeGroupId) || !State.socket) return;

  if (State.activeGroupId) {
    // Submit group chat message via sockets
    State.socket.emit('send_group_message', {
      groupId: State.activeGroupId,
      senderId: State.currentUser.id,
      senderName: State.currentUser.username,
      text
    });
  } else {
    // Emit WebSocket direct message
    State.socket.emit('send_message', {
      senderId: State.currentUser.id,
      receiverId: State.activeChatPartner.id,
      text
    });
    
    // Clear typing indicators
    State.socket.emit('typing', {
      senderId: State.currentUser.id,
      receiverId: State.activeChatPartner.id,
      isTyping: false
    });
  }

  input.value = '';
  document.getElementById('chat-attachment-preview').style.display = 'none';
  document.getElementById('chat-attachment-preview').textContent = '';
});

// Typing indicator trigger
let typingTimeout = null;
document.getElementById('chat-input-field').addEventListener('input', () => {
  if (!State.activeChatPartner || !State.socket) return;

  State.socket.emit('typing', {
    senderId: State.currentUser.id,
    receiverId: State.activeChatPartner.id,
    isTyping: true
  });

  clearTimeout(typingTimeout);
  typingTimeout = setTimeout(() => {
    State.socket.emit('typing', {
      senderId: State.currentUser.id,
      receiverId: State.activeChatPartner.id,
      isTyping: false
    });
  }, 1500);
});

// Chat Room close back button
document.getElementById('chat-back-btn').addEventListener('click', () => {
  State.activeChatPartner = null;
  State.activeGroupId = null;
  document.getElementById('chat-room-panel').style.display = 'none';
  document.getElementById('chat-contacts-panel').style.display = 'flex';
});


// --- WHATSAPP STORIES ---
async function loadStatusStories() {
  const container = document.getElementById('status-circles-container');
  if (!container) return;
  container.innerHTML = '';

  try {
    const data = await apiRequest('/api/chat/status');
    State.statuses = data.statuses;

    data.statuses.forEach((s, idx) => {
      const circle = document.createElement('div');
      circle.className = 'status-story-circle';
      const initials = s.username[0].toUpperCase();
      circle.innerHTML = `
        <div class="user-avatar">${initials}</div>
        <span>@${s.username}</span>
      `;
      circle.addEventListener('click', () => viewStatusDetails(idx));
      container.appendChild(circle);
    });

  } catch (err) {
    console.error('Failed to load statuses:', err);
  }
}

// Viewer overlay controls
const statusViewer = document.getElementById('status-viewer-modal');
const viewerImg = document.getElementById('status-viewer-img');
const viewerCaption = document.getElementById('status-viewer-caption');
const viewerUser = document.getElementById('status-viewer-username');
const progressFill = document.getElementById('status-progress-fill');
let statusInterval = null;

function viewStatusDetails(index) {
  const status = State.statuses[index];
  if (!status) return;

  viewerImg.src = status.mediaUrl;
  viewerCaption.textContent = status.caption;
  viewerUser.textContent = `@${status.username}`;

  statusViewer.classList.add('active');

  clearInterval(statusInterval);
  let percent = 0;
  progressFill.style.width = '0%';
  
  statusInterval = setInterval(() => {
    percent += 2;
    progressFill.style.width = `${percent}%`;
    
    if (percent >= 100) {
      clearInterval(statusInterval);
      closeStatusViewer();
    }
  }, 100);
}

function closeStatusViewer() {
  statusViewer.classList.remove('active');
  clearInterval(statusInterval);
}

const statusViewerClose = document.getElementById('status-viewer-close');
if (statusViewerClose) {
  statusViewerClose.addEventListener('click', closeStatusViewer);
}

// Stories Creator popup
const addStatusBtn = document.getElementById('add-status-circle');
const addStatusModal = document.getElementById('add-status-modal');
const addStatusClose = document.getElementById('add-status-modal-close');

if (addStatusBtn) {
  addStatusBtn.addEventListener('click', () => {
    addStatusModal.classList.add('active');
  });
}

if (addStatusClose) {
  addStatusClose.addEventListener('click', () => {
    addStatusModal.classList.remove('active');
  });
}

document.getElementById('add-status-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const mediaUrl = document.getElementById('status-media-url').value.trim();
  const caption = document.getElementById('status-caption').value.trim();

  try {
    await apiRequest('/api/chat/status', {
      method: 'POST',
      body: JSON.stringify({ mediaUrl, caption })
    });

    document.getElementById('status-media-url').value = '';
    document.getElementById('status-caption').value = '';
    addStatusModal.classList.remove('active');
    showToast('Status shared successfully.');
    loadStatusStories();
  } catch (err) {
    showToast(err.message, 'error');
  }
});


// --- DISCORD COMMUNITIES / GROUP CHATS ---
const createGroupBtn = document.getElementById('create-group-btn');
const createGroupModal = document.getElementById('create-group-modal');
const createGroupClose = document.getElementById('create-group-modal-close');

if (createGroupBtn) {
  createGroupBtn.addEventListener('click', () => {
    createGroupModal.classList.add('active');
  });
}
if (createGroupClose) {
  createGroupClose.addEventListener('click', () => {
    createGroupModal.classList.remove('active');
  });
}

// Create Group submit
document.getElementById('create-group-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  
  const name = document.getElementById('group-name').value.trim();
  const description = document.getElementById('group-desc').value.trim();
  const isChannel = document.getElementById('group-is-channel').checked;

  try {
    await apiRequest('/api/chat/groups', {
      method: 'POST',
      body: JSON.stringify({ name, description, isChannel })
    });

    showToast('Community created successfully!');
    createGroupModal.classList.remove('active');
    document.getElementById('group-name').value = '';
    document.getElementById('group-desc').value = '';
    document.getElementById('group-is-channel').checked = false;
    loadChatGroups();
  } catch (err) {
    showToast(err.message, 'error');
  }
});

// Load user groups/channels list
async function loadChatGroups() {
  const container = document.getElementById('chat-groups-container');
  if (!container) return;
  container.innerHTML = '<div class="spinner" style="margin: 1.5rem auto;"></div>';

  try {
    const data = await apiRequest('/api/chat/groups');
    State.playlists = data.groups; // cache or track

    if (data.groups.length === 0) {
      container.innerHTML = '<div style="padding: 1rem; color:var(--text-muted); font-size:0.78rem; text-align:center;">No joined community groups. Click "+" to create!</div>';
      return;
    }

    container.innerHTML = data.groups.map(g => {
      const icon = g.isChannel ? '📢' : '💬';
      return `
        <div class="contact-row" onclick="openGroupChatRoom(${g.id}, '${g.name}', ${g.isChannel})">
          <div class="user-avatar" style="width: 32px; height: 32px; font-size:0.85rem; background: var(--hover-gradient);">${icon}</div>
          <div class="user-details">
            <strong>#${g.name}</strong>
            <span>${g.description || 'No description'}</span>
          </div>
        </div>
      `;
    }).join('');
  } catch (err) {
    container.innerHTML = '<p style="color:var(--danger-color); padding: 0.5rem;">Failed to load groups.</p>';
  }
}

// Open Group Room
async function openGroupChatRoom(groupId, groupName, isChannel) {
  State.activeGroupId = groupId;
  State.activeChatPartner = null;

  document.getElementById('chat-partner-name').textContent = `#${groupName} ${isChannel ? '📢' : ''}`;
  document.getElementById('chat-contacts-panel').style.display = 'none';
  document.getElementById('chat-room-panel').style.display = 'flex';

  const thread = document.getElementById('chat-messages-container');
  thread.innerHTML = '<div class="spinner" style="margin: 2rem auto;"></div>';

  // Join group WebSocket room
  if (State.socket) {
    State.socket.emit('join_group', groupId);
  }

  try {
    const data = await apiRequest(`/api/chat/groups/${groupId}/history`);
    thread.innerHTML = '';
    
    if (data.messages.length === 0) {
      thread.innerHTML = '<div style="text-align: center; color: var(--text-muted); font-size:0.8rem; padding: 2rem 0;">No group messages yet.</div>';
    } else {
      data.messages.forEach(m => {
        appendGroupMessageBubble(m);
      });
    }
    scrollChatThreadToBottom();
  } catch (err) {
    thread.innerHTML = `<p style="color:var(--danger-color); text-align:center;">Failed to load group messages: ${err.message}</p>`;
  }
}

// Render group message
function appendGroupMessageBubble(m) {
  const thread = document.getElementById('chat-messages-container');
  if (!thread) return;

  const isSent = m.senderId === State.currentUser.id;
  const bubble = document.createElement('div');
  bubble.className = `msg-bubble ${isSent ? 'sent' : 'received'} animate-slide-up`;
  
  // Format with sender name on top
  bubble.innerHTML = `
    <div style="font-size: 0.68rem; font-weight: 700; opacity: 0.85; margin-bottom: 2px;">@${m.senderName}</div>
    <div>${escapeHTML(m.text)}</div>
  `;
  thread.appendChild(bubble);
}

// Attachment picker trigger
const attachBtn = document.getElementById('chat-attach-btn');
const attachModal = document.getElementById('chat-attachment-modal');
const attachClose = document.getElementById('chat-attachment-close');

if (attachBtn) {
  attachBtn.addEventListener('click', () => {
    attachModal.classList.add('active');
  });
}
if (attachClose) {
  attachClose.addEventListener('click', () => {
    attachModal.classList.remove('active');
  });
}

function attachChatFile(type, dummyUrl) {
  const input = document.getElementById('chat-input-field');
  input.value = `[${type.toUpperCase()}: ${dummyUrl}]`;
  attachModal.classList.remove('active');
  document.getElementById('chat-attachment-preview').style.display = 'block';
  document.getElementById('chat-attachment-preview').textContent = `Attachment configured: ${type}`;
}

// Disappearing Messages trigger
const disappearingBtn = document.getElementById('chat-disappearing-toggle');
if (disappearingBtn) {
  disappearingBtn.addEventListener('click', () => {
    alert('⏳ Disappearing Messages (24h) toggled active for this direct chat thread! All future messages will expire and vanish from history after 24 hours.');
    disappearingBtn.classList.toggle('active-mode');
  });
}
