const { Pool } = require("pg");
const { testDatabaseUrl } = require("./testDatabaseUrl.js");

// Stands in for lib/db.js. A throwaway database has no encryption, which the real
// connection insists on.
module.exports = new Pool({ connectionString: testDatabaseUrl() });
