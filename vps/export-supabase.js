// Chép dữ liệu VPS về Supabase: in ra SQL để dán vào Supabase > SQL Editor.
// SQL này THAY TOÀN BỘ dữ liệu đang có trên Supabase bằng dữ liệu của VPS.
const { db } = require("./db");
const TABLES = ["members", "sessions", "matches", "videos"];
(async () => {
  const client = await db.connect();
  await client.query("begin isolation level repeatable read read only");
  const out = ["begin;", ...[...TABLES].reverse().map((t) => `delete from public.${t};`)];
  for (const t of TABLES) {
    const { rows } = await client.query(`select coalesce(json_agg(t), '[]')::text as data from ${t} t`);
    out.push(`insert into public.${t} select * from jsonb_populate_recordset(null::public.${t}, '${rows[0].data.replace(/'/g, "''")}'::jsonb);`);
  }
  out.push("commit;");
  process.stdout.write(out.join("\n") + "\n", () => process.exit(0));
})().catch((e) => { console.error(e.message); process.exit(1); });
