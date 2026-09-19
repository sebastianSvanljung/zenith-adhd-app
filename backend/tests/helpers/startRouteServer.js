const express = require("express");

// Mounts a router on a throwaway express app listening on a random free port,
// so a test can send real HTTP requests through the route's real middleware
// chain and handler. The database is replaced by a fake in each test file.
async function startRouteServer(router) {
  const app = express();
  app.use(express.json());
  app.use(router);

  const server = await new Promise((resolve) => {
    const listening = app.listen(0, () => resolve(listening));
  });

  return {
    baseUrl: `http://127.0.0.1:${server.address().port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

module.exports = { startRouteServer };
