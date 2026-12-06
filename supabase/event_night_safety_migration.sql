-- Event night safety (job 569).
--
-- On Dec 5 an event's stage plot disappeared on the night: a page that had
-- been open since earlier saved its old copy of the event over the newer one.
-- Every profile saves through the same few paths, so this closes them for all
-- of them:
--
-- 1. A history of every change. Before any event (shows) or act (show_bands)
--    row is changed or deleted, its old version is kept in show_history for
--    90 days, so nothing can be lost for good: anything can be brought back.
-- 2. Saves only write what the page actually changed. get_shared_gig now
--    sends, with each act, each section (venue_info, manager_info, ...) and
--    the event's own fields, a fingerprint of what the page loaded (_base).
--    update_shared_gig and update_gig_section compare against it and write
--    only the fields that page changed, so an old page can't put back old
--    values over someone else's newer ones, and keys or acts it never knew
--    about are left alone.
-- 3. Lineup saves update each act in place instead of deleting every act and
--    inserting them again, which also dropped the columns the page doesn't
--    send (backline_use, stage_gear, brings_lighting, genre_color, ...). An
--    act added after the page loaded is never removed by that page's save.
-- 4. The nightly "mark past shows done" waits a full day, so tonight's event
--    is never marked done while it's on, whatever the time zone.

-- 1. History -----------------------------------------------------------------

create table if not exists public.show_history (
  id bigint generated always as identity primary key,
  show_id uuid not null,
  tbl text not null,
  row_id uuid not null,
  op text not null,
  old_row jsonb not null,
  changed_by uuid,
  changed_at timestamptz not null default now()
);
create index if not exists show_history_show_idx on public.show_history (show_id, changed_at desc);
alter table public.show_history enable row level security;
drop policy if exists "Owner reads the event history" on public.show_history;
create policy "Owner reads the event history" on public.show_history for select
  using (exists (select 1 from public.shows s where s.id = show_history.show_id and s.owner_id = auth.uid()));

create or replace function public.keep_show_history()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_old jsonb := to_jsonb(old);
begin
  if tg_op = 'UPDATE' and (v_old - 'updated_at') = (to_jsonb(new) - 'updated_at') then
    return null;
  end if;
  insert into public.show_history (show_id, tbl, row_id, op, old_row, changed_by)
  values (
    case when tg_table_name = 'shows' then (v_old->>'id')::uuid else (v_old->>'show_id')::uuid end,
    tg_table_name, (v_old->>'id')::uuid, lower(tg_op), v_old, auth.uid()
  );
  return null;
end;
$$;
revoke execute on function public.keep_show_history() from public, anon, authenticated;

drop trigger if exists shows_keep_history on public.shows;
create trigger shows_keep_history after update or delete on public.shows
  for each row execute function public.keep_show_history();
drop trigger if exists show_bands_keep_history on public.show_bands;
create trigger show_bands_keep_history after update or delete on public.show_bands
  for each row execute function public.keep_show_history();

-- 2. Fingerprints and merging ------------------------------------------------

-- What a page loaded: one md5 per top-level key.
create or replace function public._sp_sig(p jsonb)
returns jsonb
language sql
immutable
as $$
  select coalesce((
    select jsonb_object_agg(e.key, md5(e.value::text))
    from jsonb_each(case when jsonb_typeof(p) = 'object' then p else '{}'::jsonb end) e
    where e.key not in ('_base', '_loaded')
  ), '{}'::jsonb);
$$;

-- Did the page that sent p change key k? Yes when it sent the key and either
-- has no fingerprint (an older page) or the value differs from what it loaded.
create or replace function public._sp_changed(p jsonb, k text)
returns boolean
language sql
immutable
as $$
  select p ? k and (
    coalesce(jsonb_typeof(p->'_base'), '') <> 'object'
    or (p->'_base'->>k) is null
    or md5((p->k)::text) <> (p->'_base'->>k)
  );
$$;

-- A section (venue_info, manager_info, ...) saved by a page: the keys that
-- page changed are written, keys it never had are kept, and keys it loaded
-- and then took out are removed unless someone else changed them since.
create or replace function public._sp_merge(cur jsonb, inc jsonb)
returns jsonb
language plpgsql
immutable
as $$
declare
  v_out jsonb;
  e record;
