const fs = require("fs");
const path = require("path");
const { Pool } = require("pg");
const { runMigrations } = require("../../../db/migrations.js");
const { testDatabaseUrl } = require("./testDatabaseUrl.js");

const SCHEMA_FILE = path.join(__dirname, "../../../migrations/schema_dump.sql");

const SKILL_NAMES = [
  "Logic Flow", "Vitality", "Nutrition", "Environment", "Momentum", "Learning",
  "Logistics", "Creativity", "Discipline", "Presence", "Recovery", "Resolve",
];

// The server ignores migration errors, so here they are collected and thrown: a test
// must not carry on with half a database.
async function applyMigrations(setupPool) {
  const failures = [];
  const pending = [];

  runMigrations({
    query(sql) {
      const finished = setupPool.query(sql).catch((error) => failures.push(error.message));
      pending.push(finished);
      return finished;
    },
  });

  await Promise.all(pending);
  if (failures.length > 0) {
    throw new Error(`Migrations failed: ${failures.join("; ")}`);
  }
}

async function rebuildDatabase() {
  // One connection, so the migrations run in the order they are written.
  const setupPool = new Pool({ connectionString: testDatabaseUrl(), max: 1 });

  try {
    await setupPool.query("DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public");
    await setupPool.query(fs.readFileSync(SCHEMA_FILE, "utf8"));
    await setupPool.query("SET search_path TO public");
    await applyMigrations(setupPool);

    for (const skillName of SKILL_NAMES) {
      await setupPool.query("INSERT INTO skills (name) VALUES ($1)", [skillName]);
    }
  } finally {
    await setupPool.end();
  }
}

module.exports = { rebuildDatabase, SKILL_NAMES };
