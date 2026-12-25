/* ------------------ STATE ------------------ */
const currentSong = new Audio();
currentSong.volume = 0.7;

let activePlaylist = {
  type: "folder", // "folder" | "custom"
  id: "cs",
  name: "I Love You"
};

// Array of normalized tracks: { id, title, artist, src, isBlob, fileName }
let activeTracks = [];
let currentTrackIndex = -1;
let lastVolume = 0.7;
let activeObjectUrls = [];
let searchQuery = "";
let mobileSearchQuery = "";
let isSeeking = false;
let currentMobileTab = "home";
let pendingTrackToAdd = null;

const DEFAULT_COVER = "songs/cs/cover.jpg";
const LIKED_SONGS_KEY = "spotify_liked_songs_v1";
const LIKED_PLAYLISTS_KEY = "spotify_liked_playlists_v1";
const RECENT_SONGS_KEY = "spotify_recent_songs_v1";

function readStorageJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (err) {
    return fallback;
  }
}

function writeStorageJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn("Could not save to localStorage:", err);
  }
}

let likedSongs = readStorageJSON(LIKED_SONGS_KEY, []);
let likedPlaylists = readStorageJSON(LIKED_PLAYLISTS_KEY, []);
let recentSongs = readStorageJSON(RECENT_SONGS_KEY, []);

/* Built-in folder catalog fallback (works even if directory listing is disabled) */
const BUILTIN_FOLDERS = {
  cs: {
    title: "I Love You",
    description: "Love is in the air",
    cover: "songs/cs/cover.jpg",
    files: [
      "music-free-458044.mp3",
      "music-free-458044 - Copy.mp3"
    ]
  },
  new: {
    title: "Bright Songs",
    description: "Bright Songs for you",
    cover: "songs/new/cover2.jpg",
    files: [
      "Tu Hi Haqeeqat Lyric Video - Tum MileEmraan Hashmi,Soha Ali KhanPritamJaved AliShadab - SonyMusicIndiaVEVO.mp3"
    ]
  },
  ucs: {
    title: "Dark Horse",
    description: "Dark Songs for you",
    cover: "https://i.scdn.co/image/ab67706f00000002b55b6074da1d43715fc16d6d",
    files: [
      "Wiz Khalifa - See You Again ft. Charlie Puth [Official Video] Furious 7 Soundtrack - Wiz Khalifa Music.mp3",
      "Wiz Khalifa - See You Again ft. Charlie Puth [Official Video] Furious 7 Soundtrack - Wiz Khalifa Music - Copy.mp3"
    ]
  }
};

/* ------------------ DOM ELEMENTS ------------------ */
const playBtn = document.getElementById("play");
const prevBtn = document.getElementById("previous");
const nextBtn = document.getElementById("next");
const songInfo = document.querySelector(".songInfo");
const songTime = document.querySelector(".songTime");
const seekbar = document.getElementById("seekbar");
const seekbarFill = document.getElementById("seekbarFill");
const seekCircle = document.getElementById("seekCircle");
const volumeIcon = document.getElementById("volumeIcon");
const volumeSlider = document.getElementById("volumeSlider");

const songListContainer = document.getElementById("songListContainer");
const songUL = songListContainer.querySelector("ul");
const cardContainer = document.getElementById("cardContainer");

const activePlaylistName = document.getElementById("activePlaylistName");
const activePlaylistBadge = document.getElementById("activePlaylistBadge");
const addMp3Btn = document.getElementById("addMp3Btn");
const mp3FileInput = document.getElementById("mp3FileInput");

const createPlaylistSidebarBtn = document.getElementById("createPlaylistSidebarBtn");
const createPlaylistMainBtn = document.getElementById("createPlaylistMainBtn");
const playlistModal = document.getElementById("playlistModal");
const closePlaylistModal = document.getElementById("closePlaylistModal");
const cancelPlaylistBtn = document.getElementById("cancelPlaylistBtn");
const createPlaylistForm = document.getElementById("createPlaylistForm");
const playlistNameInput = document.getElementById("playlistNameInput");
const playlistDescInput = document.getElementById("playlistDescInput");
const playlistCoverInput = document.getElementById("playlistCoverInput");

const searchNav = document.getElementById("searchNav");
const homeNav = document.getElementById("homeNav");
const searchBox = document.getElementById("searchBox");
const songSearchInput = document.getElementById("songSearchInput");
const clearSearchBtn = document.getElementById("clearSearchBtn");
const toastEl = document.getElementById("toastNotification");

const rightPane = document.querySelector(".right");
const playbarCover = document.getElementById("playbarCover");
const songArtistMobile = document.getElementById("songArtistMobile");
const mobileSearchInput = document.getElementById("mobileSearchInput");
const mobileClearSearchBtn = document.getElementById("mobileClearSearchBtn");
const mobileLibraryCreateBtn = document.getElementById("mobileLibraryCreateBtn");
const mobileActivePlaylistName = document.getElementById("mobileActivePlaylistName");
const mobileAddMp3Btn = document.getElementById("mobileAddMp3Btn");
const recentSongsList = document.getElementById("recentSongsList");
const recentSongsSub = document.getElementById("recentSongsSub");
const currentPlaylistList = document.getElementById("currentPlaylistList");
const likedSongsList = document.getElementById("likedSongsList");
const likedSongsCount = document.getElementById("likedSongsCount");
const mobileSearchResultsList = document.getElementById("mobileSearchResultsList");

const mobileFooterNav = document.getElementById("mobileFooterNav");
const mobileCreateFooterBtn = document.getElementById("mobileCreateFooterBtn");

const cardOptionsModal = document.getElementById("cardOptionsModal");
const closeOptionsModal = document.getElementById("closeOptionsModal");
const optionsThumb = document.getElementById("optionsThumb");
const optionsTitle = document.getElementById("optionsTitle");
const optionsSubtitle = document.getElementById("optionsSubtitle");
const cardOptionsList = document.getElementById("cardOptionsList");

const addToPlaylistModal = document.getElementById("addToPlaylistModal");
const closePickerModal = document.getElementById("closePickerModal");
const pickerSongName = document.getElementById("pickerSongName");
const pickerCreatePlaylistBtn = document.getElementById("pickerCreatePlaylistBtn");
const playlistPickerList = document.getElementById("playlistPickerList");

/* ------------------ INDEXEDDB (CUSTOM PLAYLISTS & MP3 BLOBS) ------------------ */
const DB_NAME = "spotify_manual_playlists_db";
const DB_VERSION = 1;

function openPlaylistDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains("playlists")) {
        db.createObjectStore("playlists", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("tracks")) {
        const trackStore = db.createObjectStore("tracks", { keyPath: "id" });
        trackStore.createIndex("playlistId", "playlistId", { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function getAllCustomPlaylists() {
  const db = await openPlaylistDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("playlists", "readonly");
    const req = tx.objectStore("playlists").getAll();
    req.onsuccess = () => {
      const list = req.result || [];
      list.sort((a, b) => a.createdAt - b.createdAt);
      resolve(list);
    };
    req.onerror = () => reject(req.error);
  });
}

async function saveCustomPlaylist(playlist) {
  const db = await openPlaylistDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("playlists", "readwrite");
    tx.objectStore("playlists").put(playlist);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function deleteCustomPlaylistFromDB(playlistId) {
  const db = await openPlaylistDB();
  const tracks = await getTracksForCustomPlaylist(playlistId);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["playlists", "tracks"], "readwrite");
    tx.objectStore("playlists").delete(playlistId);
    const trackStore = tx.objectStore("tracks");
    for (const t of tracks) {
      trackStore.delete(t.id);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getTracksForCustomPlaylist(playlistId) {
  const db = await openPlaylistDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("tracks", "readonly");
    const index = tx.objectStore("tracks").index("playlistId");
    const req = index.getAll(playlistId);
    req.onsuccess = () => {
      const list = req.result || [];
      list.sort((a, b) => a.addedAt - b.addedAt);
      resolve(list);
    };
    req.onerror = () => reject(req.error);
  });
}

async function addTracksToCustomPlaylistDB(tracks) {
  const db = await openPlaylistDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("tracks", "readwrite");
    const store = tx.objectStore("tracks");
    for (const track of tracks) {
      store.put(track);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function removeTrackFromCustomPlaylistDB(trackId) {
  const db = await openPlaylistDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("tracks", "readwrite");
    tx.objectStore("tracks").delete(trackId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/* ------------------ HELPERS ------------------ */
let toastTimeout = null;
function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.add("show");
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => {
    toastEl.classList.remove("show");
  }, 2600);
}

function secondsToMinutesSeconds(seconds) {
  if (isNaN(seconds) || !isFinite(seconds)) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s < 10 ? "0" + s : s}`;
}

function getFileName(path) {
  return decodeURIComponent(path)
    .replace(/\\/g, "/")
    .split("/")
    .pop();
}

function cleanSongName(song) {
  return decodeURIComponent(song)
    .replace(/\.mp3$/i, "")
    .replace(/\[.*?\]/g, "")
    .replace(/\(.*?\)/g, "")
    .replace(/\blyrics?\b/gi, "")
    .replace(/\bofficial\b/gi, "")
    .replace(/\baudio\b/gi, "")
    .replace(/\bvideo\b/gi, "")
    .replace(/\bfull\s*song\b/gi, "")
    .replace(/\bhd\b|\b4k\b/gi, "")
    .replace(/\b(ft|feat)\..*/i, "")
    .replace(/\s+-\s*copy\d*/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

function revokeBlobUrls() {
  for (const url of activeObjectUrls) {
    URL.revokeObjectURL(url);
  }
  activeObjectUrls = [];
}

function fileToDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function getTrackKey(track) {
  if (track.key) return track.key;
  if (track.folder && track.fileName) return `folder:${track.folder}:${track.fileName}`;
  if (track.id) return `track:${track.id}`;
  return `src:${track.title}:${track.fileName || track.src || ""}`;
}

function isSongLiked(track) {
  const key = getTrackKey(track);
  return likedSongs.some((s) => s.key === key);
}

function isPlaylistLiked(playlistKey) {
  return likedPlaylists.includes(playlistKey);
}

function serializeTrackMeta(track) {
  return {
    key: getTrackKey(track),
    id: track.id || getTrackKey(track),
    title: track.title || "Untitled",
    artist: track.artist || "Swaraj",
    src: track.isBlob ? "" : (track.src || ""),
    cover: track.cover || DEFAULT_COVER,
    folder: track.folder || "",
    fileName: track.fileName || "",
    isBlob: Boolean(track.isBlob)
  };
}

function toggleLikeSong(track) {
  const key = getTrackKey(track);
  const existingIdx = likedSongs.findIndex((s) => s.key === key);
  if (existingIdx >= 0) {
    likedSongs.splice(existingIdx, 1);
    writeStorageJSON(LIKED_SONGS_KEY, likedSongs);
    showToast(`Removed "${track.title}" from Liked Songs`);
  } else {
    likedSongs.unshift({ ...serializeTrackMeta(track), likedAt: Date.now() });
    writeStorageJSON(LIKED_SONGS_KEY, likedSongs);
    showToast(`Liked "${track.title}"`);
  }
  renderMobileSections();
}

function toggleLikePlaylist(playlistKey, playlistName) {
  const idx = likedPlaylists.indexOf(playlistKey);
  if (idx >= 0) {
    likedPlaylists.splice(idx, 1);
    showToast(`Removed "${playlistName}" from favorites`);
  } else {
    likedPlaylists.push(playlistKey);
    showToast(`Liked "${playlistName}"`);
  }
  writeStorageJSON(LIKED_PLAYLISTS_KEY, likedPlaylists);
}

function recordRecentSong(track) {
  const meta = serializeTrackMeta(track);
  if (meta.isBlob && !meta.src) return; // Blob URLs don't survive reload
  recentSongs = recentSongs.filter((s) => s.key !== meta.key);
  recentSongs.unshift({ ...meta, playedAt: Date.now() });
  if (recentSongs.length > 10) recentSongs = recentSongs.slice(0, 10);
  writeStorageJSON(RECENT_SONGS_KEY, recentSongs);
  renderRecentSongs();
}

function getAllBuiltinTracks() {
  const list = [];
  for (const [folder, meta] of Object.entries(BUILTIN_FOLDERS)) {
    for (const fileName of meta.files) {
      list.push({
        key: `folder:${folder}:${fileName}`,
        id: `folder-${folder}-${fileName}`,
        folder,
        fileName,
        title: cleanSongName(fileName),
        artist: "Swaraj",
        cover: meta.cover || DEFAULT_COVER,
        src: `songs/${folder}/${encodeURIComponent(fileName)}`,
        isBlob: false
      });
    }
  }
  return list;
}

function threeLinesIconHtml() {
  return `<span class="threeLines" aria-hidden="true"><span></span><span></span><span></span></span>`;
}

function heartIconSvg(filled = false) {
  return `<svg viewBox="0 0 24 24" width="20" height="20" fill="${filled ? "#1fdf64" : "none"}" stroke="${filled ? "#1fdf64" : "currentColor"}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>`;
}

function plusCircleIconSvg() {
  return `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"></circle><line x1="12" y1="8" x2="12" y2="16"></line><line x1="8" y1="12" x2="16" y2="12"></line></svg>`;
}

function playIconSvg() {
  return `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><polygon points="6,4 20,12 6,20"></polygon></svg>`;
}

function trashIconSvg() {
  return `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6"></path><path d="M14 11v6"></path></svg>`;
}

/* ------------------ FOLDER SONGS FETCH WITH FALLBACK ------------------ */
async function getFolderSongs(folder) {
  try {
    const res = await fetch(`songs/${folder}/`);
    if (res.ok) {
      const html = await res.text();
      const div = document.createElement("div");
      div.innerHTML = html;
      const links = Array.from(div.getElementsByTagName("a"));
      const discovered = [];

      for (const link of links) {
        const href = link.getAttribute("href") || "";
        if (href.toLowerCase().endsWith(".mp3")) {
          const fileName = getFileName(href);
          if (!discovered.includes(fileName)) {
            discovered.push(fileName);
          }
        }
      }
      if (discovered.length > 0) {
        return discovered;
      }
    }
  } catch (err) {
    // Fallback used when directory listing is unavailable (e.g., Live Server or file://)
  }

  return BUILTIN_FOLDERS[folder]?.files || [];
}

/* ------------------ PLAYER CONTROLS ------------------ */
function updatePlaybarUI(isPlaying) {
  playBtn.src = isPlaying ? "pause.svg" : "play.svg";
  const rows = songUL.querySelectorAll("li");
  rows.forEach((li) => {
    const idx = Number(li.dataset.index);
    const isCurrent = idx === currentTrackIndex;
    li.classList.toggle("active", isCurrent);
    const rowIcon = li.querySelector(".playNow img");
    const rowText = li.querySelector(".playNow span");
    if (rowIcon && rowText) {
      rowIcon.src = isCurrent && isPlaying ? "pause.svg" : "play.svg";
      rowText.textContent = isCurrent && isPlaying ? "Playing" : "Play Now";
    }
  });
  updateMobileActiveTrackUI();
}

function updateMobileActiveTrackUI() {
  const currentKey =
    currentTrackIndex >= 0 && activeTracks[currentTrackIndex]
      ? getTrackKey(activeTracks[currentTrackIndex])
      : "";
  document.querySelectorAll(".mobileTrackCard").forEach((el) => {
    el.classList.toggle("active", Boolean(currentKey && el.dataset.trackKey === currentKey));
  });
}

function playExternalTrack(track) {
  if (!track || !track.src) {
    showToast("This track is unavailable. Open its playlist to play.");
    return;
  }

  // If the track is in the currently active playlist, play it by index
  const activeIdx = activeTracks.findIndex((t) => getTrackKey(t) === getTrackKey(track));
  if (activeIdx >= 0) {
    playTrackAtIndex(activeIdx, false);
    return;
  }

  // Otherwise play it directly
  currentTrackIndex = -1;
  currentSong.src = track.src;
  songInfo.textContent = track.title;
  if (songArtistMobile) songArtistMobile.textContent = track.artist || "Swaraj";
  if (playbarCover) playbarCover.src = track.cover || DEFAULT_COVER;
  songTime.textContent = "0:00 / 0:00";
  seekbarFill.style.width = "0%";
  seekCircle.style.left = "0%";

  recordRecentSong(track);
  currentSong.play().then(() => {
    updatePlaybarUI(true);
  }).catch((err) => {
    console.error("Audio playback error:", err);
    updatePlaybarUI(false);
  });
}

function playTrackAtIndex(index, pauseOnly = false) {
  if (index < 0 || index >= activeTracks.length) return;
  const track = activeTracks[index];
  currentTrackIndex = index;

  currentSong.src = track.src;
  songInfo.textContent = track.title;
  if (songArtistMobile) songArtistMobile.textContent = track.artist || "Swaraj";
  if (playbarCover) playbarCover.src = track.cover || DEFAULT_COVER;
  songTime.textContent = "0:00 / 0:00";
  seekbarFill.style.width = "0%";
  seekCircle.style.left = "0%";

  if (!pauseOnly) {
    recordRecentSong(track);
    currentSong.play().then(() => {
      updatePlaybarUI(true);
    }).catch((err) => {
      console.error("Audio playback error:", err);
      updatePlaybarUI(false);
    });
  } else {
    updatePlaybarUI(false);
  }
}

/* ------------------ RENDER PLAYLIST CARDS ------------------ */
async function renderCustomPlaylistCards() {
  // Remove previously rendered custom cards before re-rendering
  cardContainer.querySelectorAll(".card.customCard").forEach((el) => el.remove());

  const customPlaylists = await getAllCustomPlaylists();

  for (const pl of customPlaylists) {
    const tracks = await getTracksForCustomPlaylist(pl.id);
    const card = document.createElement("div");
    card.className = "card customCard";
    card.dataset.customId = pl.id;

    const coverHtml = pl.coverDataUrl
      ? `<img class="coverImg" src="${pl.coverDataUrl}" alt="${escapeHtml(pl.name)}">`
      : `<div class="customCoverPlaceholder"><img class="invert" src="music.svg" alt="Playlist"></div>`;

    card.innerHTML = `
      <div class="play">
        <img class="invert" src="play.svg" alt="Play">
      </div>
      ${coverHtml}
      <h3>${escapeHtml(pl.name)}</h3>
      <p>${escapeHtml(pl.description || "Manual MP3 playlist")}</p>
      <div class="cardFooterMeta">
        <span class="trackCountTag">${tracks.length} ${tracks.length === 1 ? "song" : "songs"}</span>
        <button type="button" class="deletePlaylistBtn" title="Delete playlist">Delete</button>
      </div>
      <button type="button" class="cardMenuBtn" aria-label="Playlist options" title="Options">
        <span></span><span></span><span></span>
      </button>
    `;

    card.querySelector(".cardMenuBtn").addEventListener("click", (e) => {
      e.stopPropagation();
      openPlaylistOptionsSheet({
        type: "custom",
        id: pl.id,
        name: pl.name,
        description: pl.description || `${tracks.length} songs`,
        cover: pl.coverDataUrl || DEFAULT_COVER
      });
    });

    card.querySelector(".deletePlaylistBtn").addEventListener("click", async (e) => {
      e.stopPropagation();
      await confirmDeleteCustomPlaylist(pl);
    });

    card.addEventListener("click", async () => {
      await loadCustomPlaylist(pl.id, true);
    });

    cardContainer.appendChild(card);
  }

  highlightActiveCard();
}

async function confirmDeleteCustomPlaylist(pl) {
  const confirmed = confirm(`Delete playlist "${pl.name}"?`);
  if (!confirmed) return;

  await deleteCustomPlaylistFromDB(pl.id);
  showToast(`Deleted "${pl.name}"`);

  if (activePlaylist.type === "custom" && activePlaylist.id === pl.id) {
    await loadFolder("cs", false);
  }
  await renderCustomPlaylistCards();
  highlightActiveCard();
}

function highlightActiveCard() {
  cardContainer.querySelectorAll(".card").forEach((card) => {
    const isFolderMatch =
      activePlaylist.type === "folder" && card.dataset.folder === activePlaylist.id;
    const isCustomMatch =
      activePlaylist.type === "custom" && card.dataset.customId === activePlaylist.id;
    card.classList.toggle("activeCard", isFolderMatch || isCustomMatch);
  });
}

/* ------------------ MOBILE TRACK CARDS & SECTIONS ------------------ */
function createMobileTrackCard(track, options = {}) {
  const key = getTrackKey(track);
  const liked = isSongLiked(track);
  const card = document.createElement("div");
  card.className = "mobileTrackCard";
  card.dataset.trackKey = key;

  if (currentTrackIndex >= 0 && activeTracks[currentTrackIndex]) {
    if (getTrackKey(activeTracks[currentTrackIndex]) === key) {
      card.classList.add("active");
    }
  }

  card.innerHTML = `
    <img class="mobileTrackCover" src="${escapeHtml(track.cover || DEFAULT_COVER)}" alt="${escapeHtml(track.title)}">
    <div class="mobileTrackMeta">
      <div class="mobileTrackTitle">${escapeHtml(track.title)}</div>
      <div class="mobileTrackSub">${liked ? '<span class="likedDot">♥</span> ' : ""}${escapeHtml(track.artist || "Swaraj")}</div>
    </div>
    <button type="button" class="trackMenuBtn" aria-label="Song options" title="Options">
      ${threeLinesIconHtml()}
    </button>
  `;

  card.addEventListener("click", (e) => {
    if (e.target.closest(".trackMenuBtn")) return;
    if (typeof options.onPlay === "function") {
      options.onPlay();
    } else {
      playExternalTrack(track);
    }
  });

  card.querySelector(".trackMenuBtn").addEventListener("click", (e) => {
    e.stopPropagation();
    openSongOptionsSheet(track, options);
  });

  return card;
}

function renderRecentSongs() {
  if (!recentSongsList) return;
  recentSongsList.innerHTML = "";

  const usingFallback = recentSongs.length === 0;
  const displayList = usingFallback ? getAllBuiltinTracks().slice(0, 4) : recentSongs;
  if (recentSongsSub) {
    recentSongsSub.textContent = usingFallback ? "Quick picks" : "Recently played";
  }

  if (displayList.length === 0) {
    recentSongsList.innerHTML = `<div class="mobileEmptyHint">Play a song to see it here.</div>`;
    return;
  }

  for (const track of displayList) {
    recentSongsList.appendChild(createMobileTrackCard(track));
  }
}

function renderCurrentPlaylistMobile() {
  if (!currentPlaylistList) return;
  currentPlaylistList.innerHTML = "";

  if (mobileActivePlaylistName) {
    mobileActivePlaylistName.textContent = activePlaylist.name;
    mobileActivePlaylistName.classList.toggle("custom", activePlaylist.type === "custom");
  }
  if (mobileAddMp3Btn) {
    mobileAddMp3Btn.classList.toggle("hidden", activePlaylist.type !== "custom");
  }

  if (activeTracks.length === 0) {
    if (activePlaylist.type === "custom") {
      const empty = document.createElement("div");
      empty.className = "emptyPlaylistState";
      empty.innerHTML = `
        <p>This playlist is empty.</p>
        <p class="emptySub">Add your downloaded .mp3 files or add songs using any card's three-line menu.</p>
        <button type="button" class="emptyAddBtn">+ Add Downloaded MP3s</button>
      `;
      empty.querySelector(".emptyAddBtn").addEventListener("click", () => mp3FileInput.click());
      currentPlaylistList.appendChild(empty);
    } else {
      currentPlaylistList.innerHTML = `<div class="mobileEmptyHint">No songs in this playlist.</div>`;
    }
    return;
  }

  activeTracks.forEach((track, idx) => {
    currentPlaylistList.appendChild(
      createMobileTrackCard(track, {
        removable: activePlaylist.type === "custom",
        removeIndex: idx,
        onPlay: () => {
          if (currentTrackIndex === idx && !currentSong.paused) {
            currentSong.pause();
            updatePlaybarUI(false);
          } else if (currentTrackIndex === idx && currentSong.paused && currentSong.src) {
            currentSong.play();
            updatePlaybarUI(true);
          } else {
            playTrackAtIndex(idx, false);
          }
        }
      })
    );
  });
}

function renderLikedSongsMobile() {
  if (!likedSongsList) return;
  likedSongsList.innerHTML = "";
  if (likedSongsCount) likedSongsCount.textContent = String(likedSongs.length);

  if (likedSongs.length === 0) {
    likedSongsList.innerHTML = `<div class="mobileEmptyHint">Tap the three-line menu on any song and choose "Like Song".</div>`;
    return;
  }

  for (const track of likedSongs) {
    likedSongsList.appendChild(createMobileTrackCard(track));
  }
}

function renderMobileSearchResults() {
  if (!mobileSearchResultsList) return;
  mobileSearchResultsList.innerHTML = "";

  const q = mobileSearchQuery.trim().toLowerCase();
  const poolMap = new Map();
  for (const t of [...activeTracks, ...recentSongs, ...likedSongs, ...getAllBuiltinTracks()]) {
    const key = getTrackKey(t);
    if (!poolMap.has(key)) poolMap.set(key, t);
  }
  const results = Array.from(poolMap.values()).filter(
    (t) =>
      !q ||
      t.title.toLowerCase().includes(q) ||
      (t.artist || "").toLowerCase().includes(q)
  );

  if (results.length === 0) {
    mobileSearchResultsList.innerHTML = `<div class="mobileEmptyHint">No songs match "${escapeHtml(mobileSearchQuery)}".</div>`;
    return;
  }

  for (const track of results) {
    mobileSearchResultsList.appendChild(createMobileTrackCard(track));
  }
}

function renderMobileSections() {
  renderRecentSongs();
  renderCurrentPlaylistMobile();
  renderLikedSongsMobile();
  renderMobileSearchResults();
}

function setMobileTab(tab) {
  currentMobileTab = tab;
  if (rightPane) {
    rightPane.dataset.mobileTab = tab;
    rightPane.scrollTop = 0;
  }
  if (mobileFooterNav) {
    mobileFooterNav.querySelectorAll(".footerNavBtn[data-tab]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === tab);
    });
  }
  if (tab === "search" && mobileSearchInput) {
    setTimeout(() => mobileSearchInput.focus(), 60);
  }
  renderMobileSections();
}

/* ------------------ THREE-LINE OPTIONS SHEET & ADD TO PLAYLIST ------------------ */
function closeOptionsSheet() {
  cardOptionsModal.classList.remove("open");
}

function closeAddToPlaylistPicker() {
  addToPlaylistModal.classList.remove("open");
}

function addOptionRow({ iconHtml, label, sublabel = "", danger = false, active = false, onClick }) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = `optionRow${danger ? " danger" : ""}${active ? " active" : ""}`;
  btn.innerHTML = `
    <span class="optionIcon">${iconHtml}</span>
    <span class="optionText">
      <span class="optionLabel">${escapeHtml(label)}</span>
      ${sublabel ? `<span class="optionSub">${escapeHtml(sublabel)}</span>` : ""}
    </span>
  `;
  btn.addEventListener("click", () => {
    closeOptionsSheet();
    onClick();
  });
  cardOptionsList.appendChild(btn);
}

function openSongOptionsSheet(track, options = {}) {
  const liked = isSongLiked(track);
  optionsThumb.src = track.cover || DEFAULT_COVER;
  optionsTitle.textContent = track.title;
  optionsSubtitle.textContent = track.artist || "Swaraj";
  cardOptionsList.innerHTML = "";

  // First option: Like Song
  addOptionRow({
    iconHtml: heartIconSvg(liked),
    label: liked ? "Unlike Song" : "Like Song",
    sublabel: liked ? "Saved in Liked Songs" : "Add to your Liked Songs",
    active: liked,
    onClick: () => toggleLikeSong(track)
  });

  // Second option: Add to Playlist
  addOptionRow({
    iconHtml: plusCircleIconSvg(),
    label: "Add to Playlist",
    sublabel: "Choose or create a playlist",
    onClick: () => openAddToPlaylistPicker(track)
  });

  // Third option: Play Now
  addOptionRow({
    iconHtml: playIconSvg(),
    label: "Play Now",
    onClick: () => {
      if (typeof options.onPlay === "function") {
        options.onPlay();
      } else {
        playExternalTrack(track);
      }
    }
  });

  if (options.removable && activePlaylist.type === "custom" && typeof options.removeIndex === "number") {
    addOptionRow({
      iconHtml: trashIconSvg(),
      label: "Remove from Playlist",
      danger: true,
      onClick: () => removeCustomTrackById(track.id, options.removeIndex, track.title)
    });
  }

  cardOptionsModal.classList.add("open");
}

function openPlaylistOptionsSheet(plInfo) {
  const plKey = `${plInfo.type}:${plInfo.id}`;
  const liked = isPlaylistLiked(plKey);
  optionsThumb.src = plInfo.cover || DEFAULT_COVER;
  optionsTitle.textContent = plInfo.name;
  optionsSubtitle.textContent = plInfo.description || "Playlist";
  cardOptionsList.innerHTML = "";

  addOptionRow({
    iconHtml: heartIconSvg(liked),
    label: liked ? "Unlike Playlist" : "Like Playlist",
    active: liked,
    onClick: () => toggleLikePlaylist(plKey, plInfo.name)
  });

  addOptionRow({
    iconHtml: plusCircleIconSvg(),
    label: plInfo.type === "custom" ? "Add MP3 Songs" : "Create New Playlist",
    sublabel: plInfo.type === "custom" ? "Add downloaded .mp3 files" : "Build your own playlist",
    onClick: async () => {
      if (plInfo.type === "custom") {
        await loadCustomPlaylist(plInfo.id, false, false);
        mp3FileInput.click();
      } else {
        openPlaylistModal();
      }
    }
  });

  addOptionRow({
    iconHtml: playIconSvg(),
    label: "Play Playlist",
    onClick: async () => {
      if (plInfo.type === "folder") {
        await loadFolder(plInfo.id, true);
      } else {
        await loadCustomPlaylist(plInfo.id, true);
      }
    }
  });

  if (plInfo.type === "custom") {
    addOptionRow({
      iconHtml: trashIconSvg(),
      label: "Delete Playlist",
      danger: true,
      onClick: () => confirmDeleteCustomPlaylist({ id: plInfo.id, name: plInfo.name })
    });
  }

  cardOptionsModal.classList.add("open");
}

async function addTrackToCustomPlaylist(playlistId, playlistName, track) {
  const meta = serializeTrackMeta(track);
  const newTrack = {
    id: `trk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    playlistId,
    fileName: meta.fileName || meta.title,
    title: meta.title,
    artist: meta.artist || "Swaraj",
    cover: meta.cover || DEFAULT_COVER,
    folder: meta.folder || "",
    src: meta.src || "",
    addedAt: Date.now()
  };

  // Preserve Blob data when copying from another custom track if available
  if (track.isBlob && track.id) {
    try {
      const db = await openPlaylistDB();
      const existing = await new Promise((resolve) => {
        const tx = db.transaction("tracks", "readonly");
        const req = tx.objectStore("tracks").get(track.id);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
      if (existing && existing.blob) {
        newTrack.blob = existing.blob;
        newTrack.size = existing.size || existing.blob.size;
      }
    } catch (err) {
      console.warn("Could not copy track blob:", err);
    }
  }

  await addTracksToCustomPlaylistDB([newTrack]);
  await renderCustomPlaylistCards();
  if (activePlaylist.type === "custom" && activePlaylist.id === playlistId) {
    await loadCustomPlaylist(playlistId, false, false);
  }
  showToast(`Added "${meta.title}" to "${playlistName}"`);
}

async function openAddToPlaylistPicker(track) {
  pendingTrackToAdd = track;
  pickerSongName.textContent = track.title;
  playlistPickerList.innerHTML = "";

  const playlists = await getAllCustomPlaylists();
  if (playlists.length === 0) {
    playlistPickerList.innerHTML = `<div class="mobileEmptyHint">No custom playlists yet. Tap "+ Create New Playlist" above.</div>`;
  } else {
    for (const pl of playlists) {
      const tracks = await getTracksForCustomPlaylist(pl.id);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "optionRow";
      btn.innerHTML = `
        <img class="pickerThumb" src="${escapeHtml(pl.coverDataUrl || DEFAULT_COVER)}" alt="">
        <span class="optionText">
          <span class="optionLabel">${escapeHtml(pl.name)}</span>
          <span class="optionSub">${tracks.length} ${tracks.length === 1 ? "song" : "songs"}</span>
        </span>
      `;
      btn.addEventListener("click", async () => {
        await addTrackToCustomPlaylist(pl.id, pl.name, track);
        pendingTrackToAdd = null;
        closeAddToPlaylistPicker();
      });
      playlistPickerList.appendChild(btn);
    }
  }

  addToPlaylistModal.classList.add("open");
}

async function removeCustomTrackById(trackId, idx, title) {
  await removeTrackFromCustomPlaylistDB(trackId);

  const wasPlayingCurrent = currentTrackIndex === idx;
  if (wasPlayingCurrent) {
    currentSong.pause();
    currentSong.removeAttribute("src");
    songInfo.textContent = "Select a song to play";
    if (songArtistMobile) songArtistMobile.textContent = "Ready to play";
    songTime.textContent = "0:00 / 0:00";
    seekbarFill.style.width = "0%";
    seekCircle.style.left = "0%";
    currentTrackIndex = -1;
    playBtn.src = "play.svg";
  } else if (currentTrackIndex > idx) {
    currentTrackIndex -= 1;
  }

  await loadCustomPlaylist(activePlaylist.id, false, false);
  await renderCustomPlaylistCards();
  showToast(`Removed "${title}"`);
}

/* ------------------ RENDER SONG LIST ------------------ */
function renderSongList() {
  songUL.innerHTML = "";

  const existingEmpty = songListContainer.querySelector(".emptyPlaylistState");
  if (existingEmpty) existingEmpty.remove();

  if (activePlaylist.type === "custom" && activeTracks.length === 0) {
    const emptyDiv = document.createElement("div");
    emptyDiv.className = "emptyPlaylistState";
    emptyDiv.innerHTML = `
      <p>This playlist is empty.</p>
      <p class="emptySub">Songs are not auto-filled. Manually add your downloaded .mp3 files below or drag &amp; drop them here.</p>
      <button type="button" class="emptyAddBtn">+ Add Downloaded MP3s</button>
    `;
    emptyDiv.querySelector(".emptyAddBtn").addEventListener("click", () => {
      mp3FileInput.click();
    });
    songListContainer.appendChild(emptyDiv);
    return;
  }

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleTracks = activeTracks
    .map((track, idx) => ({ track, idx }))
    .filter(({ track }) =>
      !normalizedQuery ||
      track.title.toLowerCase().includes(normalizedQuery) ||
      track.artist.toLowerCase().includes(normalizedQuery)
    );

  if (visibleTracks.length === 0 && normalizedQuery) {
    const noMatch = document.createElement("div");
    noMatch.className = "emptyPlaylistState";
    noMatch.innerHTML = `<p>No songs match "${escapeHtml(searchQuery)}".</p>`;
    songListContainer.appendChild(noMatch);
    return;
  }

  for (const { track, idx } of visibleTracks) {
    const li = document.createElement("li");
    li.dataset.index = String(idx);

    const isCurrent = idx === currentTrackIndex;
    const isPlaying = isCurrent && !currentSong.paused;
    if (isCurrent) li.classList.add("active");

    li.innerHTML = `
      <img class="invert" src="music.svg" alt="Track">
      <div class="info">
        <div>${escapeHtml(track.title)}</div>
        <div>${escapeHtml(track.artist)}</div>
      </div>
      <div class="playNow">
        <span>${isPlaying ? "Playing" : "Play Now"}</span>
        <img class="invert" src="${isPlaying ? "pause.svg" : "play.svg"}" alt="Play">
      </div>
      <button type="button" class="trackMenuBtn sidebarMenuBtn" aria-label="Song options" title="Options">
        ${threeLinesIconHtml()}
      </button>
    `;

    li.addEventListener("click", (e) => {
      if (e.target.closest(".trackMenuBtn")) return;
      if (currentTrackIndex === idx && !currentSong.paused) {
        currentSong.pause();
        updatePlaybarUI(false);
      } else if (currentTrackIndex === idx && currentSong.paused && currentSong.src) {
        currentSong.play();
        updatePlaybarUI(true);
      } else {
        playTrackAtIndex(idx, false);
      }
    });

    const menuBtn = li.querySelector(".trackMenuBtn");
    if (menuBtn) {
      menuBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        openSongOptionsSheet(track, {
          removable: activePlaylist.type === "custom",
          removeIndex: idx,
          onPlay: () => playTrackAtIndex(idx, false)
        });
      });
    }

    songUL.appendChild(li);
  }
}

/* ------------------ LOAD BUILT-IN FOLDER ------------------ */
async function loadFolder(folder, autoPlayFirst = false) {
  revokeBlobUrls();
  const folderMeta = BUILTIN_FOLDERS[folder] || { title: folder };
  const files = await getFolderSongs(folder);

  activePlaylist = {
    type: "folder",
    id: folder,
    name: folderMeta.title
  };

  activeTracks = files.map((fileName, idx) => ({
    key: `folder:${folder}:${fileName}`,
    id: `folder-${folder}-${idx}`,
    folder,
    fileName,
    title: cleanSongName(fileName),
    artist: "Swaraj",
    cover: folderMeta.cover || DEFAULT_COVER,
    src: `songs/${folder}/${encodeURIComponent(fileName)}`,
    isBlob: false
  }));

  currentTrackIndex = -1;
  activePlaylistName.textContent = activePlaylist.name;
  activePlaylistBadge.textContent = "Folder";
  activePlaylistBadge.classList.remove("custom");
  addMp3Btn.classList.add("hidden");

  highlightActiveCard();
  renderSongList();
  renderMobileSections();

  if (activeTracks.length > 0) {
    playTrackAtIndex(0, !autoPlayFirst);
  } else {
    songInfo.textContent = "No MP3 songs in this folder";
    if (songArtistMobile) songArtistMobile.textContent = "";
    songTime.textContent = "0:00 / 0:00";
  }
}

/* ------------------ LOAD CUSTOM PLAYLIST ------------------ */
async function loadCustomPlaylist(playlistId, autoPlayFirst = false, resetPlaybackIfEmpty = true) {
  const playlists = await getAllCustomPlaylists();
  const playlist = playlists.find((p) => p.id === playlistId);
  if (!playlist) return;

  revokeBlobUrls();
  const dbTracks = await getTracksForCustomPlaylist(playlistId);

  activePlaylist = {
    type: "custom",
    id: playlist.id,
    name: playlist.name
  };

  activeTracks = dbTracks.map((t) => {
    let src = t.src || "";
    let isBlob = false;
    if (t.blob) {
      src = URL.createObjectURL(t.blob);
      activeObjectUrls.push(src);
      isBlob = true;
    }
    return {
      key: t.folder && t.fileName ? `folder:${t.folder}:${t.fileName}` : `track:${t.id}`,
      id: t.id,
      fileName: t.fileName,
      folder: t.folder || "",
      title: t.title,
      artist: t.artist || "Downloaded MP3",
      cover: t.cover || playlist.coverDataUrl || DEFAULT_COVER,
      src,
      isBlob
    };
  });

  currentTrackIndex = -1;
  activePlaylistName.textContent = playlist.name;
  activePlaylistBadge.textContent = "Custom";
  activePlaylistBadge.classList.add("custom");
  addMp3Btn.classList.remove("hidden");

  highlightActiveCard();
  renderSongList();
  renderMobileSections();

  if (activeTracks.length > 0) {
    playTrackAtIndex(0, !autoPlayFirst);
  } else if (resetPlaybackIfEmpty) {
    currentSong.pause();
    currentSong.removeAttribute("src");
    songInfo.textContent = `${playlist.name} (empty — add MP3s)`;
    if (songArtistMobile) songArtistMobile.textContent = "Add MP3s to play";
    if (playbarCover) playbarCover.src = playlist.coverDataUrl || DEFAULT_COVER;
    songTime.textContent = "0:00 / 0:00";
    seekbarFill.style.width = "0%";
    seekCircle.style.left = "0%";
    playBtn.src = "play.svg";
  }
}

/* ------------------ MANUAL MP3 ADDITION ------------------ */
async function handleManualMp3Files(fileList) {
  if (activePlaylist.type !== "custom") {
    showToast("Create or select a custom playlist first.");
    return;
  }

  const files = Array.from(fileList || []);
  const mp3Files = files.filter(
    (f) => f.name.toLowerCase().endsWith(".mp3") || f.type === "audio/mpeg"
  );

  if (mp3Files.length === 0) {
    showToast("Please choose .mp3 song files.");
    return;
  }

  const now = Date.now();
  const newTracks = mp3Files.map((file, idx) => ({
    id: `trk-${now}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
    playlistId: activePlaylist.id,
    fileName: file.name,
    title: cleanSongName(file.name) || file.name.replace(/\.mp3$/i, ""),
    artist: "Downloaded MP3",
    blob: file,
    size: file.size,
    addedAt: now + idx
  }));

  await addTracksToCustomPlaylistDB(newTracks);
  await loadCustomPlaylist(activePlaylist.id, false, false);
  await renderCustomPlaylistCards();

  const skipped = files.length - mp3Files.length;
  if (skipped > 0) {
    showToast(`Added ${mp3Files.length} MP3(s). Skipped ${skipped} non-MP3 file(s).`);
  } else {
    showToast(`Added ${mp3Files.length} MP3 song${mp3Files.length > 1 ? "s" : ""} to "${activePlaylist.name}"`);
  }
}

