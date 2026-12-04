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

-- Order (2026-12-04): Jay arranges the rows with up and down arrows, so they can
-- match the chat list in the Claude app.
alter table public.chat_focus add column if not exists sort_order integer not null default 1000;

create or replace function public.focus_list()
returns setof public.chat_focus language sql stable security definer set search_path = public as $$
  select * from public.chat_focus where public.is_site_admin() and not hidden order by sort_order, chat_key;
$$;

create or replace function public.focus_move(p_key text, p_dir integer)
returns void language plpgsql security definer set search_path = public as $$
declare keys text[]; i integer; j integer; tmp text;
begin
  if not public.is_site_admin() then raise exception 'not authorized' using errcode = '42501'; end if;
  select array_agg(chat_key order by sort_order, chat_key) into keys from public.chat_focus where not hidden;
  i := array_position(keys, p_key);
  if i is null then return; end if;
  j := i + case when p_dir < 0 then -1 else 1 end;
  if j < 1 or j > array_length(keys, 1) then return; end if;
  tmp := keys[i]; keys[i] := keys[j]; keys[j] := tmp;
  for i in 1..array_length(keys, 1) loop
    update public.chat_focus set sort_order = i * 10 where chat_key = keys[i];
  end loop;
end $$;

revoke all on function public.focus_move(text, integer) from public, anon;
grant execute on function public.focus_move(text, integer) to authenticated;

-- 2026-12-04: names match ignoring case, spaces and symbols; reorder in one call.
create or replace function public.focus_norm(t text) returns text
language sql immutable as $$ select lower(regexp_replace(coalesce(t,''), '[^[:alnum:]]', '', 'g')) $$;

create or replace function public.chat_focus_merge() returns trigger
language plpgsql as $$
declare ex text;
begin
  select chat_key into ex from public.chat_focus
   where chat_key <> new.chat_key and focus_norm(chat_name) = focus_norm(new.chat_name) and focus_norm(new.chat_name) <> ''
   limit 1;
  if ex is null then return new; end if;
  update public.chat_focus set chat_name = new.chat_name, job = new.job, title = new.title,
         status = new.status, hidden = false, updated_at = now() where chat_key = ex;
  return null;
end $$;
drop trigger if exists chat_focus_merge on public.chat_focus;
create trigger chat_focus_merge before insert on public.chat_focus
  for each row execute function public.chat_focus_merge();

create or replace function public.focus_set_order(p_keys text[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_site_admin() then raise exception 'not allowed'; end if;
  update public.chat_focus c set sort_order = (u.ord * 10)::int
    from unnest(p_keys) with ordinality as u(k, ord) where c.chat_key = u.k;
end $$;
revoke all on function public.focus_set_order(text[]) from public, anon;
grant execute on function public.focus_set_order(text[]) to authenticated;
