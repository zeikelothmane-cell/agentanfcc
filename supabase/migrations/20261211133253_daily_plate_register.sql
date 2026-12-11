-- Each creation is one physical plate. Snapshots survive removal of the client card.
create table public.plate_register(
  id uuid primary key,
  owner_id uuid not null references public.profiles(id),
  client_id uuid,
  client_name text not null check (char_length(btrim(client_name)) between 1 and 180),
  price numeric(10,2) not null check (price between 0 and 99999999.99),
  created_at timestamptz not null default now(),
  business_date date generated always as ((created_at at time zone 'Africa/Casablanca')::date) stored,
  version integer not null default 0,
  updated_by uuid references public.profiles(id),
  updated_at timestamptz,
  deleted_by uuid references public.profiles(id),
  deleted_at timestamptz
);
alter table public.plate_register enable row level security;
revoke all on public.plate_register from public,anon,authenticated;
create index plate_register_day_active on public.plate_register(business_date,created_at desc,id) where deleted_at is null;
create index plate_register_owner_day_active on public.plate_register(owner_id,business_date,created_at desc,id) where deleted_at is null;

create function public.plate_register_add(p_id uuid,p_client_id uuid,p_client_name text,p_price numeric)
returns date language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); name_value text; day_value date;
begin
  if not exists(select 1 from public.profiles p where p.id=actor and p.role in ('operator','admin')) then
    raise exception 'Compte autorisé requis.' using errcode='42501';
  end if;
  if p_id is null or p_price is null or p_price<0 or p_price>99999999.99 or round(p_price,2)<>p_price then
    raise exception 'Prix invalide.' using errcode='22023';
  end if;
  select r.business_date into day_value from public.plate_register r where r.id=p_id and r.owner_id=actor;
  if found then return day_value; end if;
  if p_client_id is not null then
    select concat_ws(' ',c.first_name,c.last_name) into name_value from public.clients c
    where c.id=p_client_id and c.owner_id=actor;
  else
    name_value:=p_client_name;
  end if;
  name_value:=btrim(regexp_replace(name_value,'[[:space:]]+',' ','g'));
  if coalesce(char_length(name_value),0) not between 1 and 180 then
    raise exception 'Client invalide.' using errcode='22023';
  end if;
  insert into public.plate_register as r(id,owner_id,client_id,client_name,price)
    values(p_id,actor,p_client_id,name_value,p_price)
    on conflict(id) do nothing returning r.business_date into day_value;
  if not found then
    select r.business_date into day_value from public.plate_register r where r.id=p_id and r.owner_id=actor;
    if not found then raise exception 'Enregistrement déjà utilisé.' using errcode='23505'; end if;
  end if;
  return day_value;
end;
$$;

create function public.plate_register_day(p_day date,p_offset integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); is_admin boolean;
begin
  select p.role='admin' into is_admin from public.profiles p where p.id=actor and p.role in ('operator','admin');
  if not found then raise exception 'Compte autorisé requis.' using errcode='42501'; end if;
  if p_day is null or p_day>(statement_timestamp() at time zone 'Africa/Casablanca')::date then
    raise exception 'Date invalide.' using errcode='22023';
  end if;
  return (
    with entries as (
      select r.id,r.created_at,r.owner_id,r.client_name,r.price,r.version,
        case when r.client_id is null then 'name:'||lower(r.client_name) else 'id:'||r.client_id::text end as customer
      from public.plate_register r where r.business_date=p_day and r.deleted_at is null and (is_admin or r.owner_id=actor)
    ), grouped as (
      select e.customer as key,(array_agg(e.client_name order by e.created_at desc,e.id))[1] as name,
        count(*) as count,sum(e.price) as amount from entries e group by e.customer
    ), page as (
      select e.id,e.created_at,e.client_name,e.price,e.version,
        case when is_admin then private.rc_card_operator_name(e.owner_id) else null end as operator_name
      from entries e order by e.created_at desc,e.id limit 25 offset greatest(coalesce(p_offset,0),0)
    )
    select jsonb_build_object(
      'count',(select count(*) from entries),
      'total',(select coalesce(sum(e.price),0) from entries e),
      'clients',coalesce((select jsonb_agg(to_jsonb(g) order by lower(g.name),g.key) from grouped g),'[]'::jsonb),
      'plates',coalesce((select jsonb_agg(to_jsonb(p) order by p.created_at desc,p.id) from page p),'[]'::jsonb)
    )
  );
end;
$$;

create function public.admin_plate_register_change(p_id uuid,p_version integer,p_remove boolean,p_price numeric)
returns boolean language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); affected integer;
begin
  if not exists(select 1 from public.profiles p where p.id=actor and p.role='admin') then
    raise exception 'Accès administrateur requis.' using errcode='42501';
  end if;
  if p_remove is null or (not p_remove and (p_price is null or p_price<0 or p_price>99999999.99 or round(p_price,2)<>p_price)) then
    raise exception 'Action ou prix invalide.' using errcode='22023';
  end if;
  update public.plate_register r set
    price=case when p_remove then r.price else p_price end,
    deleted_by=case when p_remove then actor else null end,
    deleted_at=case when p_remove then now() else null end,
    updated_by=actor,updated_at=now(),version=r.version+1
  where r.id=p_id and r.version=p_version and r.deleted_at is null;
  get diagnostics affected=row_count;
  return affected=1;
end;
$$;