/* ------------------ CREATE PLAYLIST MODAL ------------------ */
function openPlaylistModal() {
  playlistModal.classList.add("open");
  playlistNameInput.focus();
}

function closeCreatePlaylistModal() {
  playlistModal.classList.remove("open");
  createPlaylistForm.reset();
}

/* ------------------ INIT & EVENTS ------------------ */
async function main() {
  // Wire built-in folder cards
  cardContainer.querySelectorAll(".card[data-folder]").forEach((card) => {
    const menuBtn = card.querySelector(".cardMenuBtn");
    if (menuBtn) {
      menuBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const folder = card.dataset.folder;
        const meta = BUILTIN_FOLDERS[folder] || { title: folder, description: "Playlist", cover: DEFAULT_COVER };
        openPlaylistOptionsSheet({
          type: "folder",
          id: folder,
          name: meta.title,
          description: meta.description,
          cover: meta.cover || DEFAULT_COVER
        });
      });
    }

    card.addEventListener("click", async (e) => {
      if (e.target.closest(".cardMenuBtn")) return;
      const folder = card.dataset.folder;
      await loadFolder(folder, true);
    });
  });

  setMobileTab("home");
  await renderCustomPlaylistCards();
  await loadFolder("cs", false);

  // Mobile footer navigation
  if (mobileFooterNav) {
    mobileFooterNav.querySelectorAll(".footerNavBtn[data-tab]").forEach((btn) => {
      btn.addEventListener("click", () => setMobileTab(btn.dataset.tab));
    });
  }
  if (mobileCreateFooterBtn) {
    mobileCreateFooterBtn.addEventListener("click", openPlaylistModal);
  }
  if (mobileLibraryCreateBtn) {
    mobileLibraryCreateBtn.addEventListener("click", openPlaylistModal);
  }
  if (mobileAddMp3Btn) {
    mobileAddMp3Btn.addEventListener("click", () => mp3FileInput.click());
  }

  // Mobile search bar
  if (mobileSearchInput) {
    mobileSearchInput.addEventListener("input", (e) => {
      mobileSearchQuery = e.target.value;
      renderMobileSearchResults();
    });
  }
  if (mobileClearSearchBtn) {
    mobileClearSearchBtn.addEventListener("click", () => {
      mobileSearchQuery = "";
      mobileSearchInput.value = "";
      renderMobileSearchResults();
      mobileSearchInput.focus();
    });
  }

  // Three-line options & add-to-playlist modals
  closeOptionsModal.addEventListener("click", closeOptionsSheet);
  cardOptionsModal.addEventListener("click", (e) => {
    if (e.target === cardOptionsModal) closeOptionsSheet();
  });

  closePickerModal.addEventListener("click", () => {
    pendingTrackToAdd = null;
    closeAddToPlaylistPicker();
  });
  addToPlaylistModal.addEventListener("click", (e) => {
    if (e.target === addToPlaylistModal) {
      pendingTrackToAdd = null;
      closeAddToPlaylistPicker();
    }
  });

  pickerCreatePlaylistBtn.addEventListener("click", () => {
    closeAddToPlaylistPicker();
    openPlaylistModal();
  });

  // Create Playlist triggers
  createPlaylistSidebarBtn.addEventListener("click", openPlaylistModal);
  createPlaylistMainBtn.addEventListener("click", openPlaylistModal);
  closePlaylistModal.addEventListener("click", closeCreatePlaylistModal);
  cancelPlaylistBtn.addEventListener("click", closeCreatePlaylistModal);

  playlistModal.addEventListener("click", (e) => {
    if (e.target === playlistModal) {
      closeCreatePlaylistModal();
    }
  });

  createPlaylistForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = playlistNameInput.value.trim();
    if (!name) return;

    const description = playlistDescInput.value.trim() || "Manually added MP3 songs";
    let coverDataUrl = "";
    if (playlistCoverInput.files && playlistCoverInput.files[0]) {
      try {
        coverDataUrl = await fileToDataURL(playlistCoverInput.files[0]);
      } catch (err) {
        console.warn("Could not read cover image:", err);
      }
    }

    const newPlaylist = {
      id: `pl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      description,
      coverDataUrl,
      createdAt: Date.now()
    };

    // Save completely empty playlist (NO auto-fill!)
    await saveCustomPlaylist(newPlaylist);
    closeCreatePlaylistModal();

    if (pendingTrackToAdd) {
      const trackToAdd = pendingTrackToAdd;
      pendingTrackToAdd = null;
      await addTrackToCustomPlaylist(newPlaylist.id, newPlaylist.name, trackToAdd);
      await loadCustomPlaylist(newPlaylist.id, false, false);
    } else {
      await renderCustomPlaylistCards();
      await loadCustomPlaylist(newPlaylist.id, false, true);
      showToast(`Created empty playlist "${name}". Add your MP3s manually!`);
    }
  });

  // Manual MP3 Picker & Drag-and-Drop
  addMp3Btn.addEventListener("click", () => mp3FileInput.click());

  mp3FileInput.addEventListener("change", async (e) => {
    if (e.target.files && e.target.files.length > 0) {
      await handleManualMp3Files(e.target.files);
      mp3FileInput.value = "";
    }
  });

  songListContainer.addEventListener("dragover", (e) => {
    if (activePlaylist.type !== "custom") return;
    e.preventDefault();
    songListContainer.classList.add("dragOver");
  });

  songListContainer.addEventListener("dragleave", () => {
    songListContainer.classList.remove("dragOver");
  });

  songListContainer.addEventListener("drop", async (e) => {
    songListContainer.classList.remove("dragOver");
    if (activePlaylist.type !== "custom") return;
    e.preventDefault();
    if (e.dataTransfer && e.dataTransfer.files.length > 0) {
      await handleManualMp3Files(e.dataTransfer.files);
    }
  });

  // Search Toggle & Filter
  searchNav.addEventListener("click", () => {
    searchBox.classList.toggle("visible");
    searchNav.classList.toggle("activeNav", searchBox.classList.contains("visible"));
    homeNav.classList.toggle("activeNav", !searchBox.classList.contains("visible"));
    if (searchBox.classList.contains("visible")) {
      songSearchInput.focus();
    } else {
      searchQuery = "";
      songSearchInput.value = "";
      renderSongList();
    }
  });

  homeNav.addEventListener("click", () => {
    searchBox.classList.remove("visible");
    searchNav.classList.remove("activeNav");
    homeNav.classList.add("activeNav");
    searchQuery = "";
    songSearchInput.value = "";
    renderSongList();
  });

  songSearchInput.addEventListener("input", (e) => {
    searchQuery = e.target.value;
    renderSongList();
  });

  clearSearchBtn.addEventListener("click", () => {
    searchQuery = "";
    songSearchInput.value = "";
    renderSongList();
    songSearchInput.focus();
  });

  // Play / Pause
  playBtn.addEventListener("click", () => {
    if (activeTracks.length === 0) {
      showToast("Add or select a song first.");
      return;
    }
    if (currentTrackIndex === -1) {
      playTrackAtIndex(0, false);
      return;
    }
    if (currentSong.paused) {
      currentSong.play();
      updatePlaybarUI(true);
    } else {
      currentSong.pause();
      updatePlaybarUI(false);
    }
  });

  // Spacebar play/pause shortcut
  document.addEventListener("keydown", (e) => {
    if (e.code !== "Space") return;
    const tag = (e.target && e.target.tagName) || "";
    if (["INPUT", "TEXTAREA", "BUTTON"].includes(tag)) return;
    e.preventDefault();
    playBtn.click();
  });

  // Time Update & Auto-Next
  currentSong.addEventListener("timeupdate", () => {
    const duration = currentSong.duration;
    const currentTime = currentSong.currentTime;
    songTime.textContent =
      `${secondsToMinutesSeconds(currentTime)} / ${secondsToMinutesSeconds(duration)}`;

    if (!isSeeking && duration && isFinite(duration)) {
      const percent = Math.min(100, Math.max(0, (currentTime / duration) * 100));
      seekbarFill.style.width = `${percent}%`;
      seekCircle.style.left = `${percent}%`;
    }
  });

  currentSong.addEventListener("ended", () => {
    if (currentTrackIndex < activeTracks.length - 1) {
      playTrackAtIndex(currentTrackIndex + 1, false);
    } else {
      updatePlaybarUI(false);
    }
  });

  // Seekbar Click & Drag
  function seekFromPointer(clientX) {
    if (!currentSong.duration || !isFinite(currentSong.duration)) return;
    const rect = seekbar.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const percent = ratio * 100;
    seekbarFill.style.width = `${percent}%`;
    seekCircle.style.left = `${percent}%`;
    currentSong.currentTime = currentSong.duration * ratio;
  }

  seekbar.addEventListener("mousedown", (e) => {
    isSeeking = true;
    seekFromPointer(e.clientX);
  });

  window.addEventListener("mousemove", (e) => {
    if (isSeeking) seekFromPointer(e.clientX);
  });

  window.addEventListener("mouseup", () => {
    isSeeking = false;
  });

  seekbar.addEventListener("touchstart", (e) => {
    if (e.touches.length === 0) return;
    isSeeking = true;
    seekFromPointer(e.touches[0].clientX);
  }, { passive: true });

  window.addEventListener("touchmove", (e) => {
    if (isSeeking && e.touches.length > 0) {
      seekFromPointer(e.touches[0].clientX);
    }
  }, { passive: true });

  window.addEventListener("touchend", () => {
    isSeeking = false;
  });

  // Previous / Next
  prevBtn.addEventListener("click", () => {
    if (activeTracks.length === 0) return;
    const target = currentTrackIndex > 0 ? currentTrackIndex - 1 : 0;
    playTrackAtIndex(target, false);
  });

  nextBtn.addEventListener("click", () => {
    if (activeTracks.length === 0) return;
    if (currentTrackIndex < activeTracks.length - 1) {
      playTrackAtIndex(currentTrackIndex + 1, false);
    }
  });

  // Volume & Mute
  volumeSlider.addEventListener("input", (e) => {
    const val = Number(e.target.value) / 100;
    currentSong.volume = val;
    if (val > 0) {
      lastVolume = val;
      volumeIcon.src = "volume.svg";
    } else {
      volumeIcon.src = "mute.svg";
    }
  });

  volumeIcon.addEventListener("click", () => {
    if (currentSong.volume > 0) {
      lastVolume = currentSong.volume;
      currentSong.volume = 0;
      volumeSlider.value = 0;
      volumeIcon.src = "mute.svg";
    } else {
      const restore = lastVolume > 0 ? lastVolume : 0.7;
      currentSong.volume = restore;
      volumeSlider.value = Math.round(restore * 100);
      volumeIcon.src = "volume.svg";
    }
  });

  // Mobile Hamburger Sidebar
  document.querySelector(".hamburgerContainer").addEventListener("click", () => {
    document.querySelector(".left").classList.add("open");
  });

  document.querySelector(".close").addEventListener("click", () => {
    document.querySelector(".left").classList.remove("open");
  });
}

main();
