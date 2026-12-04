-- Job 532: an invite keyword. The invite link opens a key: the first time,
-- the invited person makes a keyword for the invite; after that, any phone
-- or computer that opens the link types it to get in (each device is
-- remembered once unlocked). Only the invited person makes it; the sender can
-- reset it from their Invite list.
--
-- Security: a guest's access no longer comes from the invite token alone.
-- Before, the page sent the token in the x-sp-invite header, which any
-- client can send. Now guest_gig_call checks the device's secret (handed out
-- only by making the keyword or typing it right) and then marks the
-- transaction with a server-side setting, sp.guest_invite, that clients
-- can't set. gig_guest_invite reads only that.
-- Builds on guest_invite_key_migration.sql and guest_invite_key_2_migration.sql.

alter table public.gig_invites add column if not exists guest_keyword_at timestamptz;

-- The keyword (scrambled with bcrypt) and wrong-try count. No policies: only
-- the functions below read or write it.
create table if not exists public.gig_invite_keys (
  invite_id uuid primary key references public.gig_invites(id) on delete cascade,
  keyword_hash text not null,
  fails int not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now()
);
alter table public.gig_invite_keys enable row level security;
revoke all on public.gig_invite_keys from anon, authenticated;

-- Each device unlocked for an invite (sha256 of its secret).
create table if not exists public.gig_invite_devices (
  id uuid primary key default gen_random_uuid(),
  invite_id uuid not null references public.gig_invites(id) on delete cascade,
  secret_hash text not null unique,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index if not exists gig_invite_devices_invite_idx on public.gig_invite_devices(invite_id);
alter table public.gig_invite_devices enable row level security;
revoke all on public.gig_invite_devices from anon, authenticated;

-- The guest key on this request: set only by guest_gig_call once the
-- device's secret checks out.
create or replace function public.gig_guest_invite(p_show_id uuid)
returns public.gig_invites language plpgsql stable security definer set search_path to 'public' as $$
declare
  v_set text := nullif(current_setting('sp.guest_invite', true), '');
  v_inv public.gig_invites;
begin
  if v_set is null or v_set !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return null;
  end if;
  select * into v_inv from public.gig_invites
   where invite_token = v_set::uuid and show_id = p_show_id and status = 'pending';
  return v_inv;
end;
$$;
revoke all on function public.gig_guest_invite(uuid) from public, anon, authenticated;

-- A new remembered device for an invite; returns its secret.
create or replace function public.gig_invite_new_device(p_invite_id uuid)
returns text language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare
  v_secret text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  insert into public.gig_invite_devices (invite_id, secret_hash)
  values (p_invite_id, encode(extensions.digest(v_secret, 'sha256'), 'hex'));
  return v_secret;
end;
$$;
revoke all on function public.gig_invite_new_device(uuid) from public, anon, authenticated;

-- First open: the invited person makes the keyword. Only while the invite
-- is open and has none yet.
create or replace function public.set_invite_keyword(p_invite uuid, p_keyword text)
returns json language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare
  v_inv public.gig_invites;
  v_kw text := lower(btrim(coalesce(p_keyword, '')));
  v_owner uuid;
begin
  select * into v_inv from public.gig_invites where invite_token = p_invite;
  if not found or v_inv.status <> 'pending' then
    raise exception 'This invite is no longer open';
  end if;
  select owner_id into v_owner from public.shows where id = v_inv.show_id;
  if auth.uid() is not null and auth.uid() = v_owner then
    raise exception 'The event''s owner doesn''t make the invite keyword';
  end if;
  if length(v_kw) < 6 or length(v_kw) > 64 then
    raise exception 'Use 6 to 64 letters or numbers';
  end if;
  insert into public.gig_invite_keys (invite_id, keyword_hash)
  values (v_inv.id, extensions.crypt(v_kw, extensions.gen_salt('bf')))
  on conflict (invite_id) do nothing;
  if not found then
    raise exception 'This invite already has a keyword';
  end if;
  update public.gig_invites set guest_keyword_at = now() where id = v_inv.id;
  return json_build_object('ok', true, 'secret', public.gig_invite_new_device(v_inv.id));
end;
$$;
revoke all on function public.set_invite_keyword(uuid, text) from public;
grant execute on function public.set_invite_keyword(uuid, text) to anon, authenticated;

-- Any later open: type the keyword. 5 wrong tries lock it for 15 minutes.
-- Answers instead of raising, so a wrong try is still counted.
create or replace function public.unlock_invite(p_invite uuid, p_keyword text)
returns json language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare
  v_inv public.gig_invites;
  v_key public.gig_invite_keys;
  v_kw text := lower(btrim(coalesce(p_keyword, '')));
begin
  select * into v_inv from public.gig_invites where invite_token = p_invite;
  if not found or v_inv.status <> 'pending' then
    return json_build_object('ok', false, 'reason', 'closed');
  end if;
  select * into v_key from public.gig_invite_keys where invite_id = v_inv.id for update;
  if not found then
    return json_build_object('ok', false, 'reason', 'no_keyword');
  end if;
  if v_key.locked_until is not null and v_key.locked_until > now() then
    return json_build_object('ok', false, 'reason', 'locked', 'locked_until', v_key.locked_until);
  end if;
  if v_kw <> '' and v_key.keyword_hash = extensions.crypt(v_kw, v_key.keyword_hash) then
    update public.gig_invite_keys set fails = 0, locked_until = null where invite_id = v_inv.id;
    return json_build_object('ok', true, 'secret', public.gig_invite_new_device(v_inv.id));
  end if;
  if v_key.fails + 1 >= 5 then
    update public.gig_invite_keys set fails = 0, locked_until = now() + interval '15 minutes' where invite_id = v_inv.id;
    return json_build_object('ok', false, 'reason', 'locked', 'locked_until', now() + interval '15 minutes');
  end if;
  update public.gig_invite_keys set fails = fails + 1, locked_until = null where invite_id = v_inv.id;
  return json_build_object('ok', false, 'reason', 'wrong', 'tries_left', 5 - (v_key.fails + 1));
end;
$$;
revoke all on function public.unlock_invite(uuid, text) from public;
grant execute on function public.unlock_invite(uuid, text) to anon, authenticated;

-- The sender (or the event's owner) clears the keyword. Every remembered
-- device is signed out; the next open of the link makes a new keyword.
create or replace function public.reset_invite_keyword(p_invite_id uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare
  v_inv public.gig_invites;
  v_owner uuid;
begin
  select * into v_inv from public.gig_invites where id = p_invite_id;
  if not found then
    raise exception 'Invite not found';
  end if;
  select owner_id into v_owner from public.shows where id = v_inv.show_id;
  if auth.uid() is null or (auth.uid() is distinct from v_inv.created_by and auth.uid() is distinct from v_owner) then
    raise exception 'Only the person who sent the invite can reset its keyword';
  end if;
  delete from public.gig_invite_keys where invite_id = v_inv.id;
  delete from public.gig_invite_devices where invite_id = v_inv.id;
  update public.gig_invites set guest_keyword_at = null where id = v_inv.id;
end;
$$;
revoke all on function public.reset_invite_keyword(uuid) from public, anon;
grant execute on function public.reset_invite_keyword(uuid) to authenticated;

-- The page's calls on a guest key come through here, now with the device's
-- secret. The old three-argument version (link only) is gone.
drop function if exists public.guest_gig_call(uuid, text, jsonb);
create or replace function public.guest_gig_call(p_invite uuid, p_fn text, p_args jsonb, p_secret text)
returns jsonb language plpgsql security definer set search_path to 'public', 'extensions' as $function$
declare
  a jsonb := coalesce(p_args, '{}'::jsonb);
  v_out jsonb;
  v_dev uuid;
begin
  select d.id into v_dev
    from public.gig_invite_devices d
    join public.gig_invites gi on gi.id = d.invite_id
   where gi.invite_token = p_invite and gi.status = 'pending'
     and d.secret_hash = encode(extensions.digest(coalesce(p_secret, ''), 'sha256'), 'hex');
  if v_dev is null then
    raise exception 'Invite keyword needed';
  end if;
  update public.gig_invite_devices set last_used_at = now() where id = v_dev;
  perform set_config('sp.guest_invite', p_invite::text, true);
  if p_fn = 'get_gig_section_permissions' then
    v_out := public.get_gig_section_permissions((a->>'p_token')::uuid);
  elsif p_fn = 'update_gig_section' then
    perform public.update_gig_section((a->>'p_token')::uuid, a->>'p_section', a->'p_updates');
  elsif p_fn = 'update_shared_gig' then
    perform public.update_shared_gig((a->>'p_token')::uuid, a->'p_updates');
  elsif p_fn = 'add_show_requirement' then
    v_out := public.add_show_requirement((a->>'p_token')::uuid, a->>'p_section', a->>'p_name', a->>'p_value', a->>'p_note');
  elsif p_fn = 'update_show_requirement' then
    v_out := public.update_show_requirement((a->>'p_token')::uuid, (a->>'p_requirement_id')::uuid, a->>'p_name', a->>'p_value', a->>'p_status', a->>'p_note');
  elsif p_fn = 'delete_show_requirement' then
    perform public.delete_show_requirement((a->>'p_token')::uuid, (a->>'p_requirement_id')::uuid);
  elsif p_fn = 'set_act_lighting_cues' then
    perform public.set_act_lighting_cues((a->>'p_token')::uuid, (a->>'p_sort_order')::int, a->>'p_band_name', a->'p_cues');
  elsif p_fn = 'set_stage_positions' then
    v_out := public.set_stage_positions((a->>'p_token')::uuid, a->'p_band', a->'p_positions');
  elsif p_fn = 'set_gig_task_status' then
    v_out := public.set_gig_task_status((a->>'p_token')::uuid, (a->>'p_task_id')::uuid, coalesce((a->>'p_done')::boolean, true));
  elsif p_fn = 'submit_gig_task' then
    v_out := public.submit_gig_task((a->>'p_token')::uuid, (a->>'p_task_id')::uuid, a->'p_submission');
  else
    raise exception 'Not allowed: %', p_fn;
  end if;
  return v_out;
end;
$function$;
revoke all on function public.guest_gig_call(uuid, text, jsonb, text) from public;
grant execute on function public.guest_gig_call(uuid, text, jsonb, text) to anon, authenticated;

-- get_gig_invite: also say whether the invite has a keyword yet.
do $$
declare
  v_def text;
  v_old text := $o$    'granted_sections', to_jsonb(coalesce(gi.granted_sections, '{}'::text[])),$o$;
  v_new text := $n$    'granted_sections', to_jsonb(coalesce(gi.granted_sections, '{}'::text[])),
    'has_keyword', exists (select 1 from public.gig_invite_keys k where k.invite_id = gi.id),$n$;
begin
  select pg_get_functiondef('public.get_gig_invite(uuid)'::regprocedure) into v_def;
  if position('has_keyword' in v_def) > 0 then
    return;
  end if;
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception 'get_gig_invite: granted_sections line not found exactly once';
  end if;
  execute replace(v_def, v_old, v_new);
end $$;
