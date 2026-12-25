// Tạo tài khoản hoặc đổi mật khẩu. Mật khẩu đọc từ stdin:
//   docker compose exec app node set-password.js ban@example.com
const { db, init, hashPassword } = require("./db");
(async () => {
  const email = (process.argv[2] || "").trim().toLowerCase();
  if (!email.includes("@")) throw new Error("Thiếu email");
  if (process.stdin.isTTY) process.stdout.write("Mật khẩu mới (ít nhất 10 ký tự): ");
  let password = "";
  for await (const chunk of process.stdin) { password += chunk; if (password.includes("\n")) break; }
  password = password.split("\n")[0].replace(/\r$/, "");
  if (password.length < 10) throw new Error("Mật khẩu cần ít nhất 10 ký tự");
  await init();
  await db.query("insert into users values ($1, $2) on conflict (email) do update set password = excluded.password",
    [email, await hashPassword(password)]);
  await db.query("delete from logins where email = $1", [email]);
  console.log("Đã lưu tài khoản " + email);
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
