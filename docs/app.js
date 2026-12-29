"use strict";

const STRINGS = {
  en: {
    title: "Watch a Meet recording with its chat",
    intro: "Each message shows up at the moment it was sent. Click one to jump there.",
    video: "Recording",
    chat: "Chat",
    choose: "Choose file",
    drop: "Or drop both files anywhere on this page. The chat is the .sbv file Meet saves with the recording.",
    privacy: "Your files stay on this computer. Nothing is uploaded.",
    reset: "Change files",
    follow: "Back to current message",
    badFile: "Use a video and a .sbv chat file.",
    noMessages: "No messages found in this chat file.",
    badVideo: "This browser can't play this video. If it is an MP4, it may be incomplete.",
  },
  pt: {
    title: "Assista à gravação do Meet com o chat",
    intro: "Cada mensagem aparece no momento em que foi enviada. Clique em uma para ir até lá.",
    video: "Gravação",
    chat: "Chat",
    choose: "Escolher arquivo",
    drop: "Ou solte os dois arquivos em qualquer lugar da página. O chat é o arquivo .sbv que o Meet salva com a gravação.",
    privacy: "Seus arquivos ficam neste computador. Nada é enviado.",
    reset: "Trocar arquivos",
    follow: "Voltar à mensagem atual",
    badFile: "Use um vídeo e um arquivo de chat .sbv.",
    noMessages: "Nenhuma mensagem encontrada neste arquivo de chat.",
    badVideo: "Este navegador não consegue tocar este vídeo. Se for um MP4, ele pode estar incompleto.",
  },
};
const language = navigator.language.toLowerCase().startsWith("pt") ? "pt" : "en";
const strings = STRINGS[language];
const $ = (id) => document.getElementById(id);
const video = $("video");
const list = $("messages");

let videoFile = null;
let messages = null;
let current = null;
let following = true;

document.documentElement.lang = language === "pt" ? "pt-BR" : "en";
document.title = strings.title;
for (const element of document.querySelectorAll("[data-i18n]")) {
  element.textContent = strings[element.dataset.i18n];
}

function showFile(picker, name) {
  picker.classList.toggle("ready", Boolean(name));
  picker.querySelector(".file").textContent = name || strings.choose;
}

async function addFiles(files) {
  $("error").textContent = "";
  for (const file of files) {
    if (/\.sbv$/i.test(file.name)) {
      const parsed = parseSbv(await file.text());
      messages = parsed.length ? parsed : null;
      showFile($("chat-picker"), messages && file.name);
      if (!messages) $("error").textContent = strings.noMessages;
    } else if (file.type.startsWith("video/") || /\.(mp4|webm|mov|mkv)$/i.test(file.name)) {
      videoFile = file;
      showFile($("video-picker"), file.name);
    } else {
      $("error").textContent = strings.badFile;
    }
  }
  if (videoFile && messages) open();
}

function open() {
  list.replaceChildren(...messages.map(renderMessage));
  current = null;
  following = true;
  $("follow").hidden = true;
  $("start").hidden = true;
  $("player").hidden = false;
  video.src = URL.createObjectURL(videoFile);
  update();
}

function close() {
  const url = video.src;
  video.removeAttribute("src");
  video.load();
  if (url) URL.revokeObjectURL(url);
  videoFile = messages = null;
  for (const id of ["video", "chat"]) {
    $(`${id}-input`).value = "";
    showFile($(`${id}-picker`), null);
  }
  $("player").hidden = true;
  $("start").hidden = false;
}

function renderMessage(message) {
  const item = document.createElement("li");
  const meta = document.createElement("div");
  const author = document.createElement("span");
  const time = document.createElement("button");
  const text = document.createElement("div");
  meta.className = "meta";
  author.className = "author";
  author.textContent = message.author;
  time.textContent = formatTime(message.start);
  text.className = "text";
  // Odd parts are the links captured by the split.
  message.text.split(/(https?:\/\/\S+)/).forEach((part, index) => {
    if (index % 2 === 0) return text.append(part);
    const link = document.createElement("a");
    link.href = link.textContent = part;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    text.append(link);
  });
  meta.append(author, time);
  item.append(meta, text);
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

video.addEventListener("play", tick);
video.addEventListener("timeupdate", update);
video.addEventListener("seeking", update);
video.addEventListener("error", () => {
  if (!videoFile) return;
  close();
  $("error").textContent = strings.badVideo;
});

// Only the user's own scrolling stops the list from following the video.
for (const type of ["wheel", "touchmove"]) {
  list.addEventListener(type, () => setFollowing(false), { passive: true });
}
list.addEventListener("pointerdown", (event) => {
  if (event.target === list) setFollowing(false); // the scrollbar
});
$("follow").addEventListener("click", () => setFollowing(true));
$("reset").addEventListener("click", close);
for (const id of ["video-input", "chat-input"]) {
  $(id).addEventListener("change", (event) => addFiles([...event.target.files]));
}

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
