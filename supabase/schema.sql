-- Ton Trajet Confort: accounts, reviews and street reports (Supabase / PostgreSQL)
-- Run once in the Supabase SQL editor. Row-level security keeps each user's data private;
-- reports are public once submitted (location + category only, never the reporter).

create table if not exists user_profiles (
  user_id uuid primary key references auth.users on delete cascade,
  data jsonb not null default '[]',
  updated_at timestamptz not null default now()
);
alter table user_profiles enable row level security;
create policy "own profiles" on user_profiles for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists reviews (
  id uuid primary key,
  user_id uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  data jsonb not null
);
alter table reviews enable row level security;
create policy "own reviews" on reviews for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists reports (
  id uuid primary key,
  user_id uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  category text not null check (category in ('stairs','uneven','obstacle','narrow','works','lift','dark','bench')),
  lon double precision not null,
  lat double precision not null,
  edge integer not null,
  comment text not null default '' check (char_length(comment) <= 500),
  moderation text check (moderation in ('confirmed','rejected'))
);
alter table reports enable row level security;
create policy "insert own reports" on reports for insert with check (auth.uid() = user_id);
create policy "read own reports" on reports for select using (auth.uid() = user_id);

create table if not exists report_votes (
  report_id uuid references reports on delete cascade,
  user_id uuid references auth.users on delete cascade,
  agrees boolean not null,
  created_at timestamptz not null default now(),
  primary key (report_id, user_id)
);
alter table report_votes enable row level security;
create policy "own votes" on report_votes for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Users whose reports were rejected by the team: their new reports count for less.
create table if not exists reporter_flags (
  user_id uuid primary key references auth.users on delete cascade,
  rejected_count integer not null default 0
);
alter table reporter_flags enable row level security;

-- Team members who can moderate.
create table if not exists moderators (user_id uuid primary key references auth.users on delete cascade);
alter table moderators enable row level security;
create policy "moderators read" on moderators for select using (auth.uid() = user_id);

-- Public, anonymous view with the computed status:
-- confirmed after 3 different people agree (reporter included) and nobody disagrees,
-- contested as soon as people disagree, until the team decides.
create or replace view reports_public as
select r.id, r.created_at as "createdAt", r.category, r.lon, r.lat, r.edge, r.comment,
  coalesce(r.moderation,
    case
      when coalesce(v.disagree, 0) > 0 then 'contested'
      when 1 + coalesce(v.agree, 0) >= 3 then 'confirmed'
      else 'new'
    end) as status,
  1 + coalesce(v.agree, 0) as confirmations
from reports r
left join (
  select report_id, count(*) filter (where agrees) as agree, count(*) filter (where not agrees) as disagree
  from report_votes group by report_id
) v on v.report_id = r.id
where r.moderation is distinct from 'rejected';
grant select on reports_public to anon, authenticated;

-- Moderators can read and decide on every report.
create policy "moderators read reports" on reports for select using (exists (select 1 from moderators m where m.user_id = auth.uid()));
create policy "moderators decide" on reports for update using (exists (select 1 from moderators m where m.user_id = auth.uid()));
