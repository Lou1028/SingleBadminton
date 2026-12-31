// API + web tĩnh cho bản chạy trên VPS.
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { db, checkPassword, init } = require("./db");

const PUBLIC = path.join(__dirname, "public");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8" };
// Chỉ phục vụ đúng các file có trong thư mục public lúc khởi động.
const files = new Map(fs.readdirSync(PUBLIC).map((f) => ["/" + f, fs.readFileSync(path.join(PUBLIC, f))]));
files.set("/", files.get("/index.html"));

// Trang ở tên miền khác được gọi API (bản GitHub Pages).
const ORIGINS = (process.env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
const COOKIE = "caulong";
const DAYS = 60;
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");
const fail = (status, message) => Object.assign(new Error(message), { status });

const listeners = new Set();
const broadcast = () => { for (const res of listeners) res.write("data: change\n\n"); };
setInterval(() => { for (const res of listeners) res.write(": ping\n\n"); }, 25000);

// Giới hạn đăng nhập sai: 10 lần / 15 phút cho mỗi IP.
const attempts = new Map();
setInterval(() => attempts.clear(), 15 * 60 * 1000);

const tokenOf = (req) => /^Bearer (\S+)$/.exec(req.headers.authorization || "")?.[1] ||
  (req.headers.cookie || "").split(/;\s*/).find((c) => c.startsWith(COOKIE + "="))?.slice(COOKIE.length + 1) || "";
async function userOf(req) {
  const token = tokenOf(req);
  if (!token) return null;
  const { rows } = await db.query("select email from logins where token_hash = $1 and expires_at > now()", [sha(token)]);
  return rows[0] || null;
}
const cookie = (value, age) => `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`;

async function body(req) {
  // Bắt buộc JSON: form từ trang khác không gửi được kiểu này.
  if (!(req.headers["content-type"] || "").startsWith("application/json")) throw fail(415, "Cần JSON");
  let text = "";
  req.setEncoding("utf8");
  for await (const chunk of req) {
    text += chunk;
    if (text.length > 20000) throw fail(413, "Dữ liệu quá lớn");
  }
  let data;
  try { data = JSON.parse(text); } catch { throw fail(400, "JSON sai"); }
  if (!data || typeof data !== "object" || Array.isArray(data)) throw fail(400, "JSON sai");
  return data;
}

// json_agg để Postgres tự định dạng ngày giờ, giữ nguyên độ chính xác.
const list = async (sql) => (await db.query(`select coalesce(json_agg(t), '[]') as rows from (${sql}) t`)).rows[0].rows;
const must = (result) => { if (!result.rowCount) throw fail(404, "Dữ liệu đã bị xóa"); };
const SESSION = "with s as (insert into sessions (day) values ($1) on conflict (day) do update set day = excluded.day returning id)";
const matchValues = (m) => [m.day, m.id, m.a1, m.a2 ?? null, m.b1, m.b2 ?? null, m.score_a, m.score_b];

const reads = {
  async load() {
    const [members, matches, sessions, videos] = await Promise.all([
      list("select id, name, active, created_at from members order by created_at, id"),
      list(`select m.id, a1, a2, b1, b2, score_a, score_b, m.created_at, s.day
            from matches m join sessions s on s.id = m.session_id order by m.created_at, m.id`),
      list("select day, shuttle_count, shuttle_price, court_fee, split_mode, skipped, extra from sessions order by day"),
      list("select id, day, youtube_id from videos order by id"),
    ]);
    return { members, matches, sessions, videos };
  },
};

const writes = {
  async saveMember({ id, name, active }) {
    if (id) must(await db.query("update members set name = coalesce($2, name), active = coalesce($3, active) where id = $1", [id, name, active]));
    else await db.query("insert into members (name) values ($1)", [name]);
  },
  // Trùng id = bấm lại sau khi mạng chập chờn, bỏ qua.
  addMatch: (m) => db.query(`${SESSION} insert into matches (session_id, id, a1, a2, b1, b2, score_a, score_b)
    select s.id, $2::uuid, $3::uuid, $4::uuid, $5::uuid, $6::uuid, $7::int, $8::int from s on conflict (id) do nothing`, matchValues(m)),
  updateMatch: async (m) => must(await db.query(`${SESSION} update matches set session_id = s.id,
    a1 = $3, a2 = $4, b1 = $5, b2 = $6, score_a = $7, score_b = $8 from s where matches.id = $2`, matchValues(m))),
  deleteMatch: async ({ id }) => must(await db.query("delete from matches where id = $1", [id])),
  saveCosts: (c) => db.query(`insert into sessions (day, shuttle_count, shuttle_price, court_fee, split_mode, skipped, extra)
    values ($1, $2, $3, $4, $5, $6, $7) on conflict (day) do update set
    shuttle_count = excluded.shuttle_count, shuttle_price = excluded.shuttle_price, court_fee = excluded.court_fee,
    split_mode = excluded.split_mode, skipped = excluded.skipped, extra = excluded.extra`,
    [c.day, c.shuttle_count, c.shuttle_price, c.court_fee, c.split_mode, c.skipped, c.extra]),
  saveVideo: ({ day, youtube_id }) => db.query(
    "insert into videos (day, youtube_id) values ($1, $2) on conflict (youtube_id) do update set day = excluded.day", [day, youtube_id]),
  deleteVideo: async ({ id }) => must(await db.query("delete from videos where id = $1", [id])),
};

function json(res, status, data, headers) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers });
  res.end(JSON.stringify(data));
}

