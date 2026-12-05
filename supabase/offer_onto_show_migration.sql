-- Book an act onto a show you're already on (Bugs chat, Jay 2026-12-04).
-- From an act's card, "On a show I'm already on" sends an offer (a venue-kind
-- booking package) with data.target_show_id = that show. When it's
-- confirmed, the act is added to that show's lineup (billing, set time, pay
-- and note in its row) and invited to it, instead of a new event being made.
-- Only if the sender owns the show or is on it (linked); otherwise booking
-- falls back to the usual new event.
--
-- Also fixes the new-event path: shows.engineer_info is NOT NULL, but a
-- booking where the act has no own sound / lights person put null there, so
-- confirming it failed (no booking had been confirmed yet, so nobody hit it).

create or replace function public._book_onto_show(p_id uuid, p_date date, p_offer jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  v_row public.booking_packages;
  v_show public.shows;
  v_act_user uuid;
  v_sender_type text;
  v_billing text;
  v_deal jsonb;
  v_pay text;
  v_set text;
  v_next int;
  v_dates jsonb;
begin
  select * into v_row from public.booking_packages where id = p_id;
  if v_row.id is null or coalesce(v_row.data->>'target_show_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return null;
  end if;
  select * into v_show from public.shows where id = (v_row.data->>'target_show_id')::uuid;
  if v_show.id is null then
    return null;
  end if;
  if not (v_show.owner_id = v_row.created_by
          or exists (select 1 from public.linked_gigs lg where lg.show_id = v_show.id and lg.user_id = v_row.created_by)) then
    return null;
  end if;

  v_act_user := v_row.venue_user_id;
  select account_type into v_sender_type from public.user_preferences where user_id = v_act_user;
  v_dates := case when jsonb_typeof(v_row.wants->'dates') = 'array' then v_row.wants->'dates' else '[]'::jsonb end;
  v_billing := coalesce(nullif(p_offer->>'billing', ''),
    (select nullif(w->>'billing', '') from jsonb_array_elements(v_dates) w limit 1), 'Support');
  v_set := coalesce(nullif(p_offer->>'set_time', ''),
    (select nullif(w->>'set_time', '') from jsonb_array_elements(v_dates) w limit 1));
  v_deal := coalesce(v_row.data->'deal', '{}'::jsonb);
  v_pay := case v_deal->>'ask'
    when 'flat' then case when coalesce(v_deal->>'guarantee', '') <> '' then '$' || (v_deal->>'guarantee') || ' flat' end
    when 'door' then case when coalesce(v_deal->>'door_percent', '') <> '' then replace(v_deal->>'door_percent', '%', '') || '% of the door' end
    when 'vs' then nullif(concat_ws(' vs ',
      case when coalesce(v_deal->>'guarantee', '') <> '' then '$' || (v_deal->>'guarantee') end,
      case when coalesce(v_deal->>'door_percent', '') <> '' then replace(v_deal->>'door_percent', '%', '') || '% of the door' end), '')
  end;

  select coalesce(max(sort_order) + 1, 0) into v_next from public.show_bands where show_id = v_show.id;
  insert into public.show_bands (show_id, role, sort_order, band_name, general_notes, submitter_card_user_id)
  values (v_show.id, v_billing, v_next, v_row.act_name,
          nullif(concat_ws(E'\n',
            case when v_pay is not null then 'Pay: ' || v_pay end,
            case when coalesce(v_row.wants->>'note', '') <> '' then 'Note: ' || (v_row.wants->>'note') end), ''),
          v_act_user);

  if v_set is not null then
    update public.shows
       set manager_info = jsonb_set(coalesce(manager_info, '{}'::jsonb), '{set_times}',
             coalesce(manager_info->'set_times', '{}'::jsonb) || jsonb_build_object(v_row.act_name, v_set))
     where id = v_show.id;
  end if;

  if v_act_user is not null and v_act_user <> v_show.owner_id then
    insert into public.gig_invites (show_id, invited_role, label, created_by, status, accepted_by, accepted_at, opened_at)
    values (v_show.id, case when v_sender_type = 'manager' then 'manager' else 'band' end, 'Booked from their card',
            v_row.created_by, 'accepted', v_act_user, now(), now());
    insert into public.linked_gigs (user_id, show_id, share_token)
    values (v_act_user, v_show.id, v_show.share_token)
    on conflict (user_id, show_id) do nothing;
  end if;

  update public.booking_packages
     set status = 'booked', picked_date = p_date, show_id = v_show.id, confirmed_at = now(), updated_at = now(),
         rounds = rounds || jsonb_build_array(jsonb_build_object('by', 'confirm', 'at', now(), 'kind', 'confirm', 'dates', jsonb_build_array(p_offer), 'message', ''))
   where id = v_row.id;
  return jsonb_build_object('show_id', v_show.id, 'share_token', v_show.share_token, 'onto', true);
end;
$$;
revoke all on function public._book_onto_show(uuid, date, jsonb) from public, anon, authenticated;

-- _book_booking_package: an offer onto a show goes to _book_onto_show first.
do $$
declare
  v_def text;
  v_old1 text := $o$  v_act_name text;
begin$o$;
  v_new1 text := $n$  v_act_name text;
  v_onto jsonb;
begin$n$;
  v_old3 text := $o$    case when v_eng <> '{}'::jsonb then v_eng end
  ) returning id, share_token$o$;
  v_new3 text := $n$    coalesce(case when v_eng <> '{}'::jsonb then v_eng end, '{}'::jsonb)
  ) returning id, share_token$n$;
  v_old2 text := $o$  v_act_user := case when v_is_v then v_row.venue_user_id else v_row.created_by end;$o$;
  v_new2 text := $n$  v_act_user := case when v_is_v then v_row.venue_user_id else v_row.created_by end;
  -- An offer onto a show the sender is already on: add the act to it.
  if v_is_v and coalesce(v_row.data->>'target_show_id', '') <> '' then
    v_onto := public._book_onto_show(v_row.id, p_date, p_offer);
    if v_onto is not null then
      return v_onto;
    end if;
  end if;$n$;
begin
  select pg_get_functiondef('public._book_booking_package(uuid, date, jsonb)'::regprocedure) into v_def;
  if position('_book_onto_show' in v_def) > 0 then
    return;
  end if;
  if (length(v_def) - length(replace(v_def, v_old1, ''))) / length(v_old1) <> 1
     or (length(v_def) - length(replace(v_def, v_old2, ''))) / length(v_old2) <> 1
     or (length(v_def) - length(replace(v_def, v_old3, ''))) / length(v_old3) <> 1 then
    raise exception '_book_booking_package: anchors not found exactly once';
  end if;
  execute replace(replace(replace(v_def, v_old1, v_new1), v_old2, v_new2), v_old3, v_new3);
end $$;
