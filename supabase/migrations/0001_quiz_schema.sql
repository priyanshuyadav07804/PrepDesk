-- PrepDesk Quiz & Test Preparation Platform — Supabase PostgreSQL Schema
-- Run this script in your Supabase Project -> SQL Editor.

create extension if not exists pgcrypto;

-- 1. Topics
create table if not exists public.topics (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 120),
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists topics_name_lower_idx
  on public.topics (lower(trim(name)));

-- 2. Subtopics
create table if not exists public.subtopics (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid not null references public.topics(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists subtopics_topic_name_lower_idx
  on public.subtopics (topic_id, lower(trim(name)));

create index if not exists subtopics_topic_id_idx
  on public.subtopics (topic_id);

-- 3. Questions
create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid not null references public.topics(id) on delete cascade,
  subtopic_id uuid references public.subtopics(id) on delete set null,
  question_text text not null default '',
  question_image_url text,
  option_a text not null default '',
  option_b text not null default '',
  option_c text not null default '',
  option_d text not null default '',
  option_a_image_url text,
  option_b_image_url text,
  option_c_image_url text,
  option_d_image_url text,
  correct_answer text not null check (correct_answer in ('A', 'B', 'C', 'D')),
  solution_text text,
  solution_image_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint questions_content_present check (
    char_length(trim(question_text)) > 0 or question_image_url is not null
  )
);

create index if not exists questions_topic_id_idx on public.questions (topic_id);
create index if not exists questions_subtopic_id_idx on public.questions (subtopic_id);
create index if not exists questions_created_at_idx on public.questions (created_at desc);

-- 4. Test Attempts
create table if not exists public.test_attempts (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid not null references public.topics(id) on delete cascade,
  subtopic_id uuid references public.subtopics(id) on delete set null,
  total_questions integer not null check (total_questions >= 0),
  correct_answers integer not null default 0 check (correct_answers >= 0),
  incorrect_answers integer not null default 0 check (incorrect_answers >= 0),
  unattempted integer not null default 0 check (unattempted >= 0),
  accuracy numeric(6, 2) not null default 0 check (accuracy >= 0 and accuracy <= 100),
  total_marks numeric(10, 2) not null default 0,
  max_marks numeric(10, 2) not null default 0,
  time_taken_seconds integer not null default 0 check (time_taken_seconds >= 0),
  duration_allocated_seconds integer,
  shuffled_questions boolean not null default false,
  shuffled_options boolean not null default false,
  timed_out boolean not null default false,
  started_at timestamptz not null default now(),
  completed_at timestamptz not null default now()
);

create index if not exists test_attempts_topic_id_idx on public.test_attempts (topic_id);
create index if not exists test_attempts_completed_at_idx on public.test_attempts (completed_at desc);

-- 5. Test Attempt Answers
create table if not exists public.test_attempt_answers (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.test_attempts(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  question_order integer not null default 0,
  option_order jsonb not null default '["A","B","C","D"]'::jsonb,
  selected_answer text check (selected_answer is null or selected_answer in ('A', 'B', 'C', 'D')),
  correct_answer text not null check (correct_answer in ('A', 'B', 'C', 'D')),
  is_correct boolean not null default false,
  is_marked_for_review boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists test_attempt_answers_attempt_id_idx
  on public.test_attempt_answers (attempt_id);
create index if not exists test_attempt_answers_question_id_idx
  on public.test_attempt_answers (question_id);

-- Automatic updated_at trigger
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists topics_set_updated_at on public.topics;
create trigger topics_set_updated_at
  before update on public.topics
  for each row execute function public.set_updated_at();

drop trigger if exists subtopics_set_updated_at on public.subtopics;
create trigger subtopics_set_updated_at
  before update on public.subtopics
  for each row execute function public.set_updated_at();

drop trigger if exists questions_set_updated_at on public.questions;
create trigger questions_set_updated_at
  before update on public.questions
  for each row execute function public.set_updated_at();

-- Optional public view that omits answer keys & solutions
create or replace view public.questions_public_view
with (security_invoker = true) as
select
  id,
  topic_id,
  subtopic_id,
  question_text,
  question_image_url,
  option_a,
  option_b,
  option_c,
  option_d,
  option_a_image_url,
  option_b_image_url,
  option_c_image_url,
  option_d_image_url,
  created_at,
  updated_at
from public.questions;

-- Row Level Security (RLS)
-- Without user authentication, direct anon browser access to answers/writes is locked down.
-- All reads/writes on sensitive tables flow through server-side Next.js API routes using
-- the server-only SUPABASE_SERVICE_ROLE_KEY.
alter table public.topics enable row level security;
alter table public.subtopics enable row level security;
alter table public.questions enable row level security;
alter table public.test_attempts enable row level security;
alter table public.test_attempt_answers enable row level security;

-- Public read-only access for non-sensitive taxonomy lists
drop policy if exists "Allow public read topics" on public.topics;
create policy "Allow public read topics"
  on public.topics for select
  using (true);

drop policy if exists "Allow public read subtopics" on public.subtopics;
create policy "Allow public read subtopics"
  on public.subtopics for select
  using (true);

-- Explicit deny-all client policies on questions & attempts (server API routes bypass RLS via service role)
drop policy if exists "Deny direct client access to questions" on public.questions;
create policy "Deny direct client access to questions"
  on public.questions for all
  using (false)
  with check (false);

drop policy if exists "Deny direct client access to test_attempts" on public.test_attempts;
create policy "Deny direct client access to test_attempts"
  on public.test_attempts for all
  using (false)
  with check (false);

drop policy if exists "Deny direct client access to test_attempt_answers" on public.test_attempt_answers;
create policy "Deny direct client access to test_attempt_answers"
  on public.test_attempt_answers for all
  using (false)
  with check (false);

-- Storage bucket: quiz-images (public read for displaying images, server-only uploads/deletes)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'quiz-images',
  'quiz-images',
  true,
  10485760,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public read quiz images" on storage.objects;
create policy "Public read quiz images"
  on storage.objects for select
  using (bucket_id = 'quiz-images');