begin
  if jsonb_typeof(inc) is distinct from 'object' then
    return cur;
  end if;
  v_out := case when jsonb_typeof(cur) = 'object' then cur - '_base' else '{}'::jsonb end;
  for e in select key, value from jsonb_each(inc - '_base') loop
    if public._sp_changed(inc, e.key) then
      v_out := v_out || jsonb_build_object(e.key, e.value);
    end if;
  end loop;
  if jsonb_typeof(inc->'_base') = 'object' then
    for e in select key, value from jsonb_each(inc->'_base') loop
      if not (inc ? e.key) and v_out ? e.key and md5((v_out->e.key)::text) = (e.value #>> '{}') then
        v_out := v_out - e.key;
      end if;
    end loop;
  end if;
  return v_out;
end;
$$;

-- get_shared_gig: the same event as before, plus the act ids and the
-- fingerprints. The original body is kept as _get_shared_gig_core.
do $$
begin
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                 where n.nspname = 'public' and p.proname = '_get_shared_gig_core') then
    alter function public.get_shared_gig(uuid) rename to _get_shared_gig_core;
  end if;
end $$;
revoke execute on function public._get_shared_gig_core(uuid) from public, anon, authenticated;

create or replace function public.get_shared_gig(p_token uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  g jsonb;
  v_id uuid;
  v_loaded timestamptz;
  v_bands jsonb;
  k text;
begin
  g := public._get_shared_gig_core(p_token);
  if g is null then
    return null;
  end if;
  v_id := (g->>'id')::uuid;

  -- When this page loaded the lineup: an act added after this isn't the
  -- page's to remove.
  select max(greatest(sb.created_at, sb.updated_at)) into v_loaded
  from public.show_bands sb where sb.show_id = v_id;

  select coalesce(jsonb_agg(
           b.e || jsonb_build_object('_base', public._sp_sig(b.e), '_loaded', v_loaded)
           order by b.sort_order), '[]'::jsonb)
    into v_bands
  from (
    select sb.sort_order, to_jsonb(x) as e
    from public.show_bands sb
    left join public.user_preferences up on up.user_id = sb.submitter_card_user_id
    cross join lateral (
      select sb.id, sb.role, sb.band_name, sb.genre_tags, sb.set_length_minutes, sb.sort_order,
        sb.band_members, sb.stage_plot_url, sb.stage_plot_files, sb.artist_fx_notes, sb.general_notes,
        sb.submitter_name, sb.submitter_phone, sb.submitter_email, sb.requested_order,
        sb.photo_url, sb.lighting_cues,
        up.card_share_token as submitter_card_share_token,
        up.display_name as submitter_card_display_name
    ) x
    where sb.show_id = v_id
  ) b;
  g := jsonb_set(g, '{bands}', v_bands) || jsonb_build_object('_bands_loaded', v_loaded);

  foreach k in array array['venue_info', 'manager_info', 'promoter_info', 'booking_agent_info', 'engineer_info'] loop
    if jsonb_typeof(g->k) = 'object' then
      g := jsonb_set(g, array[k], ((g->k) - '_base') || jsonb_build_object('_base', public._sp_sig((g->k) - '_base')));
    end if;
  end loop;

  g := g || jsonb_build_object('_base', public._sp_sig((
    select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) from jsonb_each(g) e
    where e.key in ('event_name', 'band_name', 'venue', 'date', 'city', 'state', 'event_type', 'event_subtype',
                    'event_type_meta', 'wifi_network', 'wifi_password', 'console', 'power_notes',
                    'venue_checklist', 'venue_documents')
  )));
  return g;
end;
$$;
grant execute on function public.get_shared_gig(uuid) to anon, authenticated, service_role;

