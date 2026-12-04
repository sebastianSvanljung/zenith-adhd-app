const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);

// The database tests delete everything in the database they are given, so they only
// ever accept one on this machine, and never read DATABASE_URL.
function testDatabaseUrl() {
  const connectionString = process.env.TEST_DATABASE_URL;
  if (!connectionString) {
    throw new Error("Set TEST_DATABASE_URL to a throwaway local database to run the database tests.");
  }

  const { hostname } = new URL(connectionString);
  if (!LOCAL_HOSTS.has(hostname)) {
    throw new Error(`Refusing to run the database tests against "${hostname}". Only a local database is allowed.`);
  }

  return connectionString;
}

module.exports = { testDatabaseUrl };
