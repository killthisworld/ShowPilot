-- Job 532 test: the invite keyword. Run AFTER invite_keyword_migration.sql,
-- in the same transaction; it always rolls back (the last statement raises
-- with the results). Uses any open invite.
create or replace function pg_temp.as_user(p_uid uuid, p_hdr uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(p_uid::text, ''), true);
  perform set_config('request.jwt.claims', case when p_uid is null then '{"role":"anon"}' else json_build_object('sub', p_uid, 'role', 'authenticated')::text end, true);
  -- A forged x-sp-invite header must no longer open anything.
  perform set_config('request.headers', case when p_hdr is null then '{}' else json_build_object('x-sp-invite', p_hdr)::text end, true);
  perform set_config('sp.guest_invite', '', true);
end $$;

do $$
declare
  v_inv public.gig_invites;
  v_share uuid; v_owner uuid;
  r json; s1 text; s2 text; j jsonb;
  out text := ''; fails text := ''; n int := 0;
begin
  select gi.* into v_inv from public.gig_invites gi where gi.status = 'pending' and gi.invited_role in ('band', 'manager') order by gi.created_at desc limit 1;
  select share_token, owner_id into v_share, v_owner from public.shows where id = v_inv.show_id;
  delete from public.gig_invite_keys where invite_id = v_inv.id;
  perform pg_temp.as_user(null, null);

  -- 1. No device secret: refused.
  n := n + 1;
  begin
    perform public.guest_gig_call(v_inv.invite_token, 'get_gig_section_permissions', jsonb_build_object('p_token', v_share), null);
    fails := fails || ' 1:no-secret-allowed';
  exception when others then null; end;

  -- 2. Too short a keyword.
  n := n + 1;
  begin
    perform public.set_invite_keyword(v_inv.invite_token, 'abc');
    fails := fails || ' 2:short-allowed';
  exception when others then null; end;

  -- 3. Make it; the secret opens the role.
  n := n + 1;
  r := public.set_invite_keyword(v_inv.invite_token, '  Velvet Night ');
  s1 := r->>'secret';
  j := public.guest_gig_call(v_inv.invite_token, 'get_gig_section_permissions', jsonb_build_object('p_token', v_share), s1);
  if not (j->'my_roles' ? v_inv.invited_role) or coalesce((j->>'guest')::boolean, false) is not true then
    fails := fails || ' 3:perms ' || coalesce(j::text, 'null');
  end if;
  out := out || ' perms=' || (j->'my_roles')::text;

  -- 4. Can't make a second one.
  n := n + 1;
  begin
    perform public.set_invite_keyword(v_inv.invite_token, 'another1');
    fails := fails || ' 4:second-allowed';
  exception when others then null; end;

  -- 5. A forged header alone edits nothing.
  n := n + 1;
  perform pg_temp.as_user(null, v_inv.invite_token);
  begin
    perform public.update_gig_section(v_share, 'manager', '{"guest_list":"x"}'::jsonb);
    fails := fails || ' 5:header-edit-allowed';
  exception when others then null; end;
  perform pg_temp.as_user(null, null);

  -- 6. Wrong tries: 4, 3, 2, 1 left, then locked; the right one while locked is refused.
  n := n + 1;
  r := public.unlock_invite(v_inv.invite_token, 'nope111'); out := out || ' w1=' || (r->>'tries_left');
  r := public.unlock_invite(v_inv.invite_token, 'nope111'); out := out || ' w2=' || (r->>'tries_left');
  r := public.unlock_invite(v_inv.invite_token, 'nope111'); out := out || ' w3=' || (r->>'tries_left');
  r := public.unlock_invite(v_inv.invite_token, 'nope111'); out := out || ' w4=' || (r->>'tries_left');
  r := public.unlock_invite(v_inv.invite_token, 'nope111'); out := out || ' w5=' || (r->>'reason');
  if r->>'reason' <> 'locked' then fails := fails || ' 6:not-locked'; end if;
  r := public.unlock_invite(v_inv.invite_token, 'velvet night');
  if r->>'reason' <> 'locked' then fails := fails || ' 6:right-while-locked ' || r::text; end if;

  -- 7. After the lock, the right keyword (any case / spaces) gives a second device.
  n := n + 1;
  update public.gig_invite_keys set locked_until = now() - interval '1 second' where invite_id = v_inv.id;
  r := public.unlock_invite(v_inv.invite_token, 'VELVET NIGHT');
  s2 := r->>'secret';
  if s2 is null then fails := fails || ' 7:unlock ' || r::text; end if;
  perform public.guest_gig_call(v_inv.invite_token, 'get_gig_section_permissions', jsonb_build_object('p_token', v_share), s2);

  -- 8. The guest saves their own section with the secret.
  n := n + 1;
  begin
    perform public.guest_gig_call(v_inv.invite_token, 'update_gig_section', jsonb_build_object('p_token', v_share, 'p_section', 'manager', 'p_updates', '{"guest_list":"test"}'::jsonb), s2);
  exception when others then fails := fails || ' 8:save ' || sqlerrm; end;

  -- 9. Reset: not signed in refused; the sender can; old secrets stop working.
  n := n + 1;
  begin
    perform public.reset_invite_keyword(v_inv.id);
    fails := fails || ' 9:anon-reset';
  exception when others then null; end;
  perform pg_temp.as_user(v_inv.created_by, null);
  perform public.reset_invite_keyword(v_inv.id);
  perform pg_temp.as_user(null, null);
  begin
    perform public.guest_gig_call(v_inv.invite_token, 'get_gig_section_permissions', jsonb_build_object('p_token', v_share), s1);
    fails := fails || ' 9:old-secret-works';
  exception when others then null; end;

  -- 10. get_gig_invite says whether a keyword is set.
  n := n + 1;
  if (public.get_gig_invite(v_inv.invite_token)->>'has_keyword')::boolean is not false then fails := fails || ' 10:has_keyword-after-reset'; end if;
  perform public.set_invite_keyword(v_inv.invite_token, 'newword1');
  if (public.get_gig_invite(v_inv.invite_token)->>'has_keyword')::boolean is not true then fails := fails || ' 10:has_keyword'; end if;

  raise exception 'TEST RESULT (rolled back): % checks, fails:[%] |%', n, fails, out;
end $$;