-- update_shared_gig: same permissions as before; writes only what changed,
-- acts updated in place.
create or replace function public.update_shared_gig(p_token uuid, p_updates jsonb)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_show record;
  v_band jsonb;
  v_location text;
  v_is_owner boolean;
  v_wants_event_fields boolean;
  v_id uuid;
  v_cur public.show_bands;
  v_kept uuid[] := '{}';
  v_loaded timestamptz;
  v_t timestamptz;
  v_set jsonb;
  v_new uuid;
  k text;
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
      event_name = case when public._sp_changed(p_updates, 'event_name') then coalesce(p_updates->>'event_name', event_name) else event_name end,
      band_name = case when public._sp_changed(p_updates, 'band_name') then coalesce(nullif(p_updates->>'band_name', ''), band_name) else band_name end,
      venue = case when public._sp_changed(p_updates, 'venue') then coalesce(p_updates->>'venue', venue) else venue end,
      date = case when public._sp_changed(p_updates, 'date') then coalesce(nullif(p_updates->>'date', '')::date, date) else date end,
      city = case when public._sp_changed(p_updates, 'city') then coalesce(nullif(p_updates->>'city', ''), city) else city end,
      state = case when public._sp_changed(p_updates, 'state') then coalesce(nullif(p_updates->>'state', ''), state) else state end,
      location = case when public._sp_changed(p_updates, 'city') or public._sp_changed(p_updates, 'state')
        then coalesce(nullif(v_location, ''), location) else location end,
      event_type = case when public._sp_changed(p_updates, 'event_type') then coalesce(nullif(p_updates->>'event_type', ''), event_type) else event_type end,
      event_subtype = case when public._sp_changed(p_updates, 'event_subtype') then nullif(btrim(p_updates->>'event_subtype'), '') else event_subtype end,
      event_type_meta = case when public._sp_changed(p_updates, 'event_type_meta')
        then case when jsonb_typeof(p_updates->'event_type_meta') = 'object' then p_updates->'event_type_meta' else null end
        else event_type_meta end
    where id = v_show.id;
  end if;

  if p_updates ? 'bands' and jsonb_typeof(p_updates->'bands') = 'array' then
    -- When the page loaded the lineup (also sent on its own, so taking out
    -- the last act still works).
    begin
      v_loaded := nullif(p_updates->>'_bands_loaded', '')::timestamptz;
    exception when others then
      v_loaded := null;
    end;
    for v_band in select * from jsonb_array_elements(p_updates->'bands')
    loop
      v_cur := null;
      v_id := null;
      if coalesce(v_band->>'id', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
        v_id := (v_band->>'id')::uuid;
        select * into v_cur from public.show_bands where id = v_id and show_id = v_show.id;
      end if;
      -- An older page sends acts without ids: match them by name.
      if v_cur.id is null and v_id is null and coalesce(v_band->>'band_name', '') <> '' then
        select * into v_cur from public.show_bands
        where show_id = v_show.id and lower(btrim(band_name)) = lower(btrim(v_band->>'band_name'))
          and not (id = any(v_kept))
        order by sort_order limit 1;
      end if;
      begin
        v_t := nullif(v_band->>'_loaded', '')::timestamptz;
      exception when others then
        v_t := null;
      end;
      if v_t is not null then
        v_loaded := greatest(coalesce(v_loaded, v_t), v_t);
      end if;

      if v_cur.id is not null then
        -- A name cleared on this page: the act is taken out, as before.
        if coalesce(v_band->>'band_name', '') = '' and public._sp_changed(v_band, 'band_name') then
          continue;
        end if;
        v_kept := v_kept || v_cur.id;
        v_set := '{}'::jsonb;
        foreach k in array array['role', 'sort_order', 'band_name', 'genre_tags', 'set_length_minutes',
          'band_members', 'stage_plot_url', 'stage_plot_files', 'artist_fx_notes', 'general_notes',
          'submitter_name', 'submitter_phone', 'submitter_email', 'submitter_card_user_id',
          'requested_order', 'photo_url', 'lighting_cues'] loop
          if public._sp_changed(v_band, k) then
            v_set := v_set || jsonb_build_object(k, v_band->k);
          end if;
        end loop;
        if v_set <> '{}'::jsonb then
          update public.show_bands sb set
            role = case when v_set ? 'role' then coalesce(nullif(v_set->>'role', ''), 'N/A') else sb.role end,
            sort_order = case when v_set ? 'sort_order' then coalesce(nullif(v_set->>'sort_order', '')::int, 0) else sb.sort_order end,
            band_name = case when v_set ? 'band_name' then v_set->>'band_name' else sb.band_name end,
            genre_tags = case when v_set ? 'genre_tags' then coalesce(nullif(v_set->'genre_tags', 'null'::jsonb), '[]'::jsonb) else sb.genre_tags end,
            set_length_minutes = case when v_set ? 'set_length_minutes' then nullif(v_set->>'set_length_minutes', '')::int else sb.set_length_minutes end,
            band_members = case when v_set ? 'band_members' then coalesce(nullif(v_set->'band_members', 'null'::jsonb), '[]'::jsonb) else sb.band_members end,
            stage_plot_url = case when v_set ? 'stage_plot_url' then v_set->>'stage_plot_url' else sb.stage_plot_url end,
            stage_plot_files = case when v_set ? 'stage_plot_files' then coalesce(nullif(v_set->'stage_plot_files', 'null'::jsonb), '[]'::jsonb) else sb.stage_plot_files end,
            artist_fx_notes = case when v_set ? 'artist_fx_notes' then coalesce(nullif(v_set->'artist_fx_notes', 'null'::jsonb), '[]'::jsonb) else sb.artist_fx_notes end,
            general_notes = case when v_set ? 'general_notes' then v_set->>'general_notes' else sb.general_notes end,
            submitter_name = case when v_set ? 'submitter_name' then v_set->>'submitter_name' else sb.submitter_name end,
            submitter_phone = case when v_set ? 'submitter_phone' then v_set->>'submitter_phone' else sb.submitter_phone end,
            submitter_email = case when v_set ? 'submitter_email' then v_set->>'submitter_email' else sb.submitter_email end,
            submitter_card_user_id = case when v_set ? 'submitter_card_user_id' then nullif(v_set->>'submitter_card_user_id', '')::uuid else sb.submitter_card_user_id end,
            requested_order = case when v_set ? 'requested_order' then nullif(v_set->>'requested_order', '')::int else sb.requested_order end,
            photo_url = case when v_set ? 'photo_url' then nullif(v_set->>'photo_url', '') else sb.photo_url end,
            lighting_cues = case when v_set ? 'lighting_cues' then public.lighting_cues_from(v_set->'lighting_cues') else sb.lighting_cues end
          where sb.id = v_cur.id;
        end if;
      elsif coalesce(v_band->>'band_name', '') <> '' then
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
        )
        returning id into v_new;
        v_kept := v_kept || v_new;
      end if;
    end loop;

    -- Acts this page had and left out were removed on it. Acts added after
    -- the page loaded (or by a page too old to say) are left alone.
    if v_loaded is not null then
      delete from public.show_bands
      where show_id = v_show.id and not (id = any(v_kept)) and created_at <= v_loaded;
    end if;
  end if;
