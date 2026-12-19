-- The logic app's synced review log. Each row is one review, exactly as the app stores it.
-- Rows can be added and read by their owner only, and never changed or deleted by the app:
-- there are no update or delete policies, and those privileges are revoked.

create table if not exists public.logic_reviews (
  user_id     uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id          text        not null,
  card_id     text        not null,
  rating      smallint    not null check (rating between 1 and 4),
  reviewed_at bigint      not null,
  duration_ms integer     not null check (duration_ms >= 0),
  device_id   text        not null,
  scheduler   text        not null,
  seq         bigint      generated always as identity,
  created_at  timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists logic_reviews_user_seq on public.logic_reviews (user_id, seq);

alter table public.logic_reviews enable row level security;

create policy "logic_reviews: owner reads" on public.logic_reviews
  for select to authenticated using (user_id = (select auth.uid()));

create policy "logic_reviews: owner adds" on public.logic_reviews
  for insert to authenticated with check (user_id = (select auth.uid()));

revoke update, delete, truncate on public.logic_reviews from anon, authenticated;
revoke all on public.logic_reviews from anon;
