// Nhập dữ liệu xuất từ Supabase: { members, sessions, matches, videos } qua stdin.
// Chạy lại được: dòng đã có (trùng id) thì bỏ qua.
const { db, init } = require("./db");
(async () => {
  let text = "";
  for await (const chunk of process.stdin) text += chunk;
  const data = JSON.parse(text);
  await init();
  const client = await db.connect();
  await client.query("begin");
  for (const table of ["members", "sessions", "matches", "videos"]) {
    const { rowCount } = await client.query(
      `insert into ${table} select * from jsonb_populate_recordset(null::${table}, $1::jsonb) on conflict (id) do nothing`,
      [JSON.stringify(data[table])]);
    console.log(`${table}: thêm ${rowCount}/${data[table].length}`);
  }
  await client.query("commit");
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
