"use strict";

const $ = (id) => document.getElementById(id);
const player = $("player");
const video = $("video");
const list = $("messages");

let videoUrl = null;
let videoName = null;
let fromDrive = false;
let messages = null;
let current = null;
let following = true;
let shownToasts = "";
let idleTimer = 0;

const TOAST_SECONDS = 10;
const IDLE_MS = 3000;
const SPEEDS = [1, 1.25, 1.5, 2, 0.75];

let strings;
let errorKey = null;

/** The language picked with a flag on a previous visit, if any. */
function savedLanguage() {
  try {
    return localStorage.getItem("language");
  } catch {
    return null; // Storage may be blocked; detection still works.
  }
}

function setLanguage(language) {
  strings = STRINGS[language];
  document.documentElement.lang = { pt: "pt-BR", zh: "zh-Hans" }[language] || language;
  document.title = strings.title;
  for (const element of document.querySelectorAll("[data-i18n]")) {
    element.textContent = strings[element.dataset.i18n];
  }
  for (const [id, key] of [["play", "play"], ["mute", "mute"], ["speed", "speed"],
    ["chat-toggle", "toggleChat"], ["fullscreen", "fullscreen"], ["seek", "seek"], ["reset", "reset"]]) {
    $(id).title = strings[key];
    $(id).setAttribute("aria-label", strings[key]);
  }
  for (const button of $("languages").children) {
    button.setAttribute("aria-pressed", String(button.lang === language));
  }
  showError(errorKey);
}

function showError(key) {
  errorKey = key;
  $("error").textContent = key ? strings[key] : "";
}

for (const [language, name] of Object.entries(LANGUAGE_NAMES)) {
  const button = document.createElement("button");
  const flag = document.createElement("img");
  flag.src = `flags/${language}.svg`;
  flag.alt = name;
  button.lang = language;
  button.title = name;
  button.append(flag);
  button.addEventListener("click", () => {
    setLanguage(language);
    try {
      localStorage.setItem("language", language);
    } catch { /* Not saved; the choice still holds for this visit. */ }
  });
  $("languages").append(button);
}
setLanguage(pickLanguage([savedLanguage() || "", ...navigator.languages]));
$("fullscreen").hidden = !document.fullscreenEnabled;

function showFile(picker, name) {
  const label = picker.querySelector(".file");
  picker.classList.toggle("ready", Boolean(name));
  // A file name is not translated when the language changes.
  if (name) delete label.dataset.i18n;
  else label.dataset.i18n = "choose";
  label.textContent = name || strings.choose;
}

function setChat(name, content) {
  const parsed = parseSbv(content);
  messages = parsed.length ? parsed : null;
  showFile($("chat-picker"), messages && name);
  if (!messages) showError("noMessages");
}

function setVideo(name, url, drive) {
  if (videoUrl) URL.revokeObjectURL(videoUrl);
  videoUrl = url;
  videoName = name;
  fromDrive = drive;
  showFile($("video-picker"), name);
}

async function addFiles(files) {
  showError(null);
  for (const file of files) {
    if (/\.sbv$/i.test(file.name)) {
      setChat(file.name, await file.text());
    } else if (file.type.startsWith("video/") || /\.(mp4|webm|mov|mkv)$/i.test(file.name)) {
      setVideo(file.name, URL.createObjectURL(file), false);
    } else {
      showError("badFile");
    }
  }
  if (videoUrl && messages) showPlayer();
}

async function addFromDrive(kind) {
  const picker = $(`${kind}-picker`);
  showError(null);
  picker.disabled = true;
  try {
    await connectDrive();
    const locale = document.documentElement.lang;
    if (kind === "video") {
      const file = await pickVideo(locale, strings.pickVideo);
      if (file) setVideo(file.name, await streamFromDrive(file), true);
    } else {
      const file = await pickChat(locale, strings.pickChat, videoName);
      // Drive may list the chat without its .sbv extension, so the content decides.
      if (/^(video\/|application\/vnd\.google-apps)/.test(file?.mimeType)) showError("badFile");
      else if (file) setChat(file.name, await (await driveFetch(file, "alt=media")).text());
    }
    if (videoUrl && messages) showPlayer();
  } catch (error) {
    console.error(error);
    if (!error.cancelled) showError("driveError");
  } finally {
    picker.disabled = false;
  }
}

/** Resolves once the user has renewed access, which takes a click. */
function reconnect() {
  $("reconnect").hidden = false;
  return new Promise((resolve) => {
    $("reconnect").onclick = async () => {
      try {
        await requestToken();
      } catch (error) {
        return console.error(error); // The button stays for another try.
      }
      $("reconnect").hidden = true;
      resolve();
    };
  });
}

