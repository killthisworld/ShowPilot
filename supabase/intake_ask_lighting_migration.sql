-- Job 511: "Ask about their lighting" on an intake link, and the act's answer.
-- The sender (audio engineer or LD) leaves it on or turns it off per link
-- (tour_manager_requests / opener_requests.ask_lighting; null = on; an
-- opener's link without its own goes with its main link's). On, the act is
-- asked "Bringing any of your own lighting?" and only a Yes opens the 3D stage
-- (job 505). Off, the link sends no stage and nothing is asked.
-- The answer is kept with the act (show_bands.brings_lighting), or on the
-- opener link until the event exists: true / false / null (not answered).

alter table public.tour_manager_requests add column if not exists ask_lighting boolean;
alter table public.opener_requests add column if not exists ask_lighting boolean;
alter table public.opener_requests add column if not exists brings_lighting boolean;
alter table public.show_bands add column if not exists brings_lighting boolean;

-- The sender changes a link's setting, already sent or not.
--   p_kind: 'main' (tour_manager_requests) or 'opener' (opener_requests)
create or replace function public.set_link_ask_lighting(p_kind text, p_id uuid, p_on boolean)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if p_kind = 'main' then
    update tour_manager_requests set ask_lighting = case when p_on then null else false end where id = p_id and engineer_user_id = auth.uid();
  elsif p_kind = 'opener' then
    update opener_requests set ask_lighting = p_on where id = p_id and engineer_user_id = auth.uid();
  else
    raise exception 'unknown link';
  end if;
  if not found then raise exception 'not your link'; end if;
  return p_on;
end $$;
revoke all on function public.set_link_ask_lighting(text, uuid, boolean) from public, anon;
grant execute on function public.set_link_ask_lighting(text, uuid, boolean) to authenticated;

-- "true" / "false" from the form; anything else is no answer.
create or replace function public.brings_lighting_from(p jsonb)
returns boolean language sql immutable set search_path = public as $$
  select case when p->>'brings_lighting' in ('true', 'false') then (p->>'brings_lighting')::boolean end;
$$;
revoke all on function public.brings_lighting_from(jsonb) from public, anon;
grant execute on function public.brings_lighting_from(jsonb) to authenticated;

-- Patch the live link functions in place, each change found exactly once.
do $mig$
declare
  def text;
  n int;
  a text; b text;
