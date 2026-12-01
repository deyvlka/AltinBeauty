-- =====================================================================
-- Aura Beauty — Supabase schema
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Security model:
--   * Visitors (anon) can only: read settings & products, see which
--     slots are taken (date+time only), book, and place orders via RPC.
--   * The specialist logs in (Supabase Auth) and can read/manage everything.
--   * Disable public sign-ups: Authentication -> Providers -> Email ->
--     "Allow new users to sign up" = OFF, then create the admin user by hand.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Tables ----------
create table if not exists public.settings (
  id          int primary key default 1 check (id = 1),
  start_hour  int  not null default 9  check (start_hour between 0 and 23),
  end_hour    int  not null default 18 check (end_hour between 1 and 24),
  open_days   int[] not null default '{0,1,2,3,4}',
  updated_at  timestamptz not null default now()
);
insert into public.settings (id) values (1) on conflict do nothing;

create table if not exists public.customers (
  id                uuid primary key default gen_random_uuid(),
  name              text not null,
  phone             text not null unique,
  email             text,
  visits            int  not null default 0,
  consent_marketing boolean not null default false,
  lang              text default 'he',
  created_at        timestamptz not null default now()
);

create table if not exists public.appointments (
  id             uuid primary key default gen_random_uuid(),
  customer_id    uuid references public.customers(id) on delete set null,
  customer_name  text not null,
  phone          text not null,
  email          text,
  service_id     text not null,
  service_name   text not null,
  price          numeric(10,2) not null default 0,
  date           date not null,
  time           text not null check (time ~ '^[0-2][0-9]:[0-5][0-9]$'),
  note           text,
  lang           text default 'he',
  status         text not null default 'confirmed' check (status in ('confirmed','cancelled','done','no_show')),
  reminder_sent  boolean not null default false,
  created_at     timestamptz not null default now()
);
-- One active booking per slot. This is what prevents double booking.
create unique index if not exists appointments_one_per_slot
  on public.appointments (date, time) where status = 'confirmed';