async function api(req, res, name) {
  const { origin } = req.headers, remote = ORIGINS.includes(origin);
  res.setHeader("Vary", "Origin");
  if (remote) res.setHeader("Access-Control-Allow-Origin", origin);
  if (req.method === "OPTIONS") {
    res.writeHead(204, remote ? { "Access-Control-Allow-Methods": "GET, POST",
      "Access-Control-Allow-Headers": "Authorization, Content-Type", "Access-Control-Max-Age": "86400" } : {});
    return res.end();
  }
  if (req.method === "GET") {
    if (name === "load") return json(res, 200, await reads.load());
    if (name === "me") return json(res, 200, await userOf(req));
    if (name === "events") {
      res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store" });
      res.write(": ok\n\n");
      listeners.add(res);
      req.on("close", () => listeners.delete(res));
      return;
    }
    throw fail(404, "Không có");
  }
  if (req.method !== "POST") throw fail(405, "Không hỗ trợ");
  const data = await body(req);

  if (name === "login") {
    // Traefik ghi IP thật vào cuối X-Forwarded-For.
    const ip = (req.headers["x-forwarded-for"] || "").split(",").pop().trim() || req.socket.remoteAddress;
    const count = (attempts.get(ip) || 0) + 1;
    attempts.set(ip, count);
    if (count > 10) throw fail(429, "Thử lại sau 15 phút");
    const email = String(data.email || "").trim().toLowerCase();
    if (!(await checkPassword(email, String(data.password || "")))) throw fail(401, "Sai email hoặc mật khẩu");
    attempts.delete(ip);
    const token = crypto.randomBytes(32).toString("base64url");
    await db.query("delete from logins where expires_at < now()");
    await db.query("insert into logins values ($1, $2, now() + make_interval(days => $3))", [sha(token), email, DAYS]);
    if (remote) return json(res, 200, { email, token });   // trình duyệt không gửi cookie khác trang
    return json(res, 200, { email }, { "Set-Cookie": cookie(token, DAYS * 86400) });
  }
  if (name === "logout") {
    await db.query("delete from logins where token_hash = $1", [sha(tokenOf(req))]);
    return json(res, 200, {}, { "Set-Cookie": cookie("", 0) });
  }
  if (!Object.hasOwn(writes, name)) throw fail(404, "Không có");
  if (!(await userOf(req))) throw fail(401, "Chưa đăng nhập");
  await writes[name](data);
  json(res, 200, {});
  broadcast();
}

const server = http.createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, "http://x");
    if (pathname.startsWith("/api/")) return await api(req, res, pathname.slice(5));
    const file = files.get(pathname);
    if (!file || !["GET", "HEAD"].includes(req.method)) throw fail(404, "Không có");
    res.writeHead(200, {
      "Content-Type": TYPES[path.extname(pathname) || ".html"] || "application/octet-stream",
      "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY",
    });
    res.end(req.method === "HEAD" ? undefined : file);
  } catch (e) {
    // Lớp 22 và 23 của Postgres = dữ liệu gửi lên không hợp lệ.
    const status = e.status || (/^2[23]/.test(e.code || "") ? 400 : 500);
    if (status === 500) console.error(e);
    if (res.headersSent) return res.end();
    json(res, status, { error: status === 500 ? "Lỗi máy chủ" : e.status ? e.message : "Dữ liệu không hợp lệ" });
  }
});

init().then(() => server.listen(3000, () => console.log("Đang chạy ở cổng 3000")));
process.on("SIGTERM", () => process.exit(0));