begin
  -- get_tour_manager_request: the stage only when the link asks; the setting.
  def := pg_get_functiondef('public.get_tour_manager_request(uuid)'::regprocedure);
  if position('job 511' in def) = 0 then
    a := E'  v_pic := v_pic || jsonb_build_object(''venue_stage'', case when coalesce(v_eng->>''account_type'', '''') <> ''lighting''\n';
    b := E'  -- Only when the link asks about the act''s lighting (job 511).\n'
      || E'  v_pic := v_pic || jsonb_build_object(''ask_lighting'', r.ask_lighting is not false);\n'
      || E'  v_pic := v_pic || jsonb_build_object(''venue_stage'', case when coalesce(v_eng->>''account_type'', '''') <> ''lighting'' and r.ask_lighting is not false\n';
    n := (length(def) - length(replace(def, a, ''))) / length(a);
    if n <> 1 then raise exception 'get_tour_manager_request: anchor found % times', n; end if;
    execute replace(def, a, b);
  end if;

  -- get_opener_request: the same (this link's setting, else the main link's),
  -- and the opener's answer handed back on update.
  def := pg_get_functiondef('public.get_opener_request(uuid)'::regprocedure);
  if position('job 511' in def) = 0 then
    a := E'    ''venue_stage'', case when coalesce(e.account_type, '''') <> ''lighting'' then public.venue_stage_for_act(s.lighting_rig) end,\n';
    b := E'    -- job 511: only when the link asks about the act''s lighting\n'
      || E'    ''ask_lighting'', coalesce(o.ask_lighting, t.ask_lighting) is not false,\n'
      || E'    ''venue_stage'', case when coalesce(e.account_type, '''') <> ''lighting'' and coalesce(o.ask_lighting, t.ask_lighting) is not false then public.venue_stage_for_act(s.lighting_rig) end,\n';
    n := (length(def) - length(replace(def, a, ''))) / length(a);
    if n <> 1 then raise exception 'get_opener_request: stage anchor found % times', n; end if;
    def := replace(def, a, b);
    a := E'''backline_use'', o.backline_use, ''stage_gear'', o.stage_gear)) end,';
    b := E'''backline_use'', o.backline_use, ''stage_gear'', o.stage_gear, ''brings_lighting'', o.brings_lighting)) end,';
    n := (length(def) - length(replace(def, a, ''))) / length(a);
    if n <> 1 then raise exception 'get_opener_request: act anchor found % times', n; end if;
    execute replace(def, a, b);
  end if;

  -- intake_act_json: their answer, to change and send again.
  def := pg_get_functiondef('public.intake_act_json(uuid)'::regprocedure);
  if position('brings_lighting' in def) = 0 then
    a := E'''stage_gear'', b.stage_gear)';
    b := E'''stage_gear'', b.stage_gear, ''brings_lighting'', b.brings_lighting)';
    n := (length(def) - length(replace(def, a, ''))) / length(a);
    if n <> 1 then raise exception 'intake_act_json: anchor found % times', n; end if;
    execute replace(def, a, b);
  end if;

  -- intake_act_update: an update keeps its answer (a form that wasn't asked
  -- leaves it as it was).
  def := pg_get_functiondef('public.intake_act_update(uuid, jsonb)'::regprocedure);
  if position('job 511' in def) = 0 then
    a := E'    stage_gear = case when p_form ? ''stage_gear'' then public.stage_gear_from(p_form->''stage_gear'') else stage_gear end, -- job 505\n';
    b := a || E'    brings_lighting = case when p_form ? ''brings_lighting'' then public.brings_lighting_from(p_form) else brings_lighting end, -- job 511\n';
    n := (length(def) - length(replace(def, a, ''))) / length(a);
    if n <> 1 then raise exception 'intake_act_update: anchor found % times', n; end if;
    execute replace(def, a, b);
  end if;

  -- submit_opener_request: the answer on the link, and on the act.
  def := pg_get_functiondef('public.submit_opener_request(uuid, jsonb)'::regprocedure);
  if position('job 511' in def) = 0 then
    a := E'      stage_gear = public.stage_gear_from(p_form->''stage_gear'') -- job 505\n  where id = v_request.id;';
    b := E'      stage_gear = public.stage_gear_from(p_form->''stage_gear''), -- job 505\n'
      || E'      brings_lighting = public.brings_lighting_from(p_form) -- job 511\n  where id = v_request.id;';
    n := (length(def) - length(replace(def, a, ''))) / length(a);
    if n <> 1 then raise exception 'submit_opener_request: link anchor found % times', n; end if;
    def := replace(def, a, b);
    a := E'  update public.show_bands set stage_gear = public.stage_gear_from(p_form->''stage_gear'')\n  where show_id = v_show_id';
    b := E'  update public.show_bands set stage_gear = public.stage_gear_from(p_form->''stage_gear''), brings_lighting = public.brings_lighting_from(p_form) -- job 511\n  where show_id = v_show_id';
    n := (length(def) - length(replace(def, a, ''))) / length(a);
    if n <> 1 then raise exception 'submit_opener_request: act anchor found % times', n; end if;
    execute replace(def, a, b);
  end if;

  -- submit_tour_manager_request: the main act's answer, and any opener's that
  -- came in before the event existed.
  def := pg_get_functiondef('public.submit_tour_manager_request(uuid, jsonb)'::regprocedure);
  if position('job 511' in def) = 0 then
    a := E'  update public.show_bands set stage_gear = public.stage_gear_from(p_form->''stage_gear'')\n    where id = (select sb.id';
    b := E'  update public.show_bands set stage_gear = public.stage_gear_from(p_form->''stage_gear''), brings_lighting = public.brings_lighting_from(p_form) -- job 511\n    where id = (select sb.id';
    n := (length(def) - length(replace(def, a, ''))) / length(a);
    if n <> 1 then raise exception 'submit_tour_manager_request: act anchor found % times', n; end if;
    def := replace(def, a, b);
    a := E'  update public.show_bands sb set stage_gear = o.stage_gear\n    from public.opener_requests o\n   where o.tour_manager_request_id = v_request.id and o.stage_gear is not null\n     and sb.show_id = v_show_id and sb.stage_gear is null';
    b := E'  update public.show_bands sb set stage_gear = o.stage_gear, brings_lighting = o.brings_lighting -- job 511\n    from public.opener_requests o\n   where o.tour_manager_request_id = v_request.id and (o.stage_gear is not null or o.brings_lighting is not null)\n     and sb.show_id = v_show_id and sb.stage_gear is null and sb.brings_lighting is null';
    n := (length(def) - length(replace(def, a, ''))) / length(a);
    if n <> 1 then raise exception 'submit_tour_manager_request: openers anchor found % times', n; end if;
    execute replace(def, a, b);
  end if;
end
$mig$;
