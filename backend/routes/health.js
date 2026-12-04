const express = require("express");
const pool = require("../lib/db.js");

const router = express.Router();

// Open to anyone, so it says only whether the server and database answer.
router.get("/health", async (req, res) => {
  try {
    await pool.query({ text: "SELECT 1", query_timeout: 3000 });
    res.json({ status: "ok" });
  } catch (err) {
    console.error("HEALTH_CHECK_FAILED:", err.message);
    res.status(503).json({ status: "database_unreachable" });
  }
});

module.exports = router;
