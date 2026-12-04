-- Job 528: event invites.
-- 1. An Artist invite (invited_role 'band') holds the Manager / Artist section
--    the same as a Manager invite. Before, only 'manager' was allowed to edit
--    that section, the lineup, the stage, its checklist and its tasks, so an
--    invited artist could never edit anything.
-- 2. The guest key: an invite link that nobody has joined with an account yet
--    lets whoever holds it edit that role's section (and any sections the
--    owner handed over) without an account. The page sends the invite token
--    in the x-sp-invite header. Once someone joins with an account
--    (accept_gig_invite), the invite is no longer pending and the key closes.

alter table public.gig_invites add column if not exists guest_at timestamptz;

-- Which section a role (or a granted section) holds.
create or replace function public.gig_role_section(p_role text)
returns text language sql immutable set search_path to 'public' as $$
  select case when p_role in ('manager', 'band') then 'manager'
              when p_role in ('engineer', 'lighting') then 'engineer'
              else p_role end
$$;

-- The guest key on this request, when it's a pending invite to this show.
create or replace function public.gig_guest_invite(p_show_id uuid)
returns public.gig_invites language plpgsql stable security definer set search_path to 'public' as $$
declare
  v_hdr text;
  v_inv public.gig_invites;
begin
  begin
    v_hdr := nullif(current_setting('request.headers', true), '')::json->>'x-sp-invite';
  exception when others then
    v_hdr := null;
  end;
  if v_hdr is null or v_hdr !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return null;
  end if;
  select * into v_inv from public.gig_invites
   where invite_token = v_hdr::uuid and show_id = p_show_id and status = 'pending';
  return v_inv;
end;
$$;

-- Can this request edit this section of the show? The owner; whoever joined
-- with a role that holds the section or was handed it; or, signed out, the
-- guest key for that role or a section it was handed.
create or replace function public.gig_can_edit(p_show_id uuid, p_owner uuid, p_section text)
returns boolean language plpgsql security definer set search_path to 'public' as $$
declare
  v_sec text := public.gig_role_section(p_section);
  v_inv public.gig_invites;
begin
  if auth.uid() is not null then
    if auth.uid() = p_owner then
      return true;
    end if;
    return exists (
      select 1 from public.gig_invites gi
       where gi.show_id = p_show_id and gi.status = 'accepted' and gi.accepted_by = auth.uid()
         and (public.gig_role_section(gi.invited_role) = v_sec
              or exists (select 1 from unnest(coalesce(gi.granted_sections, '{}')) g where public.gig_role_section(g) = v_sec)));
  end if;
  v_inv := public.gig_guest_invite(p_show_id);
  if v_inv.id is null then
    return false;
  end if;
  if public.gig_role_section(v_inv.invited_role) = v_sec
     or exists (select 1 from unnest(coalesce(v_inv.granted_sections, '{}')) g where public.gig_role_section(g) = v_sec) then
    update public.gig_invites set guest_at = now() where id = v_inv.id;
    return true;
  end if;
  return false;
end;
$$;

