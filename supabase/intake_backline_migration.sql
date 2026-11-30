-- Job 470: backline on the performer intake.
-- The engineer sets, per link (beside "Include additional services"), what
-- backline the venue has: {"none": true} for no backline, or
-- {"items": [{"name": "Drum kit (shells only)"}, ...]}. Null = not asked.
-- An opener's link without its own uses its main link's.
-- The act picks what they'll use in Members & inputs (p_form.backline_use):
-- [{"name": "...", "note": "..."}], kept on their act on the event
-- (show_bands.backline_use), or on the opener link until the event exists.

alter table public.tour_manager_requests add column if not exists backline_offer jsonb;
alter table public.opener_requests add column if not exists backline_offer jsonb;
alter table public.opener_requests add column if not exists backline_use jsonb;
alter table public.show_bands add column if not exists backline_use jsonb;

-- What the engineer offers, cleaned: none, or up to 30 named items.
create or replace function public.backline_offer_clean(p jsonb)
returns jsonb language sql immutable set search_path = public as $$
  select case
    when jsonb_typeof(p) <> 'object' then null
    when (p->>'none') = 'true' then jsonb_build_object('none', true)
    else (select case when count(*) = 0 then null else jsonb_build_object('items', jsonb_agg(jsonb_build_object('name', n) order by o)) end
          from (select distinct on (lower(btrim(i->>'name'))) left(btrim(i->>'name'), 80) n, o
                from jsonb_array_elements(case when jsonb_typeof(p->'items') = 'array' then p->'items' else '[]'::jsonb end) with ordinality as x(i, o)
                where jsonb_typeof(i) = 'object' and coalesce(btrim(i->>'name'), '') <> ''
                order by lower(btrim(i->>'name')), o
                limit 30) q)
  end;
$$;

-- What the act picked, cleaned: up to 30 items with an optional note.
create or replace function public.backline_use_from(p jsonb)
returns jsonb language sql immutable set search_path = public as $$
  select case when jsonb_typeof(p) <> 'array' then null else (
    select case when count(*) = 0 then null else jsonb_agg(jsonb_strip_nulls(jsonb_build_object('name', left(btrim(i->>'name'), 80), 'note', nullif(left(btrim(coalesce(i->>'note', '')), 200), '')))) end
    from (select i from jsonb_array_elements(p) i
          where jsonb_typeof(i) = 'object' and coalesce(btrim(i->>'name'), '') <> '' limit 30) q)
  end;
$$;

