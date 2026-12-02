-- Job 493: per-act settlement for nights with several acts.
--
-- A settlement can now hold one line per act (figures.acts) and other
-- payouts (figures.payouts: promoters, engineer, security...). With several
-- acts on the Manager / Artist side, they shouldn't see or change each
-- other's pay, so:
--   * The owner and the venue side see and edit the whole settlement, as now.
--   * Anyone else who can see the money (the Manager / Artist side) sees only
--     the act lines linked to their own account (acts[].user_id, filled from
--     the lineup's submitter_card_user_id), no payouts and no night total,
--     and can't change a settlement that has act lines.
--   * A settlement without act lines (one act, as before) works exactly as
--     it did: venue and Manager / Artist can both edit it.
-- Same function signatures; the app passes figures as before. Safe to run
-- twice. No table changes.

create or replace function public.get_event_settlement(p_show uuid)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare
  v_access jsonb := public.biz_access(p_show);
  v_row jsonb;
  v_full boolean;
begin
  if v_access is null or not coalesce((v_access->>'can_view')::boolean, false) then
    return jsonb_build_object('can_view', false);
  end if;
  v_full := coalesce((v_access->>'is_owner')::boolean, false) or coalesce((v_access->>'venue')::boolean, false);
  select to_jsonb(s) into v_row from public.event_settlements s where s.show_id = p_show;

  if not v_full and v_row is not null and jsonb_typeof(v_row->'figures'->'acts') = 'array' then
    v_row := jsonb_set(v_row, '{figures,acts}', coalesce((
      select jsonb_agg(a)
      from jsonb_array_elements(v_row->'figures'->'acts') a
      where a->>'user_id' = auth.uid()::text
    ), '[]'::jsonb));
    v_row := v_row #- '{figures,payouts}';
    v_row := jsonb_set(v_row, '{owed}', 'null'::jsonb);
  end if;

  return v_access || jsonb_build_object('settlement', v_row, 'full', v_full);
end;
$function$;

create or replace function public.save_event_settlement(p_show uuid, p_figures jsonb, p_owed numeric)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_access jsonb := public.biz_access(p_show);
  v_row public.event_settlements;
  v_full boolean;
begin
  if v_access is null or not coalesce((v_access->>'can_view')::boolean, false) then
    raise exception 'Only the venue and the manager / artist can settle this event';
  end if;
  if jsonb_typeof(coalesce(p_figures, '{}'::jsonb)) <> 'object' then
    raise exception 'Settlement figures must be an object';
  end if;
  v_full := coalesce((v_access->>'is_owner')::boolean, false) or coalesce((v_access->>'venue')::boolean, false);
  if not v_full and (
    coalesce(p_figures, '{}'::jsonb) ? 'acts'
    or exists (select 1 from public.event_settlements where show_id = p_show and figures ? 'acts')
  ) then
    raise exception 'Only the venue settles a night with several acts';
  end if;

  insert into public.event_settlements as s (show_id, figures, owed, status, updated_by_name, updated_at)
  values (p_show, coalesce(p_figures, '{}'::jsonb), p_owed, 'open', public.my_display_name(), now())
  on conflict (show_id) do update set
    figures = excluded.figures,
    owed = excluded.owed,
    status = case when s.figures is distinct from excluded.figures or s.owed is distinct from excluded.owed then 'open' else s.status end,
    paid_at = case when s.figures is distinct from excluded.figures or s.owed is distinct from excluded.owed then null else s.paid_at end,
    paid_by_name = case when s.figures is distinct from excluded.figures or s.owed is distinct from excluded.owed then null else s.paid_by_name end,
    updated_by_name = excluded.updated_by_name,
    updated_at = now()
  returning * into v_row;
  return to_jsonb(v_row);
end;
$function$;

create or replace function public.set_settlement_paid(p_show uuid, p_paid boolean)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_access jsonb := public.biz_access(p_show);
  v_row public.event_settlements;
  v_full boolean;
begin
  if v_access is null or not coalesce((v_access->>'can_view')::boolean, false) then
    raise exception 'Only the venue and the manager / artist can settle this event';
  end if;
  v_full := coalesce((v_access->>'is_owner')::boolean, false) or coalesce((v_access->>'venue')::boolean, false);
  if not v_full and exists (select 1 from public.event_settlements where show_id = p_show and figures ? 'acts') then
    raise exception 'Only the venue settles a night with several acts';
  end if;
  insert into public.event_settlements (show_id) values (p_show) on conflict (show_id) do nothing;
  update public.event_settlements set
    status = case when p_paid then 'paid' else 'open' end,
    paid_at = case when p_paid then now() else null end,
    paid_by_name = case when p_paid then public.my_display_name() else null end
  where show_id = p_show
  returning * into v_row;
  return to_jsonb(v_row);
end;
$function$;

-- Check: should return true.
select position('Only the venue settles a night with several acts' in pg_get_functiondef('public.save_event_settlement(uuid,jsonb,numeric)'::regprocedure)) > 0 as settlement_acts_ready;
