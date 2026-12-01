-- Job 472: an act that already sent their intake can open the same link and
-- update it. A second send changes their act on the event (the lineup row
-- the first send made) instead of making a new event or a second act.
-- Only the act's own info changes (name, members, stage plot, set length,
-- notes, genres, contact, cue sheet, backline); the event itself (venue,
-- WiFi, date...) stays as the engineer has it.
-- A sent link also hands the act their last answers back (`act`), so they
-- can change them from any phone.

alter table public.tour_manager_requests add column if not exists act_band_id uuid;
alter table public.tour_manager_requests add column if not exists resubmitted_at timestamptz;
alter table public.opener_requests add column if not exists act_band_id uuid;
alter table public.opener_requests add column if not exists resubmitted_at timestamptz;

-- The act's lineup row, updated from a form.
create or replace function public.intake_act_update(p_band uuid, p_form jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare v_fx jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('artist_name', bm->>'name', 'notes', bm->>'notes')), '[]'::jsonb)
    into v_fx
    from jsonb_array_elements(case when jsonb_typeof(p_form->'band_members') = 'array' then p_form->'band_members' else '[]'::jsonb end) bm
   where coalesce(bm->>'notes', '') <> '' and coalesce(bm->>'name', '') <> '';
  update public.show_bands set
    band_name = coalesce(nullif(p_form->>'band_name', ''), band_name),
    genre_tags = coalesce(p_form->'genre_tags', '[]'::jsonb),
    genre_tag = p_form->'genre_tags'->>0,
    band_members = coalesce(p_form->'band_members', '[]'::jsonb),
    set_length_minutes = nullif(p_form->>'set_length_minutes', '')::int,
    general_notes = p_form->>'general_notes',
    stage_plot_url = p_form->>'stage_plot_url',
    stage_plot_files = coalesce(p_form->'stage_plot_files', '[]'::jsonb),
    artist_fx_notes = v_fx,
    submitter_name = p_form->>'submitter_name',
    submitter_phone = p_form->>'submitter_phone',
    submitter_email = p_form->>'submitter_email',
    submitter_card_user_id = nullif(p_form->>'submitter_card_user_id', '')::uuid,
    requested_order = nullif(p_form->>'requested_order', '')::int,
    lighting_cues = coalesce(public.lighting_cues_from(p_form->'lighting_cues'), lighting_cues),
    backline_use = public.backline_use_from(p_form->'backline_use'),
    updated_at = now()
  where id = p_band;
end $$;
revoke all on function public.intake_act_update(uuid, jsonb) from public, anon, authenticated;

-- A lineup row as the act's answers, to fill the form again.
create or replace function public.intake_act_json(p_band uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'band_name', b.band_name, 'role', b.role, 'genre_tags', coalesce(b.genre_tags, '[]'::jsonb),
    'band_members', coalesce(b.band_members, '[]'::jsonb), 'set_length_minutes', b.set_length_minutes,
    'general_notes', b.general_notes, 'stage_plot_url', b.stage_plot_url, 'stage_plot_files', coalesce(b.stage_plot_files, '[]'::jsonb),
    'submitter_name', b.submitter_name, 'submitter_phone', b.submitter_phone, 'submitter_email', b.submitter_email,
    'requested_order', b.requested_order, 'lighting_cues', b.lighting_cues, 'backline_use', b.backline_use)
  from public.show_bands b where b.id = p_band;
$$;
revoke all on function public.intake_act_json(uuid) from public, anon, authenticated;

-- Links already sent: remember which lineup row each one made.
update public.tour_manager_requests r set act_band_id = (
    select sb.id from public.show_bands sb
     where sb.show_id = coalesce(r.created_show_id, r.target_show_id) and sb.band_name is not distinct from r.band_name
     order by sb.sort_order limit 1)
 where r.status = 'submitted' and r.act_band_id is null and coalesce(r.created_show_id, r.target_show_id) is not null;
update public.opener_requests o set act_band_id = (
    select sb.id from public.show_bands sb
      join public.tour_manager_requests t on t.id = o.tour_manager_request_id
     where sb.show_id = coalesce(t.created_show_id, t.target_show_id) and sb.band_name is not distinct from o.band_name
     order by sb.sort_order limit 1)
 where o.status = 'submitted' and o.act_band_id is null;

