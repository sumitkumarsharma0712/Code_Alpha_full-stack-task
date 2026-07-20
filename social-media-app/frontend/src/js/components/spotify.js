// SocialVerse AI Spotify Music Component

// Load Spotify Tracks List in Hub
async function loadSpotifyTracks() {
  const container = document.getElementById('tracks-list-container');
  if (!container) return;
  container.innerHTML = '<div class="spinner" style="margin: 1.5rem auto;"></div>';

  try {
    const data = await apiRequest('/api/spotify/tracks');
    State.tracks = data.tracks;

    if (data.tracks.length === 0) {
      container.innerHTML = '<p style="color:var(--text-muted); text-align:center;">No soundtracks in database catalog.</p>';
      return;
    }

    container.innerHTML = data.tracks.map(t => {
      return `
        <div class="track-row-item animate-slide-up" id="track-item-${t.id}">
          <div style="display:flex; align-items:center; gap:0.75rem;">
            <span style="font-size:1.25rem; cursor:pointer;" onclick="playSpotifyTrackDirect(${t.id})">▶️</span>
            <div>
              <strong>${escapeHTML(t.title)}</strong>
              <small style="display:block; color:var(--text-muted);">${escapeHTML(t.artist)} • ${escapeHTML(t.album || 'Single')}</small>
            </div>
          </div>
          <div style="display:flex; gap:0.5rem;">
            <button class="btn btn-secondary" style="padding:0.25rem 0.5rem; font-size:0.7rem;" onclick="setTrackAsProfileMusic(${t.id})">👤 Set Profile</button>
            <button class="btn btn-secondary" style="padding:0.25rem 0.5rem; font-size:0.7rem;" onclick="shareTrackToPostCreator(${t.id}, '${escapeHTML(t.title)}')">🔗 Attach Post</button>
          </div>
        </div>
      `;
    }).join('');

  } catch (err) {
    container.innerHTML = `<p style="color:var(--danger-color);">Error loading tracks: ${err.message}</p>`;
  }
}

// Play a track directly
function playSpotifyTrackDirect(trackId) {
  const track = State.tracks.find(t => t.id === trackId);
  if (!track) return;

  // Toggle play/pause if same track
  if (State.currentTrack && State.currentTrack.id === track.id) {
    toggleTrackPlayState();
    return;
  }

  // Stop current audio if playing
  if (State.currentAudio) {
    State.currentAudio.pause();
    State.currentAudio = null;
  }

  State.currentTrack = track;
  State.currentAudio = new Audio(track.audioUrl);
  State.currentAudio.volume = State.volume;
  State.currentAudio.play();
  State.isPlaying = true;

  updateSpotifyMiniPlayerUI();
  bindAudioTimeTracker();
}

// Play or pause current track
function toggleTrackPlayState() {
  if (!State.currentAudio) return;

  if (State.isPlaying) {
    State.currentAudio.pause();
    State.isPlaying = false;
  } else {
    State.currentAudio.play();
    State.isPlaying = true;
  }
  updateSpotifyMiniPlayerUI();
}

// Bind audio element time trackers
function bindAudioTimeTracker() {
  if (!State.currentAudio) return;

  const currentText = document.getElementById('player-time-current');
  const totalText = document.getElementById('player-time-total');
  const fill = document.getElementById('player-progress-fill');

  State.currentAudio.addEventListener('timeupdate', () => {
    if (!State.currentAudio) return;
    const cur = State.currentAudio.currentTime;
    const dur = State.currentAudio.duration || State.currentTrack.duration;
    
    const fillPercent = (cur / dur) * 100;
    if (fill) fill.style.width = `${fillPercent}%`;

    if (currentText) currentText.textContent = formatAudioTime(cur);
    if (totalText) totalText.textContent = formatAudioTime(dur);
  });

  State.currentAudio.addEventListener('ended', () => {
    // Play next or stop
    State.isPlaying = false;
    updateSpotifyMiniPlayerUI();
  });
}

