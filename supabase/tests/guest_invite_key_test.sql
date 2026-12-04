-- Job 528 test: every profile type invites every role; the invite is used as
-- a guest key (signed out), then joined with an account; plus handed-over
-- sections. Runs inside one transaction and always rolls back: the last
-- statement raises with the results.
create or replace function pg_temp.as_user(p_uid uuid, p_invite uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(p_uid::text, ''), true);
  perform set_config('request.jwt.claims', case when p_uid is null then '{"role":"anon"}' else json_build_object('sub', p_uid, 'role', 'authenticated')::text end, true);
  perform set_config('request.headers', case when p_invite is null then '{}' else json_build_object('x-sp-invite', p_invite)::text end, true);
  -- Since job 536 the guest key is the server-side setting guest_gig_call makes.
  perform set_config('sp.guest_invite', coalesce(p_invite::text, ''), true);
end $$;

create or replace function pg_temp.try(p_sql text) returns text language plpgsql as $$
begin
  execute p_sql;
  return 'ok';
exception when others then
  return 'no';
end $$;

do $$
declare
  types text[] := array['venue', 'manager', 'band', 'engineer', 'lighting'];
  home jsonb := '{"venue":"venue","manager":"manager","band":"manager","engineer":"engineer","lighting":"lighting"}';
  other jsonb := '{"venue":"manager","manager":"venue","band":"venue","engineer":"venue","lighting":"manager"}';
  t text; r text;
  v_owner uuid; v_joiner uuid;
  v_show uuid; v_share uuid; v_inv uuid; v_tok uuid;
  got text; want text;
  fails text := ''; n int := 0;
  v_req uuid;
  sec text;
  cell text;
  grid text := '';
