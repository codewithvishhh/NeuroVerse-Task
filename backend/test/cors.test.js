import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { env } from "../src/config/env.js";
import { app } from "../src/app.js";

let server;
let baseUrl;

before(async () => {
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});

test("CORS preflight allows role assignment with PUT", async () => {
  const origin = env.FRONTEND_ORIGINS[0];
  const response = await fetch(
    `${baseUrl}/api/users/00000000-0000-4000-8000-000000000000/roles`,
    {
      method: "OPTIONS",
      headers: {
        Origin: origin,
        "Access-Control-Request-Method": "PUT",
        "Access-Control-Request-Headers": "content-type,x-csrf-token"
      }
    }
  );

  assert.equal(response.status, 204);
  assert.equal(response.headers.get("access-control-allow-origin"), origin);
  const allowedMethods = response.headers
    .get("access-control-allow-methods")
    .split(",")
    .map((method) => method.trim());
  assert.ok(allowedMethods.includes("PUT"));
});
