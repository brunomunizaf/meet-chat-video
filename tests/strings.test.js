"use strict";

const assert = require("node:assert/strict");
const { existsSync } = require("node:fs");
const { join } = require("node:path");
const test = require("node:test");
const { STRINGS, LANGUAGE_NAMES, pickLanguage } = require("../docs/strings.js");

test("every language has every string", () => {
  for (const [language, strings] of Object.entries(STRINGS)) {
    assert.deepEqual(Object.keys(strings), Object.keys(STRINGS.en), language);
    assert.ok(Object.values(strings).every(Boolean), language);
  }
});

test("every language has a name and a flag", () => {
  assert.deepEqual(Object.keys(LANGUAGE_NAMES), Object.keys(STRINGS));
  for (const language of Object.keys(STRINGS)) {
    assert.ok(existsSync(join(__dirname, "..", "docs", "flags", `${language}.svg`)), language);
  }
});

test("follows the user's order of preference", () => {
  assert.equal(pickLanguage(["pt-BR", "en"]), "pt");
  assert.equal(pickLanguage(["sv-SE", "HU", "en"]), "hu");
  assert.equal(pickLanguage(["sv"]), "en");
  assert.equal(pickLanguage([]), "en");
});
