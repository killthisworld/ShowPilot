-- Job 549 (2026-12-04): anyone on an event can answer what sound and lights
-- asked for, with one tap: Got it (confirmed) or Can't (conflict). Only the
-- status changes; the request itself stays the tech's to edit
-- (update_show_requirement, unchanged).
--
-- "On the event": the owner, anyone who linked it (accepted an invite /
-- opened it from their account), an accepted invite, or a guest invite.
-- Only the tech side's requests ('engineer' / 'lighting' sections).

create or replace function public.answer_show_requirement(p_token uuid, p_requirement_id uuid, p_status text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_show record;
  v_req record;
  v_updated public.show_requirements;
  v_uid uuid := auth.uid();
begin
  if p_status not in ('confirmed', 'conflict', 'requested') then
    raise exception 'Pick Got it or Can''t';
  end if;
  select * into v_show from public.shows where share_token = p_token;
  if v_show is null then raise exception 'Gig not found'; end if;
  select * into v_req from public.show_requirements where id = p_requirement_id and show_id = v_show.id;
  if v_req is null or v_req.section not in ('engineer', 'lighting') then
    raise exception 'Request not found';
  end if;
  if not (
    (v_uid is not null and (
      v_uid = v_show.owner_id
      or exists (select 1 from public.linked_gigs lg where lg.show_id = v_show.id and lg.user_id = v_uid)
      or exists (select 1 from public.gig_invites gi where gi.show_id = v_show.id and gi.status = 'accepted' and gi.accepted_by = v_uid)
    ))
    or (public.gig_guest_invite(v_show.id)).id is not null
  ) then
    raise exception 'Only people on this event can answer';
  end if;

  update public.show_requirements set status = p_status, updated_at = now()
  where id = p_requirement_id
  returning * into v_updated;
  return to_jsonb(v_updated);
end;
$$;

revoke all on function public.answer_show_requirement(uuid, uuid, text) from public;
grant execute on function public.answer_show_requirement(uuid, uuid, text) to anon, authenticated;