-- The engineer changes a link's backline, already sent or not.
--   p_kind: 'main' (tour_manager_requests) or 'opener' (opener_requests)
create or replace function public.set_link_backline(p_kind text, p_id uuid, p_offer jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb := public.backline_offer_clean(p_offer);
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if p_kind = 'main' then
    update tour_manager_requests set backline_offer = v where id = p_id and engineer_user_id = auth.uid();
  elsif p_kind = 'opener' then
    update opener_requests set backline_offer = v where id = p_id and engineer_user_id = auth.uid();
  else
    raise exception 'unknown link';
  end if;
  if not found then raise exception 'not your link'; end if;
  return coalesce(v, 'null'::jsonb);
end $$;

revoke all on function public.backline_offer_clean(jsonb) from public, anon;
revoke all on function public.backline_use_from(jsonb) from public, anon;
revoke all on function public.set_link_backline(text, uuid, jsonb) from public, anon;
grant execute on function public.backline_offer_clean(jsonb) to authenticated;
grant execute on function public.backline_use_from(jsonb) to authenticated;
grant execute on function public.set_link_backline(text, uuid, jsonb) to authenticated;

-- Patch the live link functions in place, each change found exactly once.
do $mig$
declare
  def text;
  n int;
  a text; b text;
begin
  -- get_tour_manager_request: the act sees the link's backline.
  def := pg_get_functiondef('public.get_tour_manager_request(uuid)'::regprocedure);
  if position('job 470' in def) = 0 then
    a := E'  -- The engineer''s own services, asked when the link includes services (job 265).';
    b := E'  -- The venue''s backline, as the engineer set it on the link (job 470).\n'
      || E'  v_pic := v_pic || jsonb_build_object(''backline_offer'', public.backline_offer_clean(r.backline_offer));\n';
    n := (length(def) - length(replace(def, a, ''))) / length(a);
    if n <> 1 then raise exception 'get_tour_manager_request: anchor found % times', n; end if;
    execute replace(def, a, b || a);
  end if;

  -- get_opener_request: the opener's own, else the main link's.
  def := pg_get_functiondef('public.get_opener_request(uuid)'::regprocedure);
  if position('job 470' in def) = 0 then
    a := E'    ''extra_services'', case when o.include_services';
    b := E'    -- job 470: the venue''s backline (this link''s, else the main link''s)\n'
      || E'    ''backline_offer'', public.backline_offer_clean(coalesce(o.backline_offer, t.backline_offer)),\n';
    n := (length(def) - length(replace(def, a, ''))) / length(a);
    if n <> 1 then raise exception 'get_opener_request: anchor found % times', n; end if;
    execute replace(def, a, b || a);
  end if;

  -- submit_opener_request: keep the picks on the link, and on the act.
  def := pg_get_functiondef('public.submit_opener_request(uuid, jsonb)'::regprocedure);
  if position('job 470' in def) = 0 then
    a := E'      lighting_cues = public.lighting_cues_from(p_form->''lighting_cues'')\n  where id = v_request.id;';
    b := E'      lighting_cues = public.lighting_cues_from(p_form->''lighting_cues''),\n'
      || E'      backline_use = public.backline_use_from(p_form->''backline_use'') -- job 470\n  where id = v_request.id;';
    n := (length(def) - length(replace(def, a, ''))) / length(a);
    if n <> 1 then raise exception 'submit_opener_request: link anchor found % times', n; end if;
    def := replace(def, a, b);
    a := E'  -- Keep the multi-track answer with the event (job 263).';
    b := E'  -- The house backline they''ll use (job 470).\n'
      || E'  update public.show_bands set backline_use = public.backline_use_from(p_form->''backline_use'')\n'
      || E'  where show_id = v_show_id and sort_order = v_sort and band_name is not distinct from p_form->>''band_name'';\n\n';
    n := (length(def) - length(replace(def, a, ''))) / length(a);
    if n <> 1 then raise exception 'submit_opener_request: act anchor found % times', n; end if;
    execute replace(def, a, b || a);
  end if;

  -- submit_tour_manager_request: the main act's picks, and any opener's that
  -- came in before the event existed.
  def := pg_get_functiondef('public.submit_tour_manager_request(uuid, jsonb)'::regprocedure);
  if position('job 470' in def) = 0 then
    a := E'  return v_show_id;\nend;';
    b := E'  -- The house backline the act will use (job 470).\n'
      || E'  update public.show_bands set backline_use = public.backline_use_from(p_form->''backline_use'')\n'
      || E'    where id = (select sb.id from public.show_bands sb\n'
      || E'                where sb.show_id = v_show_id and sb.band_name is not distinct from p_form->>''band_name''\n'
      || E'                order by sb.updated_at desc nulls last, sb.sort_order limit 1);\n'
      || E'  update public.show_bands sb set backline_use = o.backline_use\n'
      || E'    from public.opener_requests o\n'
      || E'   where o.tour_manager_request_id = v_request.id and o.backline_use is not null\n'
      || E'     and sb.show_id = v_show_id and sb.backline_use is null and sb.band_name is not distinct from o.band_name;\n\n';
    n := (length(def) - length(replace(def, a, ''))) / length(a);
    if n <> 1 then raise exception 'submit_tour_manager_request: anchor found % times', n; end if;
    execute replace(def, a, b || a);
  end if;
end
$mig$;
