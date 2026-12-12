import assert from "node:assert/strict";
import { test } from "node:test";
import { cookieSecurityOptions } from "../src/utils/cookieSecurityOptions.js";

test("SameSite=None cookies are Secure outside production too", () => {
  assert.deepEqual(cookieSecurityOptions("development", "none"), {
    secure: true,
    sameSite: "none"
  });
});

test("production cookies stay Secure with SameSite=Lax", () => {
  assert.deepEqual(cookieSecurityOptions("production", "lax"), {
    secure: true,
    sameSite: "lax"
  });
});

test("development Lax cookies remain non-Secure", () => {
  assert.deepEqual(cookieSecurityOptions("development", "lax"), {
    secure: false,
    sameSite: "lax"
  });
});
