-- Each portal operation stays in the IGL workspace; no external submission or identity documents.
create function private.valid_portal_kind(p_portal text,p_kind text)
returns boolean language sql immutable set search_path='' as $$
 select coalesce(
  (p_portal='urbanisme' and p_kind in ('consultation','note_indicative','note_renseignement','other'))
  or (p_portal='ziara' and p_kind='visit'),false);
$$;

revoke execute on function private.valid_portal_kind(text,text) from public,anon,authenticated;
grant execute on function private.valid_portal_kind(text,text) to authenticated;

create table public.portal_service_operations(
 owner_id uuid not null default auth.uid() references public.profiles(id),
 visit_id uuid not null,
 portal text not null,
 operation_kind text not null,
 first_name text not null check (char_length(btrim(first_name)) between 1 and 120),
 last_name text not null check (char_length(btrim(last_name)) between 1 and 120),
 phone text not null check (phone ~ '^[+]?[0-9]{8,15}$'),
 service_fee numeric(10,2) not null check (service_fee between 0 and 99999999.99),
 created_at timestamptz not null default now(),
 business_date date generated always as ((created_at at time zone 'Africa/Casablanca')::date) stored,
 version integer not null default 0,
 updated_at timestamptz,
 updated_by uuid references public.profiles(id),
 deleted_at timestamptz,
 deleted_by uuid references public.profiles(id),
 primary key(owner_id,visit_id),
 check (private.valid_portal_kind(portal,operation_kind))
);
alter table public.portal_service_operations enable row level security;
revoke all on public.portal_service_operations from public,anon,authenticated;
grant insert(visit_id,portal,operation_kind,first_name,last_name,phone,service_fee) on public.portal_service_operations to authenticated;
grant select(visit_id,portal,operation_kind,first_name,last_name,phone,created_at,business_date) on public.portal_service_operations to authenticated;
create policy portal_operations_own_select on public.portal_service_operations for select to authenticated using (
 owner_id=(select auth.uid()) and deleted_at is null
 and exists(select 1 from public.profiles p where p.id=(select auth.uid()))
);
create policy portal_operations_own_insert on public.portal_service_operations for insert to authenticated with check (
 owner_id=(select auth.uid()) and exists(select 1 from public.profiles p where p.id=(select auth.uid()))
);
create index portal_operations_own_recent on public.portal_service_operations(owner_id,portal,created_at desc,visit_id) where deleted_at is null;
create index portal_operations_team_recent on public.portal_service_operations(portal,created_at desc,owner_id,visit_id) where deleted_at is null;
create index portal_operations_finance_date on public.portal_service_operations(business_date) where deleted_at is null;

create function public.admin_portal_operations(p_portal text,p_phone text,p_offset integer)
returns table(owner_id uuid,visit_id uuid,business_date date,first_name text,last_name text,phone text,operation_kind text,
              service_fee numeric,version integer,operator_name text)
language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin') then
  raise exception 'Accès administrateur requis.' using errcode='42501';
 end if;
 if p_portal is null or p_portal not in ('urbanisme','ziara') or (p_phone is not null and p_phone !~ '^[+]?[0-9]{8,15}$') then
  raise exception 'Filtres invalides.' using errcode='22023';
 end if;
 return query with page as (
  select r.* from public.portal_service_operations r
  where r.portal=p_portal and r.deleted_at is null and (p_phone is null or r.phone=p_phone)
  order by r.created_at desc,r.owner_id,r.visit_id limit 21 offset greatest(coalesce(p_offset,0),0)
 )
 select r.owner_id,r.visit_id,r.business_date,r.first_name,r.last_name,r.phone,r.operation_kind,r.service_fee,r.version,
        private.rc_card_operator_name(r.owner_id)
 from page r order by r.created_at desc,r.owner_id,r.visit_id;
end;
$$;

create function public.admin_manage_portal_operation(
 p_portal text,p_owner_id uuid,p_visit_id uuid,p_version integer,p_delete boolean,
 p_first_name text,p_last_name text,p_phone text,p_kind text,p_fee numeric
)
returns boolean language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); affected integer;
begin
 if not exists(select 1 from public.profiles p where p.id=actor and p.role='admin') then
  raise exception 'Accès administrateur requis.' using errcode='42501';
 end if;
 if p_delete is true then
  update public.portal_service_operations r
  set deleted_at=pg_catalog.now(),deleted_by=actor,version=r.version+1
  where r.portal=p_portal and r.owner_id=p_owner_id and r.visit_id=p_visit_id and r.version=p_version and r.deleted_at is null;
 elsif p_delete is false then
  if not private.valid_portal_kind(p_portal,p_kind)
     or coalesce(char_length(btrim(p_first_name)),0) not between 1 and 120
     or coalesce(char_length(btrim(p_last_name)),0) not between 1 and 120
     or p_phone is null or p_phone !~ '^[+]?[0-9]{8,15}$'
     or p_fee is null or p_fee < 0 or p_fee > 99999999.99 or round(p_fee,2)<>p_fee then
   raise exception 'Champs invalides.' using errcode='22023';
  end if;
  update public.portal_service_operations r
  set first_name=btrim(p_first_name),last_name=btrim(p_last_name),phone=p_phone,operation_kind=p_kind,service_fee=p_fee,
      updated_at=pg_catalog.now(),updated_by=actor,version=r.version+1
  where r.portal=p_portal and r.owner_id=p_owner_id and r.visit_id=p_visit_id and r.version=p_version and r.deleted_at is null;
 else
  raise exception 'Action invalide.' using errcode='22023';
 end if;
 get diagnostics affected=row_count;
 return affected=1;
end;
$$;

revoke execute on function public.admin_portal_operations(text,text,integer) from public,anon,authenticated;
revoke execute on function public.admin_manage_portal_operation(text,uuid,uuid,integer,boolean,text,text,text,text,numeric) from public,anon,authenticated;
grant execute on function public.admin_portal_operations(text,text,integer) to authenticated;
grant execute on function public.admin_manage_portal_operation(text,uuid,uuid,integer,boolean,text,text,text,text,numeric) to authenticated;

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

-- Include the new portals in the existing billed and collected ledgers.
alter table private.ancfcc_finance_receipts drop constraint ancfcc_finance_receipts_source_check;
alter table private.ancfcc_finance_receipts add constraint ancfcc_finance_receipts_source_check check(source in ('ancfcc','rc','portal'));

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
     or (p_service is not null and p_service not in ('property','plan','area','commercial_register','urbanisme','ziara')) then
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
    ), page as (
      select l.* from ledger l order by l.created_at desc,l.source,l.owner_id,l.entry_id
      limit 26 offset greatest(coalesce(p_offset,0),0)
    )
    select l.owner_id,l.entry_id,l.source,l.service,l.business_date,l.created_at,
           case when l.source='portal' then private.rc_card_operator_name(l.owner_id) else u.email::text end,l.client_name,l.reference,l.title_keys,l.rc_court,l.rc_operation,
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
     or p_source is null or p_source not in ('ancfcc','rc','portal') then
    raise exception 'Montant encaissé invalide.' using errcode='22023';
  end if;
  if p_source='ancfcc' then
    perform 1 from public.ancfcc_service_register r where r.id=p_entry_id and r.owner_id=p_owner_id for update;
  elsif p_source='rc' then
    perform 1 from public.rc_service_fees r where r.visit_id=p_entry_id and r.owner_id=p_owner_id and r.deleted_at is null for update;
  else
    perform 1 from public.portal_service_operations r where r.visit_id=p_entry_id and r.owner_id=p_owner_id and r.deleted_at is null for update;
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
