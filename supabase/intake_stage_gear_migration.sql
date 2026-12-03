-- Job 505: the venue's 3D stage on an audio engineer's intake link.
-- When the engineer has a 3D stage for the event (Venue Info, kept as
-- shows.lighting_rig with engineer_stage on), the act sees it on their intake
-- (`venue_stage`: the stage's size and the venue's trusses, lights, risers and
-- screens - no people or instruments) and puts the lighting it brings on it:
-- truss, lights, LED screens, risers (p_form.stage_gear), so they find out
-- before the show whether it fits and the lighting tech knows what's coming.
-- Kept on their act on the event (show_bands.stage_gear), or on the opener
-- link until the event exists.

alter table public.show_bands add column if not exists stage_gear jsonb;
alter table public.opener_requests add column if not exists stage_gear jsonb;

-- The engineer's stage as an act sees it: null when the 3D stage key is off
-- (engineer_stage false), or it's empty and the key was never turned on.
create or replace function public.venue_stage_for_act(p jsonb)
returns jsonb language sql immutable set search_path = public as $$
  select case
    when jsonb_typeof(p) <> 'object' then null
    when (p->>'engineer_stage') = 'false' then null
    when (p->>'engineer_stage') is distinct from 'true'
         and coalesce(jsonb_array_length(case when jsonb_typeof(p->'items') = 'array' then p->'items' else '[]'::jsonb end), 0) = 0 then null
    else jsonb_build_object(
      'width_ft', p->'width_ft', 'depth_ft', p->'depth_ft',
      'items', (select coalesce(jsonb_agg(i), '[]'::jsonb)
                  from jsonb_array_elements(case when jsonb_typeof(p->'items') = 'array' then p->'items' else '[]'::jsonb end) i
                 where jsonb_typeof(i) = 'object' and coalesce(i->>'type', '') not in ('', 'person', 'instrument')))
  end;
$$;

-- What the act put on the stage, cleaned: up to 200 items of the kinds the
-- 3D stage draws, with only the fields it uses.
create or replace function public.stage_gear_from(p jsonb)
returns jsonb language sql immutable set search_path = public as $$
  select case when jsonb_typeof(p) <> 'array' then null else (
    select case when count(*) = 0 then null else jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'id', left(i->>'id', 40), 'type', i->>'type',
      'x', case when jsonb_typeof(i->'x') = 'number' then i->'x' end,
      'y', case when jsonb_typeof(i->'y') = 'number' then i->'y' end,
      'h', case when jsonb_typeof(i->'h') = 'number' then i->'h' end,
      'rot', case when jsonb_typeof(i->'rot') = 'number' then i->'rot' end,
      'len', case when jsonb_typeof(i->'len') = 'number' then i->'len' end,
      'tilt', case when jsonb_typeof(i->'tilt') = 'number' then i->'tilt' end,
      'roll', case when jsonb_typeof(i->'roll') = 'number' then i->'roll' end,
      'sw', case when jsonb_typeof(i->'sw') = 'number' then i->'sw' end,
      'sh', case when jsonb_typeof(i->'sh') = 'number' then i->'sh' end,
      'rw', case when jsonb_typeof(i->'rw') = 'number' then i->'rw' end,
      'rd', case when jsonb_typeof(i->'rd') = 'number' then i->'rd' end,
      'rh', case when jsonb_typeof(i->'rh') = 'number' then i->'rh' end,
      'color', left(i->>'color', 16), 'label', left(i->>'label', 40), 'group', left(i->>'group', 40),
      'on', left(i->>'on', 40),
      'off', case when i->>'off' = 'true' then true end,
      'aimUp', case when jsonb_typeof(i->'aimUp') = 'boolean' then i->'aimUp' end))) end
    from (select i from jsonb_array_elements(p) i
          where jsonb_typeof(i) = 'object' and coalesce(i->>'id', '') <> ''
            and (i->>'type') ~ '^(riser|screen|truss_(straight|box|circle|pipe)|spot|wash|beam|par|strobe|blinder|led_bar|fog)$'
          limit 200) q)
  end;
$$;

revoke all on function public.venue_stage_for_act(jsonb) from public, anon;
revoke all on function public.stage_gear_from(jsonb) from public, anon;
grant execute on function public.venue_stage_for_act(jsonb) to authenticated;
grant execute on function public.stage_gear_from(jsonb) to authenticated;

-- Patch the live link functions in place, each change found exactly once.
do $mig$
declare
  def text;
  n int;
  a text; b text;
