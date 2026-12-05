-- Job 542: anyone can book an act from its card, not only venues.
--
-- 1. save_venue_offer no longer refuses accounts that aren't venues (a
--    promoter, a manager booking support, an act booking an opener). They
--    name the venue in the offer's centre (data.profile.name).
-- 2. When the offer is booked, the event's venue is the venue named in the
--    offer, if there is one (before: always the sender's display name, which
--    for someone who isn't a venue is their own name).
-- Everything else is unchanged. Safe to run twice.

create or replace function public.save_venue_offer(p_id uuid, p_act text, p_data jsonb, p_wants jsonb, p_to_name text, p_to_email text, p_to_phone text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  v_row public.booking_packages;
  v_wants jsonb;
begin
  if v_uid is null then
    raise exception 'not signed in';
  end if;
  v_wants := jsonb_build_object(
    'dates', public._clean_booking_dates(coalesce(p_wants->'dates', '[]'::jsonb)),
    'note', left(coalesce(p_wants->>'note', ''), 2000));
  if p_id is null then
    insert into public.booking_packages (created_by, kind, act_name, data, wants, to_name, to_email, to_phone)
    values (v_uid, 'venue', coalesce(btrim(p_act), ''), coalesce(p_data, '{}'::jsonb), v_wants,
            coalesce(btrim(p_to_name), ''), coalesce(btrim(p_to_email), ''), coalesce(btrim(p_to_phone), ''))
    returning * into v_row;
  else
    update public.booking_packages
       set act_name = coalesce(btrim(p_act), ''), data = coalesce(p_data, '{}'::jsonb), wants = v_wants,
           to_name = coalesce(btrim(p_to_name), ''), to_email = coalesce(btrim(p_to_email), ''),
           to_phone = coalesce(btrim(p_to_phone), ''), updated_at = now()
     where id = p_id and created_by = v_uid and kind = 'venue' and status = 'draft'
    returning * into v_row;
    if v_row.id is null then
      raise exception 'package not found';
    end if;
  end if;
  return to_jsonb(v_row);
end;
$function$;

-- 2. One line of _book_booking_package, changed in place.
do $$
declare
  d text := pg_get_functiondef('public._book_booking_package'::regproc);
  old_line text := $x$v_venue_final := coalesce(v_venue_name, case when not v_is_v then nullif(v_row.to_name, '') end);$x$;
  new_line text := $x$v_venue_final := coalesce(case when v_is_v then nullif(btrim(v_row.data->'profile'->>'name'), '') end, v_venue_name, case when not v_is_v then nullif(v_row.to_name, '') end);$x$;
begin
  if position(new_line in d) > 0 then
    return; -- already done
  end if;
  if position(old_line in d) = 0 then
    raise exception '_book_booking_package has changed; the venue-name line was not found';
  end if;
  execute replace(d, old_line, new_line);
end $$;

-- Check: should return true.
select not (pg_get_functiondef('public.save_venue_offer'::regproc) ilike '%only a venue%')
   and pg_get_functiondef('public._book_booking_package'::regproc) like '%v_row.data->''profile''->>''name''%' as offer_from_anyone_ready;
