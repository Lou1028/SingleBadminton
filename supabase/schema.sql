-- Sổ điểm cầu lông: bảng, ràng buộc, quyền và RLS.
-- Dán toàn bộ file vào Supabase > SQL Editor rồi bấm Run.
-- Dùng cho cả cài mới lẫn nâng cấp: chạy lại nhiều lần được, không xóa dữ liệu cũ.

create table if not exists public.members (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(btrim(name)) between 1 and 30),
  active     boolean not null default true,          -- false = đã ẩn
  created_at timestamptz not null default now()
);

create table if not exists public.sessions (
  id         uuid primary key default gen_random_uuid(),
  day        date not null unique,                   -- mỗi ngày một buổi
  created_at timestamptz not null default now()
);

create table if not exists public.matches (
  id         uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id),
  a1         uuid not null references public.members(id),
  a2         uuid references public.members(id),     -- null = đánh đơn
  b1         uuid not null references public.members(id),
  b2         uuid references public.members(id),
  score_a    int  not null check (score_a between 0 and 99),
  score_b    int  not null check (score_b between 0 and 99),
  created_at timestamptz not null default now(),
  constraint no_draw   check (score_a <> score_b),
  constraint same_size check ((a2 is null) = (b2 is null)),
  constraint distinct_players check (
        a1 <> b1
    and a1 is distinct from a2
    and a1 is distinct from b2
    and b1 is distinct from a2
    and b1 is distinct from b2
    and (a2 is null or a2 <> b2)
  )
);

-- Chi phí của từng buổi.
alter table public.sessions
  add column if not exists shuttle_count int    not null default 0 check (shuttle_count between 0 and 999),
  add column if not exists shuttle_price int    not null default 0 check (shuttle_price between 0 and 10000000),
  add column if not exists court_fee     int    not null default 0 check (court_fee between 0 and 100000000),
  add column if not exists split_mode    text   not null default 'equal' check (split_mode in ('equal','matches')),
  add column if not exists skipped       uuid[] not null default '{}',  -- có đánh nhưng không tính tiền
  add column if not exists extra         uuid[] not null default '{}';  -- không đánh trận nào nhưng vẫn góp

-- Video gắn tay theo ngày (video trong playlist YouTube thì app tự đọc, không lưu ở đây).
create table if not exists public.videos (
  id         uuid primary key default gen_random_uuid(),
  day        date not null,
  youtube_id text not null unique check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  created_at timestamptz not null default now()
);

create index if not exists matches_session_idx on public.matches (session_id);

-- Quyền của Data API: khách chỉ đọc, người đăng nhập mới được ghi.
revoke all on public.members, public.sessions, public.matches, public.videos from anon, authenticated;
grant select on public.members, public.sessions, public.matches, public.videos to anon, authenticated;
grant insert, update         on public.members  to authenticated;  -- không xóa, chỉ ẩn
grant insert, update         on public.sessions to authenticated;
grant insert, update, delete on public.matches  to authenticated;
grant insert, update, delete on public.videos   to authenticated;

alter table public.members  enable row level security;
alter table public.sessions enable row level security;
alter table public.matches  enable row level security;
alter table public.videos   enable row level security;

drop policy if exists "xem members"  on public.members;
drop policy if exists "xem sessions" on public.sessions;
drop policy if exists "xem matches"  on public.matches;
create policy "xem members"  on public.members  for select to anon, authenticated using (true);
create policy "xem sessions" on public.sessions for select to anon, authenticated using (true);
create policy "xem matches"  on public.matches  for select to anon, authenticated using (true);

drop policy if exists "xem videos"   on public.videos;
create policy "xem videos"   on public.videos   for select to anon, authenticated using (true);

-- "Đăng nhập" ở đây không tính tài khoản ẩn danh (anonymous sign-in).
drop policy if exists "them members"  on public.members;
drop policy if exists "sua members"   on public.members;
drop policy if exists "them sessions" on public.sessions;
drop policy if exists "them matches"  on public.matches;
drop policy if exists "sua matches"   on public.matches;
drop policy if exists "xoa matches"   on public.matches;

create policy "them members" on public.members for insert to authenticated
  with check (coalesce((auth.jwt()->>'is_anonymous')::boolean, false) = false);
create policy "sua members" on public.members for update to authenticated
  using (coalesce((auth.jwt()->>'is_anonymous')::boolean, false) = false)
  with check (coalesce((auth.jwt()->>'is_anonymous')::boolean, false) = false);
create policy "them sessions" on public.sessions for insert to authenticated
  with check (coalesce((auth.jwt()->>'is_anonymous')::boolean, false) = false);
create policy "them matches" on public.matches for insert to authenticated
  with check (coalesce((auth.jwt()->>'is_anonymous')::boolean, false) = false);
create policy "sua matches" on public.matches for update to authenticated
  using (coalesce((auth.jwt()->>'is_anonymous')::boolean, false) = false)
  with check (coalesce((auth.jwt()->>'is_anonymous')::boolean, false) = false);
create policy "xoa matches" on public.matches for delete to authenticated
  using (coalesce((auth.jwt()->>'is_anonymous')::boolean, false) = false);

drop policy if exists "sua sessions" on public.sessions;
drop policy if exists "them videos"  on public.videos;
drop policy if exists "sua videos"   on public.videos;
drop policy if exists "xoa videos"   on public.videos;
create policy "sua sessions" on public.sessions for update to authenticated
  using (coalesce((auth.jwt()->>'is_anonymous')::boolean, false) = false)
  with check (coalesce((auth.jwt()->>'is_anonymous')::boolean, false) = false);
create policy "them videos" on public.videos for insert to authenticated
  with check (coalesce((auth.jwt()->>'is_anonymous')::boolean, false) = false);
create policy "sua videos" on public.videos for update to authenticated
  using (coalesce((auth.jwt()->>'is_anonymous')::boolean, false) = false)
  with check (coalesce((auth.jwt()->>'is_anonymous')::boolean, false) = false);
create policy "xoa videos" on public.videos for delete to authenticated
  using (coalesce((auth.jwt()->>'is_anonymous')::boolean, false) = false);

-- Bật Realtime để máy khác tự cập nhật.
do $$
declare t text;
begin
  foreach t in array array['members','sessions','matches','videos'] loop
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