revoke all on function public.gig_guest_invite(uuid) from public, anon, authenticated;
revoke all on function public.gig_can_edit(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.gig_role_section(text) to anon, authenticated;

-- get_gig_invite: also return the sections handed over, and whether
-- someone is already in as a guest.
create or replace function public.get_gig_invite(p_token uuid)
returns json language plpgsql security definer set search_path to 'public' as $function$
declare
  v_result json;
  v_invite public.gig_invites;
  v_owner uuid;
begin
  select gi.* into v_invite from public.gig_invites gi where gi.invite_token = p_token;
  if not found then
    return null;
  end if;
  select owner_id into v_owner from public.shows where id = v_invite.show_id;
  if v_invite.opened_at is null and auth.uid() is distinct from v_owner then
    update public.gig_invites set opened_at = now() where id = v_invite.id;
  end if;

  select json_build_object(
    'id', s.id,
    'invite_id', gi.id,
    'invited_role', gi.invited_role,
    'label', gi.label,
    'event_name', s.event_name,
    'band_name', s.band_name,
    'date', s.date,
    'venue', s.venue,
    'location', s.location,
    'share_token', s.share_token,
    'status', gi.status,
    'granted_sections', to_jsonb(coalesce(gi.granted_sections, '{}'::text[])),
    'is_owner', (auth.uid() is not null and auth.uid() = s.owner_id),
    'yours', (gi.accepted_by is not null and gi.accepted_by = auth.uid()),
    'taken', (gi.status = 'accepted' and gi.accepted_by is distinct from auth.uid())
  ) into v_result
  from public.gig_invites gi
  join public.shows s on s.id = gi.show_id
  where gi.invite_token = p_token;

  return v_result;
end;
$function$;

create or replace function public.update_gig_section(p_token uuid, p_section text, p_updates jsonb)
returns void language plpgsql security definer set search_path to 'public' as $function$
declare
  v_show record;
begin
  select * into v_show from public.shows where share_token = p_token;
  if v_show is null then
    raise exception 'Gig not found';
  end if;

  if not public.gig_can_edit(v_show.id, v_show.owner_id, p_section) then
    if auth.uid() is null and (public.gig_guest_invite(v_show.id)).id is null then
      raise exception 'Must be signed in to edit';
    end if;
    raise exception 'You do not have permission to edit this section';
  end if;

  if p_section = 'venue' then
    update public.shows set
      venue = coalesce(p_updates->>'venue', venue),
      city = coalesce(p_updates->>'city', city),
      state = coalesce(p_updates->>'state', state),
      wifi_network = coalesce(p_updates->>'wifi_network', wifi_network),
      wifi_password = coalesce(p_updates->>'wifi_password', wifi_password),
      console = coalesce(p_updates->>'console', console),
      power_notes = coalesce(p_updates->>'power_notes', power_notes),
      venue_checklist = coalesce(p_updates->'venue_checklist', venue_checklist),
      venue_documents = coalesce(p_updates->'venue_documents', venue_documents),
      venue_info = case when jsonb_typeof(p_updates->'venue_info') = 'object' then p_updates->'venue_info' else venue_info end
    where id = v_show.id;
  elsif p_section = 'manager' then
    update public.shows set manager_info = p_updates where id = v_show.id;
  elsif p_section = 'promoter' then
    update public.shows set promoter_info = p_updates where id = v_show.id;
  elsif p_section = 'booking_agent' then
    update public.shows set booking_agent_info = p_updates where id = v_show.id;
  elsif p_section in ('engineer', 'lighting') then
    update public.shows set engineer_info = p_updates where id = v_show.id;
  else
    raise exception 'Unknown section: %', p_section;
  end if;
end;
$function$;

create or replace function public.update_shared_gig(p_token uuid, p_updates jsonb)
returns void language plpgsql security definer set search_path to 'public' as $function$
declare
  v_show record;
  v_band jsonb;
  v_location text;
  v_is_owner boolean;
  v_wants_event_fields boolean;
begin
  select * into v_show from public.shows where share_token = p_token;
  if v_show is null then
    raise exception 'Invalid share link';
  end if;
  if auth.uid() is null and (public.gig_guest_invite(v_show.id)).id is null then
    raise exception 'Sign in required to edit';
  end if;

  v_is_owner := (auth.uid() is not null and auth.uid() = v_show.owner_id);

  v_wants_event_fields := (
    p_updates ? 'event_name' or p_updates ? 'band_name' or p_updates ? 'venue' or
    p_updates ? 'date' or p_updates ? 'city' or p_updates ? 'state' or p_updates ? 'event_type' or
    p_updates ? 'event_subtype' or p_updates ? 'event_type_meta'
  );

  if v_wants_event_fields and not v_is_owner then
    raise exception 'Only the owner can edit event details';
  end if;

  if p_updates ? 'bands' and not v_is_owner and not public.gig_can_edit(v_show.id, v_show.owner_id, 'manager') then
    raise exception 'You do not have permission to edit the lineup';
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

create or replace function public.add_show_requirement(p_token uuid, p_section text, p_name text, p_value text default null, p_note text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare
  v_show record;
  v_section text;
  v_new_row public.show_requirements;
begin
  select * into v_show from public.shows where share_token = p_token;
  if v_show is null then
    raise exception 'Gig not found';
  end if;
  if not public.gig_can_edit(v_show.id, v_show.owner_id, p_section) then
    if auth.uid() is null and (public.gig_guest_invite(v_show.id)).id is null then
      raise exception 'Must be signed in to edit';
    end if;
    raise exception 'You do not have permission to add requirements to this section';
  end if;

  v_section := case when p_section = 'lighting' then 'engineer' else p_section end;
  insert into public.show_requirements (show_id, section, name, value, note, created_by, sort_order)
  values (
    v_show.id, v_section, p_name, p_value, p_note, auth.uid(),
    (select coalesce(max(sort_order), -1) + 1 from public.show_requirements where show_id = v_show.id and section = v_section)
  )
  returning * into v_new_row;

  return to_jsonb(v_new_row);
end;
$function$;

create or replace function public.update_show_requirement(p_token uuid, p_requirement_id uuid, p_name text default null, p_value text default null, p_status text default null, p_note text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare
  v_show record;
  v_req record;
  v_updated public.show_requirements;
begin
  select * into v_show from public.shows where share_token = p_token;
  if v_show is null then
    raise exception 'Gig not found';
  end if;
  select * into v_req from public.show_requirements where id = p_requirement_id and show_id = v_show.id;
  if v_req is null then
    raise exception 'Requirement not found';
  end if;
  if not public.gig_can_edit(v_show.id, v_show.owner_id, v_req.section) then
    if auth.uid() is null and (public.gig_guest_invite(v_show.id)).id is null then
      raise exception 'Must be signed in to edit';
    end if;
    raise exception 'You do not have permission to edit this requirement';
  end if;

  update public.show_requirements set
    name = coalesce(p_name, name),
    value = coalesce(p_value, value),
    status = coalesce(p_status, status),
    note = coalesce(p_note, note),
    updated_at = now()
  where id = p_requirement_id
  returning * into v_updated;

  return to_jsonb(v_updated);
end;
$function$;

create or replace function public.delete_show_requirement(p_token uuid, p_requirement_id uuid)
returns void language plpgsql security definer set search_path to 'public' as $function$
declare
  v_show record;
  v_req record;
begin
  select * into v_show from public.shows where share_token = p_token;
  if v_show is null then
    raise exception 'Gig not found';
  end if;
  select * into v_req from public.show_requirements where id = p_requirement_id and show_id = v_show.id;
  if v_req is null then
    raise exception 'Requirement not found';
  end if;
  if not public.gig_can_edit(v_show.id, v_show.owner_id, v_req.section) then
    if auth.uid() is null and (public.gig_guest_invite(v_show.id)).id is null then
      raise exception 'Must be signed in to edit';
    end if;
    raise exception 'You do not have permission to delete this requirement';
  end if;

  delete from public.show_requirements where id = p_requirement_id;
end;
$function$;

-- Lighting cues: the owner, the Manager / Artist side (or whoever was handed
-- it), or the LD - joined, or on the LD's guest key.
create or replace function public.set_act_lighting_cues(p_token uuid, p_sort_order integer, p_band_name text, p_cues jsonb)
returns void language plpgsql security definer set search_path to 'public' as $function$
declare
  v_show public.shows;
  v_ok boolean;
begin
  select * into v_show from public.shows where share_token = p_token;
  if not found then
    raise exception 'Invalid share link';
  end if;
  if auth.uid() is null and (public.gig_guest_invite(v_show.id)).id is null then
    raise exception 'Sign in required to edit';
  end if;
  v_ok := public.gig_can_edit(v_show.id, v_show.owner_id, 'manager')
    or (auth.uid() is not null and exists (
          select 1 from public.gig_invites gi
           where gi.show_id = v_show.id and gi.status = 'accepted' and gi.accepted_by = auth.uid() and gi.invited_role = 'lighting'))
    or (auth.uid() is null and (public.gig_guest_invite(v_show.id)).invited_role = 'lighting');
  if not v_ok then
    raise exception 'You do not have permission to edit the lighting cues';
  end if;
  update public.show_bands set lighting_cues = public.lighting_cues_from(p_cues), updated_at = now()
  where show_id = v_show.id and sort_order = p_sort_order and band_name is not distinct from p_band_name;
  if not found then
    raise exception 'That act is not on this event any more';
  end if;
end;
$function$;

-- Moving people on the stage: the owner or the Manager / Artist side
-- (joined, handed it, or on its guest key).
do $$
declare
  v_def text;
  v_old text := $o$  if v_uid is null then
    raise exception 'Sign in required';
  end if;
  select * into v_show from public.shows where share_token = p_token;
  if v_show.id is null then
    raise exception 'Invalid share link';
  end if;

  v_ok := v_show.owner_id = v_uid or exists (
    select 1 from public.gig_invites gi
    where gi.show_id = v_show.id and gi.status = 'accepted' and gi.accepted_by = v_uid
      and (gi.invited_role in ('manager', 'band')
           or coalesce(gi.granted_sections, '{}'::text[]) && array['manager']::text[])
  );$o$;
  v_new text := $n$  select * into v_show from public.shows where share_token = p_token;
  if v_show.id is null then
    raise exception 'Invalid share link';
  end if;
  if v_uid is null and (public.gig_guest_invite(v_show.id)).id is null then
    raise exception 'Sign in required';
  end if;

  v_ok := public.gig_can_edit(v_show.id, v_show.owner_id, 'manager');$n$;
begin
  select pg_get_functiondef('public.set_stage_positions(uuid, jsonb, jsonb)'::regprocedure) into v_def;
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception 'set_stage_positions: check block not found exactly once';
  end if;
  execute replace(v_def, v_old, v_new);
end $$;

-- Tasks (signed-in only): an Artist invite holds the Manager / Artist tasks too.
do $$
declare
  f text;
  v_def text;
  v_old text := 'v_role_match := array[v_task.section];';
  v_new text := 'v_role_match := case when v_task.section in (''manager'', ''band'') then array[''manager'', ''band''] else array[v_task.section] end;';
begin
  foreach f in array array['claim_gig_task(uuid, uuid, boolean)', 'set_gig_task_status(uuid, uuid, boolean)', 'submit_gig_task(uuid, uuid, jsonb)'] loop
    select pg_get_functiondef(('public.' || f)::regprocedure) into v_def;
    if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
      raise exception '%: role match line not found exactly once', f;
    end if;
    execute replace(v_def, v_old, v_new);
  end loop;
end $$;

-- The page's guest saves come through here (no custom request header needed,
-- so nothing for the browser's CORS checks to block): it puts the guest key
-- on this request and passes the call to the same function, which runs its
-- own permission check. Only these writes are allowed.
create or replace function public.guest_gig_call(p_invite uuid, p_fn text, p_args jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare
  a jsonb := coalesce(p_args, '{}'::jsonb);
  v_out jsonb;
begin
  perform set_config('request.headers', json_build_object('x-sp-invite', p_invite)::text, true);
  if p_fn = 'update_gig_section' then
    perform public.update_gig_section((a->>'p_token')::uuid, a->>'p_section', a->'p_updates');
  elsif p_fn = 'update_shared_gig' then
    perform public.update_shared_gig((a->>'p_token')::uuid, a->'p_updates');
  elsif p_fn = 'add_show_requirement' then
    v_out := public.add_show_requirement((a->>'p_token')::uuid, a->>'p_section', a->>'p_name', a->>'p_value', a->>'p_note');
  elsif p_fn = 'update_show_requirement' then
    v_out := public.update_show_requirement((a->>'p_token')::uuid, (a->>'p_requirement_id')::uuid, a->>'p_name', a->>'p_value', a->>'p_status', a->>'p_note');
  elsif p_fn = 'delete_show_requirement' then
    perform public.delete_show_requirement((a->>'p_token')::uuid, (a->>'p_requirement_id')::uuid);
  elsif p_fn = 'set_act_lighting_cues' then
    perform public.set_act_lighting_cues((a->>'p_token')::uuid, (a->>'p_sort_order')::int, a->>'p_band_name', a->'p_cues');
  elsif p_fn = 'set_stage_positions' then
    v_out := public.set_stage_positions((a->>'p_token')::uuid, a->'p_band', a->'p_positions');
  else
    raise exception 'Not allowed: %', p_fn;
  end if;
  return v_out;
end;
$function$;

revoke all on function public.guest_gig_call(uuid, text, jsonb) from public;
grant execute on function public.guest_gig_call(uuid, text, jsonb) to anon, authenticated;
