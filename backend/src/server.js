import { app } from "./app.js";
import { env } from "./config/env.js";
import { pool, prisma } from "./config/prisma.js";

const server = app.listen(env.PORT, () => {
  console.log(`Authentication API listening on port ${env.PORT}.`);
});

async function shutDown(signal) {
  console.log(`${signal} received; closing the API and database connections.`);
  server.close(async () => {
    await prisma.$disconnect();
    await pool.end();
    process.exitCode = 0;
  });
}

process.once("SIGINT", () => shutDown("SIGINT"));
process.once("SIGTERM", () => shutDown("SIGTERM"));
