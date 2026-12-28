-- Optional starter seed data for PrepDesk (run manually in Supabase SQL Editor after 0001_quiz_schema.sql)

with t_polity as (
  insert into public.topics (name, description)
  values ('Indian Polity', 'Constitution, Fundamental Rights, Parliament, Judiciary, and Union Executive.')
  on conflict do nothing
  returning id
),
t_history as (
  insert into public.topics (name, description)
  values ('History', 'Ancient, Medieval, Modern India, and the Indian National Movement.')
  on conflict do nothing
  returning id
),
resolved_polity as (
  select id from t_polity
  union all
  select id from public.topics where lower(trim(name)) = 'indian polity' limit 1
),
resolved_history as (
  select id from t_history
  union all
  select id from public.topics where lower(trim(name)) = 'history' limit 1
),
s_rights as (
  insert into public.subtopics (topic_id, name)
  select id, 'Fundamental Rights' from resolved_polity
  on conflict do nothing
  returning id
),
s_parl as (
  insert into public.subtopics (topic_id, name)
  select id, 'Parliament' from resolved_polity
  on conflict do nothing
  returning id
),
s_modern as (
  insert into public.subtopics (topic_id, name)
  select id, 'Modern History' from resolved_history
  on conflict do nothing
  returning id
)
insert into public.questions (
  topic_id,
  subtopic_id,
  question_text,
  option_a,
  option_b,
  option_c,
  option_d,
  correct_answer,
  solution_text
)
select
  rp.id,
  sr.id,
  '<p>Which Article of the Indian Constitution guarantees the Right to Constitutional Remedies?</p>',
  'Article 14',
  'Article 19',
  'Article 21',
  'Article 32',
  'D',
  '<p><strong>Article 32</strong> empowers citizens to move the Supreme Court directly for the enforcement of Fundamental Rights. Dr. B.R. Ambedkar called it the <em>heart and soul</em> of the Constitution.</p>'
from resolved_polity rp
join s_rights sr on true
where not exists (
  select 1 from public.questions where question_text like '%Right to Constitutional Remedies%'
);