function formatAudioTime(seconds) {
  if (isNaN(seconds)) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

// Update playbar widgets
function updateSpotifyMiniPlayerUI() {
  const widget = document.getElementById('spotify-player-widget');
  const playBtn = document.getElementById('player-play-btn');
  const title = document.getElementById('player-track-title');
  const artist = document.getElementById('player-track-artist');
  const img = document.getElementById('player-track-img');

  if (State.currentTrack) {
    widget.style.display = 'flex';
    title.textContent = State.currentTrack.title;
    artist.textContent = State.currentTrack.artist;
    if (State.currentTrack.coverUrl) img.src = State.currentTrack.coverUrl;
    
    playBtn.textContent = State.isPlaying ? '⏸️' : '▶️';
  }
}

// Bind mini player buttons
document.addEventListener('DOMContentLoaded', () => {
  const playBtn = document.getElementById('player-play-btn');
  if (playBtn) {
    playBtn.addEventListener('click', toggleTrackPlayState);
  }

  // Volume toggles
  const volBtn = document.getElementById('player-volume-btn');
  if (volBtn) {
    volBtn.addEventListener('click', () => {
      if (State.currentAudio) {
        if (State.currentAudio.volume > 0) {
          State.currentAudio.volume = 0;
          volBtn.textContent = '🔇';
        } else {
          State.currentAudio.volume = State.volume;
          volBtn.textContent = '🔊';
        }
      }
    });
  }

  // ProgressBar seek
  const progressTrack = document.getElementById('player-progress-track');
  if (progressTrack) {
    progressTrack.addEventListener('click', (e) => {
      if (!State.currentAudio) return;
      const rect = progressTrack.getBoundingClientRect();
      const clickX = e.clientX - rect.left;
      const width = rect.width;
      const pct = clickX / width;
      
      const dur = State.currentAudio.duration || State.currentTrack.duration;
      State.currentAudio.currentTime = pct * dur;
    });
  }
});

// Set profile soundtrack
async function setTrackAsProfileMusic(trackId) {
  try {
    await apiRequest('/api/spotify/profile-music', {
      method: 'POST',
      body: JSON.stringify({ trackId })
    });
    showToast('Soundtrack set as profile status successfully!');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// Attach track to post creator input
function shareTrackToPostCreator(trackId, title) {
  const input = document.getElementById('post-textarea');
  if (input) {
    input.value += ` 🎵 Jamming to "${title}"! #spotify`;
    showToast('Track attached to post creator details!');
    window.location.hash = '#feed';
  }
}

// --- Spotify Playlist controllers ---
async function loadSpotifyPlaylists() {
  const container = document.getElementById('playlists-list-container');
  if (!container) return;
  container.innerHTML = '';

  try {
    const data = await apiRequest('/api/spotify/playlists');
    if (data.playlists.length === 0) {
      container.innerHTML = '<p style="color:var(--text-muted); font-size:0.8rem; font-style:italic;">No custom playlists shared yet.</p>';
      return;
    }

    container.innerHTML = data.playlists.map(p => {
      return `
        <div class="playlist-card" onclick="playPlaylistTracks('${p.tracks}')">
          <strong>📂 ${escapeHTML(p.name)}</strong>
          <small style="display:block; margin-top:2px; color:var(--text-muted);">${escapeHTML(p.description || 'Collaborative Sync')}</small>
        </div>
      `;
    }).join('');
  } catch (err) {
    console.error('Failed to load playlists:', err);
  }
}

// Play playlist tracks sequence
function playPlaylistTracks(tracksCsv) {
  if (!tracksCsv) {
    showToast('Playlist is empty.', 'error');
    return;
  }
  const trackIds = tracksCsv.split(',').map(Number);
  if (trackIds.length > 0) {
    playSpotifyTrackDirect(trackIds[0]);
    showToast('Playing playlist stream sequence...');
  }
}

// Playlist creation overlay binds
const playlistModal = document.getElementById('create-playlist-modal');
const playlistBtn = document.getElementById('music-create-playlist-btn');
const playlistClose = document.getElementById('create-playlist-modal-close');

if (playlistBtn) {
  playlistBtn.addEventListener('click', () => {
    playlistModal.classList.add('active');
  });
}
if (playlistClose) {
  playlistClose.addEventListener('click', () => {
    playlistModal.classList.remove('active');
  });
}

document.getElementById('create-playlist-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = document.getElementById('playlist-name').value.trim();
  const description = document.getElementById('playlist-desc').value.trim();

  try {
    await apiRequest('/api/spotify/playlists', {
      method: 'POST',
      body: JSON.stringify({ name, description, collaborative: true })
    });

    showToast('Playlist created!');
    playlistModal.classList.remove('active');
    document.getElementById('playlist-name').value = '';
    document.getElementById('playlist-desc').value = '';
    loadSpotifyPlaylists();
  } catch (err) {
    showToast(err.message, 'error');
  }
});
