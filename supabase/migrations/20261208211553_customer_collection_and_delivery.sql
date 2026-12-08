alter table public.ancfcc_service_register
  add column client_id uuid,
  add column customer_payment_status text,
  add column customer_due numeric(10,2),
  add column delivery_channel text,
  add column whatsapp_sent_at timestamptz,
  add constraint ancc_customer_client_fk foreign key (client_id, owner_id)
    references public.clients(id, owner_id) on delete set null (client_id),
  add constraint ancc_customer_payment_valid check (
    (customer_payment_status is not distinct from 'on_account' and customer_due is not null and customer_due > 0 and customer_due <> 'NaN'::numeric)
    or ((customer_payment_status is null or customer_payment_status = 'paid') and customer_due is null)
  ),
  add constraint ancc_delivery_channel_valid check (delivery_channel is null or delivery_channel in ('pickup','whatsapp')),
  add constraint ancc_whatsapp_sent_valid check (whatsapp_sent_at is null or delivery_channel is not distinct from 'whatsapp');

grant insert (client_id, customer_payment_status, customer_due, delivery_channel)
  on public.ancfcc_service_register to authenticated;
grant update (customer_payment_status, customer_due, delivery_channel, whatsapp_sent_at)
  on public.ancfcc_service_register to authenticated;

create index ancc_open_customer_dues_idx on public.ancfcc_service_register (owner_id, business_date)
  where customer_payment_status = 'on_account';
create index ancc_pending_whatsapp_idx on public.ancfcc_service_register (owner_id, business_date)
  where delivery_channel = 'whatsapp' and whatsapp_sent_at is null;
create index ancc_customer_dossiers_idx on public.ancfcc_service_register (client_id, owner_id)
  where client_id is not null;