// Not named open/close: those would replace window.open, which Google's sign-in uses.
function showPlayer() {
  list.replaceChildren(...messages.map(renderMessage));
  current = null;
  following = true;
  $("follow").hidden = true;
  $("start").hidden = true;
  player.hidden = false;
  video.src = videoUrl;
  update();
  wake();
}

function closePlayer() {
  if (document.fullscreenElement) document.exitFullscreen();
  video.removeAttribute("src");
  video.load();
  if (videoUrl) URL.revokeObjectURL(videoUrl);
  videoUrl = videoName = messages = null;
  $("reconnect").hidden = true;
  for (const id of ["video", "chat"]) {
    $(`${id}-input`).value = "";
    showFile($(`${id}-picker`), null);
  }
  player.hidden = true;
  $("start").hidden = false;
}

function renderText(content) {
  const text = document.createElement("div");
  text.className = "text";
  // Odd parts are the links captured by the split.
  content.split(/(https?:\/\/\S+)/).forEach((part, index) => {
    if (index % 2 === 0) return text.append(part);
    const link = document.createElement("a");
    link.href = link.textContent = part;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    text.append(link);
  });
  return text;
}

function renderMessage(message) {
  const item = document.createElement("li");
  const meta = document.createElement("div");
  const author = document.createElement("span");
  const time = document.createElement("button");
  meta.className = "meta";
  author.className = "author";
  author.textContent = message.author;
  time.textContent = formatTime(message.start);
  meta.append(author, time);
  item.append(meta, renderText(message.text));
  item.addEventListener("click", (event) => {
    // Leave links and text selection alone.
    if (event.target.closest("a") || !getSelection().isCollapsed) return;
    setFollowing(true);
    video.currentTime = message.start;
  });
  return item;
}

function update() {
  if (!messages) return;
  $("seek").value = video.currentTime;
  $("time").textContent = `${formatTime(video.currentTime)} / ${formatTime(video.duration || 0)}`;
  updateToasts();
  const index = currentIndex(messages, video.currentTime);
  if (index === current) return;
  current = index;
  [...list.children].forEach((item, position) => {
    item.classList.toggle("future", position > index);
    item.classList.toggle("current", position === index);
    if (position === index) item.setAttribute("aria-current", "true");
    else item.removeAttribute("aria-current");
  });
  if (following) scrollToCurrent();
}

/** Bubbles for the latest messages, visible while the chat history is not. */
function updateToasts() {
  const time = video.currentTime;
  const recent = messages
    .filter(({ start }) => start <= time && time < start + TOAST_SECONDS)
    .slice(-3);
  const key = recent.map((message) => messages.indexOf(message)).join();
  if (key === shownToasts) return;
  shownToasts = key;
  $("toasts").replaceChildren(...recent.map((message) => {
    const item = document.createElement("li");
    const author = document.createElement("div");
    item.className = "glass";
    author.className = "meta";
    author.textContent = message.author;
    item.append(author, renderText(message.text));
    return item;
  }));
}

function renderMarks() {
  $("seek").max = video.duration;
  $("marks").replaceChildren(...messages
    .filter(({ start }) => start <= video.duration)
    .map(({ start }) => {
      const mark = document.createElement("i");
      mark.style.left = `${(start / video.duration) * 100}%`;
      return mark;
    }));
  update();
}

/** Show the controls, and hide them again once the user stops interacting. */
function wake() {
  player.classList.remove("idle");
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    if (video.paused) return;
    if (matchMedia("(hover: hover)").matches && player.querySelector(".glass:hover")) return wake();
    player.classList.add("idle");
  }, IDLE_MS);
}

function togglePlay() {
  if (video.paused) video.play();
  else video.pause();
}

function toggleChat() {
  const hidden = player.classList.toggle("no-chat");
  $("chat-toggle").setAttribute("aria-pressed", String(!hidden));
}

function toggleFullscreen() {
  // The whole player goes full screen, not just the video, so the chat comes along.
  if (document.fullscreenElement) document.exitFullscreen();
  else if (document.fullscreenEnabled) player.requestFullscreen();
}

function scrollToCurrent() {
  const item = list.children[Math.max(current, 0)];
  list.scrollTop = item.offsetTop - list.offsetTop - (list.clientHeight - item.offsetHeight) / 2;
}

function setFollowing(value) {
  following = value;
  $("follow").hidden = value;
  if (value) scrollToCurrent();
}

function tick() {
  update();
  if (!video.paused && !video.ended) requestAnimationFrame(tick);
}

