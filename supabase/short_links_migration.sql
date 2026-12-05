-- Short links for everything Show Pilot hands out (Jay, 2026-12-04):
-- showpilot.space/l/7KQ2M4P opens the long link (an invite, a digital card, an
-- event page...). The table maps a short code to one in-app path. Only a short
-- list of path kinds is allowed, so a short link can never point off-site.
-- Anyone with the code gets what the long link gives, nothing more. Signed-in
-- people make codes; anyone resolves one.

create table if not exists public.short_links (
  code text primary key,
  path text not null unique,
  created_at timestamptz not null default now(),
  constraint short_links_path_ok check (
    char_length(path) <= 400
    and path ~ '^/(gig|pilot|shared|kit)(/|\?|$)'
    and path ~ '^/[A-Za-z0-9/_?&=.%~+:-]+$'
  )
);
alter table public.short_links enable row level security;
revoke all on public.short_links from anon, authenticated;

create or replace function public.make_short_link(p_path text)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_code text; v_bytes bytea;
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select code into v_code from public.short_links where path = p_path;
  if v_code is not null then return v_code; end if;
  loop
    v_bytes := uuid_send(gen_random_uuid());
    v_code := '';
    for i in 0..6 loop
      v_code := v_code || substr(v_alphabet, 1 + (get_byte(v_bytes, i) % length(v_alphabet)), 1);
    end loop;
    begin
      insert into public.short_links (code, path) values (v_code, p_path);
      return v_code;
    exception when unique_violation then
      select code into v_code from public.short_links where path = p_path;
      if v_code is not null then return v_code; end if;
    end;
  end loop;
end $$;

create or replace function public.resolve_short_link(p_code text)
returns text language sql stable security definer set search_path = public as $$
  select path from public.short_links where code = upper(btrim(p_code));
$$;

revoke all on function public.make_short_link(text) from public, anon;
revoke all on function public.resolve_short_link(text) from public;
grant execute on function public.make_short_link(text) to authenticated;
grant execute on function public.resolve_short_link(text) to anon, authenticated;
