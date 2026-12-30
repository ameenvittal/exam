import { MongoClient } from "mongodb";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
export async function importRoster() {
  const { id } = JSON.parse(readFileSync("paper.json"));
  const [heading, ...rows] = readFileSync(".local/roster.txt", "utf8")
    .trim()
    .split(/\r?\n/);
  assert.match(heading, /Program\s+Code\s+Name/i);
  const candidates = {};
  for (const line of rows) {
    const m = line.trim().match(/^(UA\d{3})\s+(.+)$/);
    if (!m || candidates[m[1]])
      throw Error("Invalid or duplicate candidate row");
    candidates[m[1]] = m[2].trim();
  }
  assert.ok(rows.length);
  const client = await MongoClient.connect(
    process.env.MONGO_URI || process.env.MONGODB_URI,
  );
  try {
    const db = client.db();
    const exam = await db
      .collection("exams")
      .findOne({ _id: id }, { projection: { phase: 1 } });
    if (exam && exam.phase !== "waiting")
      throw Error("Cannot change roster once started");
    const rosters = db.collection("rosters");
    await rosters.updateOne(
      { _id: id },
      { $setOnInsert: { candidates } },
      { upsert: true },
    );
    const saved = await rosters.findOne({ _id: id });
    if (JSON.stringify(saved.candidates) !== JSON.stringify(candidates))
      throw Error("A different roster exists. Use a fresh paper ID.");
    console.log("Verified candidate count", rows.length);
  } finally {
    await client.close();
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await importRoster();