video.addEventListener("play", () => {
  $("play").classList.add("active");
  wake();
  tick();
});
video.addEventListener("pause", () => {
  $("play").classList.remove("active");
  wake();
});
video.addEventListener("loadedmetadata", renderMarks);
video.addEventListener("volumechange", () => $("mute").classList.toggle("active", video.muted));
video.addEventListener("ratechange", () => {
  $("speed").textContent = `${video.playbackRate}×`;
});
video.addEventListener("timeupdate", update);
video.addEventListener("seeking", update);
video.addEventListener("error", () => {
  if (!videoUrl) return;
  const key = fromDrive ? "driveError" : "badVideo";
  closePlayer();
  showError(key);
});

let wasIdle = false;
player.addEventListener("pointerdown", () => {
  wasIdle = player.classList.contains("idle");
  wake();
});
player.addEventListener("pointermove", wake);
player.addEventListener("focusin", wake);
video.addEventListener("click", (event) => {
  // On touch screens the first tap only brings the controls back.
  if (event.pointerType !== "touch" || !wasIdle) togglePlay();
});
video.addEventListener("dblclick", toggleFullscreen);
$("play").addEventListener("click", togglePlay);
$("mute").addEventListener("click", () => { video.muted = !video.muted; });
$("speed").addEventListener("click", () => {
  video.playbackRate = SPEEDS[(SPEEDS.indexOf(video.playbackRate) + 1) % SPEEDS.length];
});
$("chat-toggle").addEventListener("click", toggleChat);
$("fullscreen").addEventListener("click", toggleFullscreen);
$("seek").addEventListener("input", (event) => {
  video.currentTime = Number(event.target.value);
});
addEventListener("keydown", (event) => {
  if (player.hidden || event.ctrlKey || event.metaKey || event.altKey) return;
  wake();
  if (event.key === " " && event.target.closest("button, a")) return;
  const actions = {
    " ": togglePlay,
    ArrowLeft: () => { video.currentTime -= 5; },
    ArrowRight: () => { video.currentTime += 5; },
    m: () => { video.muted = !video.muted; },
    c: toggleChat,
    f: toggleFullscreen,
  };
  const action = actions[event.key.length === 1 ? event.key.toLowerCase() : event.key];
  if (!action) return;
  event.preventDefault();
  action();
});

// Only the user's own scrolling stops the list from following the video.
for (const type of ["wheel", "touchmove"]) {
  list.addEventListener(type, () => setFollowing(false), { passive: true });
}
list.addEventListener("pointerdown", (event) => {
  if (event.target === list) setFollowing(false); // the scrollbar
});
$("follow").addEventListener("click", () => setFollowing(true));
$("reset").addEventListener("click", closePlayer);
// Signing in and streaming need a real web address, not a file opened from disk.
const driveAvailable = location.protocol.startsWith("http") && Boolean(navigator.serviceWorker);
if (driveAvailable) answerServiceWorker(reconnect);

let sourceKind = null; // What the open dialog is choosing: "video" or "chat".

function chooseFromComputer(kind) {
  $(`${kind}-input`).value = ""; // So that choosing the same file again counts as a change.
  $(`${kind}-input`).click();
}

for (const kind of ["video", "chat"]) {
  $(`${kind}-picker`).addEventListener("click", () => {
    if (!driveAvailable) return chooseFromComputer(kind);
    sourceKind = kind;
    $("source-title").textContent = kind === "video" ? strings.pickVideo : strings.pickChat;
    $("source").showModal();
  });
  $(`${kind}-input`).addEventListener("change", (event) => addFiles([...event.target.files]));
}
$("from-computer").addEventListener("click", () => {
  $("source").close();
  chooseFromComputer(sourceKind);
});
$("from-drive").addEventListener("click", () => {
  $("source").close();
  addFromDrive(sourceKind);
});
$("source-cancel").addEventListener("click", () => $("source").close());
$("source").addEventListener("click", (event) => {
  // The dialog's padding also targets it, so check that the click was outside.
  const box = $("source").getBoundingClientRect();
  const inside = event.clientX >= box.left && event.clientX <= box.right
    && event.clientY >= box.top && event.clientY <= box.bottom;
  if (event.target === $("source") && !inside) $("source").close();
});

addEventListener("dragover", (event) => {
  event.preventDefault();
  document.body.classList.add("dragging");
});
addEventListener("dragleave", (event) => {
  if (!event.relatedTarget) document.body.classList.remove("dragging");
});
addEventListener("drop", (event) => {
  event.preventDefault();
  document.body.classList.remove("dragging");
  addFiles([...event.dataTransfer.files]);
});
