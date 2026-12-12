import assert from "node:assert/strict";
import { test } from "node:test";
import { registerSchema } from "../src/validators/authValidators.js";

test("registration accepts the frontend payload without confirmPassword", () => {
  const result = registerSchema.safeParse({
    name: "Test User",
    email: "test@example.com",
    password: "StrongPass!12345"
  });

  assert.equal(result.success, true);
});

test("registration rejects a mismatched confirmPassword when provided", () => {
  const result = registerSchema.safeParse({
    name: "Test User",
    email: "test@example.com",
    password: "StrongPass!12345",
    confirmPassword: "DifferentPass!123"
  });

  assert.equal(result.success, false);
  assert.ok(result.error.issues.some((issue) => issue.path[0] === "confirmPassword"));
});
