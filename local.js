import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { mkdirSync, existsSync } from "node:fs";
mkdirSync(".local/db", { recursive: true, mode: 0o700 });
process.env.ORIGIN = "http://localhost:4173";
process.env.PORT = "4173";
if (process.argv.includes("--connected")) {
  if (!process.env.MONGO_URI && !process.env.MONGODB_URI)
    throw Error("Provide MONGODB_URI in .env");
} else {
  const db = await MongoMemoryReplSet.create({
    binary: { version: "8.3.16" },
    instanceOpts: [{ dbPath: process.cwd() + "/.local/db", port: 27932 }],
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  process.env.MONGO_URI = db.getUri("albab");
  if (existsSync(".local/roster.txt"))
    await (await import("./roster.js")).importRoster();
}
const { start } = await import("./server.js");
await start();
