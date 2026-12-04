-- Job 532: the back of a non-tech card is a booking link.
--
-- The card's lookup now also says what kind of account owns the card, and for
-- a venue its type, capacity and city, so the back can read "Book this act"
-- (artist / management -> Make an offer) or "Play here" (venue -> Book a
-- date), while techs keep the logbook.
--   account_type: the owner's account type (venue, manager, band, engineer...)
--   venue: { venue_type, venue_type_other, capacity, city, state } for a venue
--          card (its own template; a person's venue card: their first venue)
-- Everything else is the same as before. Returning new columns means the
-- function is dropped and made again; access stays as it was (anyone with
-- the card link). Safe to run twice.

drop function if exists public.get_pilot_card_by_token(uuid);

create function public.get_pilot_card_by_token(p_token uuid)
 returns table(user_id uuid, display_name text, job_title text, contact_email text, contact_phone text, profile_photo_url text, card_bg_color text, card_bg_image_url text, card_text_color text, soundwave_template text, custom_link_url text, custom_link_label text, page_bg_color text, page_bg_image_url text, entity_kind text, account_type text, venue jsonb)
 language sql
 security definer
 set search_path to 'public'
as $function$
  select up.user_id, up.display_name, up.job_title, up.contact_email, up.contact_phone,
         up.profile_photo_url, up.card_bg_color, up.card_bg_image_url, up.card_text_color,
         up.soundwave_template, up.custom_link_url, up.custom_link_label,
         up.page_bg_color, up.page_bg_image_url, ''::text,
         up.account_type,
         case when up.account_type = 'venue' then (
           select jsonb_build_object('venue_type', v.data->>'venue_type', 'venue_type_other', v.data->>'venue_type_other',
                                     'capacity', v.data->>'capacity', 'city', v.data->>'city', 'state', v.data->>'state')
           from public.saved_templates v
           where v.owner_id = up.user_id and v.category = 'venue'
           order by v.created_at asc limit 1
         ) end
  from public.user_preferences up
  where up.card_share_token = p_token
  union all
  select t.owner_id,
         coalesce(nullif(t.data->'card'->>'display_name', ''), t.name),
         coalesce(nullif(t.data->'card'->>'job_title', ''), case when t.category = 'venue' then 'Venue' else 'Artist' end),
         coalesce(nullif(t.data->'card'->>'contact_email', ''), nullif(t.data->>'contact_email', ''), p.contact_email),
         coalesce(nullif(t.data->'card'->>'contact_phone', ''), nullif(t.data->>'contact_phone', ''), p.contact_phone),
         case when t.category = 'venue'
              then coalesce(nullif(t.data->'page'->'look'->>'logo_url', ''), nullif(t.data->>'venue_photo_url', ''))
              else nullif(t.data->>'photo_url', '') end,
         coalesce(nullif(t.data->'card'->>'card_bg_color', ''), p.card_bg_color),
         case when t.category = 'venue'
              then coalesce(nullif(t.data->'page'->'look'->>'cover_url', ''), nullif(t.data->>'venue_photo_url', ''))
              else nullif(t.data->>'banner_url', '') end,
         coalesce(nullif(t.data->'card'->>'card_text_color', ''), p.card_text_color),
         coalesce(nullif(t.data->'card'->>'soundwave_template', ''), p.soundwave_template),
         nullif(t.data->'card'->>'custom_link_url', ''),
         nullif(t.data->'card'->>'custom_link_label', ''),
         p.page_bg_color, p.page_bg_image_url,
         t.category,
         p.account_type,
         case when t.category = 'venue' then jsonb_build_object('venue_type', t.data->>'venue_type', 'venue_type_other', t.data->>'venue_type_other',
                                                              'capacity', t.data->>'capacity', 'city', t.data->>'city', 'state', t.data->>'state') end
  from public.saved_templates t
  left join public.user_preferences p on p.user_id = t.owner_id
  where t.card_share_token = p_token
    and t.category in ('venue', 'artist');
$function$;

grant execute on function public.get_pilot_card_by_token(uuid) to anon, authenticated;

-- Check: should return true.
select exists (
  select 1 from information_schema.routines r
  join information_schema.parameters pa on pa.specific_name = r.specific_name
  where r.routine_schema = 'public' and r.routine_name = 'get_pilot_card_by_token' and pa.parameter_name = 'account_type'
) as card_booking_ready;
