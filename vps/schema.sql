-- Bản Postgres thường (không cần Supabase). Quyền ghi do vps/server.js kiểm soát.
create table if not exists members (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(btrim(name)) between 1 and 30),
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists sessions (
  id            uuid primary key default gen_random_uuid(),
  day           date not null unique,
  created_at    timestamptz not null default now(),
  shuttle_count int    not null default 0 check (shuttle_count between 0 and 999),
  shuttle_price int    not null default 0 check (shuttle_price between 0 and 10000000),
  court_fee     int    not null default 0 check (court_fee between 0 and 100000000),
  split_mode    text   not null default 'equal' check (split_mode in ('equal','matches')),
  skipped       uuid[] not null default '{}',
  extra         uuid[] not null default '{}'
);

create table if not exists matches (
  id         uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions(id),
  a1         uuid not null references members(id),
  a2         uuid references members(id),
  b1         uuid not null references members(id),
  b2         uuid references members(id),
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
create index if not exists matches_session_idx on matches (session_id);

create table if not exists videos (
  id         uuid primary key default gen_random_uuid(),
  day        date not null,
  youtube_id text not null unique check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  created_at timestamptz not null default now()
);

-- Tài khoản người ghi điểm và phiên đăng nhập (chỉ lưu bản băm).
create table if not exists users (
  email    text primary key,
  password text not null
);
create table if not exists logins (
  token_hash text primary key,
  email      text not null references users(email) on delete cascade,
  expires_at timestamptz not null
);
