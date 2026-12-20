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
let isSeeking = false;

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
}

function playTrackAtIndex(index, pauseOnly = false) {
  if (index < 0 || index >= activeTracks.length) return;
  const track = activeTracks[index];
  currentTrackIndex = index;

  currentSong.src = track.src;
  songInfo.textContent = track.title;
  songTime.textContent = "0:00 / 0:00";
  seekbarFill.style.width = "0%";
  seekCircle.style.left = "0%";

  if (!pauseOnly) {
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
    `;

    card.querySelector(".deletePlaylistBtn").addEventListener("click", async (e) => {
      e.stopPropagation();
      const confirmed = confirm(`Delete playlist "${pl.name}"?`);
      if (!confirmed) return;

      await deleteCustomPlaylistFromDB(pl.id);
      showToast(`Deleted "${pl.name}"`);

      if (activePlaylist.type === "custom" && activePlaylist.id === pl.id) {
        await loadFolder("cs", false);
      }
      await renderCustomPlaylistCards();
      highlightActiveCard();
    });

    card.addEventListener("click", async () => {
      await loadCustomPlaylist(pl.id, true);
    });

    cardContainer.appendChild(card);
  }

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
      ${
        activePlaylist.type === "custom"
          ? `<button type="button" class="removeTrackBtn" title="Remove from playlist">&times;</button>`
          : ""
      }
    `;

    li.addEventListener("click", (e) => {
      if (e.target.closest(".removeTrackBtn")) return;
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

    const removeBtn = li.querySelector(".removeTrackBtn");
    if (removeBtn) {
      removeBtn.addEventListener("click", async (e) => {
        e.stopPropagation();
        await removeTrackFromCustomPlaylistDB(track.id);

        const wasPlayingCurrent = currentTrackIndex === idx;
        if (wasPlayingCurrent) {
          currentSong.pause();
          currentSong.removeAttribute("src");
          songInfo.textContent = "Select a song to play";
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
        showToast(`Removed "${track.title}"`);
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
    id: `folder-${folder}-${idx}`,
    fileName,
    title: cleanSongName(fileName),
    artist: "Swaraj",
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

  if (activeTracks.length > 0) {
    playTrackAtIndex(0, !autoPlayFirst);
  } else {
    songInfo.textContent = "No MP3 songs in this folder";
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
    const objectUrl = URL.createObjectURL(t.blob);
    activeObjectUrls.push(objectUrl);
    return {
      id: t.id,
      fileName: t.fileName,
      title: t.title,
      artist: t.artist || "Downloaded MP3",
      src: objectUrl,
      isBlob: true
    };
  });

  currentTrackIndex = -1;
  activePlaylistName.textContent = playlist.name;
  activePlaylistBadge.textContent = "Custom";
  activePlaylistBadge.classList.add("custom");
  addMp3Btn.classList.remove("hidden");

  highlightActiveCard();
  renderSongList();

  if (activeTracks.length > 0) {
    playTrackAtIndex(0, !autoPlayFirst);
  } else if (resetPlaybackIfEmpty) {
    currentSong.pause();
    currentSong.removeAttribute("src");
    songInfo.textContent = `${playlist.name} (empty — add MP3s)`;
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
    card.addEventListener("click", async () => {
      const folder = card.dataset.folder;
      await loadFolder(folder, true);
    });
  });

  await renderCustomPlaylistCards();
  await loadFolder("cs", false);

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
    await renderCustomPlaylistCards();
    await loadCustomPlaylist(newPlaylist.id, false, true);
    showToast(`Created empty playlist "${name}". Add your MP3s manually!`);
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
