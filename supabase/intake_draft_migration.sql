-- Cross-device audit (2026-12-06), batch C: a tour manager's or opener's
-- intake form keeps its unsent answers on the link itself, so starting it on
-- a phone and finishing on a laptop (or the other way round) picks up where
-- they left off. Before, the answers stayed on the first device until Send.
-- The link's token is the key (the same one that sends the form).

alter table public.tour_manager_requests add column if not exists draft jsonb;
alter table public.tour_manager_requests add column if not exists draft_at timestamptz;
alter table public.opener_requests add column if not exists draft jsonb;
alter table public.opener_requests add column if not exists draft_at timestamptz;

create or replace function public.save_intake_draft(p_kind text, p_token uuid, p_form jsonb, p_at timestamptz default now())
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if p_token is null or jsonb_typeof(p_form) is distinct from 'object' then
    raise exception 'Bad draft';
  end if;
  if octet_length(p_form::text) > 200000 then
    raise exception 'That is too much to save at once';
  end if;
  if p_kind = 'tm' then
    update public.tour_manager_requests set draft = p_form, draft_at = least(coalesce(p_at, now()), now())
     where invite_token = p_token and coalesce(status, '') <> 'submitted'
       and (draft_at is null or draft_at <= least(coalesce(p_at, now()), now()));
  elsif p_kind = 'opener' then
    update public.opener_requests set draft = p_form, draft_at = least(coalesce(p_at, now()), now())
     where invite_token = p_token and coalesce(status, '') <> 'submitted'
       and (draft_at is null or draft_at <= least(coalesce(p_at, now()), now()));
  else
    raise exception 'Unknown form';
  end if;
end;
$$;

create or replace function public.get_intake_draft(p_kind text, p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $$
  select case
    when p_kind = 'tm' then (select jsonb_build_object('draft', draft, 'draft_at', draft_at, 'status', status) from public.tour_manager_requests where invite_token = p_token)
    when p_kind = 'opener' then (select jsonb_build_object('draft', draft, 'draft_at', draft_at, 'status', status) from public.opener_requests where invite_token = p_token)
  end;
$$;

revoke all on function public.save_intake_draft(text, uuid, jsonb, timestamptz) from public;
revoke all on function public.get_intake_draft(text, uuid) from public;
grant execute on function public.save_intake_draft(text, uuid, jsonb, timestamptz) to anon, authenticated;
grant execute on function public.get_intake_draft(text, uuid) to anon, authenticated;
