// Aura Shop Client API Helper

// Use relative pathing since frontend is served statically by the Express backend
const API_URL = '';

// Generic API Request Helper
async function apiRequest(endpoint, options = {}) {
  const url = `${API_URL}${endpoint}`;
  
  // Set headers
  options.headers = {
    'Content-Type': 'application/json',
    ...options.headers
  };

  try {
    const response = await fetch(url, options);
    const data = await response.json();
    
    if (!response.ok) {
      throw new Error(data.error || 'Something went wrong.');
    }
    
    return data;
  } catch (error) {
    console.error(`API Error on ${endpoint}:`, error);
    throw error;
  }
}

// Currency Formatting Helper
function formatPrice(price) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD'
  }).format(price);
}

// Toast Notification Manager
function showToast(message, type = 'success') {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.className = 'toast-container';
    document.body.appendChild(container);
  }

  const toast = document.createElement('div');
  toast.className = `toast glass-panel toast-${type}`;
  
  let icon = '🔔';
  if (type === 'success') icon = '✅';
  if (type === 'error') icon = '❌';
  if (type === 'warning') icon = '⚠️';

  toast.innerHTML = `
    <span>${icon}</span>
    <span>${message}</span>
  `;

  container.appendChild(toast);

  // Trigger animation frame to show
  setTimeout(() => toast.classList.add('show'), 50);

  // Automatically remove after 3.5s
  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

// Global user state caching
let currentUser = null;

// Check Authentication Status
async function checkAuth() {
  try {
    const data = await apiRequest('/api/auth/me');
    currentUser = data.user;
    return currentUser;
  } catch (error) {
    currentUser = null;
    return null;
  }
}

// Update Header Navbar Component dynamically
async function updateNavbar() {
  const userActions = document.getElementById('nav-user-actions');
  const cartBadge = document.getElementById('cart-badge-count');
  
  if (!userActions) return;

  // 1. Fetch Auth status
  await checkAuth();

  // 2. Render user node
  if (currentUser) {
    const initials = currentUser.name.split(' ').map(n => n[0]).join('').toUpperCase().substring(0, 2);
    let adminLink = '';
    if (currentUser.role === 'admin') {
      adminLink = `<a href="admin.html" class="dropdown-item">⚙️ Admin Panel</a>
                   <div class="dropdown-divider"></div>`;
    }

    userActions.innerHTML = `
      <div class="user-menu" id="user-menu-dropdown">
        <div class="user-badge">
          <div class="user-avatar">${initials}</div>
          <span>${currentUser.name}</span>
        </div>
        <div class="dropdown-menu glass-panel" id="user-dropdown-menu">
          ${adminLink}
          <div class="dropdown-item" onclick="handleLogout()">🚪 Sign Out</div>
        </div>
      </div>
    `;

    // Dropdown toggles
    const userBadge = userActions.querySelector('.user-badge');
    const dropMenu = userActions.querySelector('.dropdown-menu');
    userBadge.addEventListener('click', (e) => {
      e.stopPropagation();
      dropMenu.classList.toggle('active');
    });

    document.addEventListener('click', () => {
      if (dropMenu.classList.contains('active')) {
        dropMenu.classList.remove('active');
      }
    });

  } else {
    // Guest view
    userActions.innerHTML = `
      <a href="login.html" class="nav-link">Log In</a>
      <a href="register.html" class="btn btn-primary">Sign Up</a>
    `;
  }

  // 3. Fetch Cart count
  try {
    const cart = await apiRequest('/api/cart');
    const totalCount = cart.reduce((sum, item) => sum + item.quantity, 0);
    if (cartBadge) {
      cartBadge.textContent = totalCount;
      cartBadge.style.display = totalCount > 0 ? 'flex' : 'none';
    }
  } catch (error) {
    if (cartBadge) cartBadge.style.display = 'none';
  }
}

// Handle User Sign Out
async function handleLogout() {
  try {
    await apiRequest('/api/auth/logout', { method: 'POST' });
    showToast('Signed out successfully.');
    currentUser = null;
    setTimeout(() => {
      window.location.href = 'index.html';
    }, 1000);
  } catch (error) {
    showToast('Failed to sign out. ' + error.message, 'error');
  }
}

// Initialize navbar loading when DOM ready
document.addEventListener('DOMContentLoaded', () => {
  updateNavbar();
});
