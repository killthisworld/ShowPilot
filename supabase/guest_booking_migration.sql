-- Job 552: book an act from its card without an account (guest booking).
--
-- A venue / promoter with no Show Pilot account opens an act's card, taps
-- Book a date and sends a short request. It lands in the act's Bookings as
-- a Guest request. The act accepts (a show is made and the guest gets a key
-- to their side of it), counters or declines; the guest hears by email and
-- sees the answer on their own page (/gb/<guest_key>).
--
-- Guests never write the table directly: submit_guest_booking() checks the
-- card, the sender's block list and the daily limits, then inserts.

create table if not exists public.guest_booking_requests (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,  -- the act's account
  act_template_id uuid,                                                -- the act (saved_templates), when the card was an act's own
  act_name text not null default '',
  card_token uuid not null,
  guest_key uuid not null default gen_random_uuid() unique,           -- the guest's own page
  guest_name text not null,
  guest_email text not null,
  guest_phone text not null default '',
  guest_org text not null default '',
  guest_org_kind text not null default 'venue',                        -- venue | promoter | other
  event_date date not null,
  event_name text not null default '',
  venue text not null default '',
  city text not null default '',
  slot text not null default '',                                       -- opener | headliner | only
  set_time text not null default '',
  deal_kind text not null default 'talk',                              -- guarantee | door | both | talk
  guarantee numeric,
  door_note text not null default '',
  note text not null default '',
  status text not null default 'new',                                  -- new | accepted | countered | declined
  answer_note text not null default '',
  show_id uuid,
  invite_token uuid,
  answered_at timestamptz,
  emailed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists guest_booking_requests_owner_idx on public.guest_booking_requests (owner_id, created_at desc);
create index if not exists guest_booking_requests_email_idx on public.guest_booking_requests (lower(guest_email), created_at desc);

alter table public.guest_booking_requests enable row level security;

drop policy if exists "guest bookings: the act reads its own" on public.guest_booking_requests;
create policy "guest bookings: the act reads its own" on public.guest_booking_requests
  for select using (owner_id = auth.uid());

drop policy if exists "guest bookings: the act answers its own" on public.guest_booking_requests;
create policy "guest bookings: the act answers its own" on public.guest_booking_requests
  for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists "guest bookings: the act removes its own" on public.guest_booking_requests;
create policy "guest bookings: the act removes its own" on public.guest_booking_requests
  for delete using (owner_id = auth.uid());

-- Senders an act has blocked.
create table if not exists public.guest_booking_blocks (
  owner_id uuid not null references auth.users(id) on delete cascade,
  email text not null,
  created_at timestamptz not null default now(),
  primary key (owner_id, email)
);
alter table public.guest_booking_blocks enable row level security;
drop policy if exists "guest booking blocks: own" on public.guest_booking_blocks;
create policy "guest booking blocks: own" on public.guest_booking_blocks
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- Send a request from an act's card. Returns the guest's key.
create or replace function public.submit_guest_booking(p_token uuid, p jsonb)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_owner uuid;
  v_tpl uuid;
  v_act text;
  v_email text := lower(trim(coalesce(p->>'guest_email', '')));
  v_name text := trim(coalesce(p->>'guest_name', ''));
  v_date date;
  v_key uuid;
begin
  -- The card: an act's own card, or an artist / management account's card.
  select t.owner_id, t.id, t.name into v_owner, v_tpl, v_act
    from saved_templates t where t.card_share_token = p_token and t.category = 'artist';
  if v_owner is null then
    select u.user_id, null, coalesce(nullif(u.display_name, ''), 'this act') into v_owner, v_tpl, v_act
      from user_preferences u where u.card_share_token = p_token and u.account_type in ('manager', 'band');
  end if;
  if v_owner is null then raise exception 'card_not_found'; end if;

  if v_name = '' or length(v_name) > 120 then raise exception 'name_needed'; end if;
  if v_email !~ '^[^\s@<>"'',;]+@[^\s@<>"'',;]+\.[^\s@<>"'',;]{2,}$' or length(v_email) > 200 then raise exception 'email_needed'; end if;
  begin v_date := (p->>'event_date')::date; exception when others then v_date := null; end;
  if v_date is null or v_date < current_date - 1 or v_date > current_date + 1000 then raise exception 'date_needed'; end if;

  -- Blocked by this act: looks sent, goes nowhere.
  if exists (select 1 from guest_booking_blocks b where b.owner_id = v_owner and b.email = v_email) then
    return gen_random_uuid();
  end if;
  -- Limits: 5 requests a day from one address, 2 a day to the same act.
  if (select count(*) from guest_booking_requests r where lower(r.guest_email) = v_email and r.created_at > now() - interval '1 day') >= 5
     or (select count(*) from guest_booking_requests r where lower(r.guest_email) = v_email and r.owner_id = v_owner and r.created_at > now() - interval '1 day') >= 2 then
    raise exception 'too_many';
  end if;

  insert into guest_booking_requests (owner_id, act_template_id, act_name, card_token, guest_name, guest_email, guest_phone,
    guest_org, guest_org_kind, event_date, event_name, venue, city, slot, set_time, deal_kind, guarantee, door_note, note)
  values (v_owner, v_tpl, coalesce(v_act, ''), p_token, v_name, v_email, left(trim(coalesce(p->>'guest_phone', '')), 40),
    left(trim(coalesce(p->>'guest_org', '')), 120),
    case when p->>'guest_org_kind' in ('venue', 'promoter', 'other') then p->>'guest_org_kind' else 'venue' end,
    v_date, left(trim(coalesce(p->>'event_name', '')), 120), left(trim(coalesce(p->>'venue', '')), 120),
    left(trim(coalesce(p->>'city', '')), 120),
    case when p->>'slot' in ('opener', 'headliner', 'only') then p->>'slot' else '' end,
    left(trim(coalesce(p->>'set_time', '')), 60),
    case when p->>'deal_kind' in ('guarantee', 'door', 'both', 'talk') then p->>'deal_kind' else 'talk' end,
    case when coalesce(p->>'guarantee', '') ~ '^\d{1,7}(\.\d{1,2})?$' then (p->>'guarantee')::numeric else null end,
    left(trim(coalesce(p->>'door_note', '')), 200), left(trim(coalesce(p->>'note', '')), 2000))
  returning guest_key into v_key;
  return v_key;
end;
$function$;

-- The guest's page: where their request stands.
create or replace function public.get_guest_booking(p_key uuid)
returns jsonb
language sql
security definer
set search_path to 'public'
as $function$
  select jsonb_build_object(
    'act_name', r.act_name, 'card_token', r.card_token, 'status', r.status, 'answer_note', r.answer_note,
    'guest_name', r.guest_name, 'guest_email', r.guest_email, 'guest_org', r.guest_org,
    'event_date', r.event_date, 'event_name', r.event_name, 'venue', r.venue, 'city', r.city,
    'slot', r.slot, 'set_time', r.set_time, 'deal_kind', r.deal_kind, 'guarantee', r.guarantee,
    'invite_token', case when r.status = 'accepted' then r.invite_token end,
    'created_at', r.created_at, 'answered_at', r.answered_at)
  from guest_booking_requests r where r.guest_key = p_key;
$function$;

grant execute on function public.submit_guest_booking(uuid, jsonb) to anon, authenticated;
grant execute on function public.get_guest_booking(uuid) to anon, authenticated;
