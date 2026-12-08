create table public.commercial_register_cases (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles(id),
  client_id uuid,
  business_name text not null check (char_length(btrim(business_name)) between 1 and 160),
  court text not null check (char_length(btrim(court)) between 1 and 160),
  rc_number text not null check (rc_number ~ '^[0-9]{1,20}$'),
  first_name text not null check (char_length(btrim(first_name)) between 1 and 120),
  last_name text not null check (char_length(btrim(last_name)) between 1 and 120),
  phone text check (phone is null or phone ~ '^\+?[0-9]{8,15}$'),
  email text check (email is null or char_length(email) <= 200),
  request_code text check (request_code is null or char_length(btrim(request_code)) between 1 and 120),
  stage text not null default 'draft' check (stage in ('draft','submitted','ready')),
  customer_payment_status text check (customer_payment_status is null or customer_payment_status in ('paid','on_account')),
  customer_due numeric(10,2),
  delivery_channel text check (delivery_channel is null or delivery_channel in ('pickup','whatsapp')),
  whatsapp_sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint commercial_rc_client_fk foreign key (client_id, owner_id)
    references public.clients(id, owner_id) on delete set null (client_id),
  constraint commercial_rc_submission_check check (stage='draft' or request_code is not null),
  constraint commercial_rc_collection_check check (
    (customer_payment_status is not distinct from 'on_account' and customer_due is not null and customer_due > 0 and customer_due <> 'NaN'::numeric)
    or (customer_payment_status is distinct from 'on_account' and customer_due is null)
  ),
  constraint commercial_rc_whatsapp_check check (
    whatsapp_sent_at is null or (stage='ready' and delivery_channel is not distinct from 'whatsapp' and phone is not null)
  )
);
alter table public.commercial_register_cases enable row level security;
revoke all on public.commercial_register_cases from public, anon, authenticated;
grant select on public.commercial_register_cases to authenticated;
grant insert (client_id,business_name,court,rc_number,first_name,last_name,phone,email,request_code,stage,customer_payment_status,customer_due,delivery_channel)
  on public.commercial_register_cases to authenticated;
grant update (client_id,business_name,court,rc_number,first_name,last_name,phone,email,request_code,stage,customer_payment_status,customer_due,delivery_channel,whatsapp_sent_at,updated_at)
  on public.commercial_register_cases to authenticated;

create policy commercial_rc_select on public.commercial_register_cases
  for select to authenticated using (owner_id=(select auth.uid()));
create policy commercial_rc_insert on public.commercial_register_cases
  for insert to authenticated with check (owner_id=(select auth.uid()) and exists(select 1 from public.profiles where id=(select auth.uid())));
create policy commercial_rc_update on public.commercial_register_cases
  for update to authenticated using (owner_id=(select auth.uid()) and exists(select 1 from public.profiles where id=(select auth.uid())))
  with check (owner_id=(select auth.uid()) and exists(select 1 from public.profiles where id=(select auth.uid())));

create index commercial_rc_recent_idx on public.commercial_register_cases (owner_id,updated_at desc,id);
create index commercial_rc_client_idx on public.commercial_register_cases (client_id,owner_id) where client_id is not null;
