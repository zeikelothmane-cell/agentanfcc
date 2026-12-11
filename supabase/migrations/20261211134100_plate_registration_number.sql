-- Existing entries keep their historical label; new entries have the vehicle number.
alter table public.plate_register add column registration text
  check (registration is null or (char_length(registration) between 1 and 60 and registration ~ '[0-9]'));

create function public.plate_register_add_vehicle(p_id uuid,p_client_id uuid,p_registration text,p_price numeric)
returns date language plpgsql security definer set search_path='' as $$
declare
  label text:=pg_catalog.upper(pg_catalog.btrim(pg_catalog.regexp_replace(
    pg_catalog.translate(p_registration,'٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹','01234567890123456789'),
    '[[:space:]]+',' ','g')));
  recorded_day date;
begin
  if coalesce(char_length(label),0) not between 1 and 60 or label !~ '[0-9]' or label ~ '[[:cntrl:]]' then
    raise exception 'Numéro d''immatriculation invalide.' using errcode='22023';
  end if;
  recorded_day:=public.plate_register_add(p_id,p_client_id,label,p_price);
  update public.plate_register r set registration=label
   where r.id=p_id and r.owner_id=(select auth.uid()) and r.registration is null and r.deleted_at is null;
  return recorded_day;
end;
$$;
revoke execute on function public.plate_register_add_vehicle(uuid,uuid,text,numeric) from public,anon,authenticated;
grant execute on function public.plate_register_add_vehicle(uuid,uuid,text,numeric) to authenticated;

create or replace function public.plate_register_day(p_day date,p_offset integer)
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
      select r.id,r.created_at,r.owner_id,r.client_name,r.registration,r.price,r.version,
        case when r.registration is not null then 'registration:'||
          btrim(regexp_replace(translate(r.registration,'|–—-/','     '),'[[:space:]]+',' ','g'))
        when r.client_id is null then 'name:'||lower(r.client_name) else 'id:'||r.client_id::text end as customer
      from public.plate_register r where r.business_date=p_day and r.deleted_at is null and (is_admin or r.owner_id=actor)
    ), grouped as (
      select e.customer as key,(array_agg(coalesce(e.registration,'Sans immatriculation · '||e.client_name) order by e.created_at desc,e.id))[1] as name,
        count(*) as count,sum(e.price) as amount from entries e group by e.customer
    ), page as (
      select e.id,e.created_at,e.client_name,e.registration,e.price,e.version,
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
             case when r.client_id is not null or r.registration is null then r.client_name else null end,
             r.registration,null::text[],null::text,null::text,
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

