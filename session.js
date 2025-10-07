const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const db = require("./db");

// hashing
async function hashPassword(plain) {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(plain, salt);
}
async function verifyPassword(plain, hashed) {
  return bcrypt.compare(plain, hashed);
}

// tokens
function genToken() {
  return crypto.randomBytes(32).toString("hex");
}

// cookies
function parseCookies(req) {
  const header = req.headers.cookie || "";
  const list = {};
  header.split(";").forEach((cookie) => {
    const parts = cookie.split("=");
    if (parts.length >= 2) {
      const key = parts.shift().trim();
      const val = decodeURIComponent(parts.join("="));
      list[key] = val;
    }
  });
  return list;
}

// session handling
async function createSession(userId) {
  const token = genToken();
  const expiresAt = new Date(Date.now() + 24 * 3600 * 1000); // 24 hours
  await db.execute(
    "INSERT INTO sessions(token, user_id, expires_at) VALUES (?, ?, ?)",
    [token, userId, expiresAt.toISOString().slice(0, 19).replace("T", " ")]
  );
  return { token, expiresAt };
}

async function getUserByToken(token) {
  if (!token) return null;
  const [rows] = await db.execute(
    "SELECT s.token, s.expires_at, u.id, u.name, u.email, u.role FROM sessions s JOIN users u ON s.user_id = u.id WHERE s.token = ?",
    [token]
  );
  if (!rows || rows.length === 0) return null;
  const row = rows[0];
  const now = new Date();
  if (new Date(row.expires_at) < now) {
    // expired, delete
    await db.execute("DELETE FROM sessions WHERE token = ?", [token]);
    return null;
  }
  return { id: row.id, name: row.name, email: row.email, role: row.role };
}

async function destroySession(token) {
  if (!token) return;
  await db.execute("DELETE FROM sessions WHERE token = ?", [token]);
}

module.exports = {
  hashPassword,
  verifyPassword,
  genToken,
  parseCookies,
  createSession,
  getUserByToken,
  destroySession,
};