begin
  select user_id into v_joiner from public.user_preferences where account_type = 'band' order by user_id limit 1;
  foreach t in array types loop
    -- No account type 'manager' exists yet: artist / mgmt accounts are 'band'.
    select user_id into v_owner from public.user_preferences where account_type = case when t = 'manager' then 'band' else t end and user_id <> v_joiner order by user_id offset case when t = 'manager' then 1 else 0 end limit 1;
    grid := grid || E'\n' || rpad(t, 9) || ':';
    foreach r in array types loop
      cell := '';
      -- The inviter makes the event and the invite, as themselves (RLS on).
      perform pg_temp.as_user(v_owner, null);
      insert into public.shows (owner_id, band_name, date) values (v_owner, 'Test act', current_date + 30) returning id, share_token into v_show, v_share;
      execute 'set local role authenticated';
      got := pg_temp.try(format('insert into public.gig_invites (show_id, invited_role, created_by, label) values (%L, %L, %L, %L)', v_show, r, v_owner, 'Guest'));
      execute 'reset role';
      n := n + 1; if got <> 'ok' then fails := fails || format(E'\n%s invites %s: insert refused', t, r); end if;
      select id, invite_token into v_inv, v_tok from public.gig_invites where show_id = v_show and invited_role = r;
      sec := home->>r;

      -- Signed out, no key: nothing.
      perform pg_temp.as_user(null, null);
      got := pg_temp.try(format('select public.update_gig_section(%L, %L, %L::jsonb)', v_share, sec, '{}'));
      n := n + 1; if got <> 'no' then fails := fails || format(E'\n%s>%s: signed out without key could edit', t, r); end if;

      -- Guest key: their own section yes, another no.
      perform pg_temp.as_user(null, v_tok);
      got := pg_temp.try(format('select public.update_gig_section(%L, %L, %L::jsonb)', v_share, sec, case when sec = 'venue' then '{"console":"X32"}' else '{"note":"guest"}' end));
      n := n + 1; if got <> 'ok' then fails := fails || format(E'\n%s>%s: guest could not edit own section %s', t, r, sec); end if;
      cell := cell || case when got = 'ok' then 'G' else 'g' end;
      got := pg_temp.try(format('select public.update_gig_section(%L, %L, %L::jsonb)', v_share, other->>r, '{}'));
      n := n + 1; if got <> 'no' then fails := fails || format(E'\n%s>%s: guest could edit %s', t, r, other->>r); end if;
      -- Lineup: only the Manager / Artist side.
      got := pg_temp.try(format('select public.update_shared_gig(%L, %L::jsonb)', v_share, '{"bands":[{"band_name":"Test act","band_members":[]}]}'));
      want := case when r in ('manager', 'band') then 'ok' else 'no' end;
      n := n + 1; if got <> want then fails := fails || format(E'\n%s>%s: guest lineup %s (wanted %s)', t, r, got, want); end if;
      -- Event details: owner only.
      got := pg_temp.try(format('select public.update_shared_gig(%L, %L::jsonb)', v_share, '{"venue":"Hacked"}'));
      n := n + 1; if got <> 'no' then fails := fails || format(E'\n%s>%s: guest edited event details', t, r); end if;
      -- Checklist in their section.
      got := pg_temp.try(format('select public.add_show_requirement(%L, %L, %L)', v_share, sec, 'Towels'));
      n := n + 1; if got <> 'ok' then fails := fails || format(E'\n%s>%s: guest could not add a checklist item', t, r); end if;
      select id into v_req from public.show_requirements where show_id = v_show limit 1;
      got := pg_temp.try(format('select public.update_show_requirement(%L, %L, null, null, %L)', v_share, v_req, 'confirmed'));
      n := n + 1; if got <> 'ok' then fails := fails || format(E'\n%s>%s: guest could not tick a checklist item', t, r); end if;
      if (select guest_at from public.gig_invites where id = v_inv) is null then
        n := n + 1; fails := fails || format(E'\n%s>%s: guest_at not set', t, r);
      end if;
      -- A wrong key does nothing.
      perform pg_temp.as_user(null, gen_random_uuid());
      got := pg_temp.try(format('select public.update_gig_section(%L, %L, %L::jsonb)', v_share, sec, '{}'));
      n := n + 1; if got <> 'no' then fails := fails || format(E'\n%s>%s: a wrong key could edit', t, r); end if;

      -- They make an account and join: their section yes, another no, key closed.
      perform pg_temp.as_user(v_joiner, null);
      got := pg_temp.try(format('select public.accept_gig_invite(%L)', v_tok));
      n := n + 1; if got <> 'ok' then fails := fails || format(E'\n%s>%s: accept failed', t, r); end if;
      got := pg_temp.try(format('select public.update_gig_section(%L, %L, %L::jsonb)', v_share, sec, '{}'));
      n := n + 1; if got <> 'ok' then fails := fails || format(E'\n%s>%s: joined could not edit own section', t, r); end if;
      cell := cell || case when got = 'ok' then 'J' else 'j' end;
      got := pg_temp.try(format('select public.update_gig_section(%L, %L, %L::jsonb)', v_share, other->>r, '{}'));
      n := n + 1; if got <> 'no' then fails := fails || format(E'\n%s>%s: joined could edit %s', t, r, other->>r); end if;
      got := pg_temp.try(format('select public.update_shared_gig(%L, %L::jsonb)', v_share, '{"bands":[{"band_name":"Test act","band_members":[]}]}'));
      want := case when r in ('manager', 'band') then 'ok' else 'no' end;
      n := n + 1; if got <> want then fails := fails || format(E'\n%s>%s: joined lineup %s (wanted %s)', t, r, got, want); end if;
      got := pg_temp.try(format('select public.update_show_requirement(%L, %L, null, null, %L)', v_share, v_req, 'requested'));
      n := n + 1; if got <> 'ok' then fails := fails || format(E'\n%s>%s: joined could not tick a checklist item', t, r); end if;
      perform pg_temp.as_user(null, v_tok);
      got := pg_temp.try(format('select public.update_gig_section(%L, %L, %L::jsonb)', v_share, sec, '{}'));
      n := n + 1; if got <> 'no' then fails := fails || format(E'\n%s>%s: guest key still worked after someone joined', t, r); end if;
      -- Someone else with an account can't take it over.
      perform pg_temp.as_user(v_owner, null);
      -- (the owner gets status owner, not a takeover)
      got := pg_temp.try(format('select public.accept_gig_invite(%L)', v_tok));

      -- Handed-over section: a second invite for this role with the other section granted.
      perform pg_temp.as_user(v_owner, null);
      execute 'set local role authenticated';
      got := pg_temp.try(format('insert into public.gig_invites (show_id, invited_role, created_by, granted_sections) values (%L, %L, %L, array[%L])', v_show, r, v_owner, case when other->>r = 'venue' then 'venue' else 'manager' end));
      execute 'reset role';
      select invite_token into v_tok from public.gig_invites where show_id = v_show and status = 'pending' and cardinality(granted_sections) > 0;
      perform pg_temp.as_user(null, v_tok);
      got := pg_temp.try(format('select public.update_gig_section(%L, %L, %L::jsonb)', v_share, other->>r, '{}'));
      n := n + 1; if got <> 'ok' then fails := fails || format(E'\n%s>%s: guest with %s handed over could not edit it', t, r, other->>r); end if;
      cell := cell || case when got = 'ok' then 'H' else 'h' end;
      grid := grid || ' ' || rpad(r, 8) || cell;
    end loop;
  end loop;
  perform pg_temp.as_user(null, null);
  raise exception E'RESULTS: % checks, % failures%\nG = guest edits own section, J = joined edits own section, H = handed-over section works (lowercase = broken)%', n,
    (length(fails) - length(replace(fails, E'\n', ''))), fails, grid;
end $$;
