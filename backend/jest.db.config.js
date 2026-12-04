// Tests that run against a real, throwaway PostgreSQL.

// The server runs in UTC, and tasks.created_at is stored without a time zone, so
// the tests must run in UTC to read it the same way.
process.env.TZ = "UTC";

module.exports = {
  testMatch: ["<rootDir>/tests/database/**/*.test.js"],
  testTimeout: 30000,
};
