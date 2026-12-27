const STORAGE_KEY = "study-room-lessons-v1";
const DEFAULTS = [
  { subject: "Automotive Electronics", videos: [] },
  { subject: "Vietnam War History", videos: [] }
];
let lessons = loadLessons();
let flatQueue = [];
let currentIndex = 0;
let player = null;
let playerReady = false;
let startRequested = false;

const $ = (id) => document.getElementById(id);

function loadLessons() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (Array.isArray(saved) && saved.length) return saved;
  } catch (_) {}
  return structuredClone(DEFAULTS);
}

function parseVideoId(input) {
  const value = input.trim();
  if (!value) return null;
  if (/^[\w-]{11}$/.test(value)) return value;
  try {
    const url = new URL(value);
    if (url.hostname.includes("youtu.be")) return url.pathname.split("/").filter(Boolean)[0] || null;
    if (url.searchParams.get("v")) return url.searchParams.get("v");
    const parts = url.pathname.split("/").filter(Boolean);
    const marker = parts.findIndex(p => ["embed", "shorts", "live"].includes(p));
    if (marker >= 0) return parts[marker + 1] || null;
  } catch (_) {}
  return null;
}

function flattenQueue() {
  flatQueue = [];
  lessons.forEach(group => {
    (group.videos || []).forEach((id, n) => {
      flatQueue.push({ subject: group.subject, id, subjectNumber: n + 1 });
    });
  });
}

function renderQueue() {
  flattenQueue();
  $("total-count").textContent = `${flatQueue.length} VIDEO${flatQueue.length === 1 ? "" : "S"}`;
  const queue = $("queue");
  queue.innerHTML = "";
  if (!flatQueue.length) {
    queue.innerHTML = '<p class="muted small">No videos yet. Select Edit lessons to add your YouTube links.</p>';
    $("lesson-title").textContent = "Your first lesson";
    $("subject-label").textContent = "STUDY ROOM";
    $("now-playing").textContent = "No video selected";
    $("lesson-counter").textContent = "LESSON 0";
    $("player-placeholder").classList.remove("hidden");
    return;
  }
  flatQueue.forEach((item, i) => {
    const button = document.createElement("button");
    button.className = "queue-item" + (i === currentIndex ? " active" : "");
    button.type = "button";
    button.innerHTML = `<span class="queue-number">${String(i + 1).padStart(2, "0")}</span><span class="queue-text"><span class="queue-title"></span><span class="queue-sub"></span></span>`;
    button.querySelector(".queue-title").textContent = item.subject;
    button.querySelector(".queue-sub").textContent = `Video ${item.subjectNumber} · ${item.id}`;
    button.addEventListener("click", () => {
      // Queue navigation is intentionally available for lesson setup and recovery.
      currentIndex = i;
      loadCurrentVideo(false);
      renderQueue();
    });
    queue.appendChild(button);
  });
  updateLessonLabels();
}

function updateLessonLabels() {
  if (!flatQueue.length) return;
  const item = flatQueue[currentIndex];
  $("subject-label").textContent = item.subject.toUpperCase();
  $("lesson-title").textContent = `Lesson ${currentIndex + 1}`;
  $("now-playing").textContent = `${item.subject} · Video ${item.subjectNumber}`;
  $("lesson-counter").textContent = `LESSON ${currentIndex + 1} / ${flatQueue.length}`;
}

function loadCurrentVideo(autoplay) {
  if (!flatQueue.length) return;
  updateLessonLabels();
  $("player-placeholder").classList.add("hidden");
  const videoId = flatQueue[currentIndex].id;
  if (playerReady && player) {
    player.loadVideoById(videoId);
    if (!autoplay) player.pauseVideo();
  } else {
    startRequested = autoplay;
  }
}

function nextVideo() {
  if (!flatQueue.length) return;
  currentIndex = (currentIndex + 1) % flatQueue.length;
  updateLessonLabels();
  renderQueue();
  if (playerReady && player) player.loadVideoById(flatQueue[currentIndex].id);
}

