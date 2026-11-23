import { test } from "node:test";
import assert from "node:assert/strict";
import { signDownload, verifyDownload } from "./signing.ts";

const KEY = "test-key-that-is-long-enough";

test("valid signature verifies", () => {
  const s = signDownload("ref1", "item1", 1000, 0, KEY);
  assert.equal(verifyDownload(s, 500, KEY), true);
});
test("expired link is rejected", () => {
  const s = signDownload("ref1", "item1", 1000, 0, KEY);
  assert.equal(verifyDownload(s, 2000, KEY), false);
});
test("tampered item or ref is rejected", () => {
  const s = signDownload("ref1", "item1", 1000, 0, KEY);
  assert.equal(verifyDownload({ ...s, item: "item2" }, 10, KEY), false);
  assert.equal(verifyDownload({ ...s, ref: "ref2" }, 10, KEY), false);
  assert.equal(verifyDownload({ ...s, exp: s.exp + 99999 }, 10, KEY), false);
});