create table if not exists public.products (
  id          uuid primary key default gen_random_uuid(),
  name        jsonb not null,          -- {"he": "...", "en": "...", "tr": "..."}
  description jsonb,
  tag         jsonb,
  price       numeric(10,2) not null,
  image       text,
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

create sequence if not exists public.order_no_seq start 1001;
create table if not exists public.orders (
  id            uuid primary key default gen_random_uuid(),
  order_no      text not null unique default ('ORD-' || nextval('public.order_no_seq')),
  customer_id   uuid references public.customers(id) on delete set null,
  customer_name text not null,
  phone         text not null,
  email         text,
  address       text,
  items         jsonb not null default '[]',
  total         numeric(10,2) not null default 0,
  lang          text default 'he',
  status        text not null default 'new',
  created_at    timestamptz not null default now()
);

-- ---------- Row Level Security ----------
alter table public.settings     enable row level security;
alter table public.customers    enable row level security;
alter table public.appointments enable row level security;
alter table public.products     enable row level security;
alter table public.orders       enable row level security;

-- Public read
drop policy if exists "public read settings" on public.settings;
create policy "public read settings" on public.settings for select using (true);
drop policy if exists "public read products" on public.products;
create policy "public read products" on public.products for select using (active);

-- Admin (any logged-in user — keep sign-ups disabled!) full access
do $$
declare t text;
begin
  foreach t in array array['settings','customers','appointments','products','orders'] loop
    execute format('drop policy if exists "admin all %1$s" on public.%1$s', t);
    execute format('create policy "admin all %1$s" on public.%1$s for all to authenticated using (true) with check (true)', t);
  end loop;
end $$;

-- ---------- RPC: which slots are taken (no personal data) ----------
create or replace function public.get_booked_slots(p_date date)
returns table ("time" text)
language sql security definer set search_path = public stable as $$
  select a.time from public.appointments a
  where a.date = p_date and a.status = 'confirmed';
$$;

-- ---------- RPC: book an appointment ----------
create or replace function public.book_appointment(p jsonb)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_customer uuid;
  v_id uuid;
  v_date date := (p->>'date')::date;
  v_s public.settings;
  v_hour int := split_part(p->>'time', ':', 1)::int;
begin
  select * into v_s from public.settings where id = 1;
  if v_date < (now() at time zone 'Asia/Jerusalem')::date or v_date > (now() at time zone 'Asia/Jerusalem')::date + 90
     or (v_date + (p->>'time')::time) <= (now() at time zone 'Asia/Jerusalem') then
    raise exception 'INVALID_DATE';
  end if;
  if not (extract(dow from v_date)::int = any (v_s.open_days)) or v_hour < v_s.start_hour or v_hour >= v_s.end_hour then
    raise exception 'CLOSED';
  end if;
  if coalesce(trim(p->>'customer_name'), '') = '' or coalesce(trim(p->>'phone'), '') = '' then
    raise exception 'MISSING_FIELDS';
  end if;

  insert into public.customers (name, phone, email, consent_marketing, lang, visits)
  values (p->>'customer_name', p->>'phone', p->>'email',
          coalesce((p->>'consent_marketing')::boolean, false), p->>'lang', 1)
  on conflict (phone) do update
    set name = excluded.name,
        email = coalesce(nullif(excluded.email, ''), public.customers.email),
        consent_marketing = excluded.consent_marketing,
        lang = excluded.lang,
        visits = public.customers.visits + 1
  returning id into v_customer;

  begin
    insert into public.appointments
      (customer_id, customer_name, phone, email, service_id, service_name, price, date, time, note, lang)
    values
      (v_customer, p->>'customer_name', p->>'phone', p->>'email', p->>'service_id', p->>'service_name',
       coalesce((p->>'price')::numeric, 0), v_date, p->>'time', left(p->>'note', 300), p->>'lang')
    returning id into v_id;
  exception when unique_violation then
    raise exception 'SLOT_TAKEN' using errcode = '23505';
  end;

  return v_id;
end $$;

-- ---------- RPC: place a product order (pay on pickup / delivery) ----------
create or replace function public.place_order(p jsonb)
returns text
language plpgsql security definer set search_path = public as $$
declare
  v_customer uuid;
  v_no text;
begin
  insert into public.customers (name, phone, email, consent_marketing, lang, visits)
  values (p->>'customer_name', p->>'phone', p->>'email',
          coalesce((p->>'consent_marketing')::boolean, false), p->>'lang', 1)
  on conflict (phone) do update
    set name = excluded.name,
        email = coalesce(nullif(excluded.email, ''), public.customers.email),
        consent_marketing = public.customers.consent_marketing or excluded.consent_marketing,
        visits = public.customers.visits + 1
  returning id into v_customer;

  insert into public.orders (customer_id, customer_name, phone, email, address, items, total, lang)
  values (v_customer, p->>'customer_name', p->>'phone', p->>'email', p->>'address',
          coalesce(p->'items', '[]'::jsonb), coalesce((p->>'total')::numeric, 0), p->>'lang')
  returning order_no into v_no;
  return v_no;
end $$;

revoke all on function public.get_booked_slots(date) from public;
revoke all on function public.book_appointment(jsonb) from public;
revoke all on function public.place_order(jsonb) from public;
grant execute on function public.get_booked_slots(date) to anon, authenticated;
grant execute on function public.book_appointment(jsonb) to anon, authenticated;
grant execute on function public.place_order(jsonb) to anon, authenticated;

-- ---------- View for the daily reminder automation (Make.com reads this with the service key) ----------
create or replace view public.reminders_due
with (security_invoker = true) as
  select id, customer_name, phone, email, service_name, date, time, lang
  from public.appointments
  where status = 'confirmed' and reminder_sent = false
    and ((date + time::time) at time zone 'Asia/Jerusalem') > now()
    and ((date + time::time) at time zone 'Asia/Jerusalem') <= now() + interval '24 hours';
revoke all on public.reminders_due from anon;
