-- Cross-device audit (2026-12-06), batch B: small personal lists that used to
-- live on one device follow the account: reminders, Needs me (seen changes,
-- hidden chats, hidden event rooms), the roster's "Viewing as" venue / act,
-- and prompts you skipped. One jsonb on the person's own preferences row:
-- { "<key>": { "v": <text or null>, "t": <ms when it changed> } }.
-- Each key keeps whichever change is newest, so two devices never undo each other.

alter table public.user_preferences
  add column if not exists synced_state jsonb not null default '{}'::jsonb;

create or replace function public.merge_synced_state(p_patch jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_uid uuid := auth.uid();
  v_cur jsonb;
  e record;
begin
  if v_uid is null then
    raise exception 'Sign in required';
  end if;
  if jsonb_typeof(p_patch) is distinct from 'object' then
    raise exception 'Bad patch';
  end if;
  if octet_length(p_patch::text) > 200000 then
    raise exception 'Too much at once';
  end if;

  insert into public.user_preferences (user_id) values (v_uid) on conflict (user_id) do nothing;
  select coalesce(synced_state, '{}'::jsonb) into v_cur from public.user_preferences where user_id = v_uid for update;

  for e in select key, value from jsonb_each(p_patch) loop
    continue when jsonb_typeof(e.value) <> 'object' or jsonb_typeof(e.value->'t') <> 'number';
    continue when length(e.key) > 120;
    if not (v_cur ? e.key) or coalesce((v_cur->e.key->>'t')::numeric, 0) < (e.value->>'t')::numeric then
      v_cur := v_cur || jsonb_build_object(e.key, jsonb_build_object('v', e.value->'v', 't', e.value->'t'));
    end if;
  end loop;

  if octet_length(v_cur::text) > 1000000 then
    raise exception 'Synced state is full';
  end if;
  update public.user_preferences set synced_state = v_cur where user_id = v_uid;
  return v_cur;
end;
$$;

revoke all on function public.merge_synced_state(jsonb) from public, anon;
grant execute on function public.merge_synced_state(jsonb) to authenticated;
