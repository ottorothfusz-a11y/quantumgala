-- Eenmalig draaien in Supabase > SQL Editor.
-- Voegt de velden toe die het leadscherm op /leads gebruikt.
-- Bestaande rijen en de bestaande kolommen blijven ongemoeid.

alter table public.gala_requests
  add column if not exists owner      text,
  add column if not exists note       text,
  add column if not exists texted     boolean not null default false,
  add column if not exists followed   boolean not null default false,
  add column if not exists updated_at timestamptz;

-- status gebruikt nu: new / contacted / waiting / confirmed / paid / invited / declined / unknown
-- (bestaande waarden new, contacted, confirmed, paid, declined blijven gewoon werken)

create index if not exists gala_requests_created_idx on public.gala_requests (created_at desc);