window.onYouTubeIframeAPIReady = function () {
  player = new YT.Player("player", {
    width: "100%",
    height: "100%",
    videoId: flatQueue.length ? flatQueue[0].id : "",
    playerVars: {
      autoplay: 0,
      controls: 0,
      disablekb: 1,
      fs: 0,
      rel: 0,
      playsinline: 1,
      modestbranding: 1,
      origin: window.location.origin
    },
    events: {
      onReady: () => {
        playerReady = true;
        if (flatQueue.length) {
          loadCurrentVideo(false);
          if (startRequested) player.playVideo();
        }
      },
      onStateChange: (event) => {
        if (event.data === YT.PlayerState.ENDED) nextVideo();
      },
      onError: (event) => {
        $("schedule-message").textContent = `YouTube could not play this video (error ${event.data}). Check that embedding is allowed, then try another link.`;
      }
    }
  });
};

function openEditor() {
  $("auto-list").value = (lessons.find(x => x.subject === "Automotive Electronics")?.videos || []).join("\n");
  $("history-list").value = (lessons.find(x => x.subject === "Vietnam War History")?.videos || []).join("\n");
  $("editor").classList.remove("hidden");
  $("editor").scrollIntoView({ behavior: "smooth", block: "start" });
}
function readLines(text) {
  const ids = [];
  const invalid = [];
  text.split(/\r?\n/).map(s => s.trim()).filter(Boolean).forEach(line => {
    const id = parseVideoId(line);
    if (id) ids.push(id); else invalid.push(line);
  });
  return { ids, invalid };
}
function saveLessons() {
  const a = readLines($("auto-list").value);
  const h = readLines($("history-list").value);
  const invalid = [...a.invalid, ...h.invalid];
  if (invalid.length) {
    $("save-message").textContent = `Could not read ${invalid.length} line(s). Paste a YouTube video URL or 11-character video ID.`;
    return;
  }
  lessons = [
    { subject: "Automotive Electronics", videos: a.ids },
    { subject: "Vietnam War History", videos: h.ids }
  ];
  localStorage.setItem(STORAGE_KEY, JSON.stringify(lessons));
  currentIndex = 0;
  if (playerReady && player) player.stopVideo();
  renderQueue();
  $("save-message").textContent = `Saved ${a.ids.length + h.ids.length} video(s) in this browser.`;
}
function startClassroom() {
  if (!flatQueue.length) {
    openEditor();
    $("save-message").textContent = "Add at least one video to begin.";
    return;
  }
  if (!playerReady) {
    startRequested = true;
    $("schedule-message").textContent = "The video player is loading. Press Start classroom again if your browser blocks autoplay.";
    return;
  }
  player.loadVideoById(flatQueue[currentIndex].id);
  player.playVideo();
  $("schedule-status").textContent = "IN SESSION";
  $("schedule-message").textContent = "Lesson is playing. The next video starts automatically when this one ends.";
}
function updateClock() {
  const now = new Date();
  $("clock").textContent = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const weekday = now.getDay() >= 1 && now.getDay() <= 5;
  const afterStart = now.getHours() > 8 || (now.getHours() === 8 && now.getMinutes() >= 0);
  if (weekday && afterStart) $("schedule-status").textContent = "CLASS DAY";
  else $("schedule-status").textContent = "READY";
}

$("edit-toggle").addEventListener("click", openEditor);
$("close-editor").addEventListener("click", () => $("editor").classList.add("hidden"));
$("save-button").addEventListener("click", saveLessons);
$("reset-button").addEventListener("click", () => {
  $("auto-list").value = "";
  $("history-list").value = "";
  $("save-message").textContent = "Fields cleared. Save to remove all videos.";
});
$("start-button").addEventListener("click", startClassroom);
$("next-button").addEventListener("click", nextVideo);

renderQueue();
updateClock();
setInterval(updateClock, 15000);
