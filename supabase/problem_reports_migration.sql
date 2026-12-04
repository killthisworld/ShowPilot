-- "Report a problem" (Jay, 2026-12-04): any signed-in user can send a report from
-- their settings menu. Reports are private: a user can add their own, and only
-- site admins can read them (the /reports page) or change their status.

create table if not exists public.problem_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  email text,
  account_type text,
  message text not null check (char_length(btrim(message)) between 3 and 4000),
  page text,
  device text,
  status text not null default 'new' check (status in ('new', 'open', 'done')),
  note text,
  created_at timestamptz not null default now()
);
create index if not exists problem_reports_created_idx on public.problem_reports (created_at desc);
alter table public.problem_reports enable row level security;
revoke all on public.problem_reports from anon, authenticated;
grant insert (message, email, account_type, page, device) on public.problem_reports to authenticated;

drop policy if exists problem_reports_insert_own on public.problem_reports;
create policy problem_reports_insert_own on public.problem_reports
  for insert to authenticated with check (user_id = auth.uid());

create or replace function public.reports_list()
returns setof public.problem_reports language sql stable security definer set search_path = public as $$
  select * from public.problem_reports where public.is_site_admin() order by created_at desc limit 500;
$$;

create or replace function public.report_update(p_id uuid, p_status text, p_note text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_site_admin() then raise exception 'not authorized' using errcode = '42501'; end if;
  update public.problem_reports set status = p_status, note = nullif(btrim(coalesce(p_note, '')), '') where id = p_id;
end $$;

revoke all on function public.reports_list() from public, anon;
revoke all on function public.report_update(uuid, text, text) from public, anon;
grant execute on function public.reports_list() to authenticated;
grant execute on function public.report_update(uuid, text, text) to authenticated;
