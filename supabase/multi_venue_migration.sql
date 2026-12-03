-- Jobs 509 / 510: venue accounts run several venues; acts added freely.
--
-- Before: a venue account kept exactly one venue template, and a manager /
-- artist kept act templates up to their plan's limit (requested and granted
-- by hand). Jay 2026-12-03: a venue owner can add more venues to manage, and
-- extra venues / acts are added freely, with the monthly price shown
-- ($10 / $15 / $20 per extra venue by capacity, $5 per extra act) until
-- billing goes live.
--
-- Now:
--   * a venue account keeps as many venue templates as it likes (one per
--     venue it runs), still only venue templates;
--   * managers / artists keep one manager template and as many act
--     templates as they like;
--   * techs and everyone else: no limit, as before.
-- template_act_limit and the plans stay as they are (the plans page still
-- reads them). Safe to run twice.

create or replace function public.enforce_template_limits()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_type text;
  v_count integer;
begin
  select account_type into v_type from public.user_preferences where user_id = new.owner_id;
  if v_type is null or v_type not in ('venue', 'manager', 'band') then
    return new; -- techs and everyone else: no limit
  end if;
  if tg_op = 'UPDATE' and new.category = old.category and new.owner_id = old.owner_id then
    return new; -- editing a template they already have
  end if;

  if v_type = 'venue' and new.category <> 'venue' then
    raise exception 'TEMPLATE_LIMIT: a venue keeps venue templates, one per venue it runs' using errcode = 'P0001';
  end if;
  if v_type in ('manager', 'band') and new.category not in ('manager', 'artist') then
    raise exception 'TEMPLATE_LIMIT: managers and artists keep their own manager and act templates' using errcode = 'P0001';
  end if;

  -- One manager template per account; venues and acts: as many as they run.
  if new.category = 'manager' then
    select count(*) into v_count from public.saved_templates
     where owner_id = new.owner_id and category = 'manager' and id <> new.id;
    if v_count >= 1 then
      raise exception 'TEMPLATE_LIMIT: one % template per account', new.category using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$function$;

-- Check: should return true.
select position('one per venue it runs' in pg_get_functiondef('public.enforce_template_limits()'::regprocedure)) > 0 as multi_venue_ready;