end;
$$;

-- update_gig_section: same permissions; only what the page changed is written.
create or replace function public.update_gig_section(p_token uuid, p_section text, p_updates jsonb)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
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
      venue = case when public._sp_changed(p_updates, 'venue') then coalesce(p_updates->>'venue', venue) else venue end,
      city = case when public._sp_changed(p_updates, 'city') then coalesce(p_updates->>'city', city) else city end,
      state = case when public._sp_changed(p_updates, 'state') then coalesce(p_updates->>'state', state) else state end,
      wifi_network = case when public._sp_changed(p_updates, 'wifi_network') then coalesce(p_updates->>'wifi_network', wifi_network) else wifi_network end,
      wifi_password = case when public._sp_changed(p_updates, 'wifi_password') then coalesce(p_updates->>'wifi_password', wifi_password) else wifi_password end,
      console = case when public._sp_changed(p_updates, 'console') then coalesce(p_updates->>'console', console) else console end,
      power_notes = case when public._sp_changed(p_updates, 'power_notes') then coalesce(p_updates->>'power_notes', power_notes) else power_notes end,
      venue_checklist = case when public._sp_changed(p_updates, 'venue_checklist') then coalesce(p_updates->'venue_checklist', venue_checklist) else venue_checklist end,
      venue_documents = case when public._sp_changed(p_updates, 'venue_documents') then coalesce(p_updates->'venue_documents', venue_documents) else venue_documents end,
      venue_info = case when jsonb_typeof(p_updates->'venue_info') = 'object' then public._sp_merge(venue_info, p_updates->'venue_info') else venue_info end
    where id = v_show.id;
  elsif p_section = 'manager' then
    update public.shows set manager_info = public._sp_merge(manager_info, p_updates) where id = v_show.id;
  elsif p_section = 'promoter' then
    update public.shows set promoter_info = public._sp_merge(promoter_info, p_updates) where id = v_show.id;
  elsif p_section = 'booking_agent' then
    update public.shows set booking_agent_info = public._sp_merge(booking_agent_info, p_updates) where id = v_show.id;
  elsif p_section in ('engineer', 'lighting') then
    update public.shows set engineer_info = public._sp_merge(engineer_info, p_updates) where id = v_show.id;
  else
    raise exception 'Unknown section: %', p_section;
  end if;
end;
$$;

-- 4. Nightly done: a full day later, and the history kept 90 days ---------

create or replace function public.mark_past_shows_done()
returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_count integer;
begin
  -- Runs at 09:10 UTC. current_date - 1 so a show is only marked done once
  -- its day is over everywhere (Hawaii is still on the night before then).
  update public.shows
     set done = true
   where date is not null
     and date < current_date - 1
     and coalesce(done, false) = false;
  get diagnostics v_count = row_count;
  delete from public.show_history where changed_at < now() - interval '90 days';
  return v_count;
end;
$$;
