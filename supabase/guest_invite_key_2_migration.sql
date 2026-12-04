-- Job 528, part 2: the guest key opens the real event page (the event web),
-- not a separate guest form. On the key, the event's permissions say what
-- an account holding that role would get, and the role's own tasks can be
-- done. Builds on guest_invite_key_migration.sql.

-- Permissions: on a guest key, my_roles / granted_sections are the invite's,
-- and 'guest' says so.
do $$
declare
  v_def text;
  v_old1 text := $o$    where gi.show_id = v_show.id and gi.status = 'accepted' and gi.accepted_by = auth.uid();
  end if;$o$;
  v_new1 text := $n$    where gi.show_id = v_show.id and gi.status = 'accepted' and gi.accepted_by = auth.uid();
  elsif (public.gig_guest_invite(v_show.id)).id is not null then
    v_my_roles := array[(public.gig_guest_invite(v_show.id)).invited_role];
    v_granted_sections := coalesce((public.gig_guest_invite(v_show.id)).granted_sections, '{}');
  end if;$n$;
  v_old2 text := $o$    'is_owner', v_is_owner,$o$;
  v_new2 text := $n$    'is_owner', v_is_owner,
    'guest', (auth.uid() is null and (public.gig_guest_invite(v_show.id)).id is not null),$n$;
begin
  select pg_get_functiondef('public.get_gig_section_permissions(uuid)'::regprocedure) into v_def;
  if (length(v_def) - length(replace(v_def, v_old1, ''))) / length(v_old1) <> 1 then
    raise exception 'get_gig_section_permissions: roles block not found exactly once';
  end if;
  if (length(v_def) - length(replace(v_def, v_old2, ''))) / length(v_old2) <> 1 then
    raise exception 'get_gig_section_permissions: is_owner line not found exactly once';
  end if;
  execute replace(replace(v_def, v_old1, v_new1), v_old2, v_new2);
end $$;

-- Tasks: on a guest key, the invite's role marks its own tasks done / sends
-- what a task asks for. Claiming still needs an account.
do $$
declare
  f text;
  v_def text;
  v_old text := $o$  if auth.uid() is null then
    raise exception 'Must be signed in';
  end if;

  v_is_owner := (auth.uid() = v_show.owner_id);$o$;
  v_new text := $n$  if auth.uid() is null then
    -- The guest key (job 528): checked here for the task's section, so the
    -- account checks below are skipped.
    if not public.gig_can_edit(v_show.id, v_show.owner_id, v_task.section) then
      raise exception 'Must be signed in';
    end if;
    v_is_owner := true;
  else
    v_is_owner := (auth.uid() = v_show.owner_id);
  end if;$n$;
begin
  foreach f in array array['set_gig_task_status(uuid, uuid, boolean)', 'submit_gig_task(uuid, uuid, jsonb)'] loop
    select pg_get_functiondef(('public.' || f)::regprocedure) into v_def;
    if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
      raise exception '%: sign-in check not found exactly once', f;
    end if;
    execute replace(v_def, v_old, v_new);
  end loop;
end $$;

-- The page's calls on a guest key come through here.
create or replace function public.guest_gig_call(p_invite uuid, p_fn text, p_args jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare
  a jsonb := coalesce(p_args, '{}'::jsonb);
  v_out jsonb;
begin
  perform set_config('request.headers', json_build_object('x-sp-invite', p_invite)::text, true);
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
