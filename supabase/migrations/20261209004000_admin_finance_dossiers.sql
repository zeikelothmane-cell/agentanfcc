create table private.ancfcc_finance_receipts (
  source text not null check (source in ('ancfcc','rc')),
  owner_id uuid not null,
  entry_id uuid not null,
  received numeric(10,2) not null check (received >= 0 and received <= 99999999.99),
  recorded_at timestamptz not null default now(),
  recorded_by uuid not null references public.profiles(id),
  revision uuid not null default gen_random_uuid(),
  primary key (source,owner_id,entry_id)
);
revoke all on private.ancfcc_finance_receipts from public, anon, authenticated;

create index ancfcc_finance_date_idx on public.ancfcc_service_register(business_date,created_at desc,id);
create index rc_finance_date_idx on public.rc_service_fees(business_date,created_at desc,owner_id,visit_id) where deleted_at is null;

create function public.admin_finance_details(p_start date,p_end date,p_service text,p_offset integer)
returns table (
  owner_id uuid, entry_id uuid, source text, service text, business_date date, created_at timestamptz,
  creator_email text, client_name text, reference text, title_keys text[], rc_court text, rc_operation text,
  service_fee numeric, payment_status text, customer_due numeric, received numeric, receipt_revision uuid
)
language plpgsql stable security definer set search_path='' as $$
begin
  if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin') then
    raise exception 'Accès administrateur requis.' using errcode='42501';
  end if;
  if p_start is null or p_end is null or p_end<=p_start or p_end-p_start>366
     or (p_service is not null and p_service not in ('property','plan','area','commercial_register')) then
    raise exception 'Filtres financiers invalides.' using errcode='22023';
  end if;
  return query
    with ledger as (
      select r.owner_id,r.id as entry_id,'ancfcc'::text as source,r.service,r.business_date,r.created_at,
             pg_catalog.concat_ws(' ',r.first_name,r.last_name) as client_name,r.cpp as reference,
             r.title_keys,null::text as rc_court,null::text as rc_operation,r.service_fee,r.customer_payment_status as payment_status,r.customer_due
      from public.ancfcc_service_register r
      where (p_service is null or r.service=p_service) and r.business_date>=p_start and r.business_date<p_end
      union all
      select r.owner_id,r.visit_id,'rc'::text,'commercial_register'::text,r.business_date,r.created_at,
             null::text,r.rc_number,null::text[],r.rc_court,r.operation_kind,r.service_fee,null::text,null::numeric
      from public.rc_service_fees r
      where r.deleted_at is null and (p_service is null or p_service='commercial_register') and r.business_date>=p_start and r.business_date<p_end
    ), page as (
      select l.* from ledger l order by l.created_at desc,l.source,l.owner_id,l.entry_id
      limit 26 offset greatest(coalesce(p_offset,0),0)
    )
    select l.owner_id,l.entry_id,l.source,l.service,l.business_date,l.created_at,
           u.email::text,l.client_name,l.reference,l.title_keys,l.rc_court,l.rc_operation,
           l.service_fee,l.payment_status,l.customer_due,c.received,c.revision
    from page l
    left join auth.users u on u.id=l.owner_id
    left join private.ancfcc_finance_receipts c on c.source=l.source and c.owner_id=l.owner_id and c.entry_id=l.entry_id
    order by l.created_at desc,l.source,l.owner_id,l.entry_id;
end;
$$;

-- Record a verified amount separately from the service fee and any customer balance.
create function public.admin_finance_record_receipt(p_source text,p_owner_id uuid,p_entry_id uuid,p_received numeric,p_revision uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); affected integer;
begin
  if not exists(select 1 from public.profiles p where p.id=actor and p.role='admin') then
    raise exception 'Accès administrateur requis.' using errcode='42501';
  end if;
  if p_received is null or p_received<0 or p_received>99999999.99 or p_received<>pg_catalog.round(p_received,2)
     or p_source is null or p_source not in ('ancfcc','rc') then
    raise exception 'Montant encaissé invalide.' using errcode='22023';
  end if;
  if p_source='ancfcc' then
    perform 1 from public.ancfcc_service_register r where r.id=p_entry_id and r.owner_id=p_owner_id for update;
  else
    perform 1 from public.rc_service_fees r where r.visit_id=p_entry_id and r.owner_id=p_owner_id and r.deleted_at is null for update;
  end if;
  if not found then return false; end if;
  if p_revision is null then
    insert into private.ancfcc_finance_receipts(source,owner_id,entry_id,received,recorded_by)
    values(p_source,p_owner_id,p_entry_id,p_received,actor)
    on conflict do nothing;
  else
    update private.ancfcc_finance_receipts c
    set received=p_received,recorded_at=pg_catalog.now(),recorded_by=actor,revision=pg_catalog.gen_random_uuid()
    where c.source=p_source and c.owner_id=p_owner_id and c.entry_id=p_entry_id and c.revision=p_revision;
  end if;
  get diagnostics affected = row_count;
  return affected=1;
end;
$$;
revoke all on function public.admin_finance_details(date,date,text,integer) from public,anon,authenticated;
revoke all on function public.admin_finance_record_receipt(text,uuid,uuid,numeric,uuid) from public,anon,authenticated;
grant execute on function public.admin_finance_details(date,date,text,integer) to authenticated;
grant execute on function public.admin_finance_record_receipt(text,uuid,uuid,numeric,uuid) to authenticated;