begin
  -- get_tour_manager_request: the venue's stage, for an audio engineer's link.
  def := pg_get_functiondef('public.get_tour_manager_request(uuid)'::regprocedure);
  if position('job 505' in def) = 0 then
    a := E'  -- The venue''s backline, as the engineer set it on the link (job 470).';
    b := E'  -- The venue''s 3D stage for the act''s gear (job 505), not on an LD''s link.\n'
      || E'  v_pic := v_pic || jsonb_build_object(''venue_stage'', case when coalesce(v_eng->>''account_type'', '''') <> ''lighting''\n'
      || E'    then public.venue_stage_for_act((select s.lighting_rig from public.shows s where s.id = coalesce(r.target_show_id, r.created_show_id))) end);\n';
    n := (length(def) - length(replace(def, a, ''))) / length(a);
    if n <> 1 then raise exception 'get_tour_manager_request: anchor found % times', n; end if;
    execute replace(def, a, b || a);
  end if;

  -- get_opener_request: the same, and an opener's gear handed back on update.
  def := pg_get_functiondef('public.get_opener_request(uuid)'::regprocedure);
  if position('job 505' in def) = 0 then
    a := E'    -- job 470: the venue''s backline';
    b := E'    -- job 505: the venue''s 3D stage for the act''s gear\n'
      || E'    ''venue_stage'', case when coalesce(e.account_type, '''') <> ''lighting'' then public.venue_stage_for_act(s.lighting_rig) end,\n';
    n := (length(def) - length(replace(def, a, ''))) / length(a);
    if n <> 1 then raise exception 'get_opener_request: stage anchor found % times', n; end if;
    def := replace(def, a, b || a);
    a := E'''lighting_cues'', o.lighting_cues, ''backline_use'', o.backline_use)) end,';
    b := E'''lighting_cues'', o.lighting_cues, ''backline_use'', o.backline_use, ''stage_gear'', o.stage_gear)) end,';
    n := (length(def) - length(replace(def, a, ''))) / length(a);
    if n <> 1 then raise exception 'get_opener_request: act anchor found % times', n; end if;
    execute replace(def, a, b);
  end if;

  -- intake_act_json: the act's gear, to change and send again.
  def := pg_get_functiondef('public.intake_act_json(uuid)'::regprocedure);
  if position('stage_gear' in def) = 0 then
    a := E'''backline_use'', b.backline_use)';
    b := E'''backline_use'', b.backline_use, ''stage_gear'', b.stage_gear)';
    n := (length(def) - length(replace(def, a, ''))) / length(a);
    if n <> 1 then raise exception 'intake_act_json: anchor found % times', n; end if;
    execute replace(def, a, b);
  end if;

  -- intake_act_update: an update keeps the gear it sent (a form without the
  -- venue's stage, e.g. an LD's, leaves it as it was).
  def := pg_get_functiondef('public.intake_act_update(uuid, jsonb)'::regprocedure);
  if position('job 505' in def) = 0 then
    a := E'    backline_use = public.backline_use_from(p_form->''backline_use''),\n';
    b := a || E'    stage_gear = case when p_form ? ''stage_gear'' then public.stage_gear_from(p_form->''stage_gear'') else stage_gear end, -- job 505\n';
    n := (length(def) - length(replace(def, a, ''))) / length(a);
    if n <> 1 then raise exception 'intake_act_update: anchor found % times', n; end if;
    execute replace(def, a, b);
  end if;

  -- submit_opener_request: keep the gear on the link, and on the act.
  def := pg_get_functiondef('public.submit_opener_request(uuid, jsonb)'::regprocedure);
  if position('job 505' in def) = 0 then
    a := E'      backline_use = public.backline_use_from(p_form->''backline_use'') -- job 470\n  where id = v_request.id;';
    b := E'      backline_use = public.backline_use_from(p_form->''backline_use''), -- job 470\n'
      || E'      stage_gear = public.stage_gear_from(p_form->''stage_gear'') -- job 505\n  where id = v_request.id;';
    n := (length(def) - length(replace(def, a, ''))) / length(a);
    if n <> 1 then raise exception 'submit_opener_request: link anchor found % times', n; end if;
    def := replace(def, a, b);
    a := E'  -- Which lineup row this link made, for updates (job 472).';
    b := E'  -- Their gear on the venue''s stage (job 505).\n'
      || E'  update public.show_bands set stage_gear = public.stage_gear_from(p_form->''stage_gear'')\n'
      || E'  where show_id = v_show_id and sort_order = v_sort and band_name is not distinct from p_form->>''band_name'';\n\n';
    n := (length(def) - length(replace(def, a, ''))) / length(a);
    if n <> 1 then raise exception 'submit_opener_request: act anchor found % times', n; end if;
    execute replace(def, a, b || a);
  end if;

  -- submit_tour_manager_request: the main act's gear, and any opener's that
  -- came in before the event existed.
  def := pg_get_functiondef('public.submit_tour_manager_request(uuid, jsonb)'::regprocedure);
  if position('job 505' in def) = 0 then
    a := E'  -- The house backline the act will use (job 470).\n';
    b := E'  -- Their gear on the venue''s stage (job 505).\n'
      || E'  update public.show_bands set stage_gear = public.stage_gear_from(p_form->''stage_gear'')\n'
      || E'    where id = (select sb.id from public.show_bands sb\n'
      || E'                where sb.show_id = v_show_id and sb.band_name is not distinct from p_form->>''band_name''\n'
      || E'                order by sb.updated_at desc nulls last, sb.sort_order limit 1);\n'
      || E'  update public.show_bands sb set stage_gear = o.stage_gear\n'
      || E'    from public.opener_requests o\n'
      || E'   where o.tour_manager_request_id = v_request.id and o.stage_gear is not null\n'
      || E'     and sb.show_id = v_show_id and sb.stage_gear is null and sb.band_name is not distinct from o.band_name;\n\n';
    n := (length(def) - length(replace(def, a, ''))) / length(a);
    if n <> 1 then raise exception 'submit_tour_manager_request: anchor found % times', n; end if;
    execute replace(def, a, b || a);
  end if;
end
$mig$;