do $mig$
declare
  def text;
  n int;
  a text; b text;
begin
  -- submit_tour_manager_request: a link already sent updates its act.
  def := pg_get_functiondef('public.submit_tour_manager_request(uuid, jsonb)'::regprocedure);
  if position('job 472' in def) = 0 then
    a := E'    raise exception ''Invalid invite token'';\n  end if;\n';
    b := a
      || E'\n  -- Sent before (job 472): update their act on the event, nothing new.\n'
      || E'  if v_request.status = ''submitted'' then\n'
      || E'    v_show_id := coalesce(v_request.created_show_id, v_request.target_show_id);\n'
      || E'    v_slot := coalesce(v_request.act_band_id, (select sb.id from public.show_bands sb\n'
      || E'      where sb.show_id = v_show_id and sb.band_name is not distinct from v_request.band_name order by sb.sort_order limit 1));\n'
      || E'    if v_slot is not null and exists (select 1 from public.show_bands where id = v_slot) then\n'
      || E'      perform public.intake_act_update(v_slot, p_form);\n'
      || E'    end if;\n'
      || E'    update public.tour_manager_requests set\n'
      || E'      band_name = coalesce(nullif(p_form->>''band_name'', ''''), band_name),\n'
      || E'      band_members = coalesce(p_form->''band_members'', ''[]''::jsonb),\n'
      || E'      general_notes = p_form->>''general_notes'',\n'
      || E'      submitter_name = p_form->>''submitter_name'',\n'
      || E'      submitter_phone = p_form->>''submitter_phone'',\n'
      || E'      submitter_email = p_form->>''submitter_email'',\n'
      || E'      requested_order = nullif(p_form->>''requested_order'', '''')::int,\n'
      || E'      lighting_cues = coalesce(public.lighting_cues_from(p_form->''lighting_cues''), lighting_cues),\n'
      || E'      act_band_id = coalesce(act_band_id, v_slot),\n'
      || E'      resubmitted_at = now()\n'
      || E'    where id = v_request.id;\n'
      || E'    return v_show_id;\n'
      || E'  end if;\n';
    n := (length(def) - length(replace(def, a, ''))) / length(a);
    if n <> 1 then raise exception 'submit_tour_manager_request: start anchor found % times', n; end if;
    def := replace(def, a, b);
    a := E'  return v_show_id;\nend;';
    b := E'  -- Which lineup row this link made, for updates (job 472).\n'
      || E'  update public.tour_manager_requests set act_band_id = (select sb.id from public.show_bands sb\n'
      || E'      where sb.show_id = v_show_id and sb.band_name is not distinct from p_form->>''band_name''\n'
      || E'      order by sb.updated_at desc nulls last, sb.sort_order limit 1)\n'
      || E'   where id = v_request.id;\n\n';
    n := (length(def) - length(replace(def, a, ''))) / length(a);
    if n <> 1 then raise exception 'submit_tour_manager_request: end anchor found % times', n; end if;
    execute replace(def, a, b || a);
  end if;

  -- submit_opener_request: a link already sent updates its act.
  def := pg_get_functiondef('public.submit_opener_request(uuid, jsonb)'::regprocedure);
  if position('job 472' in def) = 0 then
    a := E'  v_sort int;\nbegin';
    b := E'  v_sort int;\n  v_band uuid; -- job 472\nbegin';
    n := (length(def) - length(replace(def, a, ''))) / length(a);
    if n <> 1 then raise exception 'submit_opener_request: declare anchor found % times', n; end if;
    def := replace(def, a, b);
    a := E'  insert into public.show_bands (\n    show_id, role, sort_order, band_name, genre_tags,\n    genre_tag,';
    b := E'  -- Sent before (job 472): update their act on the event, nothing new.\n'
      || E'  if v_request.status = ''submitted'' then\n'
      || E'    v_band := coalesce(v_request.act_band_id, (select sb.id from public.show_bands sb\n'
      || E'      where sb.show_id = v_show_id and sb.band_name is not distinct from v_request.band_name order by sb.sort_order limit 1));\n'
      || E'    if v_band is not null and exists (select 1 from public.show_bands where id = v_band) then\n'
      || E'      perform public.intake_act_update(v_band, p_form);\n'
      || E'      update public.opener_requests set act_band_id = v_band, resubmitted_at = now() where id = v_request.id;\n'
      || E'      return;\n'
      || E'    end if;\n'
      || E'  end if;\n\n';
    n := (length(def) - length(replace(def, a, ''))) / length(a);
    if n <> 1 then raise exception 'submit_opener_request: insert anchor found % times', n; end if;
    def := replace(def, a, b || a);
    a := E'  -- Keep the multi-track answer with the event (job 263).';
    b := E'  -- Which lineup row this link made, for updates (job 472).\n'
      || E'  update public.opener_requests set act_band_id = (select sb.id from public.show_bands sb\n'
      || E'      where sb.show_id = v_show_id and sb.sort_order = v_sort and sb.band_name is not distinct from p_form->>''band_name'' limit 1)\n'
      || E'   where id = v_request.id;\n\n';
    n := (length(def) - length(replace(def, a, ''))) / length(a);
    if n <> 1 then raise exception 'submit_opener_request: end anchor found % times', n; end if;
    execute replace(def, a, b || a);
  end if;

  -- get_tour_manager_request: a sent link hands the act their answers back.
  def := pg_get_functiondef('public.get_tour_manager_request(uuid)'::regprocedure);
  if position('job 472' in def) = 0 then
    a := E'  if auth.uid() is not null and auth.uid() = r.engineer_user_id then';
    b := E'  -- Sent before (job 472): their answers, to change and send again.\n'
      || E'  if r.status = ''submitted'' then\n'
      || E'    v_pic := v_pic || jsonb_build_object(''resubmitted_at'', r.resubmitted_at, ''act'', coalesce(\n'
      || E'      public.intake_act_json(coalesce(r.act_band_id, (select sb.id from public.show_bands sb\n'
      || E'        where sb.show_id = coalesce(r.created_show_id, r.target_show_id) and sb.band_name is not distinct from r.band_name order by sb.sort_order limit 1))),\n'
      || E'      jsonb_build_object(''band_name'', r.band_name, ''band_members'', coalesce(r.band_members, ''[]''::jsonb), ''general_notes'', r.general_notes,\n'
      || E'        ''submitter_name'', r.submitter_name, ''submitter_phone'', r.submitter_phone, ''submitter_email'', r.submitter_email, ''requested_order'', r.requested_order)));\n'
      || E'  end if;\n';
    n := (length(def) - length(replace(def, a, ''))) / length(a);
    if n <> 1 then raise exception 'get_tour_manager_request: anchor found % times', n; end if;
    execute replace(def, a, b || a);
  end if;

  -- get_opener_request: the same for an opener's link.
  def := pg_get_functiondef('public.get_opener_request(uuid)'::regprocedure);
  if position('job 472' in def) = 0 then
    a := E'    -- job 470: the venue''s backline';
    b := E'    -- job 472: a sent link hands the act their answers back\n'
      || E'    ''resubmitted_at'', o.resubmitted_at,\n'
      || E'    ''act'', case when o.status = ''submitted'' then coalesce(public.intake_act_json(o.act_band_id), jsonb_build_object(\n'
      || E'      ''band_name'', o.band_name, ''role'', o.role, ''genre_tags'', coalesce(o.genre_tags, ''[]''::jsonb), ''band_members'', coalesce(o.band_members, ''[]''::jsonb),\n'
      || E'      ''set_length_minutes'', o.set_length_minutes, ''general_notes'', o.general_notes, ''stage_plot_url'', o.stage_plot_url,\n'
      || E'      ''stage_plot_files'', coalesce(o.stage_plot_files, ''[]''::jsonb), ''submitter_name'', o.submitter_name, ''submitter_phone'', o.submitter_phone,\n'
      || E'      ''submitter_email'', o.submitter_email, ''requested_order'', o.requested_order, ''lighting_cues'', o.lighting_cues, ''backline_use'', o.backline_use)) end,\n';
    n := (length(def) - length(replace(def, a, ''))) / length(a);
    if n <> 1 then raise exception 'get_opener_request: anchor found % times', n; end if;
    execute replace(def, a, b || a);
  end if;
end
$mig$;
