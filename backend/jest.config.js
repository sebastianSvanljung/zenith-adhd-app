// The everyday tests: no database, no network. The database tests have their own
// config (jest.db.config.js) and run with `npm run test:db`.
module.exports = {
  testPathIgnorePatterns: ["/node_modules/", "<rootDir>/tests/database/"],
};
