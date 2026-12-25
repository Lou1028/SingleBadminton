const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { promisify } = require("node:util");
const { Pool } = require("pg");

const scrypt = promisify(crypto.scrypt);
const db = new Pool();   // đọc PGHOST, PGUSER, PGPASSWORD, PGDATABASE
db.on("error", (e) => console.error(e));

const init = () => db.query(fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8"));

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  return salt.toString("hex") + ":" + (await scrypt(password, salt, 64)).toString("hex");
}
async function checkPassword(email, password) {
  const { rows } = await db.query("select password from users where email = $1", [email]);
  // Email không tồn tại vẫn băm, để thời gian trả lời không tiết lộ email nào có thật.
  const [salt, hash] = (rows[0]?.password || "00".repeat(16) + ":" + "00".repeat(64)).split(":");
  const actual = await scrypt(password, Buffer.from(salt, "hex"), 64);
  return crypto.timingSafeEqual(actual, Buffer.from(hash, "hex")) && rows.length > 0;
}

module.exports = { db, init, hashPassword, checkPassword };
