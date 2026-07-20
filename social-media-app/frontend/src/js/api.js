// Aura Connect Client API request helper with silent refresh interceptor

const API_BASE = '';
let isRefreshing = false;
let failedQueue = [];

// Helper to push retries onto queue during active refresh locks
const processQueue = (error, token = null) => {
  failedQueue.forEach(prom => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve();
    }
  });
  failedQueue = [];
};

// Unified request handler
async function apiRequest(endpoint, options = {}) {
  const url = `${API_BASE}${endpoint}`;
  
  // Setup headers
  options.headers = {
    'Content-Type': 'application/json',
    ...options.headers
  };

  // Include HttpOnly cookies credentials automatically
  options.credentials = 'include';

  try {
    const response = await fetch(url, options);
    
    // Check if unauthorized (token expired)
    if (response.status === 401) {
      const data = await response.json();
      
      // If error is refresh token missing/compromised, abort refresh and redirect
      if (endpoint === '/api/auth/refresh' || data.error.includes('Compromised') || data.error.includes('expired')) {
        resortToAuthScreen();
        throw new Error(data.error);
      }

      // If already active refreshing, queue current request
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve: () => resolve(apiRequest(endpoint, options)), reject });
        });
      }

      isRefreshing = true;

      try {
        // Attempt silent token refresh
        const refreshResponse = await fetch(`${API_BASE}/api/auth/refresh`, {
          method: 'POST',
          credentials: 'include'
        });

        if (!refreshResponse.ok) {
          throw new Error('Refresh token invalid');
        }

        isRefreshing = false;
        processQueue(null);
        
        // Replay original request
        return apiRequest(endpoint, options);
      } catch (refreshError) {
        isRefreshing = false;
        processQueue(refreshError);
        resortToAuthScreen();
        throw refreshError;
      }
    }

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'Request failed');
    }

    return data;
  } catch (error) {
    console.error(`API Request Exception on ${endpoint}:`, error.message);
    throw error;
  }
}

// Redirect client to authentication forms portal
function resortToAuthScreen() {
  if (!window.location.pathname.includes('auth.html')) {
    window.location.href = 'auth.html';
  }
}

// Format Price/Amounts (Standard numbers formatting)
function formatPrice(number) {
  return new Intl.NumberFormat().format(number);
}

// Format Timestamps dynamically (e.g. "5m ago", "2 hours ago")
function formatTimeAgo(dateString) {
  const date = new Date(dateString);
  const now = new Date();
  const seconds = Math.floor((now - date) / 1000);
  
  if (seconds < 60) return 'just now';
  
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

// Toast alerts display utility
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

  toast.innerHTML = `
    <span>${icon}</span>
    <span>${message}</span>
  `;

  container.appendChild(toast);
  setTimeout(() => toast.classList.add('show'), 50);

  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}