revoke execute on function public.plate_register_add(uuid,uuid,text,numeric),public.plate_register_day(date,integer),public.admin_plate_register_change(uuid,integer,boolean,numeric) from public,anon,authenticated;
grant execute on function public.plate_register_add(uuid,uuid,text,numeric),public.plate_register_day(date,integer),public.admin_plate_register_change(uuid,integer,boolean,numeric) to authenticated;

create or replace function public.ancfcc_service_summary(period_start date, period_end date, period_grouping text)
returns table (period date, service text, dossiers bigint, fees numeric)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'admin') then
    raise exception 'Statistiques financières réservées aux administrateurs.' using errcode = '42501';
  end if;

  return query
    with fee_entries as (
      select r.business_date, r.service, r.service_fee
      from public.ancfcc_service_register r
      where r.business_date >= period_start and r.business_date < period_end
      union all
      select r.business_date, 'commercial_register'::text, r.service_fee
      from public.rc_service_fees r
      where r.deleted_at is null and r.business_date >= period_start and r.business_date < period_end
      union all
      select r.business_date, r.portal, r.service_fee
      from public.portal_service_operations r
      where r.deleted_at is null and r.business_date >= period_start and r.business_date < period_end
      union all
      select r.business_date, 'immatriculation'::text, r.price
      from public.plate_register r
      where r.deleted_at is null and r.business_date >= period_start and r.business_date < period_end
    )
    select case period_grouping
        when 'month' then pg_catalog.date_trunc('month', r.business_date::timestamp)::date
        else r.business_date
      end,
      r.service, count(*), sum(r.service_fee)
    from fee_entries r
    group by 1, 2
    order by 1, 2;
end;
$$;
revoke all on function public.ancfcc_service_summary(date,date,text) from public, anon;
grant execute on function public.ancfcc_service_summary(date,date,text) to authenticated;

-- Include plates alongside the existing billed and collected ledgers.
alter table private.ancfcc_finance_receipts drop constraint ancfcc_finance_receipts_source_check;
alter table private.ancfcc_finance_receipts add constraint ancfcc_finance_receipts_source_check check(source in ('ancfcc','rc','portal','plate'));

create or replace function public.admin_finance_details(p_start date,p_end date,p_service text,p_offset integer)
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
     or (p_service is not null and p_service not in ('property','plan','area','commercial_register','urbanisme','ziara','immatriculation')) then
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
      union all
      select r.owner_id,r.visit_id,'portal'::text,r.portal,r.business_date,r.created_at,
             pg_catalog.concat_ws(' ',r.first_name,r.last_name),null::text,null::text[],null::text,r.operation_kind,
             r.service_fee,null::text,null::numeric
      from public.portal_service_operations r
      where r.deleted_at is null and (p_service is null or p_service=r.portal) and r.business_date>=p_start and r.business_date<p_end
      union all
      select r.owner_id,r.id,'plate'::text,'immatriculation'::text,r.business_date,r.created_at,
             r.client_name,null::text,null::text[],null::text,null::text,
             r.price,null::text,null::numeric
      from public.plate_register r
      where r.deleted_at is null and (p_service is null or p_service='immatriculation') and r.business_date>=p_start and r.business_date<p_end
    ), page as (
      select l.* from ledger l order by l.created_at desc,l.source,l.owner_id,l.entry_id
      limit 26 offset greatest(coalesce(p_offset,0),0)
    )
    select l.owner_id,l.entry_id,l.source,l.service,l.business_date,l.created_at,
           case when l.source in ('portal','plate') then private.rc_card_operator_name(l.owner_id) else u.email::text end,l.client_name,l.reference,l.title_keys,l.rc_court,l.rc_operation,
           l.service_fee,l.payment_status,l.customer_due,c.received,c.revision
    from page l
    left join auth.users u on u.id=l.owner_id
    left join private.ancfcc_finance_receipts c on c.source=l.source and c.owner_id=l.owner_id and c.entry_id=l.entry_id
    order by l.created_at desc,l.source,l.owner_id,l.entry_id;
end;
$$;

-- Record a verified amount separately from the service fee and any customer balance.
create or replace function public.admin_finance_record_receipt(p_source text,p_owner_id uuid,p_entry_id uuid,p_received numeric,p_revision uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); affected integer;
begin
  if not exists(select 1 from public.profiles p where p.id=actor and p.role='admin') then
    raise exception 'Accès administrateur requis.' using errcode='42501';
  end if;
  if p_received is null or p_received<0 or p_received>99999999.99 or p_received<>pg_catalog.round(p_received,2)
     or p_source is null or p_source not in ('ancfcc','rc','portal','plate') then
    raise exception 'Montant encaissé invalide.' using errcode='22023';
  end if;
  if p_source='ancfcc' then
    perform 1 from public.ancfcc_service_register r where r.id=p_entry_id and r.owner_id=p_owner_id for update;
  elsif p_source='rc' then
    perform 1 from public.rc_service_fees r where r.visit_id=p_entry_id and r.owner_id=p_owner_id and r.deleted_at is null for update;
  elsif p_source='portal' then
    perform 1 from public.portal_service_operations r where r.visit_id=p_entry_id and r.owner_id=p_owner_id and r.deleted_at is null for update;
  else
    perform 1 from public.plate_register r where r.id=p_entry_id and r.owner_id=p_owner_id and r.deleted_at is null for update;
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
