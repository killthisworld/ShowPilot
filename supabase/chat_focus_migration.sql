-- Focus page (Jay, 2026-12-04): one row per Show Pilot chat, shown as a tile on
-- /focus so Jay can see what each open chat is working on. Chats write their
-- own row with SQL (service access); only site admins can read or hide a row,
-- through the two functions below. No access for anon or signed-in users.

create table if not exists public.chat_focus (
  chat_key text primary key,            -- the chat's session id
  chat_name text,
  job text,                             -- work board job number, or null
  title text not null,
  status text not null default 'working',
  hidden boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.chat_focus enable row level security;
revoke all on public.chat_focus from anon, authenticated;

create or replace function public.focus_list()
returns setof public.chat_focus language sql stable security definer set search_path = public as $$
  select * from public.chat_focus where public.is_site_admin() and not hidden order by updated_at desc;
$$;

create or replace function public.focus_hide(p_key text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_site_admin() then raise exception 'not authorized' using errcode = '42501'; end if;
  update public.chat_focus set hidden = true where chat_key = p_key;
end $$;

revoke all on function public.focus_list() from public, anon;
revoke all on function public.focus_hide(text) from public, anon;
grant execute on function public.focus_list() to authenticated;
grant execute on function public.focus_hide(text) to authenticated;
