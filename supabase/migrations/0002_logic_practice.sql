-- The practice log: lines written, drills and readings done. Each row holds one record exactly as
-- the app stores it. Same rules as logic_reviews: the owner can add and read, and nothing can be
-- changed or deleted by the app.

create table if not exists public.logic_practice (
  user_id     uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id          text        not null,
  data        jsonb       not null check (data ->> 'id' = id and pg_column_size(data) < 20000),
  seq         bigint      generated always as identity,
  created_at  timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists logic_practice_user_seq on public.logic_practice (user_id, seq);

alter table public.logic_practice enable row level security;

create policy "logic_practice: owner reads" on public.logic_practice
  for select to authenticated using (user_id = (select auth.uid()));

create policy "logic_practice: owner adds" on public.logic_practice
  for insert to authenticated with check (user_id = (select auth.uid()));

revoke update, delete, truncate on public.logic_practice from anon, authenticated;
revoke all on public.logic_practice from anon;
