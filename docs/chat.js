"use strict";

const CUE = /^(\d+):(\d{2}):(\d{2})\.(\d{3}),\d+:\d{2}:\d{2}\.\d{3}$/;

/** Parse a Google Meet chat transcript. Mirrors src/meet_chat_video/sbv.py. */
function parseSbv(content) {
  // Split on cue lines, not blank lines: a message may contain blank lines.
  const cues = [];
  for (const line of content.replace(/^\uFEFF/, "").split(/\r\n|\r|\n/)) {
    const match = CUE.exec(line.trim());
    if (match) {
      const [h, m, s, ms] = match.slice(1).map(Number);
      cues.push({ start: h * 3600 + m * 60 + s + ms / 1000, lines: [] });
    } else if (cues.length) {
      cues[cues.length - 1].lines.push(line);
    }
  }
  return cues
    .map(({ start, lines }) => {
      const body = lines.join("\n").trim();
      const separator = body.split("\n", 1)[0].indexOf(": ");
      return {
        start,
        author: separator < 0 ? "" : body.slice(0, separator).trim(),
        text: separator < 0 ? body : body.slice(separator + 2).trim(),
      };
    })
    .filter((message) => message.author || message.text)
    .sort((a, b) => a.start - b.start);
}

/** Index of the last message sent by `time`, or -1. */
function currentIndex(messages, time) {
  let low = 0;
  let high = messages.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (messages[middle].start <= time) low = middle + 1;
    else high = middle;
  }
  return low - 1;
}

function formatTime(seconds) {
  const total = Math.floor(seconds);
  const pad = (value) => String(value).padStart(2, "0");
  const hours = Math.floor(total / 3600);
  const rest = `${pad(Math.floor(total / 60) % 60)}:${pad(total % 60)}`;
  return hours ? `${hours}:${rest}` : rest;
}

if (typeof module !== "undefined") module.exports = { parseSbv, currentIndex, formatTime };
