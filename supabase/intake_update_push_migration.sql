-- Job 479: a lock-screen alert to the engineer when an act updates an
-- intake they already sent (job 472). intake_act_update only runs for
-- updates, so the alert is queued there: "Lazy Dub updated their intake
-- form" (just that line), opening the event.
-- Uses queue_user_push (dj_notify migration): nothing is queued unless the
-- owner has alerts on; the tag keeps one waiting alert per act.
do $m$
declare
  v_def text;
  v_old text := E'    updated_at = now()\n  where id = p_band;\nend';
  v_new text := E'    updated_at = now()\n  where id = p_band;\n\n'
    || E'  -- Tell the engineer (job 479).\n'
    || E'  perform public.queue_user_push(s.owner_id,\n'
    || E'      coalesce(nullif(btrim(sb.band_name), ''''), ''An act'') || '' updated their intake form'',\n'
    || E'      '''',\n'
    || E'      ''/show/'' || s.id::text,\n'
    || E'      ''intake-update:'' || sb.id::text)\n'
    || E'    from public.show_bands sb join public.shows s on s.id = sb.show_id\n'
    || E'   where sb.id = p_band;\nend';
begin
  select pg_get_functiondef('public.intake_act_update(uuid, jsonb)'::regprocedure) into v_def;
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception 'intake_act_update: end of the update not found exactly once';
  end if;
  execute replace(v_def, v_old, v_new);
end $m$;
