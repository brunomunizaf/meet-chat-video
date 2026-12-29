"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { STRINGS, pickLanguage } = require("../docs/strings.js");

test("every language has every string", () => {
  for (const [language, strings] of Object.entries(STRINGS)) {
    assert.deepEqual(Object.keys(strings), Object.keys(STRINGS.en), language);
    assert.ok(Object.values(strings).every(Boolean), language);
  }
});

test("follows the user's order of preference", () => {
  assert.equal(pickLanguage(["pt-BR", "en"]), "pt");
  assert.equal(pickLanguage(["sv-SE", "HU", "en"]), "hu");
  assert.equal(pickLanguage(["sv"]), "en");
  assert.equal(pickLanguage([]), "en");
});
