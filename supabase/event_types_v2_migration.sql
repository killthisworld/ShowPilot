-- Event types by type (job 481).
-- * shows.event_subtype: the optional subcategory ("Wedding" under Private
--   Event, "Podcast" under Livestream). When set, the event shows the main
--   type's icon with the subcategory's name.
-- * shows.event_type_meta: what someone else needs to show a custom type or
--   subcategory the owner made - { base, icon, color, sub_setup } - so people
--   invited to the event (or sent its intake) see it the same way, even though
--   the type only lives in the owner's own list.
-- * user_preferences.event_type_settings: the person's own custom types and
--   subcategories: { types: { "<type key>": { base, icon } },
--   subs: { "<type key>": [ { name, setup: [[title, section], ...] } ] } }.
-- Invite questions never change with a custom type: they come from the
-- built-in type it starts from (the app's catalog).

alter table public.shows add column if not exists event_subtype text;
alter table public.shows add column if not exists event_type_meta jsonb;
alter table public.user_preferences add column if not exists event_type_settings jsonb not null default '{}'::jsonb;

-- get_shared_gig: same as before plus event_subtype and event_type_meta.
CREATE OR REPLACE FUNCTION public.get_shared_gig(p_token uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_show record;
  v_bands jsonb;
  v_requirements jsonb;
  v_tasks jsonb;
  v_owner_name text;
  v_tech_photos jsonb := '{}'::jsonb;
  r record;
begin
  select * into v_show from public.shows where share_token = p_token;
  if v_show is null then
    return null;
  end if;

  select up.display_name into v_owner_name
  from public.user_preferences up
  where up.user_id = v_show.owner_id;

  -- The tech(s) on this event and their profile photos.
  for r in
    select k, photo from (
      select 0 as ord, case when up.account_type = 'lighting' then 'lighting' else 'audio' end as k,
             up.profile_photo_url as photo, null::timestamptz as at
      from public.user_preferences up
      where up.user_id = v_show.owner_id and up.account_type in ('engineer', 'lighting')
      union all
      select 1, case when up.account_type = 'lighting' or (up.account_type is distinct from 'engineer' and gi.invited_role = 'lighting') then 'lighting' else 'audio' end,
             up.profile_photo_url, gi.accepted_at
      from public.gig_invites gi
      join public.user_preferences up on up.user_id = gi.accepted_by
      where gi.show_id = v_show.id and gi.status = 'accepted'
        and gi.invited_role in ('engineer', 'lighting')
    ) t
    where coalesce(photo, '') <> ''
    order by ord, at nulls first
  loop
    if not (v_tech_photos ? r.k) then
      v_tech_photos := v_tech_photos || jsonb_build_object(r.k, r.photo);
    end if;
  end loop;

  -- The venue, manager and artist on this event and their profile photos
  -- (job 187), same idea: the owner if their account is that profile, else
  -- whoever accepted that profile's invite.
  for r in
    select k, photo from (
      select 0 as ord, up.account_type as k, up.profile_photo_url as photo, null::timestamptz as at
      from public.user_preferences up
      where up.user_id = v_show.owner_id and up.account_type in ('venue', 'manager', 'band')
      union all
      select 1, gi.invited_role, up.profile_photo_url, gi.accepted_at
      from public.gig_invites gi
      join public.user_preferences up on up.user_id = gi.accepted_by
      where gi.show_id = v_show.id and gi.status = 'accepted'
        and gi.invited_role in ('venue', 'manager', 'band')
    ) t
    where coalesce(photo, '') <> ''
    order by ord, at nulls first
  loop
    if not (v_tech_photos ? r.k) then
      v_tech_photos := v_tech_photos || jsonb_build_object(r.k, r.photo);
    end if;
  end loop;

  select coalesce(jsonb_agg(row_to_json(b) order by b.sort_order), '[]'::jsonb) into v_bands
  from (
    select
      sb.role, sb.band_name, sb.genre_tags, sb.set_length_minutes, sb.sort_order,
      sb.band_members, sb.stage_plot_url, sb.stage_plot_files, sb.artist_fx_notes, sb.general_notes,
      sb.submitter_name, sb.submitter_phone, sb.submitter_email, sb.requested_order,
      sb.photo_url, sb.lighting_cues,
      up.card_share_token as submitter_card_share_token,
      up.display_name as submitter_card_display_name
    from public.show_bands sb
    left join public.user_preferences up on up.user_id = sb.submitter_card_user_id
    where sb.show_id = v_show.id
    order by sb.sort_order
  ) b;

  select coalesce(jsonb_agg(row_to_json(r2) order by r2.section, r2.sort_order), '[]'::jsonb) into v_requirements
  from (
    select id, section, name, value, status, note, sort_order, created_at, updated_at
    from public.show_requirements
    where show_id = v_show.id
    order by section, sort_order
  ) r2;

  select coalesce(jsonb_agg(row_to_json(t) order by t.section, t.sort_order), '[]'::jsonb) into v_tasks
  from (
    select gt.id, gt.section, gt.title, gt.status, gt.created_by, gt.completed_by, gt.completed_at,
      gt.sort_order, gt.created_at, gt.updated_at, gt.due_date, gt.details, gt.claimed_by, gt.claimed_at,
      cb.display_name as created_by_name,
      cl.display_name as claimed_by_name
    from public.gig_tasks gt
    left join public.user_preferences cb on cb.user_id = gt.created_by
    left join public.user_preferences cl on cl.user_id = gt.claimed_by
    where gt.show_id = v_show.id
    order by gt.section, gt.sort_order
  ) t;

  return jsonb_build_object(
    'id', v_show.id,
    'event_name', v_show.event_name,
    'band_name', v_show.band_name,
    'venue', v_show.venue,
    'date', v_show.date,
    'city', v_show.city,
    'state', v_show.state,
    'event_type', v_show.event_type,
    'event_subtype', v_show.event_subtype,
    'event_type_meta', v_show.event_type_meta,
    'icon_url', v_show.icon_url,
    'bands', v_bands,
    'requirements', v_requirements,
    'tasks', v_tasks,
    'wifi_network', v_show.wifi_network,
    'wifi_password', v_show.wifi_password,
    'console', v_show.console,
    'power_notes', v_show.power_notes,
    'venue_checklist', v_show.venue_checklist,
    'venue_documents', v_show.venue_documents,
    'venue_info', v_show.venue_info,
    'manager_info', v_show.manager_info,
    'promoter_info', v_show.promoter_info,
    'booking_agent_info', v_show.booking_agent_info,
    'engineer_info', v_show.engineer_info,
    'owner_id', v_show.owner_id,
    'owner_display_name', v_owner_name,
    'included_sections', v_show.included_sections,
    'done', v_show.done,
    'tech_photos', v_tech_photos,
    -- The LD's rig for this venue (job 377): the owner's, else an accepted
    -- lighting tech's venue template with this venue's name.
    'lighting_rig', coalesce((select s2.lighting_rig from public.shows s2 where s2.id = v_show.id), (
      select public.ld_rig_for(u.uid, v_show.venue)
      from (select v_show.owner_id as uid, 0 as ord
            union all
            select gi.accepted_by, 1 from public.gig_invites gi
            where gi.show_id = v_show.id and gi.status = 'accepted' and gi.invited_role = 'lighting') u
      where public.ld_rig_for(u.uid, v_show.venue) is not null
      order by u.ord limit 1))
  );
end;
$function$;

-- update_shared_gig: same as before; the owner can also set event_subtype
-- and event_type_meta (sending either key, even as null, sets it, so a
-- subcategory can be cleared).
CREATE OR REPLACE FUNCTION public.update_shared_gig(p_token uuid, p_updates jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_show record;
  v_band jsonb;
  v_location text;
  v_is_owner boolean;
  v_has_manager_role boolean;
  v_manager_claimed boolean;
  v_manager_invited boolean;
  v_has_manager_grant boolean;
  v_wants_event_fields boolean;
begin
  if auth.uid() is null then
    raise exception 'Sign in required to edit';
  end if;

  select * into v_show from public.shows where share_token = p_token;
  if v_show is null then
    raise exception 'Invalid share link';
  end if;

  v_is_owner := (auth.uid() = v_show.owner_id);

  v_wants_event_fields := (
    p_updates ? 'event_name' or p_updates ? 'band_name' or p_updates ? 'venue' or
    p_updates ? 'date' or p_updates ? 'city' or p_updates ? 'state' or p_updates ? 'event_type' or
    p_updates ? 'event_subtype' or p_updates ? 'event_type_meta'
  );

  if v_wants_event_fields and not v_is_owner then
    raise exception 'Only the owner can edit event details';
  end if;

  if p_updates ? 'bands' and not v_is_owner then
    select exists(
      select 1 from public.gig_invites
      where show_id = v_show.id and status = 'accepted' and accepted_by = auth.uid() and invited_role = 'manager'
    ) into v_has_manager_role;

    select exists(
      select 1 from public.gig_invites
      where show_id = v_show.id and status = 'accepted' and invited_role = 'manager'
    ) into v_manager_claimed;

    select exists(
      select 1 from public.gig_invites
      where show_id = v_show.id and invited_role = 'manager'
    ) into v_manager_invited;

    select exists(
      select 1 from public.gig_invites
      where show_id = v_show.id and status = 'accepted' and accepted_by = auth.uid() and 'manager' = any(coalesce(granted_sections, '{}'))
    ) into v_has_manager_grant;

    if not v_has_manager_role and not v_has_manager_grant then
      raise exception 'You do not have permission to edit the lineup';
    end if;
  end if;

  if v_wants_event_fields then
    v_location := trim(both ', ' from concat_ws(', ', nullif(p_updates->>'city', ''), nullif(p_updates->>'state', '')));

    update public.shows set
      event_name = coalesce(p_updates->>'event_name', event_name),
      band_name = coalesce(nullif(p_updates->>'band_name', ''), band_name),
      venue = coalesce(p_updates->>'venue', venue),
      date = coalesce(nullif(p_updates->>'date', '')::date, date),
      city = coalesce(nullif(p_updates->>'city', ''), city),
      state = coalesce(nullif(p_updates->>'state', ''), state),
      location = coalesce(nullif(v_location, ''), location),
      event_type = coalesce(nullif(p_updates->>'event_type', ''), event_type),
      event_subtype = case when p_updates ? 'event_subtype' then nullif(btrim(p_updates->>'event_subtype'), '') else event_subtype end,
      event_type_meta = case when p_updates ? 'event_type_meta'
        then case when jsonb_typeof(p_updates->'event_type_meta') = 'object' then p_updates->'event_type_meta' else null end
        else event_type_meta end
    where id = v_show.id;
  end if;

  if p_updates ? 'bands' then
    delete from public.show_bands where show_id = v_show.id;
    for v_band in select * from jsonb_array_elements(p_updates->'bands')
    loop
      if coalesce(v_band->>'band_name', '') <> '' then
        insert into public.show_bands (
          show_id, role, sort_order, band_name, genre_tags, set_length_minutes,
          band_members, stage_plot_url, stage_plot_files, artist_fx_notes, general_notes,
          submitter_name, submitter_phone, submitter_email, submitter_card_user_id, requested_order,
          photo_url, lighting_cues
        )
        values (
          v_show.id,
          coalesce(nullif(v_band->>'role', ''), 'N/A'),
          coalesce((v_band->>'sort_order')::int, 0),
          v_band->>'band_name',
          coalesce(v_band->'genre_tags', '[]'::jsonb),
          nullif(v_band->>'set_length_minutes', '')::int,
          coalesce(v_band->'band_members', '[]'::jsonb),
          v_band->>'stage_plot_url',
          coalesce(v_band->'stage_plot_files', '[]'::jsonb),
          coalesce(v_band->'artist_fx_notes', '[]'::jsonb),
          v_band->>'general_notes',
          v_band->>'submitter_name',
          v_band->>'submitter_phone',
          v_band->>'submitter_email',
          nullif(v_band->>'submitter_card_user_id', '')::uuid,
          nullif(v_band->>'requested_order', '')::int,
          nullif(v_band->>'photo_url', ''),
          public.lighting_cues_from(v_band->'lighting_cues')
        );
      end if;
    end loop;
  end if;
end;
$function$;
