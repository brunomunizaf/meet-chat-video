"use strict";

const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const test = require("node:test");
const { parseSbv, currentIndex, formatTime } = require("../docs/chat.js");

test("parses the same fixture as the Python parser", () => {
  const content = readFileSync(join(__dirname, "fixtures", "chat.sbv"), "utf8");
  assert.deepEqual(parseSbv(content), [
    { start: 1, author: "Ana Example", text: "Olá: tudo bem?" },
    { start: 3.5, author: "Béla Példa", text: "árvíztűrő\n\nsecond paragraph" },
  ]);
});

test("handles BOM, CRLF and hours", () => {
  assert.deepEqual(parseSbv("\uFEFF01:02:03.004,01:02:06.004\r\nAna: oi\r\n"), [
    { start: 3723.004, author: "Ana", text: "oi" },
  ]);
});

test("finds the current message", () => {
  const messages = [{ start: 1 }, { start: 3 }];
  assert.deepEqual([0, 1, 2.9, 3, 99].map((t) => currentIndex(messages, t)), [-1, 0, 0, 1, 1]);
});

test("formats times", () => {
  assert.deepEqual([65, 3723].map(formatTime), ["01:05", "1:02:03"]);
});
