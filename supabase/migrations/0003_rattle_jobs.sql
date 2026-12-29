-- Rattle programs on their way to the runner (runner/README.md), and its answers. The app adds a job, the runner,
-- signed in as the same person, adds an answer. Same rules as logic_reviews: the owner can add and read, and
-- nothing can be changed or deleted by either.

create table if not exists public.rattle_jobs (
  user_id     uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id          text        not null check (length(id) < 100),
  crate       jsonb       not null check (pg_column_size(crate) < 100000),
  created_at  timestamptz not null default now(),
  primary key (user_id, id)
);

create table if not exists public.rattle_answers (
  user_id     uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id          text        not null,
  answer      jsonb       not null check (pg_column_size(answer) < 200000),
  created_at  timestamptz not null default now(),
  primary key (user_id, id),
  foreign key (user_id, id) references public.rattle_jobs (user_id, id) on delete cascade
);

alter table public.rattle_jobs enable row level security;
alter table public.rattle_answers enable row level security;

create policy "rattle_jobs: owner reads" on public.rattle_jobs
  for select to authenticated using (user_id = (select auth.uid()));
create policy "rattle_jobs: owner adds" on public.rattle_jobs
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "rattle_answers: owner reads" on public.rattle_answers
  for select to authenticated using (user_id = (select auth.uid()));
create policy "rattle_answers: owner adds" on public.rattle_answers
  for insert to authenticated with check (user_id = (select auth.uid()));

revoke update, delete, truncate on public.rattle_jobs, public.rattle_answers from anon, authenticated;
revoke all on public.rattle_jobs, public.rattle_answers from anon;
