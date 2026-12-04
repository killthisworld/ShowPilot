-- Job 530: a digital card for each venue or act on the roster.
--
-- A venue (saved_templates category 'venue') or act (category 'artist') gets
-- its own share link: saved_templates.card_share_token. The card link page
-- (/pilot/:token) and the wallet already read cards with
-- get_pilot_card_by_token, so that function now also finds entity cards.
-- An entity card is built from the template's own data:
--   data.card.*                   what the owner typed on the card (optional)
--   name                          the venue / act name
--   logo / banner                 venue: data.page.look.logo_url / cover_url
--                                 act:   data.photo_url / banner_url
--   contact                       data.contact_email / contact_phone, else the owner's card
--   colours, soundwave, page look the owner's own card
-- entity_kind says which it is ('venue' / 'artist'; '' for a person's card).

alter table public.saved_templates
  add column if not exists card_share_token uuid;

create unique index if not exists saved_templates_card_share_token_key
  on public.saved_templates (card_share_token)
  where card_share_token is not null;

drop function if exists public.get_pilot_card_by_token(uuid);

create function public.get_pilot_card_by_token(p_token uuid)
returns table(user_id uuid, display_name text, job_title text, contact_email text, contact_phone text,
              profile_photo_url text, card_bg_color text, card_bg_image_url text, card_text_color text,
              soundwave_template text, custom_link_url text, custom_link_label text,
              page_bg_color text, page_bg_image_url text, entity_kind text)
language sql
security definer
set search_path to 'public'
as $function$
  select user_id, display_name, job_title, contact_email, contact_phone,
         profile_photo_url, card_bg_color, card_bg_image_url, card_text_color,
         soundwave_template, custom_link_url, custom_link_label,
         page_bg_color, page_bg_image_url, ''::text
  from public.user_preferences
  where card_share_token = p_token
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
         t.category
  from public.saved_templates t
  left join public.user_preferences p on p.user_id = t.owner_id
  where t.card_share_token = p_token
    and t.category in ('venue', 'artist');
$function$;

grant execute on function public.get_pilot_card_by_token(uuid) to anon, authenticated;
